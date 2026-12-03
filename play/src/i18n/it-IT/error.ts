import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const error: DeepPartial<Translation["error"]> = {
    accessLink: {
        title: "Link di accesso errato",
        subTitle: "Mappa non trovata. Si prega di controllare il link di accesso.",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRejected: {
        title: "Connessione rifiutata",
        subTitle: "Non puoi entrare nel Mondo. Riprova più tardi {error}.",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRetry: {
        unableConnect: "Connessione al server persa. Non potrai parlare con gli altri.",
        retrying: "Nuovo tentativo automatico. Questo messaggio scompare non appena il server risponde.",
    },
    errorDialog: {
        title: "Errore 😱",
        hasReportIssuesUrl:
            "Se desideri maggiori informazioni, puoi contattare l'amministratore o segnalare un problema a:",
        noReportIssuesUrl: "Se desideri maggiori informazioni, puoi contattare l'amministratore del mondo.",
        messageFAQ: "Puoi anche controllare il nostro:",
        reload: "Ricarica",
        close: "Chiudi",
        summaryClosable:
            "Qualcosa è andato storto e quello che hai chiesto non è stato completato. Chiudi questo avviso e riprova. Se continua, ricarica la pagina.",
        summaryBlocking:
            "Qualcosa è andato storto e questa pagina non può continuare. Ricarica la pagina per proseguire.",
    },
    errorScreen: {
        genericTitle: "Non siamo riusciti ad aprire questo mondo.",
        genericNextStep: "Ricarica la pagina per riprovare. Se il problema persiste, contatta il tuo amministratore.",
        networkTitle: "Non siamo riusciti a raggiungere il server.",
        networkNextStep: "Controlla la tua connessione a Internet, poi ricarica la pagina.",
        reload: "Ricarica la pagina",
        showDetails: "Mostra dettagli",
        code: "Codice errore {code}",
        updateTitle: "È disponibile una nuova versione.",
        updateNextStep:
            "Una parte di questa pagina non si è caricata perché è stata aggiornata. Ricarica la pagina per continuare.",
        copyDetails: "Copia i dettagli",
        detailsCopied: "Dettagli copiati",
        copyFailed: "Impossibile copiare. Seleziona il testo e copialo tu stesso.",
    },
};

export default error;
