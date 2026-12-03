import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const woka: DeepPartial<Translation["woka"]> = {
    customWoka: {
        title: "Swój WOKA wobźěłaś",
        navigation: {
            finish: "Wuzwóliś",
            backToDefaultWoka: "Do WOKA za pśepokład",
        },
        randomize: "Losowo",
        noPartSelected: "Twój WOKA hyšći žeden źěl wuzwólony njama. Wuzwól opcije a tłoc pótom na Wuzwóliś.",
        saveError: "Njejsmy mógli twój WOKA składowaś. Wopytaj hyšći raz.",
        parts: {
            body: "Śěło",
            eyes: "Wócy",
            hair: "Włosy",
            clothes: "Drastwa",
            hat: "Šapka",
            accessory: "Pśidank",
        },
    },
    selectWoka: {
        title: "Swój WOKA wuzwóliś",
        continue: "Wuzwóliś",
        customize: "Wobźěłaj swój WOKA",
        randomize: "Losowo",
    },
    menu: {
        businessCard: "Wizitna kórtka",
    },
    loadError: "Njejsmy mógli WOKA zacytaś. Pśeglěduj swój internetny zwisk a wopytaj hyšći raz.",
    retry: "Hyšći raz wopytaś",
};

export default woka;
