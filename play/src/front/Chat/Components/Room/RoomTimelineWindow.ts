import type { RoomTimelineRenderItem } from "./RoomTimelineRenderItems";

export const TIMELINE_WINDOW_INITIAL_SIZE = 80;
export const TIMELINE_WINDOW_STEP = 40;
export const TIMELINE_WINDOW_TARGET_BUFFER = 10;

export interface TimelineWindowSlice {
    readonly startIndex: number;
    readonly items: readonly RoomTimelineRenderItem[];
}

/**
 * Computes the trailing slice of `renderItems` to mount in the DOM while ensuring `requiredKey`
 * (such as the unread divider) stays mounted when present.
 */
export function computeTimelineWindow(
    renderItems: readonly RoomTimelineRenderItem[],
    windowSize: number,
    requiredKey?: string,
): TimelineWindowSlice {
    const total = renderItems.length;
    if (total === 0) {
        return { startIndex: 0, items: renderItems };
    }

    const boundedSize = Math.max(1, Math.floor(windowSize));
    let startIndex = Math.max(0, total - boundedSize);

    if (requiredKey !== undefined && startIndex > 0) {
        const requiredIndex = renderItems.findIndex((item) => item.key === requiredKey);
        if (requiredIndex !== -1 && requiredIndex < startIndex) {
            startIndex = Math.max(0, requiredIndex - TIMELINE_WINDOW_TARGET_BUFFER);
        }
    }

    return {
        startIndex,
        items: startIndex === 0 ? renderItems : renderItems.slice(startIndex),
    };
}

/**
 * Returns the window size needed to keep an item at `targetIndex` (plus leading context) mounted.
 */
export function windowSizeForTargetIndex(totalItems: number, currentWindowSize: number, targetIndex: number): number {
    if (targetIndex < 0 || targetIndex >= totalItems) {
        return currentWindowSize;
    }
    const desiredStart = Math.max(0, targetIndex - TIMELINE_WINDOW_TARGET_BUFFER);
    return Math.max(currentWindowSize, totalItems - desiredStart);
}

/**
 * Adjusts `currentWindowSize` when `renderItems` changes length so prepended history or messages
 * arriving while scrolled up keep the top of the window anchored on the same item.
 */
export function adjustWindowSizeOnItemsChange(options: {
    currentWindowSize: number;
    previousLength: number;
    nextLength: number;
    previousFirstKey: string | undefined;
    nextFirstKey: string | undefined;
    autoScroll: boolean;
}): number {
    const { currentWindowSize, previousLength, nextLength, previousFirstKey, nextFirstKey, autoScroll } = options;
    const delta = nextLength - previousLength;
    if (delta <= 0 || previousLength === 0) {
        return currentWindowSize;
    }
    const prependedAtTop = previousFirstKey !== undefined && nextFirstKey !== previousFirstKey;
    if (prependedAtTop || !autoScroll) {
        return currentWindowSize + delta;
    }
    return currentWindowSize;
}
