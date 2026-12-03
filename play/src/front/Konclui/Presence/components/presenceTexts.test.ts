import { describe, expect, it } from "vitest";
import { i18nObject, locales } from "../../../../i18n/i18n-util";
import { loadLocale } from "../../../../i18n/i18n-util.sync";

// The component tests read each text as its key, so the words, and the plural forms that change with the number, are
// checked here against the real locales.

// Loaded before the describe blocks below read them.
loadLocale("en-US");
loadLocale("pt-BR");
loadLocale("ar-SA");

describe("the presence texts", () => {
    describe("in en-US", () => {
        const { konclui } = i18nObject("en-US");

        it("says person for one and people for more", () => {
            expect(konclui.call.conversation({ count: 1 })).toBe("Conversation with 1 person");
            expect(konclui.call.conversation({ count: 2 })).toBe("Conversation with 2 people");
        });

        it("puts the name of the room first", () => {
            expect(konclui.call.conversationIn({ place: "Sala 01", count: 3 })).toBe(
                "Sala 01 · conversation with 3 people",
            );
        });

        it("points a search among the people nearby to the entry that searches everyone, by that entry's own name", () => {
            expect(konclui.peopleList.nobodyNearbyMatches()).toBe(
                "Nobody near you has that name. Choose Everyone to search the whole office.",
            );
            expect(konclui.peopleList.nobodyNearbyMatches()).toContain(konclui.peopleList.showEveryone());
        });

        it("counts the people online and nearby", () => {
            expect(konclui.pill.online({ count: 12 })).toBe("12 online");
            expect(konclui.nearby({ count: 3 })).toBe("3 nearby");
        });
    });

    describe("in pt-BR", () => {
        const { konclui } = i18nObject("pt-BR");

        it("says pessoa for one and pessoas for more", () => {
            expect(konclui.call.conversation({ count: 1 })).toBe("Conversa com 1 pessoa");
            expect(konclui.call.conversation({ count: 4 })).toBe("Conversa com 4 pessoas");
        });

        it("points a search among the people nearby to the entry that searches everyone, by that entry's own name", () => {
            expect(konclui.peopleList.nobodyNearbyMatches()).toBe(
                "Ninguém por perto com esse nome. Escolha Todos para procurar em todo o escritório.",
            );
            expect(konclui.peopleList.nobodyNearbyMatches()).toContain(konclui.peopleList.showEveryone());
        });

        it("has the reference's words for the place and the people nearby", () => {
            expect(konclui.place.entrance()).toBe("Entrada");
            expect(konclui.place.outside()).toBe("Área externa");
            expect(konclui.nearby({ count: 3 })).toBe("3 por perto");
            expect(konclui.pill.nobodyNearby()).toBe("Ninguém por perto");
            expect(konclui.call.stepAway()).toBe("afaste-se para sair");
            expect(konclui.call.leaveRoom()).toBe("saia da sala para encerrar");
        });
    });

    // What the panel says of a walk and of a list that did not come: what happened, and what to do now.
    describe("the walk and the list that did not come", () => {
        const en = i18nObject("en-US").konclui.peopleList;
        const pt = i18nObject("pt-BR").konclui.peopleList;

        it("says it is looking for the person before anything is known", () => {
            expect(en.finding({ name: "Ana" })).toBe("Looking for Ana.");
            expect(pt.finding({ name: "Ana" })).toBe("Procurando Ana.");
        });

        it("says the person was not found, why that may be, and what to do", () => {
            expect(en.goNotFound({ name: "Ana" })).toBe(
                "We could not find Ana in this room. They may have left. Try again in a moment.",
            );
            expect(pt.goNotFound({ name: "Ana" })).toBe(
                "Não encontramos Ana nesta sala. A pessoa pode ter saído. Tente de novo em instantes.",
            );
        });

        it("says the walk did not start, why that may be, and what to do", () => {
            expect(en.goNotStarted({ name: "Ana" })).toBe(
                "The walk to Ana could not start. The way may be blocked. Move closer on the map and try again.",
            );
            expect(pt.goNotStarted({ name: "Ana" })).toBe(
                "Não deu para começar a andar até Ana. O caminho pode estar bloqueado. Chegue mais perto pelo mapa e tente de novo.",
            );
        });

        it("leaves the way out of a list that did not load to the button under it, named by what it does", () => {
            expect(en.unavailable()).toBe("The people list could not be loaded.");
            expect(pt.unavailable()).toBe("Não foi possível carregar a lista de pessoas.");
            expect(en.retry()).toBe("Try again");
            expect(pt.retry()).toBe("Tentar de novo");
        });

        it("uses no dash in these texts", () => {
            for (const texts of [en, pt]) {
                const said = [
                    texts.finding({ name: "Ana" }),
                    texts.goNotFound({ name: "Ana" }),
                    texts.goNotStarted({ name: "Ana" }),
                    texts.unavailable(),
                    texts.retry(),
                ];
                for (const text of said) expect(text).not.toMatch(/[\u2013\u2014]| - /);
            }
        });
    });

    // What a person's menu says, what the empty office and a search that found nobody say, and the heading of the count.
    describe("the person's menu, the empty office and the count", () => {
        const en = i18nObject("en-US").konclui;
        const pt = i18nObject("pt-BR").konclui;

        it("names the actions by what they do, in the order the menu has them", () => {
            expect([en.peopleList.goTo(), en.peopleList.message(), en.peopleList.copyName()]).toEqual([
                "Go to",
                "Send message",
                "Copy name",
            ]);
            expect([pt.peopleList.goTo(), pt.peopleList.message(), pt.peopleList.copyName()]).toEqual([
                "Ir até",
                "Enviar mensagem",
                "Copiar nome",
            ]);
        });

        it("says why a person in another room cannot be walked to, and that the room is the one they are in", () => {
            expect(en.peopleList.goElsewhere({ name: "Ana", room: "Sala 2" })).toBe(
                "Ana is in Sala 2. You can only go to people in this room.",
            );
            expect(pt.peopleList.goElsewhere({ name: "Ana", room: "Sala 2" })).toBe(
                "Ana está em Sala 2. Só dá para ir até quem está nesta sala.",
            );
            expect(en.peopleList.goElsewhereNoRoom({ name: "Ana" })).toBe(
                "Ana is in another room. You can only go to people in this room.",
            );
            expect(pt.peopleList.goElsewhereNoRoom({ name: "Ana" })).toBe(
                "Ana está em outra sala. Só dá para ir até quem está nesta sala.",
            );
        });

        it("says why a person with no account cannot be written to", () => {
            expect(en.peopleList.messageNoAccount({ name: "Ana" })).toBe(
                "Ana has no account, so you cannot send a message.",
            );
            expect(pt.peopleList.messageNoAccount({ name: "Ana" })).toBe(
                "Ana não tem conta, então não dá para enviar mensagem.",
            );
        });

        it("says what happened, and what to do, when a name could not be copied", () => {
            expect(en.peopleList.nameCopyFailed({ name: "Ana" })).toBe(
                "We could not copy the name of Ana. The browser did not allow it. Try again.",
            );
            expect(pt.peopleList.nameCopyFailed({ name: "Ana" })).toBe(
                "Não deu para copiar o nome de Ana. O navegador não permitiu. Tente de novo.",
            );
            expect(en.peopleList.nameCopied()).toBe("Name copied.");
            expect(pt.peopleList.nameCopied()).toBe("Nome copiado.");
        });

        it("says the count is unavailable, and not zero", () => {
            expect(en.peopleList.onlineUnavailable()).toBe("Online (unavailable)");
            expect(pt.peopleList.onlineUnavailable()).toBe("Online (indisponível)");
            expect(en.peopleList.onlineUnavailable()).not.toMatch(/\b0\b/);
            expect(pt.peopleList.onlineUnavailable()).not.toMatch(/\b0\b/);
        });

        it("offers to clear a search that found nobody, and to send the link when the office is empty", () => {
            expect(en.peopleList.clearSearch()).toBe("Clear search");
            expect(pt.peopleList.clearSearch()).toBe("Limpar pesquisa");
            expect(en.peopleList.inviteHint()).toBe("Send the office link to invite someone.");
            expect(pt.peopleList.inviteHint()).toBe("Envie o link do escritório para chamar alguém.");
        });

        it("names the link the way the office menu does, so the two buttons are one thing with one name", () => {
            // The empty office reuses the office menu's "Share link" and its two notes, not words of its own.
            expect(en.menu.shareLink()).toBe("Share link");
            expect(pt.menu.shareLink()).toBe("Compartilhar link");
            expect(pt.menu.linkCopied()).toBe("Link copiado");
        });

        it("ends a walk that could not be asked for with what to do next, not only with what failed", () => {
            expect(en.peopleList.goFailed({ name: "Ana" })).toBe(
                "We could not look for Ana. Your connection may have dropped. Check it and try again.",
            );
            expect(pt.peopleList.goFailed({ name: "Ana" })).toBe(
                "Não deu para procurar Ana. A conexão pode ter caído. Confira a conexão e tente de novo.",
            );
        });

        it("uses no dash in any of these texts, in either language", () => {
            for (const texts of [en, pt]) {
                const said = [
                    texts.peopleList.goTo(),
                    texts.peopleList.message(),
                    texts.peopleList.copyName(),
                    texts.peopleList.nameCopied(),
                    texts.peopleList.nameCopyFailed({ name: "Ana" }),
                    texts.peopleList.goElsewhere({ name: "Ana", room: "Sala 2" }),
                    texts.peopleList.goElsewhereNoRoom({ name: "Ana" }),
                    texts.peopleList.messageNoAccount({ name: "Ana" }),
                    texts.peopleList.onlineUnavailable(),
                    texts.peopleList.clearSearch(),
                    texts.peopleList.inviteHint(),
                    texts.peopleList.goFailed({ name: "Ana" }),
                ];
                for (const text of said) expect(text).not.toMatch(/[\u2013\u2014]| - /);
            }
        });
    });

    describe("in the locales that carry the en-US text", () => {
        // Arabic and the two Sorbian languages have plural forms the two English ones do not cover: a text with only
        // `person|people` would be blank for 0 or 2 (Arabic) and for 2 (Sorbian). Every locale gets words for these.
        it.each(["ar-SA", "dsb-DE", "hsb-DE", "de-DE"] as const)("%s has words for every count", (locale) => {
            loadLocale(locale);
            const { konclui } = i18nObject(locale);

            for (const count of [0, 1, 2, 3, 4, 5, 11, 22, 100, 102]) {
                expect(konclui.call.conversation({ count })).toBe(
                    `Conversation with ${count} ${count === 1 ? "person" : "people"}`,
                );
                expect(konclui.call.conversationIn({ place: "Sala 01", count })).toBe(
                    `Sala 01 · conversation with ${count} ${count === 1 ? "person" : "people"}`,
                );
            }
        });
    });
});

describe("the new texts exist in every locale", () => {
    const keys = [
        "message",
        "copyName",
        "nameCopied",
        "nameCopyFailed",
        "goElsewhere",
        "goElsewhereNoRoom",
        "messageNoAccount",
        "onlineUnavailable",
        "clearSearch",
        "inviteHint",
        "goFailed",
    ] as const;

    it.each(locales)("%s has every one of them, with its name and room where they are asked for", (locale) => {
        loadLocale(locale);
        const { peopleList } = i18nObject(locale).konclui;

        for (const key of keys) {
            const text = (peopleList[key] as (values: { name: string; room: string }) => string)({
                name: "Ana",
                room: "Sala 2",
            });
            expect(text).not.toBe("");
        }
        expect(peopleList.goElsewhere({ name: "Ana", room: "Sala 2" })).toContain("Sala 2");
        expect(peopleList.nameCopyFailed({ name: "Ana" })).toContain("Ana");
    });
});
