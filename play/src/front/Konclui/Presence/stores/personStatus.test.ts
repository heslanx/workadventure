import { AvailabilityStatus } from "@workadventure/messages";
import { describe, expect, it } from "vitest";
import { i18nObject } from "../../../../i18n/i18n-util";
import { loadLocale } from "../../../../i18n/i18n-util.sync";
import { menuNameOfStatus, toneOfStatus, type MenuStatusName } from "./personStatus";

loadLocale("en-US");
loadLocale("pt-BR");

describe("toneOfStatus", () => {
    it("gives each status of the office menu its own tone", () => {
        expect(toneOfStatus(AvailabilityStatus.ONLINE)).toBe("online");
        expect(toneOfStatus(AvailabilityStatus.BUSY)).toBe("busy");
        expect(toneOfStatus(AvailabilityStatus.BACK_IN_A_MOMENT)).toBe("away");
        expect(toneOfStatus(AvailabilityStatus.DO_NOT_DISTURB)).toBe("dnd");
    });

    it("says busy with a tone of its own, and not with the tone of away", () => {
        expect(toneOfStatus(AvailabilityStatus.BUSY)).not.toBe(toneOfStatus(AvailabilityStatus.AWAY));
    });

    it("groups the statuses a call or a place decides with the one they stand for", () => {
        for (const status of [
            AvailabilityStatus.JITSI,
            AvailabilityStatus.BBB,
            AvailabilityStatus.LIVEKIT,
            AvailabilityStatus.LISTENER,
            AvailabilityStatus.SPEAKER,
        ]) {
            expect(toneOfStatus(status)).toBe("online");
        }
        expect(toneOfStatus(AvailabilityStatus.IDLE)).toBe("away");
        expect(toneOfStatus(AvailabilityStatus.AWAY)).toBe("away");
        expect(toneOfStatus(AvailabilityStatus.SILENT)).toBe("dnd");
    });

    it("has no tone for a status nobody sent, or one it does not know", () => {
        expect(toneOfStatus(undefined)).toBe("unknown");
        expect(toneOfStatus(99)).toBe("unknown");
    });
});

describe("menuNameOfStatus", () => {
    it("names each status the office menu offers by the menu's own name for it", () => {
        expect(menuNameOfStatus(AvailabilityStatus.ONLINE)).toBe("online");
        expect(menuNameOfStatus(AvailabilityStatus.BUSY)).toBe("busy");
        expect(menuNameOfStatus(AvailabilityStatus.BACK_IN_A_MOMENT)).toBe("away");
        expect(menuNameOfStatus(AvailabilityStatus.DO_NOT_DISTURB)).toBe("doNotDisturb");
    });

    it("says Away for the away that upstream sets by itself, as the menu does", () => {
        expect(menuNameOfStatus(AvailabilityStatus.AWAY)).toBe("away");
    });

    it("leaves a status the menu has no name for to upstream's", () => {
        for (const status of [
            AvailabilityStatus.IDLE,
            AvailabilityStatus.JITSI,
            AvailabilityStatus.SILENT,
            undefined,
        ]) {
            expect(menuNameOfStatus(status)).toBeUndefined();
        }
    });

    it("names every one of them by a key the office menu has, in the words the menu uses", () => {
        const names: readonly MenuStatusName[] = ["online", "busy", "away", "doNotDisturb"];
        const pt = i18nObject("pt-BR").konclui.menu;
        const en = i18nObject("en-US").konclui.menu;

        expect(names.map((name) => pt[name]())).toEqual(["Disponível", "Ocupado", "Ausente", "Não perturbe"]);
        expect(names.map((name) => en[name]())).toEqual(["Available", "Busy", "Away", "Do not disturb"]);
    });
});
