<script lang="ts">
    import type { Component, Snippet } from "svelte";
    import { glide } from "../../Utils/glide";

    export interface TabItem {
        readonly id: string;
        readonly label: string;
        readonly disabled?: boolean;
        readonly badge?: string | number;
        readonly icon?: Component;
        readonly dataTestId?: string;
    }

    interface Props {
        items: readonly TabItem[];
        value?: string;
        onchange?: (id: string) => void;
        orientation?: "horizontal" | "vertical";
        ariaLabel?: string;
        variant?: "pill" | "underline";
        dataTestId?: string;
        class?: string;
        tabListClass?: string;
        children?: Snippet<[string]>;
    }

    let {
        items,
        value = $bindable(""),
        onchange,
        orientation = "horizontal",
        ariaLabel,
        variant = "pill",
        dataTestId,
        class: className = "",
        tabListClass = "",
        children,
    }: Props = $props();

    const baseId = $props.id();
    let tabElements: Partial<Record<string, HTMLButtonElement>> = $state({});

    let activeId = $derived(value || items.find((item) => !item.disabled)?.id || items[0]?.id || "");

    function selectTab(id: string): void {
        const target = items.find((item) => item.id === id);
        if (!target || target.disabled) return;
        value = id;
        onchange?.(id);
    }

    function moveFocus(currentIndex: number, step: number): void {
        if (items.length === 0) return;
        for (let offset = 1; offset <= items.length; offset++) {
            const candidate = items[(currentIndex + step * offset + items.length) % items.length];
            if (candidate && !candidate.disabled) {
                selectTab(candidate.id);
                tabElements[candidate.id]?.focus();
                return;
            }
        }
    }

    function handleKeydown(event: KeyboardEvent, index: number): void {
        const target = event.currentTarget as HTMLElement;
        const rtl = target.ownerDocument.defaultView?.getComputedStyle(target).direction === "rtl";
        const nextKey = orientation === "vertical" ? "ArrowDown" : rtl ? "ArrowLeft" : "ArrowRight";
        const prevKey = orientation === "vertical" ? "ArrowUp" : rtl ? "ArrowRight" : "ArrowLeft";

        if (event.key === nextKey) {
            event.preventDefault();
            moveFocus(index, 1);
        } else if (event.key === prevKey) {
            event.preventDefault();
            moveFocus(index, -1);
        } else if (event.key === "Home") {
            event.preventDefault();
            moveFocus(-1, 1);
        } else if (event.key === "End") {
            event.preventDefault();
            moveFocus(0, -1);
        }
    }
</script>

<div class="flex flex-col gap-3 {className}" data-testid={dataTestId}>
    <div
        role="tablist"
        aria-orientation={orientation}
        aria-label={ariaLabel}
        class="k-tabs k-glide {orientation === 'horizontal'
            ? 'k-scroll-x flex flex-row items-center gap-1'
            : 'flex flex-col gap-1'} {variant === 'pill'
            ? 'rounded-(--k-radius-menu) border border-solid border-(--k-border-subtle) bg-(--k-well) p-1'
            : 'border-b border-solid border-(--k-border)'} {tabListClass}"
        {@attach glide({ item: '[role="tab"]' })}
    >
        {#each items as item, index (item.id)}
            {@const selected = item.id === activeId}
            {@const Icon = item.icon}
            <button
                bind:this={tabElements[item.id]}
                id="{baseId}-tab-{item.id}"
                type="button"
                role="tab"
                data-testid={item.dataTestId}
                aria-selected={selected}
                aria-controls={children ? `${baseId}-panel` : undefined}
                aria-disabled={item.disabled || undefined}
                tabindex={selected ? 0 : -1}
                class="k-tab k-focus-ring k-press relative inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-(--k-radius-inner) px-3 text-sm font-semibold whitespace-nowrap cursor-pointer aria-disabled:opacity-50 aria-disabled:cursor-not-allowed {selected
                    ? variant === 'pill'
                        ? 'bg-(--k-elevated) text-(--k-accent)'
                        : 'text-(--k-accent) after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-(--k-accent)'
                    : 'bg-transparent text-(--k-fg-2)'}"
                onclick={() => selectTab(item.id)}
                onkeydown={(event) => handleKeydown(event, index)}
            >
                {#if Icon}
                    <Icon class="size-4 shrink-0" aria-hidden="true" />
                {/if}
                <span>{item.label}</span>
                {#if item.badge !== undefined}
                    <span
                        class="rounded-full bg-(--k-elevated) px-1.5 py-0.5 text-xs font-semibold tabular-nums text-(--k-fg-2)"
                    >
                        {item.badge}
                    </span>
                {/if}
            </button>
        {/each}
    </div>

    {#if children && activeId}
        <div
            id="{baseId}-panel"
            role="tabpanel"
            aria-labelledby="{baseId}-tab-{activeId}"
            tabindex="0"
            class="k-focus-ring"
        >
            {@render children(activeId)}
        </div>
    {/if}
</div>

<style>
    @media (hover: hover) {
        .k-tabs :global([role="tab"]:hover:not([aria-disabled="true"], [aria-selected="true"])) {
            background-color: var(--k-hover);
            color: var(--k-fg);
        }

        .k-tabs:global(.k-glide-on) :global([role="tab"]:hover:not([aria-disabled="true"], [aria-selected="true"])) {
            background-color: transparent;
        }
    }
</style>
