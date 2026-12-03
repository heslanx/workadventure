/**
 * The first-visit tour of the office: which steps it has, in which order, and where on the page each one points.
 *
 * Pure on purpose, so the order, the count shown to the member and the anchors are tested apart from the page. Every
 * step teaches something the member does in the office on the first day, and every step can be skipped.
 */

export type TourStep = "welcome" | "movement" | "people" | "talk" | "status" | "desk" | "notifications" | "complete";

/** Whether a step name of the store is one of the tour's (the store's type also keeps four old call tools). */
export function isTourStep(step: string): step is TourStep {
    return tourSteps(false).includes(step as TourStep);
}

/**
 * The steps of one run. A phone has no rail, no desk tool and no notification group in front of it, so its run is
 * shorter.
 */
export function tourSteps(mobile: boolean): TourStep[] {
    return mobile
        ? ["welcome", "movement", "people", "talk", "status", "complete"]
        : ["welcome", "movement", "people", "talk", "status", "desk", "notifications", "complete"];
}

export interface TourPosition {
    /** From 1. */
    current: number;
    total: number;
}

/** Where `step` stands in the run, or undefined when this run does not have it. */
export function tourPosition(step: TourStep | null, mobile: boolean): TourPosition | undefined {
    if (step === null) return undefined;
    const steps = tourSteps(mobile);
    const index = steps.indexOf(step);
    return index < 0 ? undefined : { current: index + 1, total: steps.length };
}

/**
 * The attribute a control of the shell carries to be pointed at: `data-tour="people"` and so on. A step whose control
 * is not on the page (the desk tool before a desk is claimed) shows its card without a ring.
 */
export const TOUR_ANCHORS: Partial<Record<TourStep, string>> = {
    people: "people",
    status: "status",
    desk: "desk",
    notifications: "notifications",
};

export function tourAnchorSelector(step: TourStep | null): string | undefined {
    const anchor = step === null ? undefined : TOUR_ANCHORS[step];
    return anchor === undefined ? undefined : `[data-tour="${anchor}"]`;
}
