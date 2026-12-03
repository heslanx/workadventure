import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// What the dialog's stylesheet says about hover, forced colours, the font and the radii. No stylesheet is applied and
// nothing is laid out here, so this reads the rules as text; how they look under a pointer that hovers, under forced
// colours or on a phone is for a browser.
describe("the stylesheet of the preferences dialog", () => {
    const dialog = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "PreferencesDialog.svelte"), "utf8");
    const styles = dialog.slice(dialog.indexOf("<style>") + "<style>".length).replace(/\/\*[\s\S]*?\*\//g, "");

    interface Rule {
        /** The selector list. */
        head: string;
        /** The declarations. */
        body: string;
        /** The at-rules around it, such as `@media (hover: hover)`. */
        within: string[];
    }

    /** The style rules of a stylesheet, each with the at-rules it sits in. Nothing here nests one rule in another. */
    function rulesOf(css: string): Rule[] {
        const rules: Rule[] = [];
        const open: { head: string; from: number }[] = [];
        let headFrom = 0;
        for (let index = 0; index < css.length; index++) {
            if (css[index] === "{") {
                open.push({ head: css.slice(headFrom, index).trim(), from: index + 1 });
                headFrom = index + 1;
            } else if (css[index] === "}") {
                const closed = open.pop();
                if (closed && !closed.head.startsWith("@")) {
                    rules.push({
                        head: closed.head,
                        body: css.slice(closed.from, index),
                        within: open.map((entry) => entry.head).filter((head) => head.startsWith("@")),
                    });
                }
                headFrom = index + 1;
            }
        }
        return rules;
    }

    const rules = rulesOf(styles);
    const selectors = (rule: Rule) => rule.head.split(",").map((part) => part.trim());
    /** The rules that apply under a condition, such as `(forced-colors: active)`. */
    const under = (condition: string) => rules.filter((rule) => rule.within.some((head) => head.includes(condition)));
    /** Whether a rule of `within` that has the selector says the declaration. A selector can be in several rules. */
    const says = (within: Rule[], selector: string, declaration: string) =>
        within.some(
            (rule) => selectors(rule).includes(selector) && rule.body.replace(/\s+/g, " ").includes(declaration),
        );

    it("reads its own rules: it finds the dialog's box and its tabs", () => {
        expect(rules.some((rule) => selectors(rule).includes(".k-prefs"))).toBe(true);
        expect(rules.some((rule) => selectors(rule).includes('[role="tab"]'))).toBe(true);
    });

    describe("hover", () => {
        it("fills a control only under a pointer that hovers, so that a tap does not leave the fill on it", () => {
            const hovered = rules.filter((rule) => rule.head.includes(":hover"));

            expect(hovered.length).toBeGreaterThanOrEqual(8);
            expect(hovered.filter((rule) => !rule.within.some((head) => head.includes("(hover: hover)")))).toEqual([]);
        });

        it("covers the tabs, the close button, the rows, the options and the buttons", () => {
            const gated = under("(hover: hover)").flatMap(selectors).join(" ");

            for (const part of [
                '[role="tab"]:hover',
                ".k-prefs-close:hover",
                ".k-pref-row:hover",
                ".k-pref-seg button:hover",
                ".k-pref-button:hover",
                ".k-pref-play:hover",
            ]) {
                expect(gated).toContain(part);
            }
        });
    });

    describe("forced colours", () => {
        const forced = () => under("(forced-colors: active)");

        it.each([
            '[role="tab"][aria-selected="true"]',
            '.k-prefs :global(.k-pref-seg button[aria-checked="true"])',
            '.k-prefs :global(.k-pref-switch[aria-checked="true"])',
        ])("outlines %s in the system's highlight colour, which does not depend on a fill", (selector) => {
            expect(says(forced(), selector, "outline: 2px solid Highlight;")).toBe(true);
        });

        it("keeps the focus ring outside the outline of a selected tab, a chosen option and a switch that is on", () => {
            for (const selector of [
                '[role="tab"][aria-selected="true"]:focus-visible',
                '.k-prefs :global(.k-pref-seg button[aria-checked="true"]:focus-visible)',
                '.k-prefs :global(.k-pref-switch[aria-checked="true"]:focus-visible)',
            ]) {
                expect(says(forced(), selector, "outline-offset: 2px;")).toBe(true);
            }
        });

        it("underlines the label of the selected tab and of the chosen option: a cue the focus ring does not replace", () => {
            for (const selector of [
                '[role="tab"][aria-selected="true"] span',
                '.k-prefs :global(.k-pref-seg button[aria-checked="true"])',
            ]) {
                expect(says(forced(), selector, "text-decoration: underline;")).toBe(true);
            }
        });

        it("draws the switch with a border and a thumb in the system's text colour, which the fills no longer do", () => {
            expect(says(forced(), ".k-prefs :global(.k-pref-switch)", "border: 1px solid ButtonText;")).toBe(true);
            expect(says(forced(), ".k-prefs :global(.k-pref-switch > i)", "background: ButtonText;")).toBe(true);
        });

        it("marks the chosen background in the highlight colour", () => {
            expect(
                says(
                    forced(),
                    '.k-prefs :global(.k-pref-images button[aria-checked="true"])',
                    "border-color: Highlight;",
                ),
            ).toBe(true);
        });
    });

    describe("tokens", () => {
        it("takes the radii from the shell's tokens, with the values they have", () => {
            expect(styles).not.toMatch(/border-radius:\s*(10|6)px/);
            expect(styles).toContain("border-radius: var(--k-radius-control);");
            expect(styles).toContain("border-radius: var(--k-radius-row);");
        });

        it("says the font family once, on the scrim, through the font token, and lets everything inside inherit it", () => {
            expect(styles.match(/Urbanist/g)).toHaveLength(1);
            expect(styles).not.toMatch(/font:\s/);
            expect(
                says(rules, ".k-prefs-scrim", "font-family: var(--font-main, Urbanist, system-ui, sans-serif);"),
            ).toBe(true);
            // `kbd` is monospace in the reset: its keys take the dialog's family back.
            expect(says(rules, ".k-prefs :global(.k-pref-keys kbd)", "font-family: inherit;")).toBe(true);
        });

        it("uses Konclui scrim, well, thumb, and raised shadow tokens with RTL and high-contrast tab fades", () => {
            expect(styles).toContain("var(--k-scrim)");
            expect(styles).toContain("var(--k-well)");
            expect(styles).toContain("var(--k-thumb)");
            expect(styles).toContain("var(--k-shadow-raised)");
            expect(styles).toContain("overscroll-behavior: contain;");
            expect(styles).toContain("overscroll-behavior-x: contain;");
            expect(styles).toContain(".k-prefs-tabs:dir(rtl)");
            expect(styles).toContain("@media (max-width: 720px) and (prefers-contrast: more)");
        });
    });
});
