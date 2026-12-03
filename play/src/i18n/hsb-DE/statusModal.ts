import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const statusModal: DeepPartial<Translation["statusModal"]> = {
    accept: "Akceptować",
    close: "Začinić",
    confirm: "Wobkrućić",
    goBackToOnlineStatusLabel: "Chceće so wróćić online?",
    allowNotification: "Zdźělenki dowolić?",
    allowNotificationExplanation: "Dóstaće desktopowe zdźělenku, hdyž chce něchtó z wami rěčeć.",
    audioPlaybackBlocked: "Waš wobhladowak je wothrawanje awdija zablokował.",
    audioPlaybackInterrupted: "Wothrawanje awdija je so přez waš wobhladowak abo dźěłowy system přetorhnyło.",
    turnSoundOn: "Zwuk zmóžnić",
    stayInCurrentStatus: "Tak wostać, kaž sym",
    stillInStatus: "Waš status je {status} hižo {hours} h.",
    askAgainIn: "Jeli jón wostajiće, so za {hours} h znowa prašamy.",
    restoredStatus: "Waš status je hišće {status}, kaž sće jón wostajił.",
    restoredMediaOff: "Waša kamera a waš mikrofon stej wupinjenej.",
    restoredQuiet: "Zdźělenki a zwuki su zastajene.",
};

export default statusModal;
