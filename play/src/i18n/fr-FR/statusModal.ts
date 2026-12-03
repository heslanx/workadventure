import type { Translation } from "../i18n-types";
import type { DeepPartial } from "../DeepPartial";

const statusModal: DeepPartial<Translation["statusModal"]> = {
    accept: "Accepter",
    close: "Fermer",
    confirm: "Confirmer",
    goBackToOnlineStatusLabel: "Veux-tu revenir en ligne ?",
    allowNotification: "Autoriser les notifications ?",
    allowNotificationExplanation: "Recevoir une notification de bureau lorsque quelqu'un souhaite me parler.",
    audioPlaybackBlocked: "Votre navigateur a bloqué la lecture audio.",
    audioPlaybackInterrupted:
        "La lecture audio a été interrompue par votre navigateur ou votre système d'exploitation.",
    turnSoundOn: "Activer le son",
    stayInCurrentStatus: "Rester tel quel",
    stillInStatus: "Ton statut est {status} depuis {hours} h.",
    askAgainIn: "Si tu le gardes, nous te redemanderons dans {hours} h.",
    restoredStatus: "Ton statut est toujours {status}, comme tu l'as laissé.",
    restoredMediaOff: "Ta caméra et ton micro sont coupés.",
    restoredQuiet: "Les notifications et les sons sont en pause.",
};

export default statusModal;
