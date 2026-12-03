import type { Translation } from "../i18n-types";
import type { DeepPartial } from "../DeepPartial";

const statusModal: DeepPartial<Translation["statusModal"]> = {
    accept: "Accepteren",
    allowNotificationExplanation: "Ontvang een desktopmelding wanneer iemand je wil praten.",
    close: "Sluiten",
    confirm: "Bevestigen",
    goBackToOnlineStatusLabel: "Wil je weer online gaan?",
    allowNotification: "Wil je meldingen toestaan?",
    audioPlaybackBlocked: "Je browser heeft het afspelen van audio geblokkeerd.",
    audioPlaybackInterrupted: "Het afspelen van audio is onderbroken door je browser of besturingssysteem.",
    turnSoundOn: "Geluid inschakelen",
    stayInCurrentStatus: "Blijven zoals ik ben",
    stillInStatus: "Je status is al {hours} u {status}.",
    askAgainIn: "Als je hem behoudt, vragen we het over {hours} u opnieuw.",
    restoredStatus: "Je status is nog steeds {status}, zoals je hem hebt achtergelaten.",
    restoredMediaOff: "Je camera en microfoon staan uit.",
    restoredQuiet: "Meldingen en geluiden staan op pauze.",
};

export default statusModal;
