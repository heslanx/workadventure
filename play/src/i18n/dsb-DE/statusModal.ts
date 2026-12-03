import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const statusModal: DeepPartial<Translation["statusModal"]> = {
    accept: "Akceptěrowaś",
    close: "Zacyniś",
    confirm: "Wobkšuśiś",
    goBackToOnlineStatusLabel: "Cośo se wróśiś online?",
    allowNotification: "Powěźeśe dowóliś?",
    allowNotificationExplanation: "Dostańśo powěźeńku na desktopje, gaž něchten z wami powědaś co.",
    audioPlaybackBlocked: "Waš wobglědowak jo wótgrawanje awdia zablokěrował.",
    audioPlaybackInterrupted: "Wótgrawanje awdia jo se pśez waš wobglědowak abo źěłowy system pśetergnuło.",
    turnSoundOn: "Zuk zmóžniś",
    stayInCurrentStatus: "Tak wóstaś, ako som",
    stillInStatus: "Waš status jo {status} južo {hours} h.",
    askAgainIn: "Jolic jen wóstanjo, se za {hours} h znowego pšašamy.",
    restoredStatus: "Waš status jo hyšći {status}, kaž sćo jen wóstajił.",
    restoredMediaOff: "Waša kamera a waš mikrofon stej wupnjonej.",
    restoredQuiet: "Powěźeńki a zukawy su zastajone.",
};

export default statusModal;
