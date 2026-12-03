<script lang="ts">
    import type { Snippet } from "svelte";

    interface Props {
        class?: string;
        children: Snippet;
    }

    let { class: className = "", children }: Props = $props();
</script>

<kbd class={["k-kbd", className]}>{@render children()}</kbd>

<style>
    .k-kbd {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 2px;
        min-width: 22px;
        min-height: 22px;
        padding: 2px 6px;
        border: 1px solid var(--k-border-strong);
        border-bottom-width: 2px;
        border-radius: var(--k-radius-inner);
        background: var(--k-page);
        font-family: inherit;
        font-size: 11px;
        font-weight: 600;
        line-height: 1;
        font-variant-numeric: tabular-nums;
        color: var(--k-fg-2);
        white-space: nowrap;
        pointer-events: none;
        user-select: none;
    }
</style>
