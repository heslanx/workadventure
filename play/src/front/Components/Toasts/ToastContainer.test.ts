// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRawSnippet, flushSync, mount, unmount } from "svelte";
import { toastStore } from "../../Stores/ToastStoreSingleton";
import ToastContainer from "./ToastContainer.svelte";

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

const message = createRawSnippet(() => ({ render: () => "<span>The thing happened</span>" }));
const action = createRawSnippet(() => ({
    render: () => '<button type="button" data-testid="the-action">Undo</button>',
}));

describe("ToastContainer", () => {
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

    function show(props: Record<string, unknown> = {}): HTMLElement {
        component = mount(ToastContainer, {
            target,
            props: { extraClasses: "", theme: "secondary", toastUuid: "toast-1", children: message, ...props },
        });
        flushSync();
        const toast = target.querySelector<HTMLElement>(".toast-container");
        if (!toast) throw new Error("the toast is not on the page");
        return toast;
    }

    const removed = (): boolean => vi.mocked(toastStore.removeToast).mock.calls.length > 0;

    describe("material and motion", () => {
        it("takes the shell's chrome, not the translucent blurred panel of upstream", () => {
            const toast = show();

            expect(toast.classList.contains("k-chrome")).toBe(true);
            expect(toast.className).not.toMatch(/bg-contrast\/95|backdrop-blur/);
        });

        it("arrives from the end edge on the shell's surface transition, with no 900 px fly", () => {
            const toast = show();

            expect(toast.style.getPropertyValue("--k-enter-x")).toBe("16px");
            expect(toast.style.getPropertyValue("--k-enter-y")).toBe("0px");
        });

        it("draws the kind as an edge and as an icon, never as a separate bar beside the card", () => {
            const toast = show({ theme: "error" });

            expect(toast.querySelector(".toast-edge")).not.toBeNull();
            expect(toast.parentElement?.querySelectorAll(".toast-container")).toHaveLength(1);
        });

        it("colours the edge and the icon from the shell's status tokens, one per kind, not from raw hex", () => {
            const tokens: Record<string, [string, string]> = {
                error: ["bg-(--k-danger)", "text-(--k-danger-text)"],
                success: ["bg-(--k-success)", "text-(--k-success-text)"],
                secondary: ["bg-(--k-accent)", "text-(--k-accent)"],
            };
            for (const [theme, [edge, icon]] of Object.entries(tokens)) {
                const toast = show({ theme });
                expect(toast.querySelector(".toast-edge")?.classList.contains(edge)).toBe(true);
                expect(toast.querySelector(".toast-icon")?.classList.contains(icon)).toBe(true);
                if (component) unmount(component).catch((error: unknown) => console.error(error));
                component = undefined;
                target.replaceChildren();
            }
        });
    });

    describe("anatomy", () => {
        it("shows an icon per kind whose shape differs, hidden from assistive technology", () => {
            const shapes = new Set<string>();
            for (const theme of ["success", "error", "secondary"]) {
                const toast = show({ theme });
                const icon = toast.querySelector(".toast-icon");
                expect(icon?.getAttribute("aria-hidden")).toBe("true");
                shapes.add(icon?.innerHTML ?? "");
                if (component) unmount(component).catch((error: unknown) => console.error(error));
                component = undefined;
                target.replaceChildren();
            }

            expect(shapes.size).toBe(3);
        });

        it("leaves the icon out for a toast that draws its own", () => {
            const toast = show({ showIcon: false });

            expect(toast.querySelector(".toast-icon")).toBeNull();
        });

        it("renders a title and a description before the body", () => {
            const toast = show({ title: "Saved", description: "Everyone sees it now." });

            const text = toast.querySelector(".toast-message")?.textContent ?? "";
            expect(text.indexOf("Saved")).toBeLessThan(text.indexOf("Everyone sees it now."));
            expect(text.indexOf("Everyone sees it now.")).toBeLessThan(text.indexOf("The thing happened"));
        });

        it("has a close button with an accessible name and a 44 px hit area", () => {
            const toast = show();

            const close = toast.querySelector<HTMLButtonElement>('[data-testid="toast-close-button"]');
            expect(close?.getAttribute("aria-label")).toBe("notification.closeToast");
            expect(close?.classList.contains("hit-area-lg")).toBe(true);
            close?.click();
            expect(toastStore.removeToast).toHaveBeenCalledWith("toast-1");
        });

        it("keeps the actions out of the live region and gives them a 44 px target on a coarse pointer", () => {
            const toast = show({ buttons: action });

            const actions = toast.querySelector(".toast-actions");
            expect(actions?.contains(toast.querySelector('[data-testid="the-action"]'))).toBe(true);
            expect(toast.querySelector(".toast-message")?.contains(actions ?? null)).toBe(false);
            expect(actions?.className).toContain("[&_.btn]:pointer-coarse:min-h-11");
        });
    });

    describe("announcement", () => {
        it("is polite for information and success", () => {
            for (const theme of ["secondary", "success"]) {
                const toast = show({ theme });
                expect(toast.querySelector(".toast-message")?.getAttribute("role")).toBe("status");
                unmount(component as ReturnType<typeof mount>).catch((error: unknown) => console.error(error));
                component = undefined;
                target.replaceChildren();
            }
        });

        it("is an alert for an error", () => {
            const toast = show({ theme: "error" });

            expect(toast.querySelector(".toast-message")?.getAttribute("role")).toBe("alert");
        });
    });

    describe("time", () => {
        it("leaves by itself after its duration when it is only a notice", () => {
            show({ duration: 5000 });

            vi.advanceTimersByTime(4999);
            expect(removed()).toBe(false);
            vi.advanceTimersByTime(2);
            expect(toastStore.removeToast).toHaveBeenCalledWith("toast-1");
        });

        it("raises a short error to the floor of 10 s", () => {
            show({ theme: "error", duration: 2000 });

            vi.advanceTimersByTime(9999);
            expect(removed()).toBe(false);
            vi.advanceTimersByTime(2);
            expect(removed()).toBe(true);
        });

        it("never times out a failure that carries an action", () => {
            show({ theme: "error", duration: 5000, buttons: action });

            vi.advanceTimersByTime(10 * 60 * 1000);

            expect(removed()).toBe(false);
            expect(target.querySelector(".progress-bar")).toBeNull();
        });

        it("never times out a toast marked persistent, whatever its duration", () => {
            show({ theme: "error", duration: 5000, persistent: true });

            vi.advanceTimersByTime(10 * 60 * 1000);

            expect(removed()).toBe(false);
        });

        it("waits at least 30 s when it carries an action, long enough to reach it by keyboard", () => {
            show({ duration: 5000, buttons: action });

            vi.advanceTimersByTime(29_999);
            expect(removed()).toBe(false);
            vi.advanceTimersByTime(2);
            expect(removed()).toBe(true);
        });

        it("holds while the pointer is over it, and waits 2 s more once it leaves", () => {
            const toast = show({ duration: 5000 });

            vi.advanceTimersByTime(4900);
            toast.dispatchEvent(new Event("pointerenter"));
            vi.advanceTimersByTime(60_000);
            expect(removed()).toBe(false);

            toast.dispatchEvent(new Event("pointerleave"));
            vi.advanceTimersByTime(1999);
            expect(removed()).toBe(false);
            vi.advanceTimersByTime(2);
            expect(removed()).toBe(true);
        });

        it("holds while the keyboard focus is inside it", () => {
            const toast = show({ duration: 5000, buttons: action });
            const button = toast.querySelector<HTMLButtonElement>('[data-testid="the-action"]');

            vi.advanceTimersByTime(4000);
            button?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
            vi.advanceTimersByTime(10 * 60 * 1000);
            expect(removed()).toBe(false);

            button?.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: document.body }));
            vi.advanceTimersByTime(30_000);
            expect(removed()).toBe(true);
        });

        it("does not hold the countdown when the focus only moves between its own controls", () => {
            const toast = show({ duration: 5000, buttons: action });
            const button = toast.querySelector<HTMLButtonElement>('[data-testid="the-action"]');
            const close = toast.querySelector<HTMLButtonElement>('[data-testid="toast-close-button"]');

            button?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
            button?.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: close }));
            close?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
            vi.advanceTimersByTime(10 * 60 * 1000);

            expect(removed()).toBe(false);
        });
    });
});
