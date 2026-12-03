import type { Attachment } from "svelte/attachments";
import { isReducedMotion } from "./reducedMotion";

export interface SwipeDismissOptions {
    /** Called once when a downward drag crosses the distance or velocity threshold. */
    readonly ondismiss: () => void;
    /** Dynamic guard; swipe tracking is skipped whenever this returns false (e.g. desktop viewports). */
    readonly enabled?: () => boolean;
    /** Minimum downward drag in px to trigger dismissal (default: 72). */
    readonly thresholdPx?: number;
    /** Minimum downward velocity in px/ms to dismiss on a short flick (default: 0.55). */
    readonly velocityThresholdPxPerMs?: number;
    /** Optional CSS selector restricting where a swipe gesture may start. */
    readonly handleSelector?: string;
}

const DEFAULT_THRESHOLD_PX = 72;
const DEFAULT_VELOCITY_PX_PER_MS = 0.55;
const SNAPBACK_TRANSITION = "translate 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease";

/**
 * Svelte 5 attachment adding downward swipe-to-dismiss gesture support to mobile bottom sheets.
 * Falls back cleanly on desktop or reduced motion and leaves inner scrolled content undisturbed.
 */
export function swipeDismiss(options: SwipeDismissOptions): Attachment<HTMLElement> {
    const thresholdPx = options.thresholdPx ?? DEFAULT_THRESHOLD_PX;
    const velocityThreshold = options.velocityThresholdPxPerMs ?? DEFAULT_VELOCITY_PX_PER_MS;

    return (element: HTMLElement) => {
        let activePointerId: number | undefined;
        let startY = 0;
        let startTime = 0;
        let currentDy = 0;
        let prevTranslate = "";
        let prevOpacity = "";
        let prevTransition = "";
        let prevUserSelect = "";

        const resetVisual = (animate: boolean): void => {
            element.style.transition = animate && !isReducedMotion() ? SNAPBACK_TRANSITION : prevTransition;
            element.style.translate = prevTranslate;
            element.style.opacity = prevOpacity;
            element.style.userSelect = prevUserSelect;
        };

        const canStartAtTarget = (target: EventTarget | null): boolean => {
            if (options.enabled !== undefined && !options.enabled()) return false;
            if (!(target instanceof Element)) return false;
            if (options.handleSelector !== undefined) {
                return target.closest(options.handleSelector) !== null;
            }
            const scrollable = target.closest<HTMLElement>(".overflow-y-auto, .overflow-auto, .k-scroll-y");
            if (scrollable !== null && scrollable !== element && scrollable.scrollTop > 0) {
                return false;
            }
            return element.scrollTop <= 0;
        };

        const onPointerDown = (event: PointerEvent): void => {
            if (activePointerId !== undefined) return;
            if (event.pointerType === "mouse" && event.button !== 0) return;
            if (!canStartAtTarget(event.target)) return;

            activePointerId = event.pointerId;
            startY = event.clientY;
            startTime = performance.now();
            currentDy = 0;
            prevTranslate = element.style.translate;
            prevOpacity = element.style.opacity;
            prevTransition = element.style.transition;
            prevUserSelect = element.style.userSelect;
            element.style.transition = "none";
            element.style.userSelect = "none";
        };

        const onPointerMove = (event: PointerEvent): void => {
            if (activePointerId !== event.pointerId) return;
            const dy = Math.max(0, event.clientY - startY);
            currentDy = dy;
            element.style.translate = dy > 0 ? `0 ${dy}px` : prevTranslate;
            const opacityDrop = Math.min(0.45, dy / (thresholdPx * 3));
            element.style.opacity = dy > 0 ? String(1 - opacityDrop) : prevOpacity;
        };

        const finishDrag = (event: PointerEvent, cancelled: boolean): void => {
            if (activePointerId !== event.pointerId) return;
            const dy = cancelled ? 0 : Math.max(0, currentDy || event.clientY - startY);
            const elapsedMs = Math.max(1, performance.now() - startTime);
            const velocity = dy / elapsedMs;

            activePointerId = undefined;
            currentDy = 0;

            if (!cancelled && (dy >= thresholdPx || (dy > 16 && velocity >= velocityThreshold))) {
                resetVisual(false);
                options.ondismiss();
                return;
            }
            resetVisual(true);
        };

        const onPointerUp = (event: PointerEvent): void => finishDrag(event, false);
        const onPointerCancel = (event: PointerEvent): void => finishDrag(event, true);

        element.addEventListener("pointerdown", onPointerDown);
        element.addEventListener("pointermove", onPointerMove);
        element.addEventListener("pointerup", onPointerUp);
        element.addEventListener("pointercancel", onPointerCancel);

        return () => {
            element.removeEventListener("pointerdown", onPointerDown);
            element.removeEventListener("pointermove", onPointerMove);
            element.removeEventListener("pointerup", onPointerUp);
            element.removeEventListener("pointercancel", onPointerCancel);
            resetVisual(false);
        };
    };
}
