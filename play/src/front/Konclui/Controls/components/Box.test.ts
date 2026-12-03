// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { createRawSnippet, flushSync, mount, unmount } from "svelte";
import Box from "./Box.svelte";
import BoxPanel from "./BoxPanel.svelte";

const row = (text: string) => createRawSnippet(() => ({ render: () => `<p data-testid="content">${text}</p>` }));
const children = row("Body");

describe("Box", () => {
    let target: HTMLElement | undefined;
    let mounted: ReturnType<typeof mount> | undefined;

    function render(props: Record<string, unknown>): HTMLElement {
        target = document.createElement("div");
        document.body.append(target);
        mounted = mount(Box, { target, props: { children, ...props } });
        flushSync();
        const root = target.firstElementChild;
        if (!(root instanceof HTMLElement)) throw new Error("the box did not render an element");
        return root;
    }

    afterEach(async () => {
        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        target?.remove();
    });

    it("is the tray of the shared box: a plain div with its content and nothing else", () => {
        const box = render({});

        expect(box.tagName).toBe("DIV");
        expect(box.classList.contains("k-box")).toBe(true);
        expect(box.className.trim()).toBe("k-box");
        expect(box.hasAttribute("data-density")).toBe(false);
        expect(box.hasAttribute("aria-labelledby")).toBe(false);
        expect(box.querySelector(".k-box-header, .k-box-footer")).toBeNull();
        expect(box.querySelector("[data-testid='content']")?.textContent).toBe("Body");
    });

    it("is a section named by its heading when it has a title, in the heading level it is asked for", () => {
        const box = render({ title: "Camera", level: 4 });

        const heading = box.querySelector("h4.k-box-title");
        expect(box.tagName).toBe("SECTION");
        expect(heading?.textContent).toBe("Camera");
        expect(heading?.id).not.toBe("");
        expect(box.getAttribute("aria-labelledby")).toBe(heading?.id);
        expect(box.querySelector(".k-box-header")?.contains(heading ?? null)).toBe(true);
    });

    it("puts the heading at level 3 unless told otherwise", () => {
        const box = render({ title: "Camera" });

        expect(box.querySelector("h3.k-box-title")).not.toBeNull();
    });

    it("links its note to the box as the description, once", () => {
        const box = render({ title: "Camera", note: "Applies to every room." });

        const note = box.querySelector("p.k-box-note");
        expect(note?.textContent).toBe("Applies to every room.");
        expect(box.getAttribute("aria-describedby")).toBe(note?.id);
        expect(box.querySelectorAll(".k-box-note")).toHaveLength(1);
    });

    it("sets the density, the stacked join and the dense card only when asked", () => {
        const box = render({ density: "sm", stacked: true, dense: true });

        expect(box.getAttribute("data-density")).toBe("sm");
        expect(box.classList.contains("k-box-stacked")).toBe(true);
        expect(box.classList.contains("k-box-dense")).toBe(true);
    });

    it("draws the header, the content and the footer in that order, the bars on the tray", () => {
        const header = createRawSnippet(() => ({ render: () => '<button type="button">Reset</button>' }));
        const footer = createRawSnippet(() => ({ render: () => "<span>Saved</span>" }));
        const box = render({ title: "Camera", header, footer });

        const parts = [...box.children].map((part) => part.className || part.tagName);
        expect(parts).toEqual(["k-box-header", "P", "k-box-footer"]);
        expect(box.querySelector(".k-box-header button")?.textContent).toBe("Reset");
        expect(box.querySelector(".k-box-footer")?.textContent).toBe("Saved");
    });

    it("opens a header for a snippet alone, with no title to name the box", () => {
        const header = createRawSnippet(() => ({ render: () => "<span>Extra</span>" }));
        const box = render({ header });

        expect(box.tagName).toBe("DIV");
        expect(box.querySelector(".k-box-header")?.textContent?.trim()).toBe("Extra");
        expect(box.querySelector(".k-box-title")).toBeNull();
    });

    it("leaves the test id and the label to the caller", () => {
        const box = render({ "data-testid": "camera-box", "aria-label": "Camera" });

        expect(box.getAttribute("data-testid")).toBe("camera-box");
        expect(box.getAttribute("aria-label")).toBe("Camera");
    });
});

describe("BoxPanel", () => {
    let target: HTMLElement | undefined;
    let mounted: ReturnType<typeof mount> | undefined;

    afterEach(async () => {
        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        target?.remove();
    });

    it("is the card of the shared box and holds its content", () => {
        target = document.createElement("div");
        document.body.append(target);
        mounted = mount(BoxPanel, { target, props: { children, "data-testid": "panel" } });
        flushSync();

        const panel = target.firstElementChild;
        expect(panel?.className.trim()).toBe("k-box-panel");
        expect(panel?.getAttribute("data-testid")).toBe("panel");
        expect(panel?.querySelector("[data-testid='content']")?.textContent).toBe("Body");
    });
});
