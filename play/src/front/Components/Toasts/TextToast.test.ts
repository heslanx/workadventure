// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { toastStore } from "../../Stores/ToastStoreSingleton";
import TextToast from "./TextToast.svelte";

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

describe("TextToast", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        vi.useFakeTimers();
        document.body.append(target);
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        target.replaceChildren();
        vi.useRealTimers();
        vi.mocked(toastStore.removeToast).mockReset();
    });

    function show(props: Record<string, unknown>): void {
        component = mount(TextToast, {
            target,
            props: { message: "Could not copy the link.", toastUuid: "t-1", ...props },
        });
        flushSync();
    }

    it("keeps a failure on screen until it is closed: a toast alone must not be the only trace of it", () => {
        show({});

        vi.advanceTimersByTime(10 * 60 * 1000);

        expect(toastStore.removeToast).not.toHaveBeenCalled();
        expect(target.querySelector('[data-testid="toast-close-button"]')).not.toBeNull();
        expect(target.querySelector(".toast-message")?.getAttribute("role")).toBe("alert");
    });

    it("lets a caller opt a failure back into a timer", () => {
        show({ persistent: false, duration: 12_000 });

        vi.advanceTimersByTime(12_100);

        expect(toastStore.removeToast).toHaveBeenCalledWith("t-1");
    });

    it("lets a success leave by itself", () => {
        show({ theme: "success", duration: 4000 });

        vi.advanceTimersByTime(4100);

        expect(toastStore.removeToast).toHaveBeenCalledWith("t-1");
        expect(target.querySelector(".toast-message")?.getAttribute("role")).toBe("status");
    });
});
