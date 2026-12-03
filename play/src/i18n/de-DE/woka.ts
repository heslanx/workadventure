import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const woka: DeepPartial<Translation["woka"]> = {
    customWoka: {
        title: "Bearbeite deinen WOKA",
        navigation: {
            finish: "Fertig",
            backToDefaultWoka: "Zurück zum Standard-WOKA",
        },
        randomize: "Zufällig auswählen",
        noPartSelected:
            "Für deinen WOKA ist noch kein Teil ausgewählt. Wähle die Optionen aus und drücke dann auf Fertig.",
        saveError: "Wir konnten deinen WOKA nicht speichern. Versuche es erneut.",
        parts: {
            body: "Körper",
            eyes: "Augen",
            hair: "Haare",
            clothes: "Kleidung",
            hat: "Hut",
            accessory: "Accessoire",
        },
    },
    selectWoka: {
        title: "Deinen WOKA auswählen",
        continue: "Weiter",
        customize: "Bearbeite deinen WOKA",
        randomize: "Zufällig auswählen",
    },
    menu: {
        businessCard: "Visitenkarte",
    },
    loadError: "Wir konnten die WOKAs nicht laden. Überprüfe deine Internetverbindung und versuche es erneut.",
    retry: "Erneut versuchen",
};

export default woka;
