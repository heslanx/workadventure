import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The style blocks of the shell's own components (Shell, Focus, MapTools, Reactions) say two things the owner asked for.
// A hover fill is drawn only where there is a pointer to hover, or a tap would leave it behind on a phone. And a radius
// that is the value of a token is written as the token (`--k-radius-control` is 10 px, `--k-radius-row` 6 px). jsdom runs
// no media query and no cascade, so both are pinned on the rules as written.
const konclui = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (path: string) => readFileSync(resolve(konclui, path), "utf8");

const components = {
    "Shell/components/Frame.svelte": read("Shell/components/Frame.svelte"),
    "Shell/components/Dock.svelte": read("Shell/components/Dock.svelte"),
    "Focus/components/FocusChip.svelte": read("Focus/components/FocusChip.svelte"),
    "MapTools/components/MapToolButton.svelte": read("MapTools/components/MapToolButton.svelte"),
    "Reactions/components/EmoteSection.svelte": read("Reactions/components/EmoteSection.svelte"),
};

interface Rule {
    readonly media: string | undefined;
    readonly selector: string;
    readonly body: string;
}

/** Every rule of a component's style block with the media query it sits in: a walk over the braces, comments dropped first. */
function rulesOf(source: string): Rule[] {
    const start = source.indexOf("<style>");
    if (start === -1) return [];
    const style = source.slice(start + "<style>".length, source.indexOf("</style>"));
    const found: Rule[] = [];
    const preludes: string[] = [];
    let text = "";
    for (const character of style.replace(/\/\*[\s\S]*?\*\//g, "")) {
        if (character === "{") {
            preludes.push(text.trim());
            text = "";
        } else if (character === "}") {
            const selector = preludes.pop() ?? "";
            const media = preludes.find((prelude) => prelude.startsWith("@media"))?.replace(/^@media\s*/, "");
            if (!selector.startsWith("@")) found.push({ media, selector, body: text });
            text = "";
        } else {
            text += character;
        }
    }
    return found;
}

describe("the shell's own style blocks", () => {
    describe.each(Object.entries(components))("%s", (_name, source) => {
        const rules = rulesOf(source);

        it("draws a hover fill only inside a (hover: hover) query", () => {
            const ungated = rules.filter((rule) => /:hover/.test(rule.selector) && rule.media !== "(hover: hover)");

            expect(ungated.map((rule) => rule.selector)).toEqual([]);
        });

        it("uses no Tailwind hover utility in its markup, which would not wait for a pointer that can hover", () => {
            const markup = source.slice(0, source.indexOf("<style>") === -1 ? undefined : source.indexOf("<style>"));

            expect(markup).not.toMatch(/(?<![-\w])(?:group-)?hover:/);
        });

        it("writes the radii of 6 px and 10 px as the tokens, `--k-radius-row` and `--k-radius-control`", () => {
            const raw = rules.flatMap((rule) =>
                [...rule.body.matchAll(/(?:^|[;\s])border-radius:\s*([^;]+);/g)]
                    .map((match) => match[1].trim())
                    .filter((value) => value === "6px" || value === "10px"),
            );

            expect(raw).toEqual([]);
        });
    });

    it("has the dock's controls, its profile and its media chevron on the control radius", () => {
        const dock = rulesOf(components["Shell/components/Dock.svelte"]);
        const radii = dock
            .filter((rule) => /\.media-settings|\.dock-profile\s*$/.test(rule.selector))
            .map((rule) => /border-radius:\s*([^;]+);/.exec(rule.body)?.[1].trim())
            .filter((value) => value !== undefined);

        expect(radii.length).toBeGreaterThan(0);
        expect(radii.every((value) => value === "var(--k-radius-control)")).toBe(true);
    });

    it("keeps the dock's off-device and chevron hovers, only behind the hover query", () => {
        const dock = rulesOf(components["Shell/components/Dock.svelte"]);

        expect(dock.find((rule) => rule.selector.trim() === ".media-settings:hover")?.media).toBe("(hover: hover)");
        expect(dock.find((rule) => /button\.bg-danger:hover/.test(rule.selector))?.media).toBe("(hover: hover)");
    });

    it("keeps the focus chip's action hover, only behind the hover query", () => {
        const chip = rulesOf(components["Focus/components/FocusChip.svelte"]);

        expect(chip.find((rule) => rule.selector.trim() === ".action:hover")?.media).toBe("(hover: hover)");
    });

    it("draws the rail's key cap, badges, buttons and logo on the radius tokens", () => {
        const frame = rulesOf(components["Shell/components/Frame.svelte"]);
        const radiusOf = (selector: string) =>
            frame
                .filter((rule) => rule.selector.split(",").some((part) => part.trim() === selector))
                .map((rule) => /border-radius:\s*([^;]+);/.exec(rule.body)?.[1].trim())
                .find((value) => value !== undefined);

        expect(radiusOf(".rail button")).toBe("var(--k-radius-control)");
        expect(radiusOf(".rail-name kbd")).toBe("var(--k-radius-row)");
        expect(radiusOf(".unread")).toBe("var(--k-radius-pill)");
        expect(radiusOf(".logo-slot .logo")).toBe("var(--k-radius-pill)");
    });
});
