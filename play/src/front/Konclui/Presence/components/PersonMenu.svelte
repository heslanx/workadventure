<script lang="ts">
    import { onDestroy, onMount } from "svelte";
    import { LL } from "../../../../i18n/i18n-svelte";
    import { firstActionIndex, type PersonAction } from "../domain/personActions";
    import { copyPersonName } from "../stores/personActions";
    import { IconCheck, IconCopy, IconMessage, IconWalk } from "@wa-icons";

    // What a person's row opens: the actions that can be taken on the person, most likely first, in the order
    // `domain/personActions.ts` fixes. It is a menu under the row (not a layer over the list, which the list's scrolling
    // would clip). The focus lands on the first action that can act; the arrows, Home and End move along the actions;
    // Escape closes the menu and gives the focus back to the row. An action that cannot act now stays in its place,
    // focusable, with the reason and the way out under it. Copying the name is done here, as it says how it went in place.
    let {
        id,
        labelledby,
        name,
        roomName,
        actions,
        opening = false,
        onGo,
        onMessage,
        onEscape,
    }: {
        /** What this menu's elements are named after, unique among the rows. */
        id: string;
        /** The row that opened it: the row's own name is the menu's. */
        labelledby: string;
        name: string;
        /** The room the person is in, when it is another room and the room has a name. */
        roomName: string | undefined;
        actions: readonly PersonAction[];
        /** The conversation with the person is being opened. */
        opening?: boolean;
        onGo: () => void;
        onMessage: () => void;
        onEscape: () => void;
    } = $props();

    let menu: HTMLElement | undefined = $state();
    let active = $state(0);
    let copied: "copied" | "failed" | undefined = $state();
    let copiedTimer: ReturnType<typeof setTimeout> | undefined;

    let labels = $derived({
        go: $LL.konclui.peopleList.goTo(),
        message: opening ? $LL.chat.userList.openingDirectChat() : $LL.konclui.peopleList.message(),
        copyName: $LL.konclui.peopleList.copyName(),
    });
    let feedback = $derived(
        copied === "copied"
            ? $LL.konclui.peopleList.nameCopied()
            : copied === "failed"
              ? $LL.konclui.peopleList.nameCopyFailed({ name })
              : "",
    );

    function reasonOf(action: PersonAction): string | undefined {
        switch (action.reason) {
            case "elsewhere":
                return roomName === undefined || roomName === ""
                    ? $LL.konclui.peopleList.goElsewhereNoRoom({ name })
                    : $LL.konclui.peopleList.goElsewhere({ name, room: roomName });
            case "noAccount":
                return $LL.konclui.peopleList.messageNoAccount({ name });
            case undefined:
                return undefined;
            default: {
                const unreachable: never = action.reason;
                throw new Error(`Unhandled reason: ${String(unreachable)}`);
            }
        }
    }

    const items = (): HTMLElement[] => [...(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];

    onMount(() => {
        active = firstActionIndex(actions);
        items()[active]?.focus();
    });
    onDestroy(() => clearTimeout(copiedTimer));

    // The note stays 5 s, as the office menu's "link copied" does.
    function say(next: "copied" | "failed"): void {
        clearTimeout(copiedTimer);
        copied = next;
        copiedTimer = setTimeout(() => {
            copied = undefined;
        }, 5000);
    }

    async function copy(): Promise<void> {
        try {
            await copyPersonName(name);
            say("copied");
        } catch (error: unknown) {
            console.error("[konclui] presence: could not copy the name of the person", error);
            say("failed");
        }
    }

    function choose(action: PersonAction): void {
        // An action that cannot act says why under it, and does nothing when pressed.
        if (action.reason !== undefined) return;
        switch (action.id) {
            case "go":
                onGo();
                return;
            case "message":
                if (!opening) onMessage();
                return;
            case "copyName":
                copy().catch((error: unknown) => console.error(error));
                return;
            default: {
                const unreachable: never = action.id;
                throw new Error(`Unhandled action: ${String(unreachable)}`);
            }
        }
    }

    function onKeydown(event: KeyboardEvent): void {
        if (event.key === "Escape") {
            // Escape closes the menu only: the key does not go on to the shell, which would close the whole panel.
            event.preventDefault();
            event.stopPropagation();
            onEscape();
            return;
        }
        const all = items();
        const current = all.indexOf(document.activeElement as HTMLElement);
        let next: number;
        switch (event.key) {
            case "ArrowDown":
                next = Math.min(current + 1, all.length - 1);
                break;
            case "ArrowUp":
                next = Math.max(current - 1, 0);
                break;
            case "Home":
                next = 0;
                break;
            case "End":
                next = all.length - 1;
                break;
            default:
                return;
        }
        // The arrows move along the actions: they do not reach the list, whose arrows move along the rows.
        event.preventDefault();
        event.stopPropagation();
        all[next]?.focus();
    }
</script>

<div class="wrap" data-person-menu>
    <ul bind:this={menu} class="menu" role="menu" aria-labelledby={labelledby} onkeydown={onKeydown}>
        {#each actions as action, index (action.id)}
            {@const reason = reasonOf(action)}
            <li role="none">
                <button
                    type="button"
                    role="menuitem"
                    class="k-menu-row k-press"
                    data-person-action={action.id}
                    tabindex={index === active ? 0 : -1}
                    aria-disabled={reason !== undefined || (action.id === "message" && opening) ? "true" : undefined}
                    aria-busy={action.id === "message" && opening ? "true" : undefined}
                    aria-describedby={reason === undefined ? undefined : `${id}-${action.id}-reason`}
                    onfocus={() => (active = index)}
                    onclick={() => choose(action)}
                >
                    <span class="k-menu-lead" aria-hidden="true">
                        {#if action.id === "go"}
                            <IconWalk />
                        {:else if action.id === "message"}
                            <IconMessage />
                        {:else if copied === "copied"}
                            <IconCheck class="k-icon-pop" />
                        {:else}
                            <IconCopy />
                        {/if}
                    </span>
                    <span class="label">{labels[action.id]}</span>
                </button>
                {#if reason !== undefined}
                    <p class="reason" id="{id}-{action.id}-reason" data-person-reason>{reason}</p>
                {/if}
            </li>
        {/each}
    </ul>
    <!-- Always in the page, so that what it says once it has a text is announced. -->
    <p class="feedback" class:has-text={feedback !== ""} role="status" aria-live="polite" data-person-feedback>
        {feedback}
    </p>
</div>

<style>
    .wrap {
        margin: 2px 4px 6px;
        padding: 4px;
        border: 1px solid var(--k-border-subtle);
        border-radius: var(--k-radius-menu);
        background: var(--k-elevated);
    }
    .menu {
        display: flex;
        flex-direction: column;
        gap: 2px;
        margin: 0;
        padding: 0;
        list-style: none;
    }
    .label {
        flex: 1;
        min-width: 0;
        overflow-wrap: anywhere;
    }
    /* Under the action it explains, in line with its label (12 px of padding, the 18 px lead, the 12 px gap). */
    .reason {
        margin: 0;
        padding: 0 12px 6px 42px;
        color: var(--k-fg-2);
        font-size: 12px;
        line-height: 1.5;
        overflow-wrap: anywhere;
    }
    .feedback {
        margin: 0;
        color: var(--k-fg-2);
        font-size: 12px;
        line-height: 1.5;
        overflow-wrap: anywhere;
    }
    .feedback.has-text {
        padding: 4px 12px 6px;
    }
</style>
