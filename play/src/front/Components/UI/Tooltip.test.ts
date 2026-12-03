// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRawSnippet, flushSync, mount, unmount } from "svelte";
import Tooltip from "./Tooltip.svelte";

describe("UI/Tooltip", () => {
    const target = document.createElement("div");
    let mounted: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        vi.useFakeTimers();
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        target.remove();
        vi.useRealTimers();
    });

    it("opens on focus and hover, exposes role=tooltip + aria-describedby, and closes on Escape", async () => {
        mounted = mount(Tooltip, {
            target,
            props: {
                text: "Open preferences",
                delayMs: 120,
                dataTestId: "prefs-tooltip",
                children: createRawSnippet(() => ({ render: () => '<button type="button">Prefs</button>' })),
            },
        });
        flushSync();

        const wrapper = target.querySelector<HTMLElement>("div.relative");
        const tooltip = target.querySelector<HTMLElement>('[data-testid="prefs-tooltip"]');
        expect(tooltip?.getAttribute("role")).toBe("tooltip");
        expect(tooltip?.getAttribute("data-state")).toBe("closed");

        wrapper?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
        flushSync();
        expect(tooltip?.getAttribute("data-state")).toBe("open");
        expect(wrapper?.getAttribute("aria-describedby")).toBe(tooltip?.id);

        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        flushSync();
        expect(tooltip?.getAttribute("data-state")).toBe("closed");

        wrapper?.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
        await vi.advanceTimersByTimeAsync(120);
        flushSync();
        expect(tooltip?.getAttribute("data-state")).toBe("open");

        wrapper?.dispatchEvent(new MouseEvent("mouseleave", { bubbles: true }));
        flushSync();
        expect(tooltip?.getAttribute("data-state")).toBe("closed");
    });
});
