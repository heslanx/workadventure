import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const error: DeepPartial<Translation["error"]> = {
    accessLink: {
        title: "Ungültiger Zugangslink",
        subTitle: "Karte konnte nicht gefunden werden. Prüfe bitte deinen Zugangslink.",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRejected: {
        title: "Verbindungen verweigert",
        subTitle: "Du kannst diese Welt nicht betreten. Versuche es später noch einmal {error}.",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRetry: {
        unableConnect: "Verbindung zum Server verloren. Du kannst nicht mit anderen sprechen.",
        retrying: "Automatischer neuer Versuch. Diese Meldung verschwindet, sobald der Server antwortet.",
    },
    errorDialog: {
        title: "Fehler 😱",
        hasReportIssuesUrl:
            "Für weitere Informationen wende dich bitte an die Administratoren oder melde einen Fehler unter:",
        noReportIssuesUrl: "Für weitere Informationen wende dich bitte an die Administratoren dieser Welt.",
        messageFAQ: "Du kannst auch unsere FAQ lesen:",
        reload: "Neu laden",
        close: "Schließen",
        summaryClosable:
            "Etwas ist schiefgelaufen und deine Anfrage wurde nicht abgeschlossen. Schließe diesen Hinweis und versuche es erneut. Wenn das weiterhin passiert, lade die Seite neu.",
        summaryBlocking:
            "Etwas ist schiefgelaufen und diese Seite kann nicht weiterlaufen. Lade die Seite neu, um fortzufahren.",
    },
    errorScreen: {
        genericTitle: "Wir konnten diese Welt nicht öffnen.",
        genericNextStep:
            "Lade die Seite neu, um es erneut zu versuchen. Wenn das weiterhin passiert, wende dich an deinen Administrator.",
        networkTitle: "Wir konnten den Server nicht erreichen.",
        networkNextStep: "Überprüfe deine Internetverbindung und lade dann die Seite neu.",
        reload: "Seite neu laden",
        showDetails: "Details anzeigen",
        code: "Fehlercode {code}",
        updateTitle: "Es gibt eine neue Version.",
        updateNextStep:
            "Ein Teil dieser Seite konnte nicht geladen werden, weil sie aktualisiert wurde. Lade die Seite neu, um fortzufahren.",
        copyDetails: "Details kopieren",
        detailsCopied: "Details kopiert",
        copyFailed: "Kopieren nicht möglich. Markiere den Text und kopiere ihn selbst.",
    },
};

export default error;
