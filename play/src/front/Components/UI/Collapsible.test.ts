// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRawSnippet, flushSync, mount, unmount } from "svelte";
import Collapsible from "./Collapsible.svelte";

describe("Collapsible", () => {
    const target = document.createElement("div");
    let mounted: ReturnType<typeof mount> | undefined;

    afterEach(async () => {
        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        target.replaceChildren();
    });

    it("uses a real button trigger with aria-expanded, .k-turn chevron, and .k-disclosure body", () => {
        const ontoggle = vi.fn();
        mounted = mount(Collapsible, {
            target,
            props: {
                title: "Members",
                ontoggle,
                dataTestId: "members-collapsible",
                children: createRawSnippet(() => ({ render: () => "<p>Alice</p>" })),
            },
        });
        flushSync();

        const button = target.querySelector<HTMLButtonElement>("button");
        const disclosure = target.querySelector<HTMLElement>(".k-disclosure");
        const body = target.querySelector<HTMLElement>(".k-disclosure-body");
        const turn = target.querySelector<HTMLElement>(".k-turn");

        expect(button?.getAttribute("aria-expanded")).toBe("false");
        expect(button?.getAttribute("aria-controls")).toBe(disclosure?.id);
        expect(disclosure?.classList.contains("is-open")).toBe(false);
        expect(Boolean(body?.inert || body?.hasAttribute("inert"))).toBe(true);
        expect(turn?.classList.contains("is-open")).toBe(false);

        button?.click();
        flushSync();

        expect(ontoggle).toHaveBeenCalledWith(true);
        expect(button?.getAttribute("aria-expanded")).toBe("true");
        expect(disclosure?.classList.contains("is-open")).toBe(true);
        expect(Boolean(body?.inert || body?.hasAttribute("inert"))).toBe(false);
        expect(turn?.classList.contains("is-open")).toBe(true);
    });
});
