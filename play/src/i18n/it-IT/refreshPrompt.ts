import type { Translation } from "../i18n-types";
import type { DeepPartial } from "../DeepPartial";

const refreshPrompt: DeepPartial<Translation["refreshPrompt"]> = {
    refresh: "Aggiornare",
    title: "La mappa è cambiata",
    description: "Ricarica per vedere la nuova versione. Ciò che non hai inviato va perso.",
    countdown: "Ricaricamento automatico tra {seconds} {{secondo|secondi}}.",
    reloadNow: "Ricarica ora",
    notNow: "Non ora",
    pendingTitle: "La mappa ha una nuova versione",
    pendingDescription: "Ricarica quando hai finito quello che stai facendo.",
};

export default refreshPrompt;
