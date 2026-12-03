import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import enUS from "../../../../i18n/en-US/konclui";
import ptBR from "../../../../i18n/pt-BR/konclui";

// The member knows the product as Koncluí and the place as the office. Koncluí's own strings do not name the project
// it was forked from: a setting that does reads as a third-party dependency the member has to understand.

describe("the names in Koncluí's own strings", () => {
    const i18n = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../i18n");

    /** Every string of a namespace with the path of its key. */
    function strings(node: unknown, path: string[] = []): [string, string][] {
        if (typeof node === "string") return [[path.join("."), node]];
        if (typeof node !== "object" || node === null) return [];
        return Object.entries(node).flatMap(([key, value]) => strings(value, [...path, key]));
    }

    it.each([
        ["pt-BR", ptBR],
        ["en-US", enUS],
    ])("do not name WorkAdventure in %s", (_locale, konclui) => {
        const all = strings(konclui);

        expect(all.length).toBeGreaterThan(300);
        expect(all.filter(([, text]) => /work\s*adventure/i.test(text))).toEqual([]);
    });

    it("do not name it in any locale, whose untranslated keys hold the English text", () => {
        const locales = readdirSync(i18n, { withFileTypes: true }).filter((entry) => entry.isDirectory());
        const named = locales.flatMap(({ name }) => {
            // The key `noiseWorkAdventure` is an identifier; only a text a member reads counts.
            const text = readFileSync(resolve(i18n, name, "konclui.ts"), "utf8").replaceAll("noiseWorkAdventure", "");
            return /work\s*adventure/i.test(text) ? [name] : [];
        });

        expect(locales.length).toBeGreaterThanOrEqual(17);
        expect(named).toEqual([]);
    });

    it("name the office or what the setting does where the brand was", () => {
        const portuguese = new Map(strings(ptBR));
        const english = new Map(strings(enUS));

        expect(portuguese.get("preferences.general.languageHint")).toBe("Dos menus e avisos do escritório");
        expect(english.get("preferences.general.languageHint")).toBe("For the office's menus and notices");
        expect(portuguese.get("preferences.media.noiseWorkAdventure")).toBe("Do escritório");
        expect(english.get("preferences.media.noiseWorkAdventure")).toBe("From the office");
    });
});
