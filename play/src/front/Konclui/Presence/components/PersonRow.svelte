<script lang="ts">
    import type { Readable } from "svelte/store";
    import { LL } from "../../../../i18n/i18n-svelte";
    import { getStatusLabel } from "../../../Utils/AvailabilityStatus";
    import { hasChatAccount, personActions } from "../domain/personActions";
    import type { PersonRow } from "../domain/peopleList";
    import { placeName } from "../domain/place";
    import { chatEnabledStore, messagePerson, openingChatIdsStore } from "../stores/personActions";
    import { menuNameOfStatus, toneOfStatus } from "../stores/personStatus";
    import PersonAvatar from "./PersonAvatar.svelte";
    import PersonMenu from "./PersonMenu.svelte";
    import { IconChevronDown, IconChevronRight } from "@wa-icons";

    // One person of the list. The row is one button that opens the person's menu (`PersonMenu`): go to them, write to
    // them, copy the name. A chevron at its end says so without a hover, and the row is a button for a keyboard and a
    // finger alike. Its name is its text, in the order the eye reads it: who, where, how. Status is never colour alone:
    // the label is always in the row, and it is the name the office menu gives the same status.
    let {
        row,
        liveStatus,
        you = false,
        open = false,
        onToggle,
        onClose,
        onGo,
    }: {
        row: PersonRow;
        /** The person's own status, which follows them as it changes. The row falls back to the status it was given. */
        liveStatus?: Readable<number>;
        /** The player's own row: shown the same way, with nowhere to go. */
        you?: boolean;
        /** The person's menu is open. One menu is open at a time, so the list decides which. */
        open?: boolean;
        onToggle?: (row: PersonRow) => void;
        /** The menu asks to close: an action was taken, or Escape was pressed. */
        onClose?: (row: PersonRow) => void;
        onGo?: (row: PersonRow) => void;
    } = $props();

    const id = $props.id();
    let button: HTMLButtonElement | undefined = $state();

    // A store held in a prop: `$liveStatus` reads it, and a row without one reads nothing.
    let status = $derived($liveStatus ?? row.status);
    let tone = $derived(toneOfStatus(status));
    let statusName = $derived(menuNameOfStatus(status));
    // The office menu's name for the status when it has one, so one status has one name; upstream's otherwise.
    let statusLabel = $derived(
        status === undefined
            ? undefined
            : statusName !== undefined
              ? $LL.konclui.menu[statusName]()
              : getStatusLabel(status),
    );
    let place = $derived(
        row.place === undefined
            ? undefined
            : placeName(row.place, {
                  entrance: $LL.konclui.place.entrance(),
                  hall: $LL.konclui.place.hall(),
                  outside: $LL.konclui.place.outside(),
              }),
    );
    // Where the person is, as far as it is known: the place on the map, or that it is another room and which.
    let where = $derived(
        place !== undefined ? [place] : row.elsewhere ? [$LL.konclui.peopleList.elsewhere(), row.roomName] : [],
    );
    let details = $derived([...where, statusLabel].filter((part): part is string => part !== undefined && part !== ""));
    let label = $derived([row.name, ...details].join(", "));

    let actions = $derived(
        personActions({ elsewhere: row.elsewhere, chatId: row.chatId, chatEnabled: $chatEnabledStore }),
    );
    let opening = $derived(hasChatAccount(row.chatId) && $openingChatIdsStore.has(row.chatId));

    // The focus goes back to the row before the menu leaves, so that it never falls to the page.
    function close(): void {
        button?.focus();
        onClose?.(row);
    }

    function go(): void {
        close();
        onGo?.(row);
    }

    function message(): void {
        if (!hasChatAccount(row.chatId)) return;
        close();
        messagePerson({ chatId: row.chatId, name: row.name });
    }
</script>

{#if you}
    <div class="person you" data-person-you>
        <PersonAvatar name={row.name} size={36} />
        <span class="grow">
            <b>{$LL.konclui.peopleList.you({ name: row.name })}</b>
            <small>
                <span class="dot" data-tone={tone} aria-hidden="true"></span>
                <span class="where">{details.join(" · ")}</span>
            </small>
        </span>
    </div>
{:else}
    <div class="entry" data-person-entry>
        <button
            bind:this={button}
            type="button"
            id="{id}-row"
            class="person"
            data-person-row
            data-testid="person-row"
            aria-label={label}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-controls={open ? `${id}-menu` : undefined}
            onclick={() => onToggle?.(row)}
        >
            <PersonAvatar name={row.name} size={36} />
            <span class="grow">
                <b>{row.name}</b>
                <small>
                    <span class="dot" data-tone={tone} aria-hidden="true"></span>
                    <span class="where">{details.join(" · ")}</span>
                </small>
            </span>
            <!-- The mark that says the row opens something: it points on while the menu is shut and down while it is open.
                 Two glyphs and no turn, as the rows of a list stay still. -->
            {#if open}
                <IconChevronDown class="more" font-size="16" aria-hidden="true" />
            {:else}
                <IconChevronRight class="more" font-size="16" aria-hidden="true" />
            {/if}
        </button>
        {#if open}
            <div id="{id}-menu">
                <PersonMenu
                    {id}
                    labelledby="{id}-row"
                    name={row.name}
                    roomName={row.roomName}
                    {actions}
                    {opening}
                    onGo={go}
                    onMessage={message}
                    onEscape={close}
                />
            </div>
        {/if}
    </div>
{/if}

<style>
    .person {
        --avatar-ring: var(--k-card);
        display: flex;
        align-items: center;
        gap: 12px;
        box-sizing: border-box;
        width: 100%;
        min-height: 52px;
        margin: 0;
        padding: 6px 12px;
        border: 0;
        border-radius: var(--k-radius-inner);
        background: transparent;
        color: var(--k-fg);
        font: inherit;
        text-align: start;
    }
    button.person {
        cursor: pointer;
    }
    button.person:focus-visible {
        outline: 2px solid var(--k-accent);
        outline-offset: -2px;
    }
    @media (hover: hover) {
        button.person:hover {
            background: var(--k-hover);
        }
    }
    .grow {
        flex: 1;
        min-width: 0;
    }
    /* The whole name and the whole place, on as many lines as they take: the row grows from its 52 px. A cut name could
       be read in full only from a hover tooltip, which a touch screen and a keyboard do not have, and two people with
       the same first names looked the same. */
    b {
        display: block;
        font-size: 14px;
        font-weight: 600;
        line-height: 1.4;
        overflow-wrap: anywhere;
    }
    small {
        display: flex;
        align-items: baseline;
        gap: 6px;
        color: var(--k-fg-2);
        font-size: 12px;
        line-height: 1.5;
    }
    .where {
        min-width: 0;
        overflow-wrap: anywhere;
    }
    .dot {
        flex: none;
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--k-fg-muted);
    }
    /* One colour per status, from the theme's `--k-status-*` tokens. Until the theme has them, a status takes the closest
       token the shell already has (the label says the same in words). */
    .dot[data-tone="online"] {
        background: var(--k-status-online, var(--k-success));
    }
    .dot[data-tone="away"] {
        background: var(--k-status-away, var(--k-fg-2));
    }
    .dot[data-tone="busy"] {
        background: var(--k-status-busy, var(--k-danger-text));
    }
    .dot[data-tone="dnd"] {
        background: var(--k-status-dnd, var(--k-danger));
    }
    /* The mark that says the row opens something: always there, so it needs no hover to be found. */
    .person :global(.more) {
        flex: none;
        color: var(--k-fg-2);
    }
    @media (forced-colors: active) {
        .dot {
            forced-color-adjust: none;
        }
    }
</style>
