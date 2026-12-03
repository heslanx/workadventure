<script lang="ts" generics="T extends object">
    import type { Snippet } from "svelte";
    import type { Readable } from "svelte/store";
    import { derived, readable } from "svelte/store";
    import LL from "../../../i18n/i18n-svelte";
    import EmptyState from "../../Components/UI/EmptyState.svelte";
    import UnreadCount from "./UnreadCount.svelte";
    import { hiddenUnreadCount, unreadFirstOrder } from "./showMoreUnread";

    interface Props<T extends object> {
        items: T[];
        maxNumber?: number;
        idKey?: keyof T;
        showNothingToDisplayMessage?: boolean;
        /** Says why the list is empty and what to do next. Defaults to a generic "Nothing to display". */
        emptyMessage?: string;
        /**
         * When given, items with unread messages come first so they are not hidden behind "Show more",
         * and the button shows how many unread messages the items still hidden hold.
         */
        getUnreadCount?: (item: T) => Readable<number>;
        children?: Snippet<[{ item: T }]>;
    }

    let {
        items,
        maxNumber = 8,
        idKey = "id" as keyof T,
        showNothingToDisplayMessage = true,
        emptyMessage,
        getUnreadCount,
        children,
    }: Props<T> = $props();

    const PROGRESSIVE_BATCH_SIZE = 40;

    let extraShown = $state(0);
    let visibleLimit = $derived(maxNumber + extraShown);
    let showingAll = $derived(visibleLimit >= items.length);
    let countsStore: Readable<number[]> = $derived(
        getUnreadCount && items.length > 0 ? derived(items.map(getUnreadCount), (counts) => counts) : readable([]),
    );
    let order = $derived(
        $countsStore.length === items.length ? unreadFirstOrder($countsStore) : items.map((_, index) => index),
    );
    let sortedItems = $derived(order.map((index) => items[index]));
    let filteredItems = $derived(sortedItems.slice(0, visibleLimit));
    let hiddenUnread = $derived(
        hiddenUnreadCount(
            order.map((index) => $countsStore[index] ?? 0),
            visibleLimit,
        ),
    );

    function toggleShowMore() {
        if (showingAll) {
            extraShown = 0;
        } else {
            extraShown = Math.min(items.length - maxNumber, extraShown + PROGRESSIVE_BATCH_SIZE);
        }
    }
</script>

{#each filteredItems as item (item[idKey])}
    {@render children?.({ item })}
{/each}
{#if items.length > maxNumber}
    <div class="flex justify-center">
        <button
            type="button"
            class="hit-area-lg k-focus-ring k-press flex min-h-11 items-center justify-center gap-1.5 rounded-(--k-radius-inner) px-2 py-1 m-0 text-(--k-fg-muted) hover:bg-(--k-hover) hover:text-(--k-fg) text-center w-full text-sm transition-colors"
            onclick={toggleShowMore}
        >
            {showingAll ? $LL.chat.showLess() : $LL.chat.showMore({ number: items.length - visibleLimit })}
            {#if !showingAll && hiddenUnread > 0}
                <UnreadCount
                    count={hiddenUnread}
                    size="sm"
                    ariaLabel={$LL.chat.a11y.hiddenUnreadCount({ count: hiddenUnread })}
                />
            {/if}
        </button>
    </div>
{/if}
{#if showNothingToDisplayMessage && items.length === 0}
    <EmptyState size="sm" description={emptyMessage ?? $LL.chat.nothingToDisplay()} />
{/if}
