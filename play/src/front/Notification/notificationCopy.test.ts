import { describe, expect, it } from "vitest";
import enUSFile from "../../i18n/en-US/notification";
import ptBRFile from "../../i18n/pt-BR/notification";
import esES from "../../i18n/es-ES/notification";
import caES from "../../i18n/ca-ES/notification";
import itIT from "../../i18n/it-IT/notification";
import frFR from "../../i18n/fr-FR/notification";

// The two base-shaped locale files are typed loosely; read them as the shape they have.
interface NotificationTexts {
    discussion: string;
    help: { content: string };
}
const enUS = enUSFile as unknown as NotificationTexts;
const ptBR = ptBRFile as unknown as NotificationTexts;

// "{name} wants to discuss with you" was carried word for word into Portuguese, Spanish, Catalan and Italian, where
// "discutir" and "discutere" mostly mean "to argue": the main reason to come back to the tab read as a quarrel.
describe("the text that says someone came to talk to you", () => {
    it.each([
        ["en-US", enUS.discussion, /talk to you/],
        ["pt-BR", ptBR.discussion, /falar com você/],
        ["es-ES", esES.discussion, /hablar contigo/],
        ["ca-ES", caES.discussion, /parlar amb tu/],
        ["it-IT", itIT.discussion, /parlare con te/],
    ])("says talk, not argue, in %s", (_locale, text, talk) => {
        expect(text).toMatch(talk);
        expect(text).not.toMatch(/discut|discuss/i);
        expect(text).toContain("{name}");
    });

    it("keeps the French text, where discuter means to chat", () => {
        expect(frFR.discussion).toBe("{name} veut discuter avec toi");
    });
});

describe("the help shown when the browser blocked the notifications", () => {
    it.each([
        ["en-US", enUS.help.content, /blocked.*will not ask again.*site settings/],
        ["pt-BR", ptBR.help.content, /bloqueou.*não vai perguntar de novo.*configurações do site/],
    ])("says the browser will not ask again and where to allow them, in %s", (_locale, text, explained) => {
        expect(text).toMatch(explained);
    });

    it("does not name the upstream product in the English or Portuguese text", () => {
        expect(enUS.help.content).not.toContain("WorkAdventure");
        expect(ptBR.help.content).not.toContain("WorkAdventure");
    });
});
