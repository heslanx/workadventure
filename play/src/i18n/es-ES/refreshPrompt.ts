import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const refreshPrompt: DeepPartial<Translation["refreshPrompt"]> = {
    refresh: "Actualizar",
    title: "El mapa cambió",
    description: "Recarga para ver la versión nueva. Lo que no hayas enviado se pierde.",
    countdown: "Se recargará solo en {seconds} {{segundo|segundos}}.",
    reloadNow: "Recargar ahora",
    notNow: "Ahora no",
    pendingTitle: "El mapa tiene una versión nueva",
    pendingDescription: "Recarga cuando termines lo que estás haciendo.",
};

export default refreshPrompt;
