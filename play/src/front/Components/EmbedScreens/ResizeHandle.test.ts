// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount, tick, unmount } from "svelte";
import { writable } from "svelte/store";
import ResizeHandle from "./ResizeHandle.svelte";

vi.mock("../../../i18n/i18n-svelte", () => ({
    default: writable({
        a11y: { compResizeCameras: () => "Resize cameras" },
        video: { click_and_drag_to_resize: () => "Click and drag to resize" },
    }),
}));

let component: ReturnType<typeof mount> | undefined;
afterEach(async () => {
    const mountedComponent = component;
    component = undefined;
    if (mountedComponent) await unmount(mountedComponent);
    document.body.replaceChildren();
});

describe("camera resize handle", () => {
    it("keeps a small visible grip with a larger touch target and clear focus", async () => {
        component = mount(ResizeHandle, {
            target: document.body,
            props: {
                minHeight: 100,
                maxHeight: 500,
                onResize: vi.fn(),
                onResizeEnd: vi.fn(),
                dataTestid: "resize-handle",
            },
        });
        await tick();
        const handle = document.querySelector<HTMLElement>('[role="separator"]');
        if (!handle) throw new Error("Missing resize handle");
        expect(handle.classList.contains("hover:bg-white/90")).toBe(true);
        expect(handle.classList.contains("focus-visible:bg-white/90")).toBe(true);
        expect(handle.classList.contains("focus-visible:outline-2")).toBe(true);

        // jsdom does not lay out pseudo-elements, so inspect the declared dimensions of their hit area.
        const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "ResizeHandle.svelte"), "utf8");
        const grip = source.match(/\.drag-handle\s*\{([^}]*)\}/)?.[1] ?? "";
        const hitArea = source.match(/\.drag-handle:after\s*\{([^}]*)\}/)?.[1] ?? "";
        expect(grip).toMatch(/width:\s*28px/);
        expect(grip).toMatch(/height:\s*3px/);
        const inset = Number(hitArea.match(/inset:\s*-(\d+)px/)?.[1]);
        expect(28 + 2 * inset).toBeGreaterThanOrEqual(44);
        expect(3 + 2 * inset).toBeGreaterThanOrEqual(44);
    });

    it("supports keyboard, mouse and touch resizing within the permitted range", async () => {
        const onResize = vi.fn();
        const onResizeEnd = vi.fn();
        component = mount(ResizeHandle, {
            target: document.body,
            props: { minHeight: 100, maxHeight: 500, onResize, onResizeEnd, dataTestid: "resize-handle" },
        });
        await tick();
        const handle = document.querySelector<HTMLElement>('[role="separator"]');
        if (!handle) throw new Error("Missing resize handle");
        Object.defineProperty(handle, "offsetTop", { value: 200 });

        handle.focus();
        handle.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
        expect(onResize).toHaveBeenLastCalledWith(220);
        handle.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowDown", bubbles: true }));
        expect(onResizeEnd).toHaveBeenCalledTimes(1);

        handle.dispatchEvent(new MouseEvent("mousedown", { clientY: 200, bubbles: true }));
        document.dispatchEvent(new MouseEvent("mousemove", { clientY: 600, bubbles: true }));
        expect(onResize).toHaveBeenLastCalledWith(500);
        document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
        expect(onResizeEnd).toHaveBeenCalledTimes(2);

        const touchStart = new Event("touchstart", { bubbles: true });
        Object.defineProperty(touchStart, "touches", { value: [{ clientY: 200 }] });
        handle.dispatchEvent(touchStart);
        const touchMove = new Event("touchmove", { bubbles: true });
        Object.defineProperty(touchMove, "touches", { value: [{ clientY: 100 }] });
        document.dispatchEvent(touchMove);
        expect(onResize).toHaveBeenLastCalledWith(100);
        document.dispatchEvent(new Event("touchend", { bubbles: true }));
        expect(onResizeEnd).toHaveBeenCalledTimes(3);
    });
});
