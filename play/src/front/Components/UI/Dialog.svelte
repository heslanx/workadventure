<script lang="ts">
    import type { Snippet } from "svelte";
    import { focusTrap } from "../../Utils/focusTrap";
    import { surface } from "../../Utils/surfaceTransition";
    import ButtonClose from "../Input/ButtonClose.svelte";

    interface Props {
        open: boolean;
        onclose?: () => void;
        title?: string;
        description?: string;
        ariaLabel?: string;
        closeOnBackdrop?: boolean;
        closeOnEscape?: boolean;
        showCloseButton?: boolean;
        size?: "sm" | "md" | "lg" | "xl" | "full";
        dataTestId?: string;
        class?: string;
        header?: Snippet;
        footer?: Snippet;
        children?: Snippet;
    }

    let {
        open,
        onclose,
        title,
        description,
        ariaLabel,
        closeOnBackdrop = true,
        closeOnEscape = true,
        showCloseButton = true,
        size = "md",
        dataTestId,
        class: className = "",
        header,
        footer,
        children,
    }: Props = $props();

    const uid = $props.id();
    const titleId = `dialog-title-${uid}`;
    const descriptionId = `dialog-desc-${uid}`;
    let dialogElement: HTMLDivElement | undefined = $state();

    const SIZE_CLASSES: Record<NonNullable<Props["size"]>, string> = {
        sm: "max-w-md",
        md: "max-w-lg",
        lg: "max-w-2xl",
        xl: "max-w-4xl",
        full: "max-w-[calc(100vw-2rem)]",
    };

    let hasTitle = $derived(Boolean(title || header));

    function handleKeydown(event: KeyboardEvent): void {
        if (!open || !closeOnEscape || event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        onclose?.();
    }

    function handleWindowKeydown(event: KeyboardEvent): void {
        if (!open) return;
        if (event.target instanceof Node && dialogElement?.contains(event.target)) return;
        handleKeydown(event);
    }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

{#if open}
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
        <div
            bind:this={dialogElement}
            role="dialog"
            aria-modal="true"
            aria-labelledby={hasTitle ? titleId : undefined}
            aria-describedby={description ? descriptionId : undefined}
            aria-label={!hasTitle ? ariaLabel : undefined}
            tabindex="-1"
            data-testid={dataTestId}
            class="k-chrome k-dialog block-user-action {SIZE_CLASSES[size]} {className}"
            use:focusTrap
            transition:surface
            onkeydown={handleKeydown}
        >
            {#if hasTitle || (showCloseButton && onclose)}
                <header
                    class="flex items-start justify-between gap-3 border-b border-solid border-(--k-border-subtle) px-4 py-3 sm:px-6 sm:py-4"
                >
                    <div class="min-w-0 flex-1">
                        {#if header}
                            <div id={titleId}>{@render header()}</div>
                        {:else if title}
                            <h2 id={titleId} class="m-0 text-lg font-bold leading-snug text-(--k-fg)">{title}</h2>
                        {/if}
                        {#if description}
                            <p id={descriptionId} class="mt-1 mb-0 text-sm text-(--k-fg-muted)">{description}</p>
                        {/if}
                    </div>
                    {#if showCloseButton && onclose}
                        <ButtonClose size="sm" onclick={() => onclose?.()} />
                    {/if}
                </header>
            {/if}

            <div class="k-scroll-y min-h-0 flex-1 px-4 py-4 sm:px-6">
                {@render children?.()}
            </div>

            {#if footer}
                <footer
                    class="flex flex-wrap items-center justify-end gap-2 border-t border-solid border-(--k-border-subtle) px-4 py-3 sm:px-6"
                >
                    {@render footer()}
                </footer>
            {/if}
        </div>
    </div>
{/if}
