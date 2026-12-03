<script lang="ts">
    import { LL } from "../../../../i18n/i18n-svelte";
    import { IconChevronRight, IconExternalLink, IconLogout } from "@wa-icons";

    // What pressing the row does, which the end of the row says before the press:
    //  - "navigate": goes to another page of this dialog. A chevron.
    //  - "outside": the dialog closes, or a window or tab opens, to show something that is not in the dialog. The arrow
    //    out of a box, and a hint for assistive technology.
    //  - "leaves": the member leaves the office, and any conversation, to do it. The door, and a hint.
    //  - "action": does something and opens nothing. No glyph.
    // `danger` is the tone of an action that ends something, such as logging out; it goes with any kind.
    type Kind = "navigate" | "outside" | "leaves" | "action";

    interface Common {
        title: string;
        hint?: string;
        kind: Kind;
        danger?: boolean;
        /** Why the action cannot run now: the row stays focusable, says so in place of the hint, and does nothing. */
        unavailable?: string;
    }

    // A row either acts (a button) or is a link that opens a new tab.
    type Props = Common & ({ onclick: () => void; href?: undefined } | { href: string; onclick?: undefined });

    let { title, hint, kind, danger = false, unavailable, onclick, href }: Props = $props();
    const id = $props.id();
    let element: HTMLElement | undefined = $state();
    let note = $derived(unavailable ?? hint);
    let kindHint = $derived.by(() => {
        if (kind === "outside") return $LL.konclui.preferences.row.outside();
        return kind === "leaves" ? $LL.konclui.preferences.row.leaves() : undefined;
    });

    /** Puts the focus on the row, for what closes next to it and hands the focus back. */
    export function focus(): void {
        element?.focus();
    }
</script>

{#snippet content()}
    <span class="k-pref-text">
        <b>{title}</b>
        {#if note}<small>{note}</small>{/if}
        <!-- The hint is the row's description, read after its name: a hidden element can be referred to. -->
        {#if kindHint}<span id="{id}-kind" hidden>{kindHint}</span>{/if}
    </span>
    {#if kind === "navigate"}
        <IconChevronRight font-size="16" aria-hidden="true" />
    {:else if kind === "outside"}
        <IconExternalLink font-size="16" aria-hidden="true" />
    {:else if kind === "leaves"}
        <IconLogout font-size="16" aria-hidden="true" />
    {/if}
{/snippet}

{#if href !== undefined}
    <a
        bind:this={element}
        class="k-pref-row"
        class:danger
        data-kind={kind}
        {href}
        target="_blank"
        rel="noopener noreferrer"
        aria-describedby={kindHint ? `${id}-kind` : undefined}
    >
        {@render content()}
    </a>
{:else}
    <button
        bind:this={element}
        type="button"
        class="k-pref-row"
        class:danger
        data-kind={kind}
        aria-disabled={unavailable === undefined ? undefined : "true"}
        aria-describedby={kindHint ? `${id}-kind` : undefined}
        onclick={() => {
            if (unavailable === undefined) onclick?.();
        }}
    >
        {@render content()}
    </button>
{/if}
