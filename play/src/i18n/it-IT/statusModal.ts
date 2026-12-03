import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const statusModal: DeepPartial<Translation["statusModal"]> = {
    accept: "Accetta",
    allowNotificationExplanation: "Get a desktop notification when someone wants to talk to you.",
    close: "Chiudi",
    confirm: "Conferma",
    goBackToOnlineStatusLabel: "Vuoi tornare online?",
    allowNotification: "Vuoi consentire le notifiche?",
    audioPlaybackBlocked: "Il browser ha bloccato la riproduzione audio.",
    audioPlaybackInterrupted: "La riproduzione audio è stata interrotta dal browser o dal sistema operativo.",
    turnSoundOn: "Attiva l'audio",
    stayInCurrentStatus: "Resto come sono",
    stillInStatus: "Il tuo stato è {status} da {hours} h.",
    askAgainIn: "Se lo mantieni, te lo richiediamo tra {hours} h.",
    restoredStatus: "Il tuo stato è ancora {status}, come lo hai lasciato.",
    restoredMediaOff: "La tua fotocamera e il tuo microfono sono spenti.",
    restoredQuiet: "Notifiche e suoni sono in pausa.",
};

export default statusModal;
