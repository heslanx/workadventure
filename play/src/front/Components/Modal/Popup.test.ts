// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRawSnippet, flushSync, mount, unmount } from "svelte";
import Popup from "./Popup.svelte";

const { modal, close } = vi.hoisted(() => ({
    modal: { onBeforeClose: undefined as (() => boolean) | undefined },
    close: vi.fn(),
}));
vi.mock("@wa-modals", () => ({ getModal: () => modal, modals: { close } }));
vi.mock("../../../i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    const path = (keys: string[]): unknown =>
        new Proxy((values?: unknown) => keys.join(".") + (values === undefined ? "" : JSON.stringify(values)), {
            get: (_target, key) => (typeof key === "string" ? path([...keys, key]) : undefined),
        });
    const LL = readable(path([]));
    return { LL, default: LL, locale: readable("en-US") };
});

const title = createRawSnippet(() => ({ render: () => "<h2>Remove the area</h2>" }));
const content = createRawSnippet(() => ({ render: () => "<p>This cannot be undone.</p>" }));
const action = createRawSnippet(() => ({
    render: () =>
        '<span><button type="button" data-testid="cancel">Keep the area</button><button type="button" data-testid="confirm">Remove the area</button></span>',
}));

describe("Popup (the shared dialog)", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;
    let opener: HTMLButtonElement;

    beforeEach(() => {
        // jsdom has no layout, so every element would count as hidden to the Tab handling.
        vi.spyOn(HTMLElement.prototype, "offsetParent", "get").mockReturnValue(document.body);
        document.body.append(target);
        opener = document.createElement("button");
        opener.textContent = "Open";
        document.body.append(opener);
        opener.focus();
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        target.replaceChildren();
        opener.remove();
        vi.restoreAllMocks();
        close.mockReset();
    });

    function show(props: Record<string, unknown> = {}): HTMLElement {
        component = mount(Popup, { target, props: { isOpen: true, title, content, action, ...props } });
        flushSync();
        return target.querySelector('[role="dialog"]') as HTMLElement;
    }

    it("is a modal dialog named by its title", () => {
        const dialog = show();

        expect(dialog.getAttribute("aria-modal")).toBe("true");
        const labelledBy = dialog.getAttribute("aria-labelledby");
        expect(target.querySelector(`#${labelledBy}`)?.textContent).toContain("Remove the area");
    });

    it("takes the shell's chrome, with no blur and no 1000 px fly", () => {
        const dialog = show();

        expect(dialog.classList.contains("k-chrome")).toBe(true);
        expect(dialog.className).not.toMatch(/bg-contrast\/95|backdrop-blur/);
    });

    it("moves the focus in on open, to the safe button of the footer", () => {
        show();

        expect(document.activeElement?.getAttribute("data-testid")).toBe("cancel");
    });

    it("gives the focus back to the control that opened it when it closes", async () => {
        show();
        const mounted = component as ReturnType<typeof mount>;
        component = undefined;

        await unmount(mounted);

        expect(document.activeElement).toBe(opener);
    });

    it("closes on Escape, without letting the key reach the game", () => {
        const dialog = show();
        const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
        const reachedPage = vi.fn();
        document.body.addEventListener("keydown", reachedPage);

        dialog.dispatchEvent(event);
        document.body.removeEventListener("keydown", reachedPage);

        expect(close).toHaveBeenCalledTimes(1);
        expect(event.defaultPrevented).toBe(true);
        expect(reachedPage).not.toHaveBeenCalled();
    });

    it("keeps Tab inside: forward from the last control and back from the first both wrap", () => {
        const dialog = show();
        const focusable = [...dialog.querySelectorAll<HTMLElement>("button")];
        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        last.focus();
        const forward = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
        last.dispatchEvent(forward);
        expect(forward.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(first);

        const backward = new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true });
        first.dispatchEvent(backward);
        expect(backward.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(last);
    });

    it("asks before closing over typed work: a second Escape means keep editing, never discard", () => {
        const dialog = show({ isDirty: () => true });

        expect(modal.onBeforeClose?.()).toBe(false);
        flushSync();
        expect(target.querySelector('[data-testid="popupDiscardConfirm"]')).not.toBeNull();

        dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
        flushSync();

        expect(target.querySelector('[data-testid="popupDiscardConfirm"]')).toBeNull();
        expect(close).not.toHaveBeenCalled();
    });
});
