import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const woka: DeepPartial<Translation["woka"]> = {
    customWoka: {
        title: "Personnalisez votre Woka",
        navigation: {
            finish: "Terminer",
            backToDefaultWoka: "Retour au WOKA par défaut",
        },
        randomize: "Aléatoire",
        noPartSelected:
            "Aucune partie de votre Woka n'est encore choisie. Choisissez les options, puis appuyez sur Terminer.",
        saveError: "Nous n'avons pas pu enregistrer votre Woka. Réessayez.",
        parts: {
            body: "Corps",
            eyes: "Yeux",
            hair: "Cheveux",
            clothes: "Vêtements",
            hat: "Chapeau",
            accessory: "Accessoire",
        },
    },
    selectWoka: {
        title: "Sélectionnez votre Woka",
        continue: "Continuer",
        customize: "Personnaliser",
        randomize: "Sélectionner aléatoirement",
    },
    menu: {
        businessCard: "Carte de visite",
    },
    loadError: "Nous n'avons pas pu charger les Wokas. Vérifiez votre connexion, puis réessayez.",
    retry: "Réessayer",
};

export default woka;
