import type { BaseTranslation } from "../i18n-types";

const statusModal: BaseTranslation = {
    accept: "Accept",
    close: "Close",
    confirm: "Go back online",
    stayInCurrentStatus: "Stay as I am",
    goBackToOnlineStatusLabel: "Do you want to go back online?",
    allowNotification: "Allow notifications?",
    allowNotificationExplanation: "Get a desktop notification when someone wants to talk to you.",
    audioPlaybackBlocked: "Your browser blocked audio playback.",
    audioPlaybackInterrupted: "Audio playback was interrupted by your browser or operating system.",
    turnSoundOn: "Turn sound on",
    stillInStatus: "Your status has been {status} for {hours:number} h.",
    askAgainIn: "If you keep it, we ask again in {hours} h.",
    restoredStatus: "Your status is still {status}, as you left it.",
    restoredMediaOff: "Your camera and microphone are off.",
    restoredQuiet: "Notifications and sounds are paused.",
};

export default statusModal;
