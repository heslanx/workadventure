<script lang="ts">
    import type { Component } from "svelte";
    import { LL } from "../../../../i18n/i18n-svelte";
    import { isMac } from "../../../WebRtc/DeviceUtils";
    import { surface } from "../../../Utils/surfaceTransition";
    import Kbd from "../../Controls/components/Kbd.svelte";
    import { walkToDesk } from "../../Focus/stores/deskCommands";
    import { toggleOfficeMenu } from "../../OfficeMenu/stores/officeMenuStore";
    import { PANES, type PaneId } from "../../Preferences/domain/panes";
    import { openPreferences } from "../../Preferences/stores/preferencesStore";
    import { peoplePanelStore } from "../../Presence/stores/peopleListStore";
    import { requestSearchFocus } from "../../Presence/stores/peopleSearchStore";
    import { goToPerson } from "../../Presence/stores/presenceCommands";
    import {
        filterCommandItems,
        groupCommandItems,
        nextActiveIndex,
        type CommandGroupId,
        type CommandItem,
    } from "../domain/commandPalette";
    import { closeCommandPalette, commandPaletteOpenStore } from "../stores/commandPaletteStore";
    import { showPeople, toggleChat, togglePeople } from "../stores/sidePanelStore";
    import { IconDesk, IconMessageCircle2, IconSearch, IconSettings, IconUsersGroup, IconWalk, IconX } from "@wa-icons";

    interface PaletteEntry extends CommandItem {
        readonly icon: Component;
        readonly run: () => void;
    }

    const id = $props.id();
    const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
    const modPrefix = isMac() ? "⌘" : "Ctrl+";

    let open = $derived($commandPaletteOpenStore);
    let query = $state("");
    let activeIndex = $state(0);
    let dialogEl: HTMLDivElement | undefined = $state();
    let inputEl: HTMLInputElement | undefined = $state();
    let listEl: HTMLDivElement | undefined = $state();

    let t = $derived($LL.konclui.commandPalette);
    let prefTitles = $derived<Record<PaneId, string>>({
        general: $LL.konclui.preferences.panes.general(),
        media: $LL.konclui.preferences.panes.media(),
        sounds: $LL.konclui.preferences.panes.sounds(),
        notifications: $LL.konclui.preferences.panes.notifications(),
        mini: $LL.konclui.preferences.panes.mini(),
        performance: $LL.konclui.preferences.panes.performance(),
        shortcuts: $LL.konclui.preferences.panes.shortcuts(),
        credits: $LL.konclui.preferences.general.credits(),
        profile: $LL.konclui.preferences.panes.profile(),
    });

    let peopleRows = $derived(Array.isArray($peoplePanelStore?.rows) ? $peoplePanelStore.rows : []);

    let allItems = $derived.by<PaletteEntry[]>(() => {
        const actions: PaletteEntry[] = [
            {
                id: "action:search-people",
                group: "actions",
                label: t.actionSearchPeople(),
                keywords: ["find", "people", "buscar", "search"],
                shortcut: `${modPrefix}K`,
                icon: IconSearch,
                run: () => {
                    closeCommandPalette({ returnFocus: false });
                    if (showPeople()) requestSearchFocus();
                },
            },
            {
                id: "action:people",
                group: "actions",
                label: t.actionOpenPeople(),
                keywords: ["roster", "users", "pessoas", "people"],
                icon: IconUsersGroup,
                run: () => {
                    closeCommandPalette({ returnFocus: false });
                    togglePeople();
                },
            },
            {
                id: "action:chat",
                group: "actions",
                label: t.actionOpenChat(),
                keywords: ["messages", "chat", "conversa"],
                icon: IconMessageCircle2,
                run: () => {
                    closeCommandPalette({ returnFocus: false });
                    toggleChat();
                },
            },
            {
                id: "action:menu",
                group: "actions",
                label: t.actionOpenOfficeMenu(),
                keywords: ["status", "profile", "menu", "office"],
                icon: IconSettings,
                run: () => {
                    closeCommandPalette({ returnFocus: false });
                    toggleOfficeMenu();
                },
            },
            {
                id: "action:desk",
                group: "actions",
                label: t.actionWalkToDesk(),
                keywords: ["desk", "mesa", "seat", "walk"],
                icon: IconDesk,
                run: () => {
                    closeCommandPalette({ returnFocus: false });
                    walkToDesk().catch((error: unknown) => {
                        console.error("[konclui] command palette: walkToDesk failed", error);
                    });
                },
            },
        ];

        const trimmed = query.trim();
        const visiblePeople = trimmed === "" ? peopleRows.slice(0, 5) : peopleRows;
        const people: PaletteEntry[] = visiblePeople.map((person) => ({
            id: `person:${person.key}`,
            group: "people",
            label: t.actionGoToPerson({ name: person.name }),
            subtitle: person.roomName,
            keywords: [person.name, person.roomName ?? ""],
            icon: IconWalk,
            run: () => {
                closeCommandPalette({ returnFocus: false });
                goToPerson({ uuid: person.uuid, playUri: person.playUri, name: person.name });
            },
        }));

        const prefs: PaletteEntry[] = PANES.map((pane) => ({
            id: `pref:${pane.id}`,
            group: "preferences",
            label: prefTitles[pane.id],
            subtitle: $LL.konclui.settings(),
            keywords: [pane.id, "settings", "preferences", "configuracoes"],
            icon: IconSettings,
            run: () => {
                closeCommandPalette({ returnFocus: false });
                openPreferences(pane.id);
            },
        }));

        return [...actions, ...people, ...prefs];
    });

    let filteredItems = $derived(filterCommandItems(allItems, query) as PaletteEntry[]);
    let groups = $derived(groupCommandItems(filteredItems) as Array<{ id: CommandGroupId; items: PaletteEntry[] }>);
    let orderedItems = $derived(groups.flatMap((group) => group.items));
    let activeItem = $derived(orderedItems[activeIndex]);

    let groupTitles = $derived<Record<CommandGroupId, string>>({
        actions: t.groupActions(),
        people: t.groupPeople(),
        preferences: t.groupPreferences(),
    });

    function indexMapFor(items: readonly PaletteEntry[]): Record<string, number> {
        return Object.fromEntries(items.map((item, idx) => [item.id, idx]));
    }

    let indexById = $derived(indexMapFor(orderedItems));

    $effect(() => {
        if (!open) return;
        query = "";
        activeIndex = 0;
    });

    $effect(() => {
        if (open && inputEl !== undefined) {
            inputEl.focus();
        }
    });

    $effect(() => {
        if (orderedItems.length === 0) {
            activeIndex = -1;
        } else if (activeIndex < 0 || activeIndex >= orderedItems.length) {
            activeIndex = 0;
        }
    });

    function scrollActiveIntoView(index: number): void {
        const item = orderedItems[index];
        if (!item || !listEl) return;
        const option = listEl.querySelector<HTMLElement>(`[data-palette-idx="${index}"]`);
        option?.scrollIntoView?.({ block: "nearest" });
    }

    function selectItem(item: PaletteEntry | undefined): void {
        item?.run();
    }

    function keepFocusInside(event: KeyboardEvent): void {
        const focusable = [...(dialogEl?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter(
            (el) => el.tabIndex >= 0,
        );
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) return;
        const active = document.activeElement;
        if (event.shiftKey && (active === first || active === dialogEl)) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && (active === last || !dialogEl?.contains(active))) {
            event.preventDefault();
            first.focus();
        }
    }

    function handleDialogKeydown(event: KeyboardEvent): void {
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            closeCommandPalette({ returnFocus: true });
            return;
        }
        if (event.key === "Tab") {
            keepFocusInside(event);
            return;
        }
        const next = nextActiveIndex(activeIndex, event.key, orderedItems.length);
        if (next !== undefined) {
            event.preventDefault();
            activeIndex = next;
            scrollActiveIntoView(next);
            return;
        }
        if (event.key === "Enter" && activeItem !== undefined && document.activeElement === inputEl) {
            event.preventDefault();
            selectItem(activeItem);
        }
    }

    function handleBackdropPointerdown(event: PointerEvent): void {
        if (event.target === event.currentTarget) {
            closeCommandPalette({ returnFocus: true });
        }
    }
</script>

{#if open}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div
        class="k-palette-backdrop"
        onpointerdown={handleBackdropPointerdown}
        onkeydown={handleDialogKeydown}
        role="presentation"
    >
        <div
            bind:this={dialogEl}
            class="k-palette block-user-action"
            role="dialog"
            aria-modal="true"
            aria-label={t.dialogLabel()}
            tabindex="-1"
            data-testid="command-palette-dialog"
            style="--k-enter-y: 10px;"
            transition:surface
        >
            <div class="k-palette-search">
                <IconSearch class="k-palette-search-icon" font-size="18" aria-hidden="true" />
                <input
                    bind:this={inputEl}
                    bind:value={query}
                    type="search"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded="true"
                    aria-controls="{id}-list"
                    aria-activedescendant={activeItem !== undefined ? `${id}-option-${activeIndex}` : undefined}
                    aria-label={t.placeholder()}
                    placeholder={t.placeholder()}
                    autocomplete="off"
                    spellcheck="false"
                    class="k-palette-input"
                    data-testid="command-palette-input"
                    oninput={() => {
                        activeIndex = 0;
                    }}
                />
                <button
                    type="button"
                    class="k-palette-close k-focus-ring"
                    aria-label={t.hintClose()}
                    onclick={() => closeCommandPalette({ returnFocus: true })}
                >
                    <IconX font-size="16" aria-hidden="true" />
                </button>
            </div>

            <div
                bind:this={listEl}
                id="{id}-list"
                role="listbox"
                aria-label={t.dialogLabel()}
                class="k-palette-list k-scroll-y"
            >
                {#if orderedItems.length === 0}
                    <div class="k-palette-empty" role="status" data-testid="command-palette-empty">
                        {t.empty()}
                    </div>
                {:else}
                    {#each groups as group (group.id)}
                        <div class="k-palette-group" role="group" aria-labelledby="{id}-group-{group.id}">
                            <div id="{id}-group-{group.id}" class="k-palette-group-title">
                                {groupTitles[group.id]}
                            </div>
                            {#each group.items as item (item.id)}
                                {@const idx = indexById[item.id] ?? -1}
                                {@const Icon = item.icon}
                                <button
                                    id="{id}-option-{idx}"
                                    type="button"
                                    role="option"
                                    tabindex="-1"
                                    aria-selected={idx === activeIndex}
                                    data-active={idx === activeIndex ? "true" : undefined}
                                    data-palette-idx={idx}
                                    data-command-id={item.id}
                                    class="k-palette-item"
                                    onpointerenter={() => {
                                        if (idx >= 0) activeIndex = idx;
                                    }}
                                    onclick={() => selectItem(item)}
                                >
                                    <span class="k-palette-item-icon" aria-hidden="true">
                                        <Icon font-size="18" />
                                    </span>
                                    <span class="k-palette-item-text">
                                        <span class="k-palette-item-label">{item.label}</span>
                                        {#if item.subtitle}
                                            <span class="k-palette-item-subtitle">{item.subtitle}</span>
                                        {/if}
                                    </span>
                                    {#if item.shortcut}
                                        <Kbd>{item.shortcut}</Kbd>
                                    {/if}
                                </button>
                            {/each}
                        </div>
                    {/each}
                {/if}
            </div>

            <div class="k-palette-footer" aria-hidden="true">
                <span class="k-palette-hint"><Kbd>↑↓</Kbd>{t.hintNavigate()}</span>
                <span class="k-palette-hint"><Kbd>↵</Kbd>{t.hintSelect()}</span>
                <span class="k-palette-hint"><Kbd>Esc</Kbd>{t.hintClose()}</span>
            </div>
        </div>
    </div>
{/if}

<style>
    .k-palette-backdrop {
        position: fixed;
        inset: 0;
        z-index: 95;
        display: flex;
        align-items: flex-start;
        justify-content: center;
        padding: min(12vh, 96px) 16px 16px;
        background: var(--k-scrim);
        backdrop-filter: blur(4px);
    }

    .k-palette {
        display: flex;
        flex-direction: column;
        width: min(560px, 100%);
        max-height: min(520px, calc(100dvh - 48px));
        overflow: hidden;
        border: 1px solid var(--k-border-strong);
        border-radius: var(--k-radius-surface);
        background: var(--k-card);
        color: var(--k-fg);
        box-shadow: 0 24px 64px rgb(0 0 0 / 0.55);
    }

    .k-palette-search {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 12px;
        border-bottom: 1px solid var(--k-border);
        background: var(--k-elevated);
    }

    .k-palette-search:focus-within {
        border-bottom-color: var(--k-accent);
        box-shadow: inset 0 -1px 0 var(--k-accent);
    }

    .k-palette-search :global(.k-palette-search-icon) {
        flex: none;
        color: var(--k-fg-2);
    }

    .k-palette-input,
    .k-palette-input:focus-visible {
        flex: 1;
        min-width: 0;
        min-height: 36px;
        margin: 0;
        padding: 4px 0;
        border: 0;
        background: transparent;
        color: var(--k-fg);
        font-family: inherit;
        font-size: 16px;
        line-height: 1.4;
        outline: none;
    }

    .k-palette-input::placeholder {
        color: var(--k-fg-muted);
    }

    .k-palette-input::-webkit-search-cancel-button {
        display: none;
    }

    .k-palette-close {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: none;
        min-width: 36px;
        min-height: 36px;
        padding: 0;
        border: 1px solid transparent;
        border-radius: var(--k-radius-row);
        background: transparent;
        color: var(--k-fg-2);
        cursor: pointer;
    }

    @media (hover: hover) {
        .k-palette-close:hover {
            background: var(--k-hover);
            color: var(--k-fg);
        }
    }

    .k-palette-list {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
        padding: 6px;
    }

    .k-palette-empty {
        padding: 28px 16px;
        text-align: center;
        font-size: 14px;
        color: var(--k-fg-2);
    }

    .k-palette-group + .k-palette-group {
        margin-top: 6px;
        padding-top: 6px;
        border-top: 1px solid var(--k-border);
    }

    .k-palette-group-title {
        padding: 4px 10px;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--k-fg-muted);
    }

    .k-palette-item {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        min-height: 44px;
        padding: 8px 10px;
        border: 0;
        border-radius: var(--k-radius-row);
        background: transparent;
        color: var(--k-fg);
        text-align: start;
        font-family: inherit;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
    }

    .k-palette-item[data-active="true"] {
        background: var(--k-hover);
        box-shadow: inset 2px 0 0 var(--k-accent);
    }

    .k-palette-item-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: none;
        width: 28px;
        height: 28px;
        border-radius: var(--k-radius-inner);
        background: var(--k-elevated);
        color: var(--k-fg-2);
    }

    .k-palette-item[data-active="true"] .k-palette-item-icon {
        color: var(--k-accent);
    }

    .k-palette-item-text {
        display: flex;
        align-items: baseline;
        gap: 8px;
        flex: 1;
        min-width: 0;
    }

    .k-palette-item-label {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .k-palette-item-subtitle {
        flex: none;
        font-size: 12px;
        color: var(--k-fg-muted);
    }

    .k-palette-footer {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 14px;
        padding: 8px 14px;
        border-top: 1px solid var(--k-border);
        background: var(--k-elevated);
        font-size: 12px;
        color: var(--k-fg-2);
    }

    .k-palette-hint {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }

    @media (pointer: coarse) {
        .k-palette-close {
            min-width: 44px;
            min-height: 44px;
        }
    }

    @media (max-width: 767px) {
        .k-palette-backdrop {
            padding: 12px;
        }
        .k-palette-close {
            min-width: 44px;
            min-height: 44px;
        }
        .k-palette-footer {
            display: none;
        }
    }
</style>
