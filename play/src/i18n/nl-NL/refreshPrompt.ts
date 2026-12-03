import type { Translation } from "../i18n-types";
import type { DeepPartial } from "../DeepPartial";

const refreshPrompt: DeepPartial<Translation["refreshPrompt"]> = {
    refresh: "Herlaad",
    title: "De kaart is veranderd",
    description: "Herlaad om de nieuwe versie te zien. Wat je niet hebt verstuurd, gaat verloren.",
    countdown: "Automatisch herladen over {seconds} {{seconde|seconden}}.",
    reloadNow: "Nu herladen",
    notNow: "Nu niet",
    pendingTitle: "De kaart heeft een nieuwe versie",
    pendingDescription: "Herlaad als je klaar bent met waar je mee bezig bent.",
};

export default refreshPrompt;
