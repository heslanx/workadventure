// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRawSnippet, flushSync, mount, unmount } from "svelte";
import MenuSurface from "./MenuSurface.svelte";

describe("MenuSurface", () => {
    const target = document.createElement("div");
    let mounted: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        target.remove();
    });

    it("supports roving arrow/Home/End navigation across enabled .k-menu-row items and restores anchor focus on Escape", () => {
        const anchor = document.createElement("button");
        anchor.textContent = "Menu";
        document.body.appendChild(anchor);
        anchor.focus();

        const onclose = vi.fn();
        mounted = mount(MenuSurface, {
            target,
            props: {
                anchor,
                animate: false,
                onclose,
                dataTestId: "chat-menu",
                children: createRawSnippet(() => ({
                    render: () => `<div>
                        <button type="button" role="menuitem" class="k-menu-row">Reply</button>
                        <button type="button" role="menuitem" class="k-menu-row" aria-disabled="true">Pin</button>
                        <button type="button" role="menuitem" class="k-menu-row">Copy</button>
                    </div>`,
                })),
            },
        });
        flushSync();

        const menu = target.querySelector<HTMLElement>('[data-testid="chat-menu"]');
        const rows = Array.from(menu?.querySelectorAll<HTMLButtonElement>(".k-menu-row") ?? []);
        expect(menu?.classList.contains("k-chrome")).toBe(true);
        expect(document.activeElement).toBe(rows[0]);

        menu?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
        expect(document.activeElement).toBe(rows[2]);

        menu?.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
        expect(document.activeElement).toBe(rows[0]);

        menu?.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
        expect(document.activeElement).toBe(rows[2]);

        menu?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        expect(onclose).toHaveBeenCalledTimes(1);
        expect(document.activeElement).toBe(anchor);
        anchor.remove();
    });
});
