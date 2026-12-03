// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { swipeDismiss } from "./swipeDismiss";

function pointerEvent(
    type: string,
    init: { clientY: number; pointerId?: number; button?: number; pointerType?: string },
): Event {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.assign(event, {
        clientY: init.clientY,
        pointerId: init.pointerId ?? 1,
        button: init.button ?? 0,
        pointerType: init.pointerType ?? "touch",
    });
    return event;
}

describe("swipeDismiss", () => {
    let sheet: HTMLDivElement;
    let handle: HTMLDivElement;
    let detach: void | (() => void);

    beforeEach(() => {
        sheet = document.createElement("div");
        handle = document.createElement("div");
        handle.className = "sheet-handle";
        sheet.appendChild(handle);
        document.body.appendChild(sheet);
    });

    afterEach(() => {
        if (typeof detach === "function") detach();
        detach = undefined;
        sheet.remove();
    });

    it("calls ondismiss when dragged downward past the threshold", () => {
        const ondismiss = vi.fn();
        detach = swipeDismiss({ ondismiss, thresholdPx: 60 })(sheet);

        handle.dispatchEvent(pointerEvent("pointerdown", { clientY: 100 }));
        sheet.dispatchEvent(pointerEvent("pointermove", { clientY: 185 }));
        expect(sheet.style.translate).toBe("0 85px");

        sheet.dispatchEvent(pointerEvent("pointerup", { clientY: 185 }));
        expect(ondismiss).toHaveBeenCalledOnce();
    });

    it("snaps back and skips dismiss when drag is small and slow or disabled", () => {
        const ondismiss = vi.fn();
        detach = swipeDismiss({ ondismiss, enabled: () => false, thresholdPx: 60 })(sheet);

        handle.dispatchEvent(pointerEvent("pointerdown", { clientY: 100 }));
        sheet.dispatchEvent(pointerEvent("pointermove", { clientY: 200 }));
        sheet.dispatchEvent(pointerEvent("pointerup", { clientY: 200 }));
        expect(ondismiss).not.toHaveBeenCalled();

        if (typeof detach === "function") detach();
        detach = swipeDismiss({ ondismiss, thresholdPx: 80, handleSelector: ".sheet-handle" })(sheet);

        // Drag outside handle selector is ignored.
        sheet.dispatchEvent(pointerEvent("pointerdown", { clientY: 100 }));
        sheet.dispatchEvent(pointerEvent("pointerup", { clientY: 220 }));
        expect(ondismiss).not.toHaveBeenCalled();
    });
});
