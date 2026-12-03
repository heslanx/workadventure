// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRawSnippet, flushSync, mount, unmount } from "svelte";
import { writable } from "svelte/store";
import ActionBarButton from "./ActionBarButton.svelte";

vi.mock("../../Stores/MenuStore", () => ({ helpTextDisabledStore: writable(false) }));
vi.mock("../Tooltip/HelpTooltip.svelte", () => ({ default: () => undefined }));

type Props = Partial<Parameters<typeof ActionBarButton>[1]>;

describe("ActionBarButton on the bar", () => {
    const target = document.createElement("div");
    let mounted: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        document.body.append(target);
    });

    afterEach(async () => {
        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        target.remove();
        target.replaceChildren();
    });

    function draw(props: Props): HTMLButtonElement {
        mounted = mount(ActionBarButton, {
            target,
            props: {
                ariaLabel: "Microphone",
                children: createRawSnippet(() => ({ render: () => "<i></i>" })),
                ...props,
            },
        });
        flushSync();
        const button = target.querySelector("button");
        if (button === null) throw new Error("the button was not drawn");
        return button;
    }

    // The shell's rule for a selected control is the mint fill with dark ink (`.bg-secondary` on a button, which
    // konclui.css gives the dark ink); the dock's buttons are not `.k-control`, so the rule has to be carried here.
    const mint = (button: HTMLButtonElement) => button.classList.contains("bg-secondary");

    it("gives a toggle that is on the mint fill the shell gives a selected control, and says it is pressed", () => {
        const button = draw({ pressed: true });

        expect(button.getAttribute("aria-pressed")).toBe("true");
        expect(mint(button)).toBe(true);
        expect(button.classList.contains("hover:bg-secondary-800")).toBe(true);
        expect(button.classList.contains("cursor-pointer")).toBe(true);
    });

    it("leaves a toggle that is off with no fill, and says it is not pressed", () => {
        const button = draw({ pressed: false });

        expect(button.getAttribute("aria-pressed")).toBe("false");
        expect(mint(button)).toBe(false);
        expect(button.classList.contains("hover:bg-white/10")).toBe(true);
    });

    it("leaves a button that is no toggle with no fill and no pressed state", () => {
        const button = draw({});

        expect(button.hasAttribute("aria-pressed")).toBe(false);
        expect(mint(button)).toBe(false);
    });

    it("keeps the fill of a toggle held off by the user's status, which is dimmed and not on", () => {
        const button = draw({ pressed: true, statusDot: "#e9c84e" });

        expect(mint(button)).toBe(false);
    });

    it("keeps the fill a state or a map script gives a button that is pressed too", () => {
        const live = draw({ pressed: true, state: "live" });
        expect(live.classList.contains("bg-success")).toBe(true);
        expect(mint(live)).toBe(false);
    });

    it("draws an open menu's button with the same mint, as it did", () => {
        const button = draw({ state: "active" });

        expect(mint(button)).toBe(true);
    });

    it("marks the on toggle with an outline under forced colours, where the fill is dropped", () => {
        const button = draw({ pressed: true });

        expect(button.classList.contains("forced-colors:outline-2")).toBe(true);
    });
});
