// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { toastStore } from "../../Stores/ToastStoreSingleton";
import UndoToast from "./UndoToast.svelte";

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

describe("UndoToast", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;
    const onAction = vi.fn();

    beforeEach(() => {
        vi.useFakeTimers();
        document.body.append(target);
        component = mount(UndoToast, {
            target,
            props: { toastUuid: "undo-1", message: "Ana was blocked.", actionLabel: "Unblock", onAction },
        });
        flushSync();
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        target.replaceChildren();
        vi.useRealTimers();
        vi.mocked(toastStore.removeToast).mockReset();
        onAction.mockReset();
    });

    const toast = (): HTMLElement => target.querySelector(".toast-container") as HTMLElement;
    const actionButton = (): HTMLButtonElement =>
        target.querySelector('[data-testid="undo-toast-action"]') as HTMLButtonElement;
    const removed = (): boolean => vi.mocked(toastStore.removeToast).mock.calls.length > 0;

    it("offers one action, named by the specific verb, that is a plain button in the tab order", () => {
        const buttons = [...target.querySelectorAll(".toast-actions button")];

        expect(buttons).toHaveLength(1);
        expect(actionButton().textContent?.trim()).toBe("Unblock");
        expect(actionButton().getAttribute("tabindex")).toBeNull();
        expect(actionButton().hasAttribute("disabled")).toBe(false);
    });

    it("stays long enough to reach by keyboard: 10 s is not enough, 30 s is", () => {
        vi.advanceTimersByTime(10_500);
        expect(removed()).toBe(false);

        vi.advanceTimersByTime(19_600);
        expect(toastStore.removeToast).toHaveBeenCalledWith("undo-1");
    });

    it("pauses while the pointer is over it", () => {
        vi.advanceTimersByTime(25_000);
        toast().dispatchEvent(new Event("pointerenter"));

        vi.advanceTimersByTime(5 * 60 * 1000);

        expect(removed()).toBe(false);
    });

    it("pauses while the keyboard focus is on its action", () => {
        vi.advanceTimersByTime(25_000);
        actionButton().dispatchEvent(new FocusEvent("focusin", { bubbles: true }));

        vi.advanceTimersByTime(5 * 60 * 1000);

        expect(removed()).toBe(false);
    });

    it("never takes the way back away in the last second under the pointer: 2 s remain once it leaves", () => {
        vi.advanceTimersByTime(29_900);
        toast().dispatchEvent(new Event("pointerenter"));
        toast().dispatchEvent(new Event("pointerleave"));

        vi.advanceTimersByTime(1900);
        expect(removed()).toBe(false);
        vi.advanceTimersByTime(200);
        expect(removed()).toBe(true);
    });

    it("runs the way back and removes the toast when the action is pressed", () => {
        actionButton().click();

        expect(onAction).toHaveBeenCalledTimes(1);
        expect(toastStore.removeToast).toHaveBeenCalledWith("undo-1");
    });
});
