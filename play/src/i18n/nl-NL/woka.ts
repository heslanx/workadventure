import type { Translation } from "../i18n-types";
import type { DeepPartial } from "../DeepPartial";

const woka: DeepPartial<Translation["woka"]> = {
    customWoka: {
        title: "Bouw je WOKA",
        navigation: {
            finish: "Voltooien",
            backToDefaultWoka: "Terug naar standaard WOKA",
        },
        randomize: "Willekeurig",
        noPartSelected: "Je WOKA heeft nog geen gekozen onderdeel. Kies de opties en druk dan op Voltooien.",
        saveError: "We konden je WOKA niet opslaan. Probeer het opnieuw.",
        parts: {
            body: "Lichaam",
            eyes: "Ogen",
            hair: "Haar",
            clothes: "Kleding",
            hat: "Hoed",
            accessory: "Accessoire",
        },
    },
    selectWoka: {
        title: "Selecteer je WOKA",
        continue: "Doorgaan",
        customize: "Bouw je WOKA",
        randomize: "Willekeurig",
    },
    menu: {
        businessCard: "Visitekaartje",
    },
    loadError: "We konden de WOKA's niet laden. Controleer je verbinding en probeer het opnieuw.",
    retry: "Opnieuw proberen",
};

export default woka;
