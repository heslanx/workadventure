import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const woka: DeepPartial<Translation["woka"]> = {
    customWoka: {
        title: "twój WOKA wobdźěłać",
        navigation: {
            finish: "wubrać",
            backToDefaultWoka: "wróćo k WOKA za pśepokład",
        },
        randomize: "Losowo",
        noPartSelected: "Twój WOKA hišće žadyn dźěl wubrany nima. Wubjer opcije a tłóč potom na wubrać.",
        saveError: "Njemóžachmy twój WOKA składować. Spytaj hišće raz.",
        parts: {
            body: "Ćěło",
            eyes: "Woči",
            hair: "Włosy",
            clothes: "Drasta",
            hat: "Klobuk",
            accessory: "Přidatk",
        },
    },
    selectWoka: {
        title: "twój WOKA wuzwolić",
        continue: "wubrać",
        customize: "wobdźěłaj swój WOKA",
        randomize: "Losowo",
    },
    menu: {
        businessCard: "wizitka",
    },
    loadError: "Njemóžachmy WOKA začitać. Přepruwuj swój internetny zwisk a spytaj hišće raz.",
    retry: "Hišće raz spytać",
};

export default woka;
