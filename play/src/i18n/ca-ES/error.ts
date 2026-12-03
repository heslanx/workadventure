import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const error: DeepPartial<Translation["error"]> = {
    accessLink: {
        title: "Enllaç d'accés incorrecte",
        subTitle: "No s'ha trobat el mapa. Si us plau, reviseu el vostre enllaç d'accés.",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRejected: {
        title: "Conexió rebutjada",
        subTitle: "No podeu unir-vos al Món. Intenteu-lo de nou més tard {error}.",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRetry: {
        unableConnect: "S'ha perdut la connexió amb el servidor. No podràs parlar amb els altres.",
        retrying: "S'està tornant a provar automàticament. Aquest missatge desapareix quan el servidor respon.",
    },
    errorDialog: {
        title: "Error 😱",
        hasReportIssuesUrl: "Si voleu més informació, podeu contactar amb l'administrador o informar d'un problema a:",
        noReportIssuesUrl: "Si voleu més informació, podeu contactar amb l'administrador del món.",
        messageFAQ: "També podeu consultar la nostra:",
        reload: "Recarregar",
        close: "Tancar",
        summaryClosable:
            "Alguna cosa ha anat malament i el que has demanat no s'ha completat. Tanca aquest avís i torna-ho a provar. Si continua passant, recarrega la pàgina.",
        summaryBlocking:
            "Alguna cosa ha anat malament i aquesta pàgina no pot continuar. Recarrega la pàgina per seguir.",
    },
    errorScreen: {
        genericTitle: "No hem pogut obrir aquest món.",
        genericNextStep:
            "Recarrega la pàgina per tornar-ho a provar. Si continua passant, contacta amb el teu administrador.",
        networkTitle: "No hem pogut connectar amb el servidor.",
        networkNextStep: "Comprova la connexió a Internet i després recarrega la pàgina.",
        reload: "Recarrega la pàgina",
        showDetails: "Mostra els detalls",
        code: "Codi d'error {code}",
        updateTitle: "Hi ha una versió nova.",
        updateNextStep:
            "Una part d'aquesta pàgina no s'ha pogut carregar perquè s'ha actualitzat. Recarrega la pàgina per continuar.",
        copyDetails: "Copia els detalls",
        detailsCopied: "Detalls copiats",
        copyFailed: "No s'ha pogut copiar. Selecciona el text i copia'l tu mateix.",
    },
};

export default error;
