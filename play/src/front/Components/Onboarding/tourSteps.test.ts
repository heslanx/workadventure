import { describe, expect, it } from "vitest";
import { tourAnchorSelector, tourPosition, tourSteps } from "./tourSteps";

describe("tourSteps", () => {
    it("teaches people, talking, status, the desk and notifications, in that order, between a welcome and an end", () => {
        expect(tourSteps(false)).toEqual([
            "welcome",
            "movement",
            "people",
            "talk",
            "status",
            "desk",
            "notifications",
            "complete",
        ]);
    });

    it("teaches no call tool: nobody is in a call yet on the first day", () => {
        for (const mobile of [false, true]) {
            const steps: string[] = tourSteps(mobile);
            for (const tool of ["communication", "lockBubble", "screenSharing", "pictureInPicture"]) {
                expect(steps).not.toContain(tool);
            }
        }
    });

    it("is shorter on a phone, which has no desk tool or notification group on screen", () => {
        expect(tourSteps(true)).toEqual(["welcome", "movement", "people", "talk", "status", "complete"]);
    });
});

describe("tourPosition", () => {
    it("counts against the steps of this run", () => {
        expect(tourPosition("welcome", false)).toEqual({ current: 1, total: 8 });
        expect(tourPosition("status", false)).toEqual({ current: 5, total: 8 });
        expect(tourPosition("status", true)).toEqual({ current: 5, total: 6 });
    });

    it("has nothing for a step the run does not have, or when no step is open", () => {
        expect(tourPosition("desk", true)).toBeUndefined();
        expect(tourPosition(null, false)).toBeUndefined();
    });
});

describe("tourAnchorSelector", () => {
    it("points at the controls that carry a data-tour attribute", () => {
        expect(tourAnchorSelector("people")).toBe('[data-tour="people"]');
        expect(tourAnchorSelector("status")).toBe('[data-tour="status"]');
        expect(tourAnchorSelector("desk")).toBe('[data-tour="desk"]');
        expect(tourAnchorSelector("notifications")).toBe('[data-tour="notifications"]');
    });

    it("points at nothing for the steps that are about the whole screen", () => {
        expect(tourAnchorSelector("welcome")).toBeUndefined();
        expect(tourAnchorSelector("talk")).toBeUndefined();
        expect(tourAnchorSelector(null)).toBeUndefined();
    });
});
