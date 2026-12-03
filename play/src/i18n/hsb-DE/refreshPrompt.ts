import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const refreshPrompt: DeepPartial<Translation["refreshPrompt"]> = {
    refresh: "Aktualizować",
    title: "Karta je so změniła",
    description: "Začitaj znowa, zo by widźał nowu wersiju. Štož njejsy pósłał, so zhubi.",
    countdown: "Awtomatiske znowa začitanje za {seconds} s.",
    reloadNow: "Nětko znowa začitać",
    notNow: "Nic nětko",
    pendingTitle: "Karta ma nowu wersiju",
    pendingDescription: "Začitaj znowa, hdyž sy z tym hotowy, štož činiš.",
};

export default refreshPrompt;
