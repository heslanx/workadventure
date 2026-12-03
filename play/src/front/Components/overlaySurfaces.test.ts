import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * The overlays that float over the map (toasts, warnings, popups, dialogs, the map-changed prompt, the help tooltip)
 * take the shell's material (`.k-chrome`) and its surface motion. These are the two ways the old look came back: a
 * translucent blurred `bg-contrast/95` panel, and an upstream `fly` that arrives 900 px away.
 */
const here = fileURLToPath(new URL(".", import.meta.url));
const FAMILIES = ["Toasts", "WarningContainer", "PopUp", "Modal", "Tooltip"];
// A small button laid over a video thumbnail, not a surface over the map.
const ALLOWED_BLUR = new Set(["PopUp/Recording/RecordingsListModal.svelte"]);

function svelteFiles(directory: string): string[] {
    return readdirSync(directory).flatMap((name) => {
        const path = join(directory, name);
        if (statSync(path).isDirectory()) return svelteFiles(path);
        return name.endsWith(".svelte") ? [path] : [];
    });
}

const files = [...FAMILIES.flatMap((family) => svelteFiles(join(here, family))), join(here, "RefreshPrompt.svelte")];
const relative = (path: string): string => path.slice(here.length);

describe("overlay surfaces", () => {
    it("finds the families it is meant to guard", () => {
        expect(files.length).toBeGreaterThan(30);
        expect(files.map(relative)).toContain("Toasts/ToastContainer.svelte");
        expect(files.map(relative)).toContain("Modal/Popup.svelte");
    });

    it("has no translucent blurred panel: one material over the map", () => {
        const offenders = files
            .filter((path) => !ALLOWED_BLUR.has(relative(path)))
            .filter((path) => /bg-contrast\/95|backdrop-blur|backdrop-filter/.test(readFileSync(path, "utf8")))
            .map(relative);

        expect(offenders).toEqual([]);
    });

    it("has no upstream fly: surfaces arrive on the shell's motion", () => {
        const offenders = files
            .filter((path) => /\b(?:transition|in|out):fly\b/.test(readFileSync(path, "utf8")))
            .map(relative);

        expect(offenders).toEqual([]);
    });

    it("has no placeholder component: the dead PopUpMessage with its filler text is gone", () => {
        expect(existsSync(join(here, "PopUp/PopUpMessage.svelte"))).toBe(false);
        const filler = files.filter((path) => /lorem ipsum|USRENAME/i.test(readFileSync(path, "utf8"))).map(relative);

        expect(filler).toEqual([]);
    });
});
