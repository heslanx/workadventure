import { describe, expect, it } from "vitest";
import { placeTooltip } from "./tooltipPlacement";

const VIEWPORT = { width: 1280, height: 800 };
const TOOLTIP = { width: 256, height: 120 };

describe("placeTooltip", () => {
    it("opens below a control that has room under it", () => {
        const placement = placeTooltip({
            anchor: { top: 8, left: 400, width: 48, height: 64 },
            size: TOOLTIP,
            viewport: VIEWPORT,
        });

        expect(placement.side).toBe("bottom");
    });

    it("opens above a control that stands on the bottom edge, like the dock", () => {
        // The dock sits 14 px above the bottom edge: a tooltip 70 px under its top would be off the screen.
        const placement = placeTooltip({
            anchor: { top: 722, left: 500, width: 48, height: 64 },
            size: TOOLTIP,
            viewport: VIEWPORT,
        });

        expect(placement.side).toBe("top");
    });

    it("keeps the old distance below a marker that is only a point, so those callers do not move", () => {
        const roomForOldOffset = placeTooltip({
            anchor: { top: 600, left: 10, width: 8, height: 4 },
            size: TOOLTIP,
            viewport: VIEWPORT,
        });
        const noRoomForOldOffset = placeTooltip({
            anchor: { top: 620, left: 10, width: 8, height: 4 },
            size: TOOLTIP,
            viewport: VIEWPORT,
        });

        // 600 + 70 + 120 = 790 fits in 800 - 8 margin; 620 + 70 + 120 = 810 does not.
        expect(roomForOldOffset.side).toBe("bottom");
        expect(noRoomForOldOffset.side).toBe("top");
    });

    it("takes the side that has more room when neither side fits", () => {
        const placement = placeTooltip({
            anchor: { top: 90, left: 0, width: 48, height: 64 },
            size: { width: 200, height: 300 },
            viewport: { width: 800, height: 400 },
        });

        // Below: 90 + 70 + 300 = 460 > 392 (68 over). Above: 90 - 6 - 300 = -216 (224 over).
        expect(placement.side).toBe("bottom");
    });

    it("moves a tooltip back inside the screen at the end edge", () => {
        const placement = placeTooltip({
            anchor: { top: 8, left: 1200, width: 48, height: 64 },
            size: TOOLTIP,
            viewport: VIEWPORT,
        });

        // It would start at 1192 and end at 1448: 176 px past the 1272 that margin allows.
        expect(placement.shiftX).toBe(-176);
    });

    it("moves a tooltip back inside the screen at the start edge", () => {
        const placement = placeTooltip({
            anchor: { top: 8, left: 0, width: 48, height: 64 },
            size: TOOLTIP,
            viewport: VIEWPORT,
        });

        expect(placement.shiftX).toBe(16);
    });

    it("leaves a tooltip that fits where it starts", () => {
        const placement = placeTooltip({
            anchor: { top: 8, left: 500, width: 48, height: 64 },
            size: TOOLTIP,
            viewport: VIEWPORT,
        });

        expect(placement.shiftX).toBe(0);
    });

    it("starts at the control's right edge on a page that reads right to left", () => {
        const placement = placeTooltip({
            anchor: { top: 8, left: 20, width: 48, height: 64 },
            size: TOOLTIP,
            viewport: VIEWPORT,
            rtl: true,
        });

        // It would start at 20 + 48 + 8 - 256 = -180: pushed to the margin.
        expect(placement.shiftX).toBe(188);
    });

    it("fits in a 320 px wide screen when the tooltip is as wide as the screen allows", () => {
        const placement = placeTooltip({
            anchor: { top: 8, left: 270, width: 40, height: 56 },
            size: { width: 304, height: 100 },
            viewport: { width: 320, height: 568 },
        });

        // It would start at 262 and end at 566. The shift ends it at 312 (320 less the margin) and starts it at 8.
        expect(placement.shiftX).toBe(-254);
    });
});
