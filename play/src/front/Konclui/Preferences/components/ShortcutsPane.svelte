<script lang="ts">
    import { flushSync } from "svelte";
    import { LL, locale } from "../../../../i18n/i18n-svelte";
    import {
        bindingFromEvent,
        defaultShortcuts,
        editableShortcutActions,
        fixedShortcutFor,
        isBrowserReserved,
        sameBinding,
        shortcutOverridesStore,
        shortcutsStore,
        type FixedShortcut,
        type KeyBinding,
        type ShortcutAction,
    } from "../../../Stores/ShortcutsStore";
    import { isMac } from "../../../WebRtc/DeviceUtils";
    import { combinationKeys, movementKeys } from "../domain/shortcutKeys";
    import { restoreShortcutSnapshot, takeShortcutSnapshot, type ShortcutSnapshot } from "../stores/shortcutUndo";
    import PrefSection from "./PrefSection.svelte";

    // The keys of upstream's shortcut editor (ShortcutSubMenu.svelte), in the dialog's rows: the fixed keys first,
    // then the ones a user can change, recorded the same way and checked against the same conflicts.

    interface Problem {
        action: ShortcutAction;
        binding: KeyBinding;
        text: string;
        /** The action the keys would be taken from; only then can the user move them over. */
        owner?: ShortcutAction;
    }

    let t = $derived($LL.konclui.preferences.shortcuts);
    const mac = isMac();
    let capturing: ShortcutAction | undefined = $state(undefined);
    let problem: Problem | undefined = $state(undefined);
    // The "Change" buttons, which stay: they take the focus from a Reset or Replace button that is about to vanish.
    let changeButtons: Partial<Record<ShortcutAction, HTMLButtonElement>> = $state({});
    // A reset, and a "Use it here" that takes another action's keys, throw the user's keys away, so the keys of before
    // are kept for one step back: until another shortcut changes or the section goes. `action` is the row that gets
    // the focus back; `lost` is the action that was left without a shortcut by a "Use it here".
    type Undo =
        | { kind: "resetAll"; snapshot: ShortcutSnapshot }
        | { kind: "reset"; snapshot: ShortcutSnapshot; action: ShortcutAction }
        | { kind: "replace"; snapshot: ShortcutSnapshot; action: ShortcutAction; lost: ShortcutAction };
    let undo: Undo | undefined = $state(undefined);
    let outcome: "undone" | "undoFailed" | "resetFailed" | undefined = $state(undefined);
    let undoButton: HTMLButtonElement | undefined = $state();
    let resetAllButton: HTMLButtonElement | undefined = $state();

    let actionLabels = $derived<Record<ShortcutAction, string>>({
        walkMyDesk: t.walkMyDesk(),
        follow: t.follow(),
        openChat: t.openChat(),
        openUserList: t.openUserList(),
        rotatePlayer: t.rotatePlayer(),
        toggleMapEditor: t.toggleMapEditor(),
    });
    let fixedLabels = $derived<Record<FixedShortcut, string>>({
        walk: t.walk(),
        interact: t.interact(),
        openSayPopup: t.say(),
        openThinkPopup: t.think(),
        sendEmote: t.emotes(),
    });
    let fixedRows = $derived<{ keys: string[][]; label: string }[]>([
        { keys: [[...movementKeys($locale)], ["↑", "←", "↓", "→"]], label: t.walk() },
        { keys: [[t.shift()]], label: t.run() },
        { keys: [[t.space()]], label: t.interact() },
        { keys: [[t.enter()]], label: t.say() },
        { keys: [["Ctrl", t.enter()]], label: t.think() },
        { keys: [["1…6"], ["F1…F6"]], label: t.emotes() },
        { keys: [["Esc"]], label: t.close() },
    ]);

    function keysOf(binding: KeyBinding): string[] {
        return combinationKeys(binding, { mac, shift: t.shift() });
    }

    function isChanged(action: ShortcutAction): boolean {
        const bound = $shortcutsStore[action];
        return bound === null || !sameBinding(bound, defaultShortcuts[action]);
    }

    function startCapture(action: ShortcutAction): void {
        capturing = action;
        problem = undefined;
    }

    function capture(event: KeyboardEvent, action: ShortcutAction): void {
        if (capturing !== action) return;
        // Tab alone leaves the button: it stops the recording and moves the focus on, as anywhere else.
        if (event.key === "Tab" && !event.ctrlKey && !event.metaKey && !event.altKey) {
            capturing = undefined;
            return;
        }
        // The keys are for the recording: neither the game, the dialog nor the browser acts on them.
        event.preventDefault();
        event.stopPropagation();
        if (event.key === "Escape") {
            capturing = undefined;
            return;
        }
        const binding = bindingFromEvent(event);
        // A modifier alone: wait for the rest of the combination.
        if (!binding) return;
        capturing = undefined;
        const keys = keysOf(binding).join(" + ");
        if (isBrowserReserved(binding)) {
            problem = { action, binding, text: t.reserved({ keys }) };
            return;
        }
        const fixed = fixedShortcutFor(binding);
        if (fixed) {
            problem = { action, binding, text: t.fixedTaken({ keys, action: fixedLabels[fixed] }) };
            return;
        }
        const owner = editableShortcutActions.find((other) => {
            const bound = $shortcutsStore[other];
            return other !== action && bound !== null && sameBinding(bound, binding);
        });
        if (owner) {
            problem = { action, binding, owner, text: t.taken({ keys, action: actionLabels[owner] }) };
            return;
        }
        shortcutOverridesStore.assign(action, binding);
        forgetReset();
    }

    /** Another shortcut changed: the keys kept for the step back are no longer the ones "from before". */
    function forgetReset(): void {
        undo = undefined;
        outcome = undefined;
    }

    /** Moves the keys over from the action that has them: it is left without a shortcut, and Undo gives it back. */
    function replace(): void {
        if (problem?.owner === undefined) return;
        const { action, binding, owner } = problem;
        changeButtons[action]?.focus();
        const snapshot = takeShortcutSnapshot();
        shortcutOverridesStore.assign(action, binding, owner);
        problem = undefined;
        undo = { kind: "replace", snapshot, action, lost: owner };
        outcome = undefined;
    }

    /** Runs a reset and keeps the keys of before it. False when the browser refused to save: nothing changed then. */
    function resetKeeping(run: () => void, action?: ShortcutAction): boolean {
        const snapshot = takeShortcutSnapshot();
        problem = undefined;
        try {
            run();
        } catch (error: unknown) {
            console.error("[konclui] preferences: could not reset the shortcuts", error);
            outcome = "resetFailed";
            return false;
        }
        undo = action === undefined ? { kind: "resetAll", snapshot } : { kind: "reset", snapshot, action };
        outcome = undefined;
        return true;
    }

    function reset(action: ShortcutAction): void {
        changeButtons[action]?.focus();
        resetKeeping(() => shortcutOverridesStore.reset(action), action);
    }

    function resetAll(): void {
        if (!resetKeeping(() => shortcutOverridesStore.resetAll())) return;
        // The button that was pressed goes and Undo takes its place: the focus stays there.
        flushSync();
        undoButton?.focus();
    }

    function undoReset(): void {
        if (undo === undefined) return;
        const { snapshot } = undo;
        // The row to give the focus back to; none for a reset of all, whose button is not on the screen yet.
        const row = undo.kind === "resetAll" ? undefined : undo.action;
        try {
            restoreShortcutSnapshot(snapshot);
        } catch (error: unknown) {
            console.error("[konclui] preferences: could not undo the reset of the shortcuts", error);
            outcome = "undoFailed";
            return;
        }
        undo = undefined;
        outcome = "undone";
        problem = undefined;
        // Undo goes: the focus moves to what stays, the row that was changed or the reset of all.
        flushSync();
        (row === undefined ? resetAllButton : changeButtons[row])?.focus();
    }

    /**
     * Reset and Undo take each other's place under the pointer and the focus. The second press of a double click,
     * or Enter held down, must not run the one that has just appeared.
     */
    function once(run: () => void): (event: MouseEvent) => void {
        return (event) => {
            if (event.detail <= 1) run();
        };
    }

    function ignoreHeldEnter(event: KeyboardEvent): void {
        if (event.repeat && event.key === "Enter") event.preventDefault();
    }

    let anyChanged = $derived(editableShortcutActions.some(isChanged));
    // Undoing a "Use it here" can land on the defaults, where there is nothing to reset: the answer stays, alone, for
    // as long as nothing else changes, because the status that says it is read only while it is on the screen.
    let undoneAlone = $derived(undo === undefined && outcome === "undone" && !anyChanged);
    let resetTitle = $derived.by(() => {
        if (undoneAlone) return t.undone();
        if (undo === undefined) return t.resetAll();
        if (undo.kind === "replace") return t.replaceDone({ action: actionLabels[undo.lost] });
        return undo.kind === "resetAll" ? t.resetAllDone() : t.resetDone({ action: actionLabels[undo.action] });
    });
    let resetNote = $derived.by(() => {
        if (undo !== undefined) return t.undoHint();
        if (outcome === "undone") return undoneAlone ? undefined : t.undone();
        return t.resetAllHint();
    });
    let resetProblem = $derived.by(() => {
        if (outcome === "undoFailed") return t.undoFailed();
        return outcome === "resetFailed" ? t.resetFailed() : undefined;
    });
</script>

{#snippet keyList(combos: string[][])}
    <span class="k-pref-keys">
        {#each combos as combo, index (index)}
            {#each combo as key, keyIndex (keyIndex)}<kbd>{key}</kbd>{/each}
        {/each}
    </span>
{/snippet}

<PrefSection title={t.fixed()}>
    {#each fixedRows as row (row.label)}
        <div class="k-pref-item">
            <span class="k-pref-text"><b>{row.label}</b></span>
            {@render keyList(row.keys)}
        </div>
    {/each}
</PrefSection>
<p class="k-pref-note">{t.yoursHint()}</p>
<PrefSection title={t.yours()}>
    {#each editableShortcutActions as action (action)}
        {@const binding = $shortcutsStore[action]}
        <div class="k-pref-item k-pref-stack">
            <span class="k-pref-text">
                <b>{actionLabels[action]}</b>
                {#if problem?.action === action}
                    <small class="k-pref-error" role="alert">{problem.text}</small>
                {/if}
            </span>
            {#if binding}
                {@render keyList([keysOf(binding)])}
            {:else}
                <span class="k-pref-muted">{t.none()}</span>
            {/if}
            <span class="k-pref-actions">
                {#if problem?.action === action && problem.owner !== undefined}
                    <button type="button" class="k-pref-button" onclick={replace}>{t.replace()}</button>
                {/if}
                <button
                    bind:this={changeButtons[action]}
                    type="button"
                    class="k-pref-button"
                    class:capturing={capturing === action}
                    aria-label={capturing === action ? t.pressKeys() : t.changeAction({ action: actionLabels[action] })}
                    onclick={() => startCapture(action)}
                    onkeydown={(event) => capture(event, action)}
                    onblur={() => {
                        if (capturing === action) capturing = undefined;
                    }}
                >
                    {capturing === action ? t.pressKeys() : t.change()}
                </button>
                {#if isChanged(action)}
                    <button
                        type="button"
                        class="k-pref-button quiet"
                        aria-label={t.resetAction({ action: actionLabels[action] })}
                        onclick={() => reset(action)}
                    >
                        {t.reset()}
                    </button>
                {/if}
            </span>
        </div>
    {/each}
    <!-- The reset of all, and the step back from any reset. An item with buttons, not a row with a chevron: it acts
         here and opens nothing. The text is a status: what a reset did, and that it can be undone, is read out. -->
    {#if anyChanged || undo !== undefined || undoneAlone}
        <div class="k-pref-item k-pref-stack">
            <span class="k-pref-text">
                <span role="status" aria-atomic="true">
                    <b>{resetTitle}</b>
                    {#if resetNote}<small>{resetNote}</small>{/if}
                </span>
                {#if resetProblem}
                    <small class="k-pref-error" role="alert">{resetProblem}</small>
                {/if}
            </span>
            <span class="k-pref-actions">
                {#if undo !== undefined}
                    <button
                        bind:this={undoButton}
                        type="button"
                        class="k-pref-button"
                        onclick={once(undoReset)}
                        onkeydown={ignoreHeldEnter}
                    >
                        {t.undo()}
                    </button>
                {/if}
                {#if anyChanged}
                    <button
                        bind:this={resetAllButton}
                        type="button"
                        class="k-pref-button danger"
                        aria-label={t.resetAll()}
                        onclick={once(resetAll)}
                        onkeydown={ignoreHeldEnter}
                    >
                        {t.reset()}
                    </button>
                {/if}
            </span>
        </div>
    {/if}
</PrefSection>
