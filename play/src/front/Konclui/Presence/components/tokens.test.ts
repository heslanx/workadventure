import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The colours of the people panel come from the theme's tokens, and a status or a tone the theme does not have yet falls
// back to a token the shell already has. A literal colour in a component would not follow a change of the theme, and the
// same status would drift to two colours again. jsdom lays nothing out, so the rules are pinned as written.
const here = dirname(fileURLToPath(import.meta.url));
const read = (file: string) => readFileSync(join(here, file), "utf8");
const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "");
const styleOf = (file: string) => {
    const source = read(file);
    return withoutComments(source.slice(source.indexOf("<style>")));
};

const components = [
    "PersonRow.svelte",
    "PersonAvatar.svelte",
    "PersonMenu.svelte",
    "PeoplePanel.svelte",
    "PeoplePill.svelte",
    "PlaceChip.svelte",
    "WalkNotice.svelte",
];

describe("the people panel's colours", () => {
    it.each(components)("%s writes no hex colour and no rgb colour", (file) => {
        expect(styleOf(file)).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
        expect(styleOf(file)).not.toMatch(/\brgba?\(/);
    });

    it("gives each status of a row one theme token, with a token the shell has as its fallback", () => {
        const style = styleOf("PersonRow.svelte");

        for (const tone of ["online", "away", "busy", "dnd"]) {
            expect(style).toMatch(
                new RegExp(`data-tone="${tone}"\\]\\s*\\{[^}]*var\\(--k-status-${tone}, var\\(--k-[a-z0-9-]+\\)\\)`),
            );
        }
    });

    it("gives each of the six avatar tones one theme token, and writes the initials in the theme's ink", () => {
        const style = styleOf("PersonAvatar.svelte");

        for (let tone = 0; tone < 6; tone++) {
            expect(style).toContain(`data-tone="${tone}"]`);
            expect(style).toContain(`var(--k-tone-${tone + 1},`);
        }
        expect(style).toMatch(/color:\s*var\(--k-fg\);/);
    });
});
