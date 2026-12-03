<script lang="ts">
    import { onMount } from "svelte";
    import { LL } from "../../../../i18n/i18n-svelte";
    import { isMac } from "../../../WebRtc/DeviceUtils";
    import { chatInputFocusStore } from "../../../Stores/ChatStore";
    import { combinationKeys } from "../../Preferences/domain/shortcutKeys";
    import { onlineHeading } from "../domain/onlineHeading";
    import type { PersonRow as PersonRowData } from "../domain/peopleList";
    import { escapeInSearch, matchesName } from "../domain/peopleSearch";
    import { isRowKey, rowAfterKey } from "../domain/rowNavigation";
    import { EVERYONE_ROWS } from "../domain/rosterWatch";
    import { placeName } from "../domain/place";
    import { copyOfficeLink } from "../stores/officeLink";
    import { peoplePanelStore } from "../stores/peopleListStore";
    import { goToPerson, walkNoticeStore } from "../stores/presenceCommands";
    import {
        clearSearchFocusRequest,
        peopleQueryStore,
        searchFocusRequestStore,
        setPeopleQuery,
    } from "../stores/peopleSearchStore";
    import { chooseEveryone, retryRoster, rosterListOpenStore } from "../stores/worldRoster";
    import EmptyState from "../../../Components/UI/EmptyState.svelte";
    import Skeleton from "../../../Components/UI/Skeleton.svelte";
    import PersonRow from "./PersonRow.svelte";
    import WalkNotice from "./WalkNotice.svelte";
    import {
        IconCheck,
        IconChevronDown,
        IconChevronLeft,
        IconLink,
        IconMapPin,
        IconSearch,
        IconUsersGroup,
    } from "@wa-icons";

    // The people of the office: who is online, near you or everyone, with a search and a way to walk to each one. The
    // shell draws it in its side panel while the people view is open. It lives only as long as it is on screen, and that
    // is what asks the world roster to be watched: closed, nothing is subscribed.
    // `onWalk` is told once a walk a row asked for has started: on a phone the shell closes the sheet then, so the walk can
    // be seen. A walk that does not start leaves the sheet open, with the reason in it.
    let { onCollapse, onWalk }: { onCollapse: () => void; onWalk?: () => void } = $props();

    let panel = $derived($peoplePanelStore);
    let query = $derived($peopleQueryStore);
    let input: HTMLInputElement | undefined = $state();
    let list: HTMLElement | undefined = $state();
    let sectionOpen = $state(true);
    // The row whose menu is open: one at a time, and none until a row, or Enter in the search, opens one.
    let openKey: string | undefined = $state();
    // What copying the office link came to, for the empty office to say.
    let linkNote: "copied" | "failed" | undefined = $state();
    let linkNoteTimer: ReturnType<typeof setTimeout> | undefined;

    const shortcut = combinationKeys({ label: "K", mod: true, alt: false, shift: false }, { mac: isMac(), shift: "" });
    const shortcutLabel = shortcut.join(shortcut[0] === "⌘" ? "" : " ");

    onMount(() => {
        rosterListOpenStore.set(true);
        return () => {
            clearTimeout(linkNoteTimer);
            rosterListOpenStore.set(false);
            // What was typed belongs to this opening of the panel, and typing stops the game's keys until blur. What was
            // said of a walk does not: the sheet closes on a phone as the walk starts, and the shell's live region goes
            // on announcing it. The notice of a walk fades on its own.
            setPeopleQuery("");
            clearSearchFocusRequest();
            chatInputFocusStore.set(false);
        };
    });

    // The search button of the rail and the shortcut ask for the field; a panel that was just opened for them takes the
    // request as soon as its field exists.
    $effect(() => {
        if (!$searchFocusRequestStore || input === undefined) return;
        input.focus({ preventScroll: true });
        input.select();
        clearSearchFocusRequest();
    });

    let youShown = $derived(panel.me !== undefined && matchesName(panel.me.name, query));
    let youPlace = $derived(
        panel.me?.place === undefined
            ? undefined
            : placeName(panel.me.place, {
                  entrance: $LL.konclui.place.entrance(),
                  hall: $LL.konclui.place.hall(),
                  outside: $LL.konclui.place.outside(),
              }),
    );
    let youRow = $derived(
        panel.me === undefined
            ? undefined
            : {
                  key: "you",
                  uuid: "",
                  playUri: "",
                  name: panel.me.name,
                  place: panel.me.place,
                  status: panel.me.status,
                  elsewhere: false,
                  roomName: undefined,
              },
    );
    // The first of the people the window cut: the count the panel is cut from is the world's, or the matches of a search.
    let cutTotal = $derived(
        panel.cutOf === undefined ? undefined : panel.searching ? panel.cutOf : Math.max(panel.count, panel.cutOf),
    );
    let emptyText = $derived(
        panel.empty === "noMatch"
            ? $LL.konclui.peopleList.nobodyMatches()
            : panel.empty === "nobodyNearbyMatches"
              ? $LL.konclui.peopleList.nobodyNearbyMatches()
              : panel.empty === "nobodyNearby"
                ? $LL.konclui.peopleList.nobodyNearby()
                : panel.empty === "alone"
                  ? $LL.konclui.peopleList.nobodyElse()
                  : undefined,
    );

    let heading = $derived(onlineHeading({ count: panel.count, phase: panel.phase }));
    // A search that found nobody offers to clear itself: the words say so, and the way back to the list is one press.
    let searchMissed = $derived(panel.empty === "noMatch" || panel.empty === "nobodyNearbyMatches");

    // A menu whose row left the list (the person went away, the search changed) is not opened again if the row comes back.
    $effect(() => {
        if (openKey !== undefined && !panel.rows.some((row) => row.key === openKey)) openKey = undefined;
    });

    function toggleRow(row: PersonRowData) {
        openKey = openKey === row.key ? undefined : row.key;
    }
    function closeRow() {
        openKey = undefined;
    }

    function clearSearch() {
        setPeopleQuery("");
        input?.focus({ preventScroll: true });
    }

    // The office is empty and the panel offers the one thing that fills it: the link, copied as the office menu copies it.
    function sayLinkNote(next: "copied" | "failed") {
        clearTimeout(linkNoteTimer);
        linkNote = next;
        // The note stays 5 s, as the office menu's does.
        linkNoteTimer = setTimeout(() => {
            linkNote = undefined;
        }, 5000);
    }
    async function shareLink() {
        try {
            await copyOfficeLink();
            sayLinkNote("copied");
        } catch (error: unknown) {
            console.error("[konclui] presence: could not copy the office link", error);
            sayLinkNote("failed");
        }
    }

    // Asking for everyone removes the entry that was pressed, and the focus it held would fall to the page: the keys of the
    // panel (the arrows, Escape to close it) would stop reaching it. The list is what changes next, to its loading
    // notice, so the focus waits there.
    function onChooseEveryone() {
        chooseEveryone();
        list?.focus({ preventScroll: true });
    }

    // The list did not come and the user asks for it again. The button leaves with the notice it stood under, so the
    // focus waits on the list, which says "loading" next and the failure again if it fails again.
    function onRetry() {
        retryRoster();
        list?.focus({ preventScroll: true });
    }

    // A row of this panel asked for a walk, and the scene has not said yet what became of it.
    let walkAsked = false;
    function go(person: Parameters<typeof goToPerson>[0]) {
        walkAsked = true;
        goToPerson(person);
    }
    $effect(() => {
        const kind = $walkNoticeStore?.kind;
        if (!walkAsked || kind === "asking") return;
        walkAsked = false;
        if (kind === "going") onWalk?.();
    });

    function onSearchKeydown(event: KeyboardEvent) {
        if (event.key === "ArrowDown") {
            // From the field into the list, as the arrows move within it.
            const first = list?.querySelector<HTMLElement>("[data-person-row]");
            if (first === undefined || first === null) return;
            event.preventDefault();
            first.focus();
            return;
        }
        if (event.key === "Enter") {
            // Ctrl+K, a name, Enter: the first person's menu opens with the focus on what it offers first, which is the
            // way to a person, and Enter again takes it.
            const first = panel.rows[0];
            if (query.trim() === "" || first === undefined) return;
            event.preventDefault();
            if (openKey === first.key) {
                list?.querySelector<HTMLElement>(
                    '[data-person-menu] [role="menuitem"]:not([aria-disabled="true"])',
                )?.focus();
            } else {
                openKey = first.key;
            }
            return;
        }
        if (event.key !== "Escape") return;
        // Escape clears what was typed first. With nothing to clear it goes on to the shell, which closes the panel.
        if (escapeInSearch(query) !== "clear") return;
        setPeopleQuery("");
        event.preventDefault();
        event.stopPropagation();
    }

    // The arrows, Home and End move along the rows: two hundred people cannot be crossed with Tab alone.
    function onListKeydown(event: KeyboardEvent) {
        if (!isRowKey(event.key) || list === undefined) return;
        const rows = [...list.querySelectorAll<HTMLElement>("[data-person-row]")];
        const target = rows[rowAfterKey(event.key, rows.indexOf(document.activeElement as HTMLElement), rows.length)];
        if (target === undefined) return;
        event.preventDefault();
        target.focus();
    }
</script>

<section class="people-panel" aria-labelledby="konclui-people-title">
    <header>
        <strong id="konclui-people-title">{$LL.konclui.people()}</strong>
        <button type="button" class="hit-area-lg" aria-label={$LL.konclui.collapsePanel()} onclick={onCollapse}>
            <IconChevronLeft font-size="18" />
        </button>
    </header>

    {#if youPlace !== undefined}
        <p class="here"><IconMapPin font-size="16" aria-hidden="true" /><span>{youPlace}</span></p>
    {/if}

    <label class="search">
        <IconSearch font-size="16" aria-hidden="true" />
        <input
            bind:this={input}
            type="search"
            value={query}
            placeholder={$LL.konclui.peopleList.searchPlaceholder()}
            aria-label={$LL.konclui.peopleList.searchLabel()}
            autocomplete="off"
            spellcheck="false"
            oninput={(event) => setPeopleQuery(event.currentTarget.value)}
            onkeydown={onSearchKeydown}
            onfocus={() => chatInputFocusStore.set(true)}
            onblur={() => chatInputFocusStore.set(false)}
        />
        <kbd aria-hidden="true">{shortcutLabel}</kbd>
    </label>

    <button
        type="button"
        class="section"
        aria-expanded={sectionOpen}
        aria-controls="konclui-people-list"
        onclick={() => (sectionOpen = !sectionOpen)}
    >
        <span data-online-heading={heading.kind}>
            {heading.kind === "count"
                ? $LL.konclui.peopleList.online({ count: heading.count })
                : heading.kind === "loading"
                  ? $LL.konclui.peopleList.onlineUnknown()
                  : $LL.konclui.peopleList.onlineUnavailable()}
        </span>
        <IconChevronDown class="k-turn" font-size="16" aria-hidden="true" />
    </button>

    <!-- The rows stay on the page while the section is shut: the disclosure shuts its row and, once it has shut, hides
         the list from the keys and from assistive technology, so nothing in it is reached while it is closed. -->
    <div class="reveal k-disclosure" class:is-open={sectionOpen}>
        <div class="k-disclosure-body reveal-body">
            <!-- The arrow keys move among the rows, which are the buttons: the list is a container for them, not a control. -->
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div
                id="konclui-people-list"
                class="list k-scroll-y"
                tabindex="-1"
                bind:this={list}
                onkeydown={onListKeydown}
            >
                {#if panel.mode === "nearby" && panel.phase === "ready"}
                    <p class="title">{$LL.konclui.peopleList.nearYou()}</p>
                {/if}

                {#if youRow !== undefined && youShown}
                    <div class="rows"><PersonRow row={youRow} you /></div>
                {/if}

                {#if panel.phase === "loading"}
                    <div class="loading-skeleton" data-testid="people-loading">
                        <p class="notice" role="status">{$LL.konclui.peopleList.loading()}</p>
                        <div class="skeleton-rows" aria-hidden="true">
                            {#each [0, 1, 2, 3] as rowIndex (rowIndex)}
                                <div class="skeleton-row">
                                    <Skeleton variant="circle" width="36px" height="36px" />
                                    <div class="skeleton-lines">
                                        <Skeleton
                                            variant="text"
                                            width={rowIndex % 2 === 0 ? "68%" : "52%"}
                                            height="14px"
                                        />
                                        <Skeleton
                                            variant="text"
                                            width={rowIndex % 2 === 0 ? "44%" : "36%"}
                                            height="12px"
                                        />
                                    </div>
                                </div>
                            {/each}
                        </div>
                    </div>
                {:else if panel.phase === "unavailable"}
                    <EmptyState size="sm" role="status" dataTestId="people-unavailable-state">
                        {#snippet icon()}
                            <IconUsersGroup font-size="22" />
                        {/snippet}
                        <p class="notice">{$LL.konclui.peopleList.unavailable()}</p>
                        {#snippet action()}
                            <button type="button" class="retry k-press" data-testid="people-retry" onclick={onRetry}>
                                {$LL.konclui.peopleList.retry()}
                            </button>
                        {/snippet}
                    </EmptyState>
                {:else}
                    <div class="rows">
                        {#each panel.rows as row (row.key)}
                            <PersonRow
                                {row}
                                liveStatus={panel.users.get(row.key)?.reactiveUser.availabilityStatus}
                                open={openKey === row.key}
                                onToggle={toggleRow}
                                onClose={closeRow}
                                onGo={go}
                            />
                        {/each}
                    </div>
                    {#if emptyText !== undefined}
                        <EmptyState size="sm" role="status" dataTestId="people-empty-state">
                            {#snippet icon()}
                                {#if searchMissed}
                                    <IconSearch font-size="20" />
                                {:else}
                                    <IconUsersGroup font-size="20" />
                                {/if}
                            {/snippet}
                            <p class="empty" role="status">{emptyText}</p>
                            {#if panel.empty === "alone"}
                                <p class="hint">{$LL.konclui.peopleList.inviteHint()}</p>
                            {/if}
                            {#snippet action()}
                                {#if searchMissed}
                                    <button
                                        type="button"
                                        class="action k-press"
                                        data-testid="people-clear-search"
                                        onclick={clearSearch}
                                    >
                                        {$LL.konclui.peopleList.clearSearch()}
                                    </button>
                                {/if}
                                {#if panel.empty === "alone"}
                                    <button
                                        type="button"
                                        class="action k-press"
                                        data-testid="people-share-link"
                                        onclick={shareLink}
                                    >
                                        {#if linkNote === "copied"}
                                            <IconCheck class="k-icon-pop" font-size="16" aria-hidden="true" />
                                        {:else}
                                            <IconLink font-size="16" aria-hidden="true" />
                                        {/if}
                                        {$LL.konclui.menu.shareLink()}
                                    </button>
                                    <p
                                        class="hint link-note"
                                        class:has-text={linkNote !== undefined}
                                        role="status"
                                        data-link-note
                                    >
                                        {linkNote === "copied"
                                            ? $LL.konclui.menu.linkCopied()
                                            : linkNote === "failed"
                                              ? $LL.konclui.menu.linkCopyFailed()
                                              : ""}
                                    </p>
                                {/if}
                            {/snippet}
                        </EmptyState>
                    {/if}
                    {#if cutTotal !== undefined}
                        <p class="cut" role="status">
                            {$LL.konclui.peopleList.showingFirst({ shown: panel.rows.length, total: cutTotal })}
                        </p>
                    {/if}
                    {#if panel.canChooseEveryone}
                        <button type="button" class="everyone" onclick={onChooseEveryone}>
                            <b>{$LL.konclui.peopleList.showEveryone()}</b>
                            <small>{$LL.konclui.peopleList.showEveryoneHint({ limit: EVERYONE_ROWS })}</small>
                        </button>
                    {/if}
                {/if}
            </div>
        </div>
    </div>

    <WalkNotice />
</section>

<style>
    .people-panel {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
        color: var(--k-fg);
    }
    header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 20px 18px 12px;
    }
    header strong {
        font-size: 20px;
        font-weight: 700;
    }
    header button {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 30px;
        height: 30px;
        margin: 0;
        padding: 0;
        border: 0;
        border-radius: var(--k-radius-inner);
        background: transparent;
        color: inherit;
        cursor: pointer;
    }
    header button:hover {
        background: var(--k-hover);
    }
    header button:focus-visible,
    .section:focus-visible,
    .retry:focus-visible,
    .action:focus-visible,
    .everyone:focus-visible {
        outline: 2px solid var(--k-accent);
        outline-offset: 2px;
    }
    .here {
        display: flex;
        align-items: flex-start;
        gap: 6px;
        margin: 0 18px 10px;
        color: var(--k-fg-2);
        font-size: 13px;
    }
    /* The whole name of the place, on as many lines as it takes: a touch screen and a keyboard have no hover to read
       a cut name with. */
    .here span {
        min-width: 0;
        overflow-wrap: anywhere;
    }
    .search {
        display: flex;
        align-items: center;
        gap: 8px;
        box-sizing: border-box;
        height: 40px;
        margin: 0 14px 8px;
        padding: 0 10px;
        border: 1px solid var(--k-border-subtle);
        border-radius: var(--k-radius-menu);
        background: var(--k-elevated);
        color: var(--k-fg-2);
    }
    .search:focus-within {
        border-color: var(--k-accent);
    }
    .search input {
        flex: 1;
        min-width: 0;
        border: 0;
        background: transparent;
        color: var(--k-fg);
        font: inherit;
        font-size: 14px;
        outline: none;
        /* The label draws the one ring (its mint border, below). The global field style rings a focused input with a
           box-shadow of its own, a second and off-palette one. */
        box-shadow: none;
    }
    .search input::placeholder {
        color: var(--k-fg-muted);
    }
    /* A keyboard hint is for a keyboard: a touch screen has none, and a 16 px field is not zoomed by iOS. */
    kbd {
        flex: none;
        padding: 1px 6px;
        border: 1px solid var(--k-border);
        border-radius: 6px;
        color: var(--k-fg-2);
        font: inherit;
        font-size: 12px;
        font-weight: 600;
    }
    @media (hover: none), (max-width: 767px) {
        kbd {
            display: none;
        }
        .search input {
            font-size: 16px;
        }
    }
    .section {
        display: flex;
        align-items: center;
        justify-content: space-between;
        box-sizing: border-box;
        width: calc(100% - 28px);
        min-height: 36px;
        margin: 0 14px;
        padding: 0 8px;
        border: 0;
        border-radius: var(--k-radius-inner);
        background: transparent;
        color: var(--k-fg-2);
        font: inherit;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
    }
    /* The list is what takes the height the panel has left, so the disclosure around it takes that height, and the row it
       grows runs from nothing to all of it. The walk notice below keeps its place whether the section is open or shut. */
    .reveal {
        flex: 1;
        min-height: 0;
    }
    .reveal-body {
        display: flex;
        flex-direction: column;
    }
    .list {
        flex: 1;
        min-height: 0;
        padding: 0 8px 8px;
    }
    /* The list takes the focus only from the panel's own code, never from Tab, and the loading notice in it is what it says. */
    .list:focus-visible {
        outline: none;
    }
    .rows {
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .title {
        margin: 4px 8px 6px;
        color: var(--k-fg-muted);
        font-size: 12px;
        font-weight: 600;
    }
    .empty,
    .cut,
    .notice {
        margin: 10px 12px;
        color: var(--k-fg-2);
        font-size: 13px;
        line-height: 1.5;
    }
    .loading-skeleton {
        display: flex;
        flex-direction: column;
    }
    .skeleton-rows {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 4px 12px 8px;
    }
    .skeleton-row {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 44px;
    }
    .skeleton-lines {
        display: flex;
        flex: 1;
        min-width: 0;
        flex-direction: column;
        gap: 6px;
    }
    .cut {
        font-size: 12px;
    }
    .hint {
        margin: 0 12px 10px;
        color: var(--k-fg-2);
        font-size: 13px;
        line-height: 1.5;
    }
    .link-note {
        flex-basis: 100%;
    }
    /* The note under the link button: no room while it has nothing to say, and always in the page so it is announced. */
    .hint[data-link-note] {
        margin: 0;
    }
    .hint[data-link-note].has-text {
        margin: 0 12px 10px;
    }
    .retry,
    .action {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        box-sizing: border-box;
        min-height: 36px;
        margin: 0 12px 10px;
        padding: 0 14px;
        border: 1px solid var(--k-border);
        border-radius: var(--k-radius-inner);
        background: transparent;
        color: var(--k-fg);
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
    }
    :global(.k-empty-actions) .retry,
    :global(.k-empty-actions) .action {
        margin: 0;
    }
    .everyone {
        display: block;
        box-sizing: border-box;
        width: 100%;
        margin: 8px 0 0;
        padding: 10px 12px;
        border: 1px dashed var(--k-border);
        border-radius: var(--k-radius-inner);
        background: transparent;
        color: var(--k-fg);
        font: inherit;
        text-align: start;
        cursor: pointer;
    }
    .everyone b {
        display: block;
        font-size: 14px;
        font-weight: 600;
    }
    .everyone small {
        display: block;
        color: var(--k-fg-2);
        font-size: 12px;
        line-height: 1.5;
    }
    @media (hover: hover) {
        header button:hover,
        .section:hover,
        .retry:hover,
        .action:hover,
        .everyone:hover {
            background: var(--k-hover);
        }
    }
    /* On a phone, or with a finger on any screen, the controls are touch targets: 44 px, the size a finger needs. */
    @media (max-width: 767px), (pointer: coarse) {
        header button {
            width: 44px;
            height: 44px;
        }
        .section {
            min-height: 44px;
        }
        .search {
            height: 44px;
        }
        .retry,
        .action {
            min-height: 44px;
        }
    }
</style>
