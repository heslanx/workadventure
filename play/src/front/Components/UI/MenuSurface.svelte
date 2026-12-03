<script lang="ts">
    import type { Placement } from "@floating-ui/dom";
    import { autoUpdate, computePosition, flip, offset, shift } from "@floating-ui/dom";
    import { onDestroy, onMount, type Snippet } from "svelte";
    import { popupTransformOrigin } from "../../Utils/floatingUiSurface";
    import { glide } from "../../Utils/glide";
    import { surface } from "../../Utils/surfaceTransition";

    interface Props {
        anchor?: HTMLElement | null;
        placement?: Placement;
        offsetPx?: number;
        role?: "menu" | "listbox" | "dialog";
        ariaLabel?: string;
        animate?: boolean;
        autoFocus?: boolean;
        onclose?: () => void;
        dataTestId?: string;
        class?: string;
        children?: Snippet;
    }

    let {
        anchor = null,
        placement = "bottom-start",
        offsetPx = 6,
        role = "menu",
        ariaLabel,
        animate = true,
        autoFocus = true,
        onclose,
        dataTestId,
        class: className = "",
        children,
    }: Props = $props();

    let surfaceElement: HTMLElement | undefined = $state();
    let positionCleanup: (() => void) | undefined;

    const ITEM_SELECTOR =
        '.k-menu-row:not([aria-disabled="true"], :disabled), [role="menuitem"]:not([aria-disabled="true"], :disabled), [role="menuitemradio"]:not([aria-disabled="true"], :disabled), [role="menuitemcheckbox"]:not([aria-disabled="true"], :disabled), [role="option"]:not([aria-disabled="true"], :disabled)';

    function getItems(): HTMLElement[] {
        if (!surfaceElement) return [];
        return Array.from(surfaceElement.querySelectorAll<HTMLElement>(ITEM_SELECTOR));
    }

    function close(): void {
        onclose?.();
        if (anchor?.isConnected && surfaceElement?.contains(surfaceElement.ownerDocument.activeElement)) {
            anchor.focus();
        }
    }

    function handleKeydown(event: KeyboardEvent): void {
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close();
            return;
        }
        const items = getItems();
        if (items.length === 0) return;
        const active = surfaceElement?.ownerDocument.activeElement;
        const currentIndex = items.findIndex((item) => item === active);

        if (event.key === "ArrowDown") {
            event.preventDefault();
            items[(currentIndex + 1) % items.length]?.focus();
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            items[(currentIndex - 1 + items.length) % items.length]?.focus();
        } else if (event.key === "Home") {
            event.preventDefault();
            items[0]?.focus();
        } else if (event.key === "End") {
            event.preventDefault();
            items[items.length - 1]?.focus();
        }
    }

    onMount(() => {
        if (autoFocus) {
            (getItems()[0] ?? surfaceElement)?.focus();
        }
    });

    $effect(() => {
        if (!surfaceElement || !anchor) {
            positionCleanup?.();
            positionCleanup = undefined;
            return;
        }
        const currentAnchor = anchor;
        const currentSurface = surfaceElement;
        const update = (): void => {
            computePosition(currentAnchor, currentSurface, {
                placement,
                middleware: [flip(), shift({ padding: 8 }), offset(offsetPx)],
            })
                .then(({ x, y, placement: settled }) => {
                    const view = currentSurface.ownerDocument.defaultView;
                    const rtl = view ? view.getComputedStyle(currentSurface).direction === "rtl" : false;
                    currentSurface.style.left = `${x}px`;
                    currentSurface.style.top = `${y}px`;
                    currentSurface.style.transformOrigin = popupTransformOrigin(settled, rtl);
                })
                .catch((error: unknown) => console.error(error));
        };
        positionCleanup = autoUpdate(currentAnchor, currentSurface, update);

        const ownerDoc = currentSurface.ownerDocument;
        const onPointerDown = (event: PointerEvent): void => {
            const target = event.target;
            if (!(target instanceof Node)) return;
            if (currentSurface.contains(target) || currentAnchor.contains(target)) return;
            onclose?.();
        };
        ownerDoc.addEventListener("pointerdown", onPointerDown);

        return () => {
            positionCleanup?.();
            positionCleanup = undefined;
            ownerDoc.removeEventListener("pointerdown", onPointerDown);
        };
    });

    onDestroy(() => {
        positionCleanup?.();
    });

    function maybeSurface(node: Element) {
        return animate ? surface(node) : { duration: 0 };
    }
</script>

<div
    bind:this={surfaceElement}
    {role}
    aria-label={ariaLabel}
    tabindex="-1"
    data-testid={dataTestId}
    class="k-chrome k-glide k-scroll-y z-(--k-z-menu) rounded-(--k-radius-menu) p-1.5 text-(--k-fg) outline-none {anchor
        ? 'fixed'
        : ''} {className}"
    transition:maybeSurface
    onkeydown={handleKeydown}
    {@attach glide({ item: ".k-menu-row" })}
>
    {@render children?.()}
</div>
