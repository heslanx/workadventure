// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRawSnippet, flushSync, mount, unmount } from "svelte";
import HelpTooltip from "./HelpTooltip.svelte";

vi.mock("../../WebRtc/DeviceUtils", () => ({ isMac: () => false }));
vi.mock("../../../i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    const path = (keys: string[]): unknown =>
        new Proxy((values?: unknown) => keys.join(".") + (values === undefined ? "" : JSON.stringify(values)), {
            get: (_target, key) => (typeof key === "string" ? path([...keys, key]) : undefined),
        });
    const LL = readable(path([]));
    return { LL, default: LL, locale: readable("en-US") };
});

describe("HelpTooltip", () => {
    // The control the tooltip is a child of.
    const trigger = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;
    let triggerTop = 0;

    beforeEach(() => {
        document.body.append(trigger);
        triggerTop = 0;
        vi.spyOn(trigger, "getBoundingClientRect").mockImplementation(
            () =>
                ({ top: triggerTop, left: 400, width: 48, height: 64, right: 448, bottom: triggerTop + 64 }) as DOMRect,
        );
        // jsdom has no layout: give the tooltip the size it would have.
        vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(120);
        vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(256);
        vi.stubGlobal("innerHeight", 800);
        vi.stubGlobal("innerWidth", 1280);
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        trigger.replaceChildren();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    function show(props: Record<string, unknown> = {}): HTMLElement | null {
        component = mount(HelpTooltip, { target: trigger, props });
        flushSync();
        return trigger.querySelector<HTMLElement>('[role="tooltip"]');
    }

    describe("placement", () => {
        it("opens below a control that has room under it", () => {
            triggerTop = 8;

            expect(show({ title: "People" })?.dataset.side).toBe("bottom");
        });

        it("opens above a control on the bottom edge: the dock is not covered by its own help, off the screen", () => {
            triggerTop = 722;

            const tooltip = show({ title: "Microphone" });

            expect(tooltip?.dataset.side).toBe("top");
            expect(tooltip?.style.bottom).toContain("100%");
            expect(tooltip?.style.top).toBe("");
        });

        it("no longer pins itself 70 px from the top of whatever it sits in", () => {
            triggerTop = 8;

            const tooltip = show({ title: "People" });

            expect(tooltip?.className).not.toContain("top-[70px]");
        });
    });

    describe("content", () => {
        it("draws nothing when there is nothing to say: no filler default", () => {
            expect(show()).toBeNull();
            expect(trigger.textContent).not.toMatch(/lorem|Find people and navigate/i);
        });

        it("shows the title and shortcut it is given, and no description block when it has none", () => {
            const tooltip = show({ title: "Microphone", shortcuts: ["ctrl", "m"] });

            expect(tooltip?.textContent).toContain("Microphone");
            expect(tooltip?.textContent).toContain("m");
            expect(tooltip?.querySelector(".opacity-80.text-xs:not(.flex)")).toBeNull();
        });

        it("writes its description in roman type, the only italic text of the chrome is gone", () => {
            const tooltip = show({ title: "Microphone", desc: "Turn your voice on or off." });

            expect(tooltip?.textContent).toContain("Turn your voice on or off.");
            expect(tooltip?.innerHTML).not.toContain("italic");
        });

        it("can be pointed at by the control that owns it", () => {
            const tooltip = show({ title: "Camera", id: "camera-help" });

            expect(tooltip?.id).toBe("camera-help");
            expect(tooltip?.getAttribute("role")).toBe("tooltip");
        });

        it("renders a caller snippet", () => {
            const children = createRawSnippet(() => ({ render: () => '<p data-testid="extra">More</p>' }));

            const tooltip = show({ children });

            expect(tooltip?.querySelector('[data-testid="extra"]')).not.toBeNull();
        });
    });

    describe("dismissal", () => {
        it("goes away on Escape, so it never keeps covering what is under it", () => {
            triggerTop = 8;
            show({ title: "People" });

            window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
            flushSync();

            expect(trigger.querySelector('[role="tooltip"]')).toBeNull();
        });

        it("does not capture the pointer: the control under it keeps working", () => {
            triggerTop = 8;

            expect(show({ title: "People" })?.classList.contains("pointer-events-none")).toBe(true);
        });
    });
});
