<script lang="ts">
    import type { Snippet } from "svelte";
    import { focusTrap } from "../../Utils/focusTrap";
    import { surface } from "../../Utils/surfaceTransition";
    import { swipeDismiss } from "../../Utils/swipeDismiss";
    import ButtonClose from "../Input/ButtonClose.svelte";

    interface Props {
        open: boolean;
        onclose?: () => void;
        side?: "bottom" | "left" | "right";
        title?: string;
        ariaLabel?: string;
        closeOnBackdrop?: boolean;
        closeOnEscape?: boolean;
        showCloseButton?: boolean;
        swipeToDismiss?: boolean;
        modal?: boolean;
        dataTestId?: string;
        class?: string;
        header?: Snippet;
        footer?: Snippet;
        children?: Snippet;
    }

    let {
        open,
        onclose,
        side = "bottom",
        title,
        ariaLabel,
        closeOnBackdrop = true,
        closeOnEscape = true,
        showCloseButton = true,
        swipeToDismiss = true,
        modal = true,
        dataTestId,
        class: className = "",
        header,
        footer,
        children,
    }: Props = $props();

    const titleId = $props.id();
    let sheetElement: HTMLDivElement | undefined = $state();
    let hasTitle = $derived(Boolean(title || header));

    function handleKeydown(event: KeyboardEvent): void {
        if (!open || !closeOnEscape || event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        onclose?.();
    }

    function handleWindowKeydown(event: KeyboardEvent): void {
        if (!open) return;
        if (event.target instanceof Node && sheetElement?.contains(event.target)) return;
        handleKeydown(event);
    }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

{#snippet panel()}
    <div
        bind:this={sheetElement}
        role="dialog"
        aria-modal={modal}
        aria-labelledby={hasTitle ? titleId : undefined}
        aria-label={!hasTitle ? ariaLabel : undefined}
        tabindex="-1"
        data-side={side}
        data-testid={dataTestId}
        class="k-chrome k-sheet block-user-action {className}"
        use:focusTrap={{ cycle: modal }}
        transition:surface
        onkeydown={handleKeydown}
        {@attach swipeDismiss({
            ondismiss: () => onclose?.(),
            enabled: () => swipeToDismiss && side === "bottom",
        })}
    >
        {#if side === "bottom"}
            <div class="k-sheet-grabber" aria-hidden="true"></div>
        {/if}

        {#if hasTitle || (showCloseButton && onclose)}
            <header
                class="flex items-center justify-between gap-3 border-b border-solid border-(--k-border-subtle) px-4 py-3"
            >
                <div class="min-w-0 flex-1">
                    {#if header}
                        <div id={titleId}>{@render header()}</div>
                    {:else if title}
                        <h2 id={titleId} class="m-0 text-base font-bold leading-snug text-(--k-fg)">{title}</h2>
                    {/if}
                </div>
                {#if showCloseButton && onclose}
                    <ButtonClose size="sm" onclick={() => onclose?.()} />
                {/if}
            </header>
        {/if}

        <div class="k-scroll-y min-h-0 flex-1 px-4 py-3">
            {@render children?.()}
        </div>

        {#if footer}
            <footer
                class="flex flex-wrap items-center justify-end gap-2 border-t border-solid border-(--k-border-subtle) px-4 py-3"
            >
                {@render footer()}
            </footer>
        {/if}
    </div>
{/snippet}

{#if open}
    {#if modal}
        <div
            class="k-scrim"
            role="presentation"
            onpointerdown={(event) => {
                if (closeOnBackdrop && event.target === event.currentTarget) {
                    onclose?.();
                }
            }}
        >
            <div class="k-scrim-dim" aria-hidden="true" transition:surface={{ x: 0, y: 0, scale: 1 }}></div>
            {@render panel()}
        </div>
    {:else}
        {@render panel()}
    {/if}
{/if}
