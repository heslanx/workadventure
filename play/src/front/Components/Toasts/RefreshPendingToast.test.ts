// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { toastStore } from "../../Stores/ToastStoreSingleton";
import RefreshPendingToast from "./RefreshPendingToast.svelte";

vi.mock("../../Stores/ToastStoreSingleton", () => ({
    toastStore: { removeToast: vi.fn(), addToast: vi.fn() },
}));
vi.mock("../../../i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    const path = (keys: string[]): unknown =>
        new Proxy((values?: unknown) => keys.join(".") + (values === undefined ? "" : JSON.stringify(values)), {
            get: (_target, key) => (typeof key === "string" ? path([...keys, key]) : undefined),
        });
    const LL = readable(path([]));
    return { LL, default: LL, locale: readable("en-US") };
});

describe("RefreshPendingToast", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;
    const reload = vi.fn();
    const realLocation = window.location;

    beforeEach(() => {
        vi.useFakeTimers();
        Object.defineProperty(window, "location", { configurable: true, value: { ...realLocation, reload } });
        document.body.append(target);
        component = mount(RefreshPendingToast, { target, props: { toastUuid: "map-refresh-pending" } });
        flushSync();
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        target.replaceChildren();
        Object.defineProperty(window, "location", { configurable: true, value: realLocation });
        vi.useRealTimers();
        reload.mockReset();
        vi.mocked(toastStore.removeToast).mockReset();
    });

    it("says what is pending and offers one way to reload, by name", () => {
        expect(target.querySelector(".toast-message")?.textContent).toContain("refreshPrompt.pendingTitle");
        const buttons = target.querySelectorAll(".toast-actions button");
        expect(buttons).toHaveLength(1);
        expect(buttons[0].textContent?.trim()).toBe("refreshPrompt.reloadNow");
    });

    it("stays until it is closed: the member chose to wait, and nothing times it out", () => {
        vi.advanceTimersByTime(60 * 60 * 1000);

        expect(toastStore.removeToast).not.toHaveBeenCalled();
        expect(target.querySelector('[data-testid="toast-close-button"]')).not.toBeNull();
    });

    it("reloads the page from the action", () => {
        target.querySelector<HTMLButtonElement>('[data-testid="refresh-pending-reload-now"]')?.click();

        expect(reload).toHaveBeenCalledTimes(1);
    });
});
