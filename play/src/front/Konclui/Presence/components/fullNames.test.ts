import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// A name or a place that is cut with an ellipsis can be read in full only from a hover tooltip, which a touch screen
// and a keyboard do not have. The rows and the chip show the whole text instead, on as many lines as it takes. jsdom
// lays nothing out, so the rules are pinned as written.
const here = dirname(fileURLToPath(import.meta.url));
const read = (file: string) => readFileSync(join(here, file), "utf8");
const styleOf = (file: string) => {
    const source = read(file);
    return source.slice(source.indexOf("<style>")).replace(/\/\*[\s\S]*?\*\//g, "");
};
const bodyOf = (style: string, selector: string) => {
    const match = new RegExp(`(?:^|\\n)\\s*${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`).exec(
        style,
    );
    if (!match) throw new Error(`no rule for ${selector}`);
    return match[1];
};

describe("names and places are shown in full", () => {
    it.each([
        ["PersonRow.svelte", "b", "a person's name"],
        ["PersonRow.svelte", ".where", "where a person is"],
        ["PlaceChip.svelte", "b", "the place on the chip over the map"],
        ["PeoplePanel.svelte", ".here span", "the place at the top of the people panel"],
    ])("%s %s: %s wraps and is not cut", (file, selector) => {
        const body = bodyOf(styleOf(file), selector);

        expect(body).toMatch(/overflow-wrap:\s*anywhere/);
        expect(body).not.toMatch(/text-overflow/);
        expect(body).not.toMatch(/white-space:\s*nowrap/);
        expect(body).not.toMatch(/overflow:\s*hidden/);
    });

    it("cuts no text with an ellipsis anywhere in the row or the chip", () => {
        expect(styleOf("PersonRow.svelte")).not.toMatch(/text-overflow/);
        expect(styleOf("PlaceChip.svelte")).not.toMatch(/text-overflow/);
    });

    it("does not lean on a hover tooltip for the row: the text is on the row", () => {
        expect(read("PersonRow.svelte")).not.toMatch(/\stitle=/);
    });
});
