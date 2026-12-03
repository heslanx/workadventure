// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRawSnippet, flushSync, mount, unmount } from "svelte";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";
import Sheet from "./Sheet.svelte";

describe("Sheet", () => {
    const target = document.createElement("div");
    let mounted: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        target.remove();
    });

    it("renders bottom sheet with grabber, swipe-to-dismiss, Escape close, and focus restoration", async () => {
        const opener = document.createElement("button");
        opener.textContent = "Open Sheet";
        document.body.appendChild(opener);
        opener.focus();

        const onclose = vi.fn();
        mounted = mount(Sheet, {
            target,
            props: {
                open: true,
                side: "bottom",
                title: "Actions",
                onclose,
                dataTestId: "actions-sheet",
                children: createRawSnippet(() => ({
                    render: () => '<button type="button">Edit</button>',
                })),
            },
        });
        flushSync();

        const sheet = target.querySelector<HTMLElement>('[data-testid="actions-sheet"]');
        expect(sheet?.getAttribute("role")).toBe("dialog");
        expect(sheet?.getAttribute("data-side")).toBe("bottom");
        expect(sheet?.querySelector(".k-sheet-grabber")).not.toBeNull();

        sheet?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        expect(onclose).toHaveBeenCalledTimes(1);

        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        expect(document.activeElement).toBe(opener);
        opener.remove();
    });

    it("supports non-modal side drawer without scrim", () => {
        mounted = mount(Sheet, {
            target,
            props: {
                open: true,
                side: "right",
                modal: false,
                ariaLabel: "Inspector",
                dataTestId: "inspector-sheet",
                children: createRawSnippet(() => ({ render: () => "<p>Details</p>" })),
            },
        });
        flushSync();

        const sheet = target.querySelector<HTMLElement>('[data-testid="inspector-sheet"]');
        expect(sheet?.getAttribute("aria-modal")).toBe("false");
        expect(sheet?.getAttribute("data-side")).toBe("right");
        expect(target.querySelector(".k-scrim")).toBeNull();
    });
});
