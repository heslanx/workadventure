import type { Translation } from "../i18n-types";
import type { DeepPartial } from "../DeepPartial";

const refreshPrompt: DeepPartial<Translation["refreshPrompt"]> = {
    refresh: "Aktualisieren",
    title: "Die Karte hat sich geändert",
    description: "Lade neu, um die neue Version zu sehen. Was du nicht gesendet hast, geht verloren.",
    countdown: "Automatisches Neuladen in {seconds} {{Sekunde|Sekunden}}.",
    reloadNow: "Jetzt neu laden",
    notNow: "Jetzt nicht",
    pendingTitle: "Die Karte hat eine neue Version",
    pendingDescription: "Lade neu, wenn du mit deiner Aufgabe fertig bist.",
};

export default refreshPrompt;
