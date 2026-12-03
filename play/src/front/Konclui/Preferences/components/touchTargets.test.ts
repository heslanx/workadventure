import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The 44 px a finger needs on the dialog's controls. No stylesheet is applied and nothing is laid out here, so this
// reads the rules as text; that a finger lands on each control at 360 px is for a browser.
describe("the touch targets of the preferences dialog", () => {
    const dialog = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "PreferencesDialog.svelte"), "utf8");
    const styles = dialog.slice(dialog.indexOf("<style>")).replace(/\/\*[\s\S]*?\*\//g, "");
    const CONDITION = "@media (pointer: coarse), (max-width: 720px) {";

    function touchBlock(): string {
        const start = styles.indexOf(CONDITION);
        if (start < 0) throw new Error("The dialog has no rules for a finger");
        let depth = 0;
        for (let index = start + CONDITION.length - 1; index < styles.length; index++) {
            if (styles[index] === "{") depth++;
            if (styles[index] === "}" && --depth === 0) return styles.slice(start + CONDITION.length, index);
        }
        throw new Error("The rules for a finger are not closed");
    }

    /** The declarations of the rule of the touch block whose selector list has `selector`. */
    function rule(selector: string): string {
        for (const [, head = "", body = ""] of touchBlock().matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
            if (
                head
                    .split(",")
                    .map((part) => part.trim())
                    .includes(selector)
            )
                return body;
        }
        throw new Error(`No rule for ${selector} on a finger`);
    }

    it.each([
        '[role="tab"]',
        ".k-prefs :global(.k-pref-seg button)",
        ".k-prefs :global(.k-pref-button)",
        ".k-prefs :global(.k-pref-play)",
        ".k-prefs :global(.k-pref-select)",
    ])("makes %s 44 px high", (selector) => {
        expect(rule(selector)).toContain("min-height: 44px;");
    });

    it("makes the close button 44 px square", () => {
        expect(rule(".k-prefs-close")).toMatch(/width: 44px;\s*height: 44px;/);
    });

    it("keeps the switch at 40x24 and gives it an area of 44x44 around it", () => {
        expect(styles).toMatch(
            /:global\(\.k-pref-switch\) \{[^}]*position: relative;[^}]*width: 40px;\s*height: 24px;/,
        );
        expect(rule(".k-prefs :global(.k-pref-switch::after)")).toMatch(
            /content: "";\s*position: absolute;\s*inset: -10px -2px;/,
        );
    });

    it("gives the slider a box 44 px high around its 6 px track, and a thumb of 24 px", () => {
        const slider = rule(".k-prefs :global(.k-pref-range input)");
        expect(slider).toContain("height: 44px;");
        expect(slider).toContain("padding-block: 19px;");
        expect(slider).toContain("background-clip: content-box;");
        expect(rule(".k-prefs :global(.k-pref-range input::-webkit-slider-thumb)")).toMatch(
            /width: 24px;\s*height: 24px;/,
        );
        expect(rule(".k-prefs :global(.k-pref-range input::-moz-range-thumb)")).toMatch(/width: 24px;\s*height: 24px;/);
    });

    it("comes after the sizes it raises, which have the same weight", () => {
        const at = styles.indexOf(CONDITION);
        for (const base of [
            ":global(.k-pref-range input) {",
            ":global(.k-pref-button) {",
            ":global(.k-pref-seg button) {",
        ]) {
            expect(styles.indexOf(base)).toBeGreaterThan(-1);
            expect(styles.indexOf(base)).toBeLessThan(at);
        }
        expect(styles.lastIndexOf("::-webkit-slider-thumb) {", at)).toBeGreaterThan(-1);
    });
});
