import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const woka: DeepPartial<Translation["woka"]> = {
    customWoka: {
        title: "Crea il tuo WOKA",
        navigation: {
            finish: "Finisci",
            backToDefaultWoka: "Torna al WOKA predefinito",
        },
        randomize: "Casuale",
        noPartSelected: "Il tuo WOKA non ha ancora nessuna parte scelta. Scegli le opzioni, poi premi Finisci.",
        saveError: "Non siamo riusciti a salvare il tuo WOKA. Riprova.",
        parts: {
            body: "Corpo",
            eyes: "Occhi",
            hair: "Capelli",
            clothes: "Vestiti",
            hat: "Cappello",
            accessory: "Accessorio",
        },
    },
    selectWoka: {
        title: "Seleziona il tuo WOKA",
        continue: "Continua",
        customize: "Crea il tuo WOKA",
        randomize: "Seleziona casualmente",
    },
    menu: {
        businessCard: "Biglietto da visita",
    },
    loadError: "Non siamo riusciti a caricare i WOKA. Controlla la connessione e riprova.",
    retry: "Riprova",
};

export default woka;
