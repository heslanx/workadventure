import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const refreshPrompt: DeepPartial<Translation["refreshPrompt"]> = {
    refresh: "Actualitzar",
    title: "El mapa ha canviat",
    description: "Torna a carregar per veure la versió nova. El que no hagis enviat es perd.",
    countdown: "Es tornarà a carregar sol d'aquí a {seconds} {{segon|segons}}.",
    reloadNow: "Torna a carregar ara",
    notNow: "Ara no",
    pendingTitle: "El mapa té una versió nova",
    pendingDescription: "Torna a carregar quan acabis el que estàs fent.",
};

export default refreshPrompt;
