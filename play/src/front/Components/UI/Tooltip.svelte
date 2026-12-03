<script lang="ts">
    import type { Placement } from "@floating-ui/dom";
    import { autoUpdate, computePosition, flip, offset, shift } from "@floating-ui/dom";
    import { onDestroy, type Snippet } from "svelte";
    import { popupTransformOrigin } from "../../Utils/floatingUiSurface";
    import { isReducedMotion } from "../../Utils/reducedMotion";

    interface Props {
        text?: string;
        placement?: Placement;
        delayMs?: number;
        disabled?: boolean;
        dataTestId?: string;
        class?: string;
        content?: Snippet;
        children: Snippet;
    }

    let {
        text = "",
        placement = "top",
        delayMs = 150,
        disabled = false,
        dataTestId,
        class: className = "",
        content,
        children,
    }: Props = $props();

    const tooltipId = $props.id();
    let triggerWrapper: HTMLElement | undefined = $state();
    let tooltipNode: HTMLElement | undefined = $state();
    let open = $state(false);
    let hoverTimer: ReturnType<typeof setTimeout> | undefined;
    let positionCleanup: (() => void) | undefined;

    let hasContent = $derived(text.trim() !== "" || content !== undefined);
    let origin = $derived(popupTransformOrigin(placement));

    function clearHoverTimer(): void {
        clearTimeout(hoverTimer);
        hoverTimer = undefined;
    }

    function openNow(): void {
        clearHoverTimer();
        if (disabled || !hasContent) return;
        open = true;
    }

    function openWithDelay(): void {
        clearHoverTimer();
        if (disabled || !hasContent) return;
        if (delayMs <= 0 || isReducedMotion()) {
            open = true;
            return;
        }
        hoverTimer = setTimeout(() => {
            open = true;
        }, delayMs);
    }

    function close(): void {
        clearHoverTimer();
        open = false;
    }

    function onWindowKeydown(event: KeyboardEvent): void {
        if (event.key === "Escape" && open) {
            close();
        }
    }

    $effect(() => {
        if (!open || !triggerWrapper || !tooltipNode) {
            positionCleanup?.();
            positionCleanup = undefined;
            return;
        }
        const reference = triggerWrapper;
        const floating = tooltipNode;
        const update = (): void => {
            computePosition(reference, floating, {
                placement,
                middleware: [flip(), shift({ padding: 8 }), offset(6)],
            })
                .then(({ x, y, placement: settled }) => {
                    const view = floating.ownerDocument.defaultView;
                    const rtl = view ? view.getComputedStyle(floating).direction === "rtl" : false;
                    floating.style.left = `${x}px`;
                    floating.style.top = `${y}px`;
                    origin = popupTransformOrigin(settled, rtl);
                })
                .catch((error: unknown) => console.error(error));
        };
        positionCleanup = autoUpdate(reference, floating, update);
        return () => {
            positionCleanup?.();
            positionCleanup = undefined;
        };
    });

    $effect(() => {
        const wrapper = triggerWrapper;
        if (!wrapper) return;
        const onFocusOut = (event: FocusEvent): void => {
            if (event.relatedTarget instanceof Node && wrapper.contains(event.relatedTarget)) return;
            close();
        };
        wrapper.addEventListener("mouseenter", openWithDelay);
        wrapper.addEventListener("mouseleave", close);
        wrapper.addEventListener("focusin", openNow);
        wrapper.addEventListener("focusout", onFocusOut);
        return () => {
            wrapper.removeEventListener("mouseenter", openWithDelay);
            wrapper.removeEventListener("mouseleave", close);
            wrapper.removeEventListener("focusin", openNow);
            wrapper.removeEventListener("focusout", onFocusOut);
        };
    });

    onDestroy(() => {
        clearHoverTimer();
        positionCleanup?.();
    });
</script>

<svelte:window onkeydown={onWindowKeydown} />

<div
    bind:this={triggerWrapper}
    class="relative inline-flex"
    aria-describedby={open && hasContent ? tooltipId : undefined}
>
    {@render children()}
    {#if hasContent}
        <div
            bind:this={tooltipNode}
            id={tooltipId}
            role="tooltip"
            aria-hidden={!open}
            data-testid={dataTestId}
            data-state={open ? "open" : "closed"}
            style:transform-origin={origin}
            class="k-chrome k-tooltip pointer-events-none fixed z-(--k-z-tooltip) max-w-[min(18rem,calc(100vw-1rem))] rounded-(--k-radius-inner) px-2.5 py-1.5 text-xs font-medium text-(--k-fg) {open
                ? 'opacity-100 scale-100 visible'
                : 'opacity-0 scale-[0.97] invisible'} {className}"
        >
            {#if content}
                {@render content()}
            {:else}
                {text}
            {/if}
        </div>
    {/if}
</div>

<style>
    .k-tooltip {
        transition:
            opacity var(--k-dur-tooltip, 125ms) var(--k-ease-out, cubic-bezier(0.32, 0.72, 0, 1)),
            transform var(--k-dur-tooltip, 125ms) var(--k-ease-out, cubic-bezier(0.32, 0.72, 0, 1));
    }

    @media (prefers-reduced-motion: reduce) {
        .k-tooltip {
            transition: none;
        }
    }
</style>
