import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const woka: DeepPartial<Translation["woka"]> = {
    customWoka: {
        title: "Personalitzar el vostre WOKA",
        navigation: {
            finish: "Acabar",
            backToDefaultWoka: "Tornar al WOKA per defecte",
        },
        randomize: "Aleatori",
        noPartSelected: "El vostre WOKA encara no té cap part triada. Trieu les opcions i premeu Acabar.",
        saveError: "No hem pogut desar el vostre WOKA. Torneu-ho a provar.",
        parts: {
            body: "Cos",
            eyes: "Ulls",
            hair: "Cabell",
            clothes: "Roba",
            hat: "Barret",
            accessory: "Accessori",
        },
    },
    selectWoka: {
        title: "Seleccionar el vostre WOKA",
        continue: "Continuar",
        customize: "Personalitzar el vostre WOKA",
        randomize: "Seleccionar aleatòriament",
    },
    menu: {
        businessCard: "Targeta de visita",
    },
    loadError: "No hem pogut carregar els WOKA. Comproveu la connexió i torneu-ho a provar.",
    retry: "Torna-ho a provar",
};

export default woka;
