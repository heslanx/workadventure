// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRawSnippet, flushSync, mount, unmount } from "svelte";
import PopUpContainer from "./PopUpContainer.svelte";

const children = createRawSnippet(() => ({ render: () => "<span>Someone wants to talk</span>" }));
const buttons = createRawSnippet(() => ({ render: () => '<button type="button">Accept</button>' }));

describe("PopUpContainer", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        target.replaceChildren();
    });

    function show(props: Record<string, unknown> = {}): HTMLElement {
        document.body.append(target);
        component = mount(PopUpContainer, { target, props: { children, buttons, ...props } });
        flushSync();
        return target.querySelector(".popup-container") as HTMLElement;
    }

    it("takes the shell's chrome instead of a translucent blurred card", () => {
        const popup = show();

        expect(popup.classList.contains("k-chrome")).toBe(true);
        expect(popup.className).not.toMatch(/bg-contrast\/95|backdrop-blur/);
    });

    it("keeps the hooks that the end-to-end tests and the callers use", () => {
        const popup = show({ extraClasses: "my-popup" });

        expect(popup.classList.contains("popup-container")).toBe(true);
        expect(popup.classList.contains("my-popup")).toBe(true);
    });

    it("is not wider than the screen at 320 px: it may shrink to the viewport and the text wraps", () => {
        const popup = show();

        expect(popup.classList.contains("max-w-full")).toBe(true);
    });

    it("answers Enter on the focused popup when it is a button, and not Enter inside its own controls", () => {
        const onclick = vi.fn();
        const popup = show({ onclick });

        popup.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
        target.querySelector("button")?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));

        expect(popup.getAttribute("role")).toBe("button");
        expect(popup.getAttribute("tabindex")).toBe("0");
        expect(onclick).toHaveBeenCalledTimes(1);
    });
});
