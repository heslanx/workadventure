import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const error: DeepPartial<Translation["error"]> = {
    accessLink: {
        title: "Lien d'accès incorrect",
        subTitle: "Impossible de trouver la carte. Veuillez vérifier votre lien d'accès.",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRejected: {
        title: "Connexion rejetée",
        subTitle: "Vous ne pouvez pas rejoindre le monde. Réessayez plus tard {error}.",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRetry: {
        unableConnect: "Connexion au serveur perdue. Vous ne pourrez pas parler aux autres.",
        retrying: "Nouvelle tentative automatique. Ce message disparaît dès que le serveur répond.",
    },
    errorDialog: {
        title: "Erreur 😱",
        hasReportIssuesUrl:
            "Si vous souhaitez obtenir de plus amples informations, vous pouvez contacter l'administrateur ou signaler un problème à l'adresse suivante :",
        noReportIssuesUrl:
            "Si vous souhaitez obtenir de plus amples informations, vous pouvez contacter l'administrateur du monde.",
        messageFAQ: "Vous pouvez également consulter notre :",
        reload: "Recharger",
        close: "Fermer",
        summaryClosable:
            "Un problème est survenu et ce que vous avez demandé n'a pas abouti. Fermez cet avis et réessayez. Si cela continue, rechargez la page.",
        summaryBlocking:
            "Un problème est survenu et cette page ne peut pas continuer. Rechargez la page pour poursuivre.",
    },
    errorScreen: {
        genericTitle: "Nous n'avons pas pu ouvrir ce monde.",
        genericNextStep: "Rechargez la page pour réessayer. Si le problème persiste, contactez votre administrateur.",
        networkTitle: "Nous n'avons pas pu joindre le serveur.",
        networkNextStep: "Vérifiez votre connexion Internet, puis rechargez la page.",
        reload: "Recharger la page",
        showDetails: "Afficher les détails",
        code: "Code d'erreur {code}",
        updateTitle: "Une nouvelle version est disponible.",
        updateNextStep:
            "Une partie de cette page n'a pas pu se charger car elle a été mise à jour. Rechargez la page pour continuer.",
        copyDetails: "Copier les détails",
        detailsCopied: "Détails copiés",
        copyFailed: "Copie impossible. Sélectionnez le texte et copiez-le vous-même.",
    },
};

export default error;
