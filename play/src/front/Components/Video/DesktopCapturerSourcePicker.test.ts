// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, tick, unmount } from "svelte";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";
import DesktopCapturerSourcePicker from "./DesktopCapturerSourcePicker.svelte";

const { pickerResolve, showPicker } = vi.hoisted(() => ({
    pickerResolve: vi.fn(),
    showPicker: { value: true },
}));

vi.mock("../../Stores/ScreenSharingStore", async () => {
    const { writable } = await import("svelte/store");
    const visible = writable(true);
    return {
        desktopCapturerSourcePromiseResolve: pickerResolve,
        showDesktopCapturerSourcePicker: {
            subscribe: visible.subscribe,
            set: (val: boolean) => {
                showPicker.value = val;
                visible.set(val);
            },
        },
    };
});

describe("DesktopCapturerSourcePicker", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        vi.useFakeTimers();
        pickerResolve.mockReset();
        showPicker.value = true;
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        target.remove();
        target.innerHTML = "";
        delete (window as { WAD?: unknown }).WAD;
        vi.useRealTimers();
    });

    it("does not start the 1s polling interval when unmounted before the initial source query resolves", async () => {
        let resolveSources!: (sources: unknown[]) => void;
        const getDesktopCapturerSources = vi.fn(
            () =>
                new Promise<unknown[]>((resolve) => {
                    resolveSources = resolve;
                }),
        );
        (window as { WAD?: unknown }).WAD = { getDesktopCapturerSources };

        component = mount(DesktopCapturerSourcePicker, { target });
        flushSync();
        expect(getDesktopCapturerSources).toHaveBeenCalledTimes(1);

        const mounted = component;
        component = undefined;
        await unmount(mounted);

        resolveSources([{ id: "screen:0:0", name: "Screen 1", thumbnailURL: "" }]);
        await Promise.resolve();
        await Promise.resolve();

        await vi.advanceTimersByTimeAsync(5000);
        expect(getDesktopCapturerSources).toHaveBeenCalledTimes(1);
    });

    it("navigates tabs with ArrowRight/ArrowLeft/Home/End and cancels on Escape", async () => {
        const getDesktopCapturerSources = vi.fn().mockResolvedValue([
            { id: "screen:0:0", name: "Display 1", thumbnailURL: "" },
            { id: "window:1:0", name: "Browser Window", thumbnailURL: "" },
        ]);
        (window as { WAD?: unknown }).WAD = { getDesktopCapturerSources };

        component = mount(DesktopCapturerSourcePicker, { target });
        await Promise.resolve();
        await tick();
        flushSync();

        const tabs = target.querySelectorAll<HTMLButtonElement>('[role="tab"]');
        expect(tabs).toHaveLength(2);
        expect(tabs[0].getAttribute("aria-selected")).toBe("true");
        expect(target.textContent).toContain("Display 1");
        expect(target.textContent).not.toContain("Browser Window");

        tabs[0].focus();
        tabs[0].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
        await tick();
        flushSync();
        expect(document.activeElement).toBe(tabs[1]);
        expect(tabs[1].getAttribute("aria-selected")).toBe("true");
        expect(target.textContent).toContain("Browser Window");

        tabs[1].dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
        await tick();
        flushSync();
        expect(document.activeElement).toBe(tabs[0]);
        expect(tabs[0].getAttribute("aria-selected")).toBe("true");

        const dialog = target.querySelector<HTMLElement>('[role="dialog"]');
        dialog?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        expect(pickerResolve).toHaveBeenCalledWith(null);
        expect(showPicker.value).toBe(false);
    });

    it("shows an error alert with retry when loading sources fails", async () => {
        const getDesktopCapturerSources = vi
            .fn()
            .mockRejectedValueOnce(new Error("Permission required"))
            .mockResolvedValueOnce([{ id: "screen:0:0", name: "Display 1", thumbnailURL: "" }]);
        (window as { WAD?: unknown }).WAD = { getDesktopCapturerSources };

        component = mount(DesktopCapturerSourcePicker, { target });
        await Promise.resolve();
        await Promise.resolve();
        await tick();
        flushSync();

        const alert = target.querySelector('[role="alert"]');
        expect(alert?.textContent).toContain("Permission required");
        const retry = alert?.querySelector("button");
        expect(retry?.textContent?.trim()).toBe("Try again");

        retry?.click();
        await Promise.resolve();
        await Promise.resolve();
        await tick();
        flushSync();

        expect(target.querySelector('[role="alert"]')).toBeNull();
        expect(target.textContent).toContain("Display 1");
    });
});
