<script lang="ts">
    import type { Snippet } from "svelte";
    import { IconChevronDown } from "@wa-icons";

    interface Props {
        open?: boolean;
        ontoggle?: (open: boolean) => void;
        title?: string;
        disabled?: boolean;
        dataTestId?: string;
        triggerClass?: string;
        bodyClass?: string;
        class?: string;
        trigger?: Snippet<[boolean]>;
        headerExtra?: Snippet;
        children?: Snippet;
    }

    let {
        open = $bindable(false),
        ontoggle,
        title,
        disabled = false,
        dataTestId,
        triggerClass = "",
        bodyClass = "",
        class: className = "",
        trigger,
        headerExtra,
        children,
    }: Props = $props();

    const panelId = $props.id();

    function toggle(): void {
        if (disabled) return;
        open = !open;
        ontoggle?.(open);
    }
</script>

<div class="w-full {className}" data-testid={dataTestId}>
    <div class="flex items-center gap-2">
        <button
            type="button"
            class="k-focus-ring k-press flex min-h-11 flex-1 items-center justify-between gap-2 rounded-(--k-radius-inner) px-2 text-start text-sm font-semibold text-(--k-fg) hover:bg-(--k-hover) disabled:opacity-50 disabled:cursor-not-allowed {triggerClass}"
            aria-expanded={open}
            aria-controls={panelId}
            aria-disabled={disabled || undefined}
            {disabled}
            onclick={toggle}
        >
            <span class="flex min-w-0 flex-1 items-center gap-2">
                {#if trigger}
                    {@render trigger(open)}
                {:else if title}
                    <span class="truncate">{title}</span>
                {/if}
            </span>
            <IconChevronDown
                class="k-turn size-4 shrink-0 text-(--k-fg-muted) {open ? 'is-open' : ''}"
                aria-hidden="true"
            />
        </button>
        {#if headerExtra}
            {@render headerExtra()}
        {/if}
    </div>
    <div id={panelId} class="k-disclosure" class:is-open={open}>
        <div class="k-disclosure-body {bodyClass}" inert={!open || undefined}>
            {@render children?.()}
        </div>
    </div>
</div>
