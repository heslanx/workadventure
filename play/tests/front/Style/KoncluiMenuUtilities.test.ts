import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * The standard of menus and controls over the map (docs/konclui-migration/ui-contracts.md), as the stylesheets
 * declare it. Nothing renders here: the rules are read as text, inside the at-rules around them. The expected values
 * are the measured dock and office menu, not the stylesheet's own.
 */

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const theme = readFileSync(resolve(repository, "libs/tailwind/style/konclui.css"), "utf8");
const style = readFileSync(resolve(repository, "play/src/front/style/style.css"), "utf8");
const icons = readFileSync(resolve(repository, "play/src/front/Components/Icons.ts"), "utf8");

interface Rule {
    context: string;
    selector: string;
    declarations: Map<string, string>;
}

/** The style rules of a stylesheet that does not nest style rules, with the at-rules around each one. */
function parseRules(css: string): Rule[] {
    const rules: Rule[] = [];
    const atRules: string[] = [];
    let rule: Rule | undefined;
    let pending = "";
    const declare = (): void => {
        const colon = pending.indexOf(":");
        if (rule && colon > 0) rule.declarations.set(pending.slice(0, colon).trim(), pending.slice(colon + 1).trim());
        pending = "";
    };
    for (const char of css.replace(/\/\*[\s\S]*?\*\//g, "")) {
        if (char === "{") {
            const head = pending.replace(/\s+/g, " ").trim();
            if (head.startsWith("@")) atRules.push(head);
            else rules.push((rule = { context: atRules.join(" "), selector: head, declarations: new Map() }));
            pending = "";
        } else if (char === "}") {
            if (rule) declare();
            else atRules.pop();
            rule = undefined;
            pending = "";
        } else if (char === ";") {
            declare();
        } else {
            pending += char;
        }
    }
    return rules;
}

const rules = parseRules(theme);
const utilities = "@layer utilities";
const timelines = "@layer utilities @supports (animation-timeline: scroll())";

function declared(context: string, selector: string, property: string): string | undefined {
    return rules
        .find((rule) => rule.context === context && rule.selector === selector)
        ?.declarations.get(property)
        ?.replace(/\s+/g, " ");
}

describe("menus and controls over the map", () => {
    it("gives the dock's control radius a token", () => {
        expect(declared("@layer theme", ':root, [data-theme="default"]', "--k-radius-control")).toBe("10px");
        expect(declared(utilities, ".k-control", "border-radius")).toBe("var(--k-radius-control)");
    });

    it.each([
        [".k-menu-row", "min-height", "var(--k-size-row-menu)"],
        [".k-menu-row", "padding", "0 12px"],
        [".k-menu-row", "gap", "12px"],
        [".k-menu-row", "border-radius", "var(--k-radius-inner)"],
        [".k-menu-title", "font-size", "var(--k-text-caption)"],
        [".k-menu-title", "font-weight", "600"],
        [".k-menu-title", "text-transform", "none"],
        [".k-menu-lead", "width", "18px"],
        [".k-menu-lead", "height", "18px"],
        [".k-divider", "background-color", "var(--k-border-subtle)"],
        [".k-control", "width", "36px"],
        [".k-control", "height", "36px"],
    ])("%s sets %s to %s", (selector, property, value) => {
        expect(declared(utilities, selector, property)).toBe(value);
    });

    it("sizes the glyph of a lead, a control and a mark to 18 px, not by font-size", () => {
        const selector = ":is(.k-menu-lead, .k-control, .k-button) > :is(svg, img), .k-menu-mark";

        expect(declared(utilities, selector, "width")).toBe("18px");
        expect(declared(utilities, selector, "height")).toBe("18px");
    });

    it("draws the selected control with the dock's mint fill and dark ink", () => {
        expect(declared(utilities, '.k-control[aria-pressed="true"]', "background")).toBe("var(--k-accent)");
        expect(declared(utilities, '.k-control[aria-pressed="true"]', "color")).toBe("var(--k-on-accent)");
    });

    it("widens the control's hit area to 42x44 on a phone, as the dock does", () => {
        expect(declared(`${utilities} @media (max-width: 767px)`, ".k-control::after", "inset")).toBe("-4px -3px");
    });

    it("turns the wide side of the hit area in a column, so controls 6 px apart never overlap", () => {
        const phone = `${utilities} @media (max-width: 767px)`;

        // 3 px above and below each 36 px control: 6 px of gap is shared, none of it twice.
        expect(declared(phone, ".k-control-column .k-control::after", "inset")).toBe("-3px -4px");
    });

    it("keeps the pressed control readable when forced colours remove its fill", () => {
        const forced = `${utilities} @media (forced-colors: active)`;

        const pressed = '.k-control[aria-pressed="true"], .k-button[aria-pressed="true"]';

        expect(declared(forced, pressed, "outline")).toBe("2px solid Highlight");
        expect(declared(forced, pressed, "outline-offset")).toBe("-2px");
    });

    it("fades a scroll edge only where scroll timelines exist", () => {
        const masks = rules.filter(
            (rule) => rule.declarations.has("mask-image") && rule.declarations.get("mask-image") !== "none",
        );

        expect(masks.map((rule) => rule.selector)).toEqual([".k-scroll-y", ".k-scroll-x", ".k-scroll-x:dir(rtl)"]);
        for (const rule of masks) expect(rule.context).toBe(timelines);
        expect(declared(timelines, ".k-scroll-y", "animation-timeline")).toBe("scroll(self block)");
    });

    it("fades nothing until the scroll timeline moves the edges: both start at 0px", () => {
        expect(theme).toMatch(/@property --k-fade-start \{[^}]*initial-value: 0px;/);
        expect(theme).toMatch(/@property --k-fade-end \{[^}]*initial-value: 0px;/);
    });

    it("fades the top only once scrolled and the bottom only until the end", () => {
        const at = (offset: string, property: string): string | undefined =>
            declared("@keyframes k-scroll-fade", offset, property);

        expect([at("0%", "--k-fade-start"), at("0%", "--k-fade-end")]).toEqual(["0px", "24px"]);
        expect([at("100%", "--k-fade-start"), at("100%", "--k-fade-end")]).toEqual(["24px", "0px"]);
    });

    it("keeps the fade on the scroll range under reduced motion", () => {
        expect(
            declared(
                `${timelines} @media (prefers-reduced-motion: reduce)`,
                ".k-scroll-y, .k-scroll-x",
                "animation-duration",
            ),
        ).toBe("auto !important");
    });

    it("gives the vertical scroller the Konclui scrollbar, outside the layers that chat.css outranks", () => {
        expect(declared(utilities, ".k-scroll-y", "scrollbar-color")).toBe("var(--k-border-strong) transparent");
        expect(declared(utilities, ".k-scroll-y", "overscroll-behavior")).toBe("contain");
        expect(declared("", ".k-scroll-y::-webkit-scrollbar-thumb", "background-color")).toBe("var(--k-border-strong)");
    });

    it("gives the media popover's .scrollable-content the same scrollbar", () => {
        const [rule = ""] = /\.scrollable-content \{[\s\S]*?\n\}/.exec(style) ?? [];

        expect(rule).toContain("scrollbar-color: var(--k-border-strong) transparent;");
        expect(rule).toContain("overscroll-behavior: contain;");
        expect(rule).toMatch(/&::-webkit-scrollbar-thumb \{\s*background-color: var\(--k-border-strong\);/);
        expect(rule).not.toContain("#928ebb");
    });

    it("gives a surface that opens over the map one entrance, in the theme's timing", () => {
        const keyframes = `${utilities} @keyframes k-enter`;

        expect(declared(utilities, ".k-enter", "animation")).toBe(
            "k-enter var(--k-enter-dur, var(--k-dur-fast)) var(--k-enter-ease, var(--k-ease-out-expo)) backwards",
        );
        expect(declared(keyframes, "from", "opacity")).toBe("0");
        expect(declared(keyframes, "from", "transform")).toBe(
            "translate(var(--k-enter-x, 0px), var(--k-enter-y, 6px))",
        );
    });

    it("starts the entrance 2 % small, through the individual scale property", () => {
        expect(declared(`${utilities} @keyframes k-enter`, "from", "scale")).toBe("var(--k-enter-scale, 0.98)");
    });

    it("moves only opacity, scale and transform in the entrance, so the map is not re-fitted frame by frame", () => {
        const from = rules.find(
            (rule) => rule.context === `${utilities} @keyframes k-enter` && rule.selector === "from",
        );

        expect([...(from?.declarations.keys() ?? [])].sort()).toEqual(["opacity", "scale", "transform"]);
    });

    it("lets a viewer who reduces motion have the surface in place", () => {
        expect(declared(`${utilities} @media (prefers-reduced-motion: reduce)`, ".k-enter", "animation")).toBe("none");
    });

    it("exports the outline headphones glyph", () => {
        expect(icons).toContain('export { default as IconHeadphones } from "~icons/tabler/headphones";');
    });
});

/**
 * The shared foundation of the primitives (docs/audits/ui-2026-11-26/primitives-map.md, sections 4 and 6): the tokens
 * every `.k-*` primitive reads, the one focus ring, the one disabled rule, the button and the box. The stylesheet is
 * read as text. A token has one value and one place; a primitive reads the token and not the number.
 */

const themeRoot = ':root, [data-theme="default"]';
const root = rules.find((rule) => rule.context === "@layer theme" && rule.selector === themeRoot);

/** Every custom property the main theme block declares, in order and with repeats: a Map would hide a second one. */
function rootDeclarations(): string[] {
    const source = theme.replace(/\/\*[\s\S]*?\*\//g, "");
    const start = source.indexOf(`${themeRoot.split(", ")[0]},`, source.indexOf("@layer theme {"));
    let depth = 0;
    let body = "";
    for (const char of source.slice(source.indexOf("{", start))) {
        if (char === "{") depth++;
        else if (char === "}" && --depth === 0) break;
        else body += char;
    }
    return [...body.matchAll(/(?:^|[;{\s])(--[\w-]+)\s*:/g)].map((match) => match[1]);
}

const tokenValue = (name: string): string | undefined => root?.declarations.get(name)?.replace(/\s+/g, " ");

/**
 * A value with the custom properties it reads replaced by theirs: the main theme block, then the rules of `scopes`
 * (context and selector), then `overrides`, as the cascade would set them on one element.
 */
function resolveVars(
    value: string | undefined,
    scopes: (string | undefined)[][] = [],
    overrides: Readonly<Record<string, string>> = {},
): string {
    const names = new Map<string, string>(root?.declarations);
    for (const [context = "", selector = ""] of scopes) {
        const own = rules.find((rule) => rule.context === context && rule.selector === selector);
        for (const [name, declaration] of own?.declarations ?? [])
            if (name.startsWith("--")) names.set(name, declaration);
    }
    for (const [name, declaration] of Object.entries(overrides)) names.set(name, declaration);
    let text = (value ?? "").replace(/\s+/g, " ");
    for (let pass = 0; pass < 8 && /var\(--[\w-]+\)/.test(text); pass++) {
        text = text.replace(/var\((--[\w-]+)\)/g, (whole, name: string) => names.get(name) ?? whole);
    }
    return text;
}

/** `8px` or `calc(12px - 3px - 1px)` as a number of pixels. */
function pixels(value: string): number {
    const terms = value.replace(/^calc\(|\)$/g, "").split(" ");
    let total = 0;
    let sign = 1;
    for (const term of terms) {
        if (term === "-") sign = -1;
        else if (term === "+") sign = 1;
        else {
            total += sign * Number.parseFloat(term);
            sign = 1;
        }
    }
    return total;
}

const sharedTokens: Readonly<Record<string, string>> = {
    "--k-focus": "2px solid var(--k-accent)",
    "--k-focus-offset": "2px",
    "--k-scrim": "rgb(3 5 26 / 0.62)",
    "--k-well": "rgb(3 5 26 / 0.45)",
    "--k-thumb": "#fff",
    "--k-shadow-raised": "0 1px 4px rgb(0 0 0 / 0.4)",
    "--k-radius-pill": "9999px",
    "--k-disabled-opacity": "0.5",
    "--k-size-control-sm": "36px",
    "--k-size-control-md": "44px",
    "--k-size-control-lg": "48px",
    "--k-size-row-menu": "44px",
    "--k-size-row-person": "52px",
    "--k-size-row-setting": "56px",
    "--k-hit-min": "44px",
    "--k-z-under": "-1",
    "--k-z-panel": "5",
    "--k-z-toast": "20",
    "--k-z-top-row": "30",
    "--k-z-rail-name": "31",
    "--k-z-sheet": "35",
    "--k-z-menu": "50",
    "--k-z-tooltip": "500",
    "--k-z-dialog": "1000",
    "--k-status-available": "#68e97a",
    "--k-status-away": "#7382e2",
    "--k-status-busy": "#e9c84e",
    "--k-status-dnd": "#e96e53",
    "--k-status-offline": "var(--k-fg-muted)",
    "--k-text-caption": "12px",
    "--k-leading-caption": "1.5",
    "--k-text-note": "13px",
    "--k-leading-note": "1.4",
    "--k-text-body": "14px",
    "--k-leading-body": "1.3",
    "--k-text-title": "20px",
    "--k-leading-title": "1.25",
};

describe("the shared tokens", () => {
    it.each(Object.entries(sharedTokens))("declares %s as %s, in the main theme block", (name, value) => {
        expect(tokenValue(name)).toBe(value);
    });

    it("declares no token of the theme block twice there", () => {
        const names = rootDeclarations();
        const repeated = names.filter((name, index) => names.indexOf(name) !== index);

        expect(names.length).toBeGreaterThan(Object.keys(sharedTokens).length);
        expect(repeated).toEqual([]);
    });

    it("declares no token anywhere else, except the ones a media query or a fallback deliberately re-point", () => {
        const source = theme.replace(/\/\*[\s\S]*?\*\//g, "");
        const everywhere = [...source.matchAll(/(?:^|[;{\s])(--k-[\w-]+)\s*:/g)].map((match) => match[1]);
        // Reduced motion zeroes every duration, the old browsers swap the two springs for a cubic-bezier, more contrast
        // strengthens the rim of the chrome, and the keyframes of the scroll fade write their two lengths at each step.
        const redeclared = /^--k-(dur-[\w-]+|ease-spring(-turn)?|chrome-border|fade-start|fade-end)$/;
        const tokens = rootDeclarations().filter((name) => name.startsWith("--k-"));

        for (const name of tokens) {
            const count = everywhere.filter((other) => other === name).length;
            expect(count, name).toBe(redeclared.test(name) ? count : 1);
        }
        expect(everywhere.filter((name) => name === "--k-focus")).toHaveLength(1);
    });

    it("keeps the sizes of a control in order, and none under the finger's minimum except the small one", () => {
        const size = (name: string): number => pixels(tokenValue(name) ?? "");

        expect(size("--k-size-control-sm")).toBeLessThan(size("--k-size-control-md"));
        expect(size("--k-size-control-md")).toBeLessThan(size("--k-size-control-lg"));
        expect(size("--k-size-control-md")).toBeGreaterThanOrEqual(size("--k-hit-min"));
        expect(size("--k-size-control-sm")).toBeLessThan(size("--k-hit-min"));
        expect(size("--k-size-row-menu")).toBeGreaterThanOrEqual(size("--k-hit-min"));
    });

    it("stacks the layers of the shell from the lowest to the highest, as they are named", () => {
        const order = ["under", "panel", "toast", "top-row", "rail-name", "sheet", "menu", "tooltip", "dialog"];
        const layers = order.map((name) => Number(tokenValue(`--k-z-${name}`)));

        expect(layers).toEqual([...layers].sort((a, b) => a - b));
        expect(new Set(layers).size).toBe(layers.length);
    });

    it("keeps the four sizes of text in order, each with the line height it is set in", () => {
        const sizes = ["caption", "note", "body", "title"].map((name) => pixels(tokenValue(`--k-text-${name}`) ?? ""));

        expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
        expect(new Set(sizes).size).toBe(4);
    });

    it("gives each status the colour the office menu and the dock's profile button already draw", () => {
        const table = readFileSync(resolve(repository, "play/src/front/Utils/AvailabilityStatus.ts"), "utf8");
        const colorOf = (status: string): string | undefined =>
            new RegExp(`\\[AvailabilityStatus\\.${status}\\]: \\{ filling: 0x([0-9a-f]{6})`).exec(table)?.[1];

        expect(tokenValue("--k-status-available")).toBe(`#${colorOf("ONLINE")}`);
        expect(tokenValue("--k-status-away")).toBe(`#${colorOf("BACK_IN_A_MOMENT")}`);
        expect(tokenValue("--k-status-busy")).toBe(`#${colorOf("BUSY")}`);
        expect(tokenValue("--k-status-dnd")).toBe(`#${colorOf("DO_NOT_DISTURB")}`);
    });

    it("keeps the size of the dock's control, which a map tool test reads as a number, equal to its token", () => {
        expect(declared(utilities, ".k-control", "width")).toBe(tokenValue("--k-size-control-sm"));
        expect(declared(utilities, ".k-control", "height")).toBe(tokenValue("--k-size-control-sm"));
    });

    it("sizes a medium and a large icon button from their tokens, so they line up with a button of that size", () => {
        for (const [size, token] of [
            ["md", "--k-size-control-md"],
            ["lg", "--k-size-control-lg"],
        ]) {
            const selector = `.k-control[data-size="${size}"]`;

            for (const property of ["width", "height", "min-width"]) {
                expect(declared(utilities, selector, property), `${selector} ${property}`).toBe(`var(${token})`);
            }
        }
    });
});

describe("the one focus ring", () => {
    const ring = rules.find(
        (rule) => rule.context === utilities && rule.selector.startsWith(".k-focus-ring:focus-visible"),
    );

    it("is one rule, read from the token, for the ring class, the control, the button and the menu row", () => {
        expect(ring?.selector).toBe(
            ".k-focus-ring:focus-visible, .k-control:focus-visible, .k-button:focus-visible, .k-menu-row:focus-visible",
        );
        expect(ring?.declarations.get("outline")).toBe("var(--k-focus)");
        expect(ring?.declarations.get("outline-offset")).toBe("var(--k-focus-offset)");
    });

    it("moves inside the box, by the same distance, for a menu row and for what asks for it", () => {
        const inside = rules.find(
            (rule) =>
                rule.context === utilities &&
                rule.selector === ".k-focus-inset:focus-visible, .k-menu-row:focus-visible",
        );

        expect(inside?.declarations.get("outline-offset")).toBe("calc(var(--k-focus-offset) * -1)");
        // The row's ring was 2 px inside before the token: the offset's mirror image.
        expect(-pixels(tokenValue("--k-focus-offset") ?? "")).toBe(-2);
        expect(Object.keys(Object.fromEntries(inside?.declarations ?? []))).toEqual(["outline-offset"]);
    });

    it("comes after the rule it narrows, so the row's ring stays inside", () => {
        const order = rules.map((rule) => rule.selector);

        expect(order.indexOf(".k-focus-inset:focus-visible, .k-menu-row:focus-visible")).toBeGreaterThan(
            order.indexOf(ring?.selector ?? ""),
        );
    });

    it("is written once: no other rule of the theme draws a 2 px mint outline by hand", () => {
        const literal = rules.filter(
            (rule) =>
                !rule.selector.includes("Highlight") &&
                [...rule.declarations.entries()].some(
                    ([property, value]) =>
                        property.startsWith("outline") && /\b2px solid var\(--k-accent\)/.test(value),
                ),
        );

        expect(literal.map((rule) => rule.selector)).toEqual([]);
        expect(declared("@layer components", ".btn:focus-visible", "outline")).toBe("var(--k-focus)");
        expect(declared("@layer components", ".btn:focus-visible", "outline-offset")).toBe("var(--k-focus-offset)");
    });
});

describe("a control that cannot act", () => {
    const rule = ':is(.k-control, .k-button)[aria-disabled="true"], .k-button:disabled';

    it("keeps one look for the icon button and the button: the token's opacity and the not-allowed cursor", () => {
        expect(declared(utilities, rule, "opacity")).toBe("var(--k-disabled-opacity)");
        expect(declared(utilities, rule, "cursor")).toBe("not-allowed");
    });

    it("does not change under the pointer, which would invite a press that does nothing", () => {
        const hover = `${utilities} @media (hover: hover)`;

        expect(declared(hover, '.k-control[aria-disabled="true"]:hover', "background")).toBe("transparent");
        expect(declared(hover, '.k-button:is([aria-disabled="true"], :disabled):hover', "background")).toBe(
            "var(--k-button-bg)",
        );
        expect(declared(hover, '.k-button:is([aria-disabled="true"], :disabled):hover', "color")).toBe(
            "var(--k-button-fg)",
        );
    });

    it("keeps a row's own 0.6, the contract's value, until the owner settles one opacity for both", () => {
        expect(declared(utilities, '.k-menu-row[aria-disabled="true"]', "opacity")).toBe("0.6");
    });

    it("does not give under a finger either", () => {
        const pressed = rules.find(
            (candidate) => candidate.context === utilities && candidate.selector.startsWith(".k-button:active"),
        );

        expect(pressed?.selector).toBe('.k-button:active:not([aria-disabled="true"], :disabled)');
    });
});

describe("everything clickable", () => {
    it.each([".k-menu-row", ".k-control", ".k-button"])("%s has the pointer cursor", (selector) => {
        expect(declared(utilities, selector, "cursor")).toBe("pointer");
    });

    it("widens the hit area of a button to the finger's minimum on a coarse pointer, never narrows it", () => {
        const coarse = `${utilities} @media (pointer: coarse)`;
        const widen = "min(0px, calc((100% - var(--k-hit-min)) / 2))";

        expect(declared(coarse, ".k-button::after", "inset-block")).toBe(widen);
        expect(declared(coarse, ".k-button::after", "inset-inline")).toBe(widen);
        expect(declared(coarse, ".k-button::after", "position")).toBe("absolute");
        // 36 px: 4 px on each side makes 44. 48 px: the min() holds it at 0, so it does not shrink.
        expect(Math.min(0, (36 - 44) / 2)).toBe(-4);
        expect(Math.min(0, (48 - 44) / 2)).toBe(0);
    });

    it("owns no motion: it declares no transition and no animation, so reduced motion has nothing to cut", () => {
        const own = rules.filter(
            (rule) =>
                rule.context === utilities &&
                /(^|[ ,])\.(k-button|k-box|k-focus)/.test(rule.selector) &&
                (rule.declarations.has("transition") || rule.declarations.has("animation")),
        );

        expect(own.map((rule) => rule.selector)).toEqual([]);
    });
});

describe("the button", () => {
    const button = ".k-button";
    const variable = (selector: string, name: string): string | undefined => declared(utilities, selector, name);

    it("is a bordered, 44 px, 10 px control by default, in the body text, and the border is never 0", () => {
        expect(variable(button, "--k-button-height")).toBe("var(--k-size-control-md)");
        expect(variable(button, "--k-button-radius")).toBe("var(--k-radius-control)");
        expect(variable(button, "--k-button-text")).toBe("var(--k-text-body)");
        expect(declared(utilities, button, "border")).toBe("1px solid var(--k-button-border)");
        expect(declared(utilities, button, "min-height")).toBe("var(--k-button-height)");
        expect(declared(utilities, button, "font-weight")).toBe("600");
    });

    it("has no specificity in its display and position, so a hidden or an absolute utility still wins", () => {
        expect(declared(utilities, ":where(.k-button)", "display")).toBe("inline-flex");
        expect(declared(utilities, ":where(.k-button)", "position")).toBe("relative");
    });

    it.each([
        ["sm", "--k-size-control-sm", "--k-text-note"],
        ["lg", "--k-size-control-lg", undefined],
    ])("is the %s height from the control token", (size, height, text) => {
        const selector = `.k-button[data-size="${size}"]`;

        expect(variable(selector, "--k-button-height")).toBe(`var(${height})`);
        if (text) expect(variable(selector, "--k-button-text")).toBe(`var(${text})`);
    });

    it("is a pill when asked, from the pill radius", () => {
        expect(variable('.k-button[data-shape="pill"]', "--k-button-radius")).toBe("var(--k-radius-pill)");
    });

    it("is the mint fill with dark ink for the primary, the transparent border kept so forced colours draw one", () => {
        const primary = '.k-button[data-variant="primary"]';

        expect(variable(primary, "--k-button-bg")).toBe("var(--k-accent)");
        expect(variable(primary, "--k-button-fg")).toBe("var(--k-on-accent)");
        expect(variable(primary, "--k-button-border")).toBe("transparent");
        expect(variable(primary, "--k-button-bg-hover")).toBe("var(--k-accent-hover)");
        expect(variable(primary, "--k-button-bg-active")).toBe("var(--k-accent-active)");
    });

    it("is an outline with the strong border for the secondary, which is the default", () => {
        expect(variable(button, "--k-button-bg")).toBe("transparent");
        expect(variable(button, "--k-button-border")).toBe("var(--k-border-strong)");
        expect(variable(button, "--k-button-bg-hover")).toBe("var(--k-hover)");
    });

    it("is the quieter ink with no border for the ghost, and the readable red text for the danger", () => {
        expect(variable('.k-button[data-variant="ghost"]', "--k-button-border")).toBe("transparent");
        expect(variable('.k-button[data-variant="ghost"]', "--k-button-fg")).toBe("var(--k-fg-2)");
        expect(variable('.k-button[data-variant="danger"]', "--k-button-fg")).toBe("var(--k-danger-text)");
        expect(variable('.k-button[data-variant="danger"]', "--k-button-fg-hover")).toBe("var(--k-danger-text)");
    });

    it("is the on state, the dock's mint fill, whatever the variant, and comes after the variants to win", () => {
        const on = '.k-button[aria-pressed="true"]';
        const order = rules.map((rule) => rule.selector);

        expect(variable(on, "--k-button-bg")).toBe("var(--k-accent)");
        expect(variable(on, "--k-button-fg")).toBe("var(--k-on-accent)");
        expect(variable(on, "--k-button-bg-hover")).toBe("var(--k-accent-active)");
        expect(order.indexOf(on)).toBeGreaterThan(order.indexOf('.k-button[data-variant="danger"]'));
    });

    it("hovers only where there is a pointer, and presses under a finger anywhere", () => {
        expect(declared(`${utilities} @media (hover: hover)`, ".k-button:hover", "background")).toBe(
            "var(--k-button-bg-hover)",
        );
        expect(declared(utilities, '.k-button:active:not([aria-disabled="true"], :disabled)', "background")).toBe(
            "var(--k-button-bg-active)",
        );
    });
});

describe("the box", () => {
    const box = ".k-box";
    const own = (selector: string, name: string): string | undefined => declared(utilities, selector, name);
    /** The scope of a box configuration: the tray rule, then the modifiers that re-point its variables. */
    const scopeOf = (...modifiers: string[]): (string | undefined)[][] => [
        [utilities, box],
        ...modifiers.map((selector) => [utilities, selector]),
    ];

    it("is a tray: a flex column, padded and spaced by 3 px, bordered, rounded, on the well", () => {
        expect(own(box, "display")).toBe("flex");
        expect(own(box, "flex-direction")).toBe("column");
        expect(own(box, "padding")).toBe("var(--k-box-pad)");
        expect(own(box, "gap")).toBe("var(--k-box-pad)");
        expect(own(box, "border")).toBe("1px solid var(--k-box-tray-border)");
        expect(own(box, "border-radius")).toBe("var(--k-box-radius)");
        expect(own(box, "background")).toBe("var(--k-box-tray-bg)");
        expect(resolveVars("var(--k-box-pad)", scopeOf())).toBe("3px");
        expect(resolveVars("var(--k-box-tray-bg)", scopeOf())).toBe(tokenValue("--k-well"));
    });

    it("draws the panel's corner from the tray's, minus its padding and its border, so the two arcs are parallel", () => {
        expect(own(box, "--k-box-panel-radius")).toBe("calc(var(--k-box-radius) - var(--k-box-pad) - 1px)");
        expect(own(".k-box-panel", "border-radius")).toBe("var(--k-box-panel-radius)");

        // 12 px tray, 3 px padding, 1 px line: 8 px, the radius of a row.
        const concentric = resolveVars("var(--k-box-panel-radius)", scopeOf());
        expect(pixels(concentric)).toBe(pixels(tokenValue("--k-radius-inner") ?? ""));
        // A tray of 16 px (`--k-radius-surface`) nests a panel of 12 px, the radius of a menu.
        const surface = resolveVars("var(--k-box-panel-radius)", scopeOf(), {
            "--k-box-radius": "var(--k-radius-surface)",
        });
        expect(pixels(surface)).toBe(pixels(tokenValue("--k-radius-menu") ?? ""));
        // A caller that changes the padding changes the corner with it.
        const roomy = resolveVars("var(--k-box-panel-radius)", scopeOf(), { "--k-box-pad": "5px" });
        expect(pixels(roomy)).toBe(6);
    });

    it.each([
        ["xs", "8px", "8px", "2px", "0px"],
        ["sm", "12px", "14px", "6px", "2px"],
        ["lg", "20px", "20px", "10px", "8px"],
    ])("sets the %s density: panel padding %s by %s, bars %s, %s between panels", (density, px, py, bar, gap) => {
        const selector = `.k-box[data-density="${density}"]`;

        expect([
            own(selector, "--k-box-px"),
            own(selector, "--k-box-py"),
            own(selector, "--k-box-bar-py"),
            own(selector, "--k-box-panel-gap"),
        ]).toEqual([px, py, bar, gap]);
    });

    it("is the default density of 16 px by 16 px with 8 px bars, and keeps the bars level with the panels' text", () => {
        expect([own(box, "--k-box-px"), own(box, "--k-box-py"), own(box, "--k-box-bar-py")]).toEqual([
            "16px",
            "16px",
            "8px",
        ]);
        for (const bar of [".k-box-header, .k-box-footer"]) {
            expect(own(bar, "padding")).toBe("var(--k-box-bar-py) var(--k-box-px)");
        }
        expect(own(".k-box-panel", "padding")).toBe("var(--k-box-py) var(--k-box-px)");
    });

    it("spaces panels by the density's gap only where they are neither stacked nor dense", () => {
        expect(own(".k-box:not(.k-box-stacked, .k-box-dense) > .k-box-panel + .k-box-panel", "margin-top")).toBe(
            "var(--k-box-panel-gap)",
        );
    });

    it("joins stacked panels into one block: no gap, one shared border, square joined corners", () => {
        expect(own(".k-box-stacked:not(.k-box-dense)", "gap")).toBe("0");
        const follower = ".k-box-stacked:not(.k-box-dense) > .k-box-panel + .k-box-panel";
        expect(own(follower, "border-top-width")).toBe("0");
        expect(own(follower, "border-top-left-radius")).toBe("0");
        const leader = ".k-box-stacked:not(.k-box-dense) > .k-box-panel:has(+ .k-box-panel)";
        expect(own(leader, "border-bottom-left-radius")).toBe("0");
        expect(own(leader, "border-bottom-right-radius")).toBe("0");
    });

    it("keeps the preferences' group look as a configuration: a dense box with rows straight in it", () => {
        // `.k-pref-group` as measured on 2026-11-27: 1 px --k-border, 12 px (--k-radius-menu), --k-elevated, and a 1 px
        // --k-border rule above every row but the first. Resolved here from the box's own variables.
        const dense = scopeOf(".k-box-dense");

        expect(resolveVars(own(box, "border"), dense)).toBe(resolveVars("1px solid var(--k-border)"));
        expect(resolveVars(own(box, "border-radius"), dense)).toBe(tokenValue("--k-radius-menu"));
        expect(resolveVars(own(box, "background"), dense)).toBe(resolveVars("var(--k-elevated)"));
        expect(resolveVars(own(box, "padding"), dense)).toBe("0px");
        expect(resolveVars(own(box, "gap"), dense)).toBe("0px");
        expect(resolveVars(own(".k-box-dense > * + *", "border-top"), dense)).toBe(
            resolveVars("1px solid var(--k-border)"),
        );
        expect(own(box, "flex-direction")).toBe("column");
        // The first and the last row take the corners, inside the line: 12 px less 1 px.
        expect(pixels(resolveVars("var(--k-box-panel-radius)", dense))).toBe(11);
        expect(own(".k-box-dense > :first-child", "border-top-left-radius")).toBe("var(--k-box-panel-radius)");
        expect(own(".k-box-dense > :last-child", "border-bottom-right-radius")).toBe("var(--k-box-panel-radius)");
    });

    it("makes a panel in a dense box no card of its own: the box is the card", () => {
        const flat = ".k-box-dense > :where(.k-box-panel)";

        expect(own(flat, "border-width")).toBe("0");
        expect(own(flat, "border-radius")).toBe("0");
        expect(own(flat, "background")).toBe("transparent");
        expect(own(flat, "box-shadow")).toBe("none");
    });

    it("is a step down and a step up: the tray on the well, the panel on the elevated fill, with no shadow until asked", () => {
        expect(resolveVars("var(--k-box-panel-bg)", scopeOf())).toBe(resolveVars("var(--k-elevated)"));
        expect(own(box, "--k-box-panel-shadow")).toBe("none");
        expect(own(".k-box-panel", "box-shadow")).toBe("var(--k-box-panel-shadow)");
    });

    it("sets the type of the title and the note from the text tokens, and puts the page's heading style back", () => {
        expect(own(".k-box-title", "font-size")).toBe("var(--k-text-body)");
        expect(own(".k-box-title", "font-weight")).toBe("600");
        expect(own(".k-box-title", "text-transform")).toBe("none");
        expect(own(".k-box-note", "font-size")).toBe("var(--k-text-note)");
        expect(own(".k-box-note", "line-height")).toBe("var(--k-leading-note)");
    });

    it("takes the full border for the tray when more contrast is asked for", () => {
        expect(declared(`${utilities} @media (prefers-contrast: more)`, ".k-box", "--k-box-tray-border")).toBe(
            "var(--k-border)",
        );
    });

    it("is no control: it carries no cursor, no hover and no focus rule of its own", () => {
        const rulesOfTheBox = rules.filter((rule) => /\.k-box/.test(rule.selector));

        for (const rule of rulesOfTheBox) {
            expect(rule.selector, rule.selector).not.toMatch(/:hover|:focus|:active/);
            expect(rule.declarations.has("cursor"), rule.selector).toBe(false);
        }
    });
});
