// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import PrefRow from "./PrefRow.svelte";

// What the end of a row says before the press: a chevron for a page of the dialog, an arrow out of a box for what
// opens outside it, a door for what leaves the office, nothing for an action. The glyph is for the eye and is hidden
// from assistive technology, so the kinds that cost something also carry a hint that is read as the row's description.

vi.mock("../../../../i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    const path = (keys: string[]): unknown =>
        new Proxy(() => keys.join("."), {
            get: (_target, key) => (typeof key === "string" ? path([...keys, key]) : undefined),
        });
    return { LL: readable(path([])), locale: readable("en-US") };
});

type Kind = "navigate" | "outside" | "leaves" | "action";
/** What a test gives a row: a kind, and either an action or an address. */
type Row = { kind: Kind; hint?: string; danger?: boolean; unavailable?: string } & (
    { onclick: () => void } | { href: string }
);

describe("a preference row", () => {
    const target = document.createElement("div");
    let mounted: ReturnType<typeof mount> | undefined;

    afterEach(async () => {
        const shown = mounted;
        mounted = undefined;
        if (shown) await unmount(shown);
        target.replaceChildren();
    });

    function show(props: Row): ReturnType<typeof mount> {
        document.body.append(target);
        mounted = mount(PrefRow, { target, props: { title: "Credits", ...props } });
        flushSync();
        return mounted;
    }

    const row = () => {
        const found = target.querySelector<HTMLElement>(".k-pref-row");
        if (!found) throw new Error("no row");
        return found;
    };
    const glyphs = () => [...row().querySelectorAll("svg")];
    const description = () => {
        const id = row().getAttribute("aria-describedby");
        return id === null ? undefined : (document.getElementById(id) ?? undefined);
    };

    /** The drawing at the end of a row of a kind. */
    function glyphOf(kind: Kind): string {
        show({ kind, onclick: vi.fn() });
        const [glyph] = glyphs();
        const drawing = glyph?.innerHTML ?? "";
        row().remove();
        return drawing;
    }

    it.each<Kind>(["navigate", "outside", "leaves"])(
        "ends the %s kind with one glyph that is hidden from assistive technology",
        (kind) => {
            show({ kind, onclick: vi.fn() });

            expect(glyphs()).toHaveLength(1);
            expect(glyphs()[0]?.getAttribute("aria-hidden")).toBe("true");
            expect(row().dataset.kind).toBe(kind);
        },
    );

    it("ends an action with nothing", () => {
        show({ kind: "action", onclick: vi.fn() });

        expect(glyphs()).toHaveLength(0);
        expect(row().dataset.kind).toBe("action");
    });

    it("draws a different glyph for a page of the dialog, for what opens outside it and for what leaves the office", () => {
        const drawings = [glyphOf("navigate"), glyphOf("outside"), glyphOf("leaves")];

        expect(drawings.every((drawing) => drawing !== "")).toBe(true);
        expect(new Set(drawings).size).toBe(3);
    });

    it.each([
        ["outside", "konclui.preferences.row.outside"],
        ["leaves", "konclui.preferences.row.leaves"],
    ] as const)("describes the %s kind in words, in a hidden element the row refers to", (kind, text) => {
        show({ kind, hint: "The map and its credits", onclick: vi.fn() });

        expect(description()?.textContent).toBe(text);
        expect(description()?.hasAttribute("hidden")).toBe(true);
        // The name still comes from the title and the hint: the description is not part of it.
        expect(row().querySelector("b")?.textContent).toBe("Credits");
        expect(row().querySelector("small")?.textContent).toBe("The map and its credits");
    });

    it.each<Kind>(["navigate", "action"])(
        "has no description for the %s kind, which costs nothing to find out",
        (kind) => {
            show({ kind, onclick: vi.fn() });

            expect(row().hasAttribute("aria-describedby")).toBe(false);
        },
    );

    it("runs its action when pressed", () => {
        const onclick = vi.fn();
        show({ kind: "action", onclick });

        row().click();

        expect(onclick).toHaveBeenCalledOnce();
    });

    it("takes the tone of an action that ends something with any kind", () => {
        show({ kind: "leaves", danger: true, onclick: vi.fn() });

        expect(row().classList.contains("danger")).toBe(true);
        expect(glyphs()).toHaveLength(1);
    });

    it("stays focusable and says why when it cannot act, and does nothing", () => {
        const onclick = vi.fn();
        show({ kind: "outside", hint: "Opens the window", unavailable: "Available during a conversation", onclick });

        row().click();

        expect(onclick).not.toHaveBeenCalled();
        expect(row().getAttribute("aria-disabled")).toBe("true");
        expect(row().hasAttribute("disabled")).toBe(false);
        expect(row().querySelector("small")?.textContent).toBe("Available during a conversation");
    });

    it("is a link that opens a new tab when it has an address, and says so like any row that opens outside", () => {
        show({ kind: "outside", href: "https://example.org/app", hint: "The approved version" });

        const link = row();
        expect(link.tagName).toBe("A");
        expect(link.getAttribute("href")).toBe("https://example.org/app");
        expect(link.getAttribute("target")).toBe("_blank");
        expect(link.getAttribute("rel")).toBe("noopener noreferrer");
        expect(glyphs()).toHaveLength(1);
        expect(description()?.textContent).toBe("konclui.preferences.row.outside");
    });

    it("gives the focus to its row on request, for a question that closes beside it", () => {
        const instance = show({ kind: "leaves", onclick: vi.fn() });

        (instance as { focus: () => void }).focus();

        expect(document.activeElement).toBe(row());
    });
});
