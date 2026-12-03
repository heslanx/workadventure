/**
 * Where the help tooltip goes, as a decision on numbers so that it is tested without a browser.
 *
 * The tooltip is a child of the control it explains and is placed against that control. It opens below the control,
 * unless that leaves the screen (the dock stands on the bottom edge), and then it opens above. Along the other axis
 * it starts at the control's start edge and is pushed back inside the screen when it would leave it.
 */

export interface Rect {
    readonly top: number;
    readonly left: number;
    readonly width: number;
    readonly height: number;
}

export interface Size {
    readonly width: number;
    readonly height: number;
}

export type TooltipSide = "top" | "bottom";

export interface TooltipPlacementInput {
    /** The control, in viewport coordinates. */
    readonly anchor: Rect;
    /** The tooltip's own size, without the transforms that move it. */
    readonly size: Size;
    readonly viewport: Size;
    /** Space between the control and the tooltip. */
    readonly gap?: number;
    /** The least space kept between the tooltip and the screen's edge. */
    readonly margin?: number;
    /** How far the tooltip starts outside the control's start edge (the arrow stands under that edge). */
    readonly inlineOverhang?: number;
    readonly rtl?: boolean;
}

export interface TooltipPlacement {
    readonly side: TooltipSide;
    /** Pixels to move the tooltip on the screen's x axis, positive to the right, to keep it inside the screen. */
    readonly shiftX: number;
}

/** Space between the control and the tooltip, and what the stylesheet of the component uses too. */
export const TOOLTIP_GAP_PX = 6;
/**
 * The tooltip's top used to be fixed at 70 px under the top of whatever it was a child of, which is right for the
 * dock's 64 px wrapper and for the 1 px markers some callers put it in. Below the control it keeps at least that
 * distance, so those callers do not move.
 */
export const TOOLTIP_MIN_BELOW_OFFSET_PX = 70;

export function placeTooltip({
    anchor,
    size,
    viewport,
    gap = TOOLTIP_GAP_PX,
    margin = 8,
    inlineOverhang = 8,
    rtl = false,
}: TooltipPlacementInput): TooltipPlacement {
    const belowTop = anchor.top + Math.max(anchor.height + gap, TOOLTIP_MIN_BELOW_OFFSET_PX);
    const aboveTop = anchor.top - gap - size.height;
    const roomBelow = viewport.height - margin - (belowTop + size.height);
    const roomAbove = aboveTop - margin;

    let side: TooltipSide;
    if (roomBelow >= 0) side = "bottom";
    else if (roomAbove >= 0) side = "top";
    else side = roomAbove > roomBelow ? "top" : "bottom";

    const left = rtl ? anchor.left + anchor.width + inlineOverhang - size.width : anchor.left - inlineOverhang;
    const right = left + size.width;
    let shiftX = 0;
    if (right > viewport.width - margin) shiftX = viewport.width - margin - right;
    if (left + shiftX < margin) shiftX = margin - left;

    return { side, shiftX };
}
