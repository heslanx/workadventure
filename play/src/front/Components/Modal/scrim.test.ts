import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (relative: string): string => readFileSync(new URL(relative, import.meta.url), "utf8");
const VALUE = "rgb(3 5 26 / 0.62)";
// The dim is either the token or its value: both are one value, as long as the token holds the value.
const USES_THE_SCRIM = /var\(--k-scrim|rgb\(3 5 26 \/ 0\.62\)/;

describe("the scrim of the dialogs", () => {
    it("is one value: the shared dialog's backdrop and the preferences dialog dim by the same navy", () => {
        expect(read("./MainModal.svelte")).toMatch(USES_THE_SCRIM);
        expect(read("../../Konclui/Preferences/components/PreferencesDialog.svelte")).toMatch(USES_THE_SCRIM);
    });

    it("is the value of the shell's token, when the stylesheet declares it", () => {
        const stylesheet = read("../../../../../libs/tailwind/style/konclui.css");
        const declared = /--k-scrim:\s*([^;]+);/.exec(stylesheet)?.[1]?.trim();

        if (declared !== undefined) expect(declared).toBe(VALUE);
        expect(read("./MainModal.svelte")).toContain(`var(--k-scrim, ${VALUE})`);
    });

    it("is not upstream's black at 50 percent, and is never blurred", () => {
        const backdrop = read("./MainModal.svelte");

        expect(backdrop).not.toMatch(/rgba\(0,\s*0,\s*0,\s*0\.5\)/);
        expect(backdrop).not.toMatch(/backdrop-filter|blur\(/);
    });

    it("is the one dimming of the map-changed dialog as well", () => {
        expect(read("../RefreshPrompt.svelte")).toContain(`var(--k-scrim, ${VALUE})`);
    });
});
