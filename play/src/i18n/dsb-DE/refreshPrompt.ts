import type { Translation } from "../i18n-types";
import type { DeepPartial } from "../DeepPartial";

const refreshPrompt: DeepPartial<Translation["refreshPrompt"]> = {
    refresh: "Aktualizěrowanje",
    title: "Kórta jo se změniła",
    description: "Zacytaj znowa, aby wiźeł nowu wersiju. Což njejsy pósłał, se zgubi.",
    countdown: "Awtomatiske znowazacytanje za {seconds} s.",
    reloadNow: "Něnto znowego zacytaś",
    notNow: "Nic něnto",
    pendingTitle: "Kórta ma nowu wersiju",
    pendingDescription: "Zacytaj znowa, gaž sy gótowy ze swójim źěłom.",
};

export default refreshPrompt;
