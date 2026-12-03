import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const statusModal: DeepPartial<Translation["statusModal"]> = {
    accept: "接受",
    close: "关闭",
    confirm: "确认",
    goBackToOnlineStatusLabel: "您想重新上线吗？",
    allowNotification: "允许通知？",
    allowNotificationExplanation: "当有人想与您交谈时，接收桌面通知。",
    audioPlaybackBlocked: "您的浏览器阻止了音频播放。",
    audioPlaybackInterrupted: "音频播放已被您的浏览器或操作系统中断。",
    turnSoundOn: "开启声音",
    stayInCurrentStatus: "保持现状",
    stillInStatus: "您的状态已是{status}，持续 {hours} 小时。",
    askAgainIn: "如果保持不变，我们将在 {hours} 小时后再次询问。",
    restoredStatus: "您的状态仍是{status}，和您离开时一样。",
    restoredMediaOff: "您的摄像头和麦克风已关闭。",
    restoredQuiet: "通知和声音已暂停。",
};

export default statusModal;
