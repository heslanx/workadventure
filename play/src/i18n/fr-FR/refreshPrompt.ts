import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const refreshPrompt: DeepPartial<Translation["refreshPrompt"]> = {
    refresh: "Rafraîchir",
    title: "La carte a changé",
    description: "Rechargez pour voir la nouvelle version. Ce que vous n'avez pas envoyé est perdu.",
    countdown: "Rechargement automatique dans {seconds} seconde{{s}}.",
    reloadNow: "Recharger maintenant",
    notNow: "Pas maintenant",
    pendingTitle: "La carte a une nouvelle version",
    pendingDescription: "Rechargez quand vous aurez fini ce que vous faites.",
};

export default refreshPrompt;
