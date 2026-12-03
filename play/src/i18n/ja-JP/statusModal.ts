import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const statusModal: DeepPartial<Translation["statusModal"]> = {
    accept: "受け入れる",
    allowNotificationExplanation: "誰かがあなたと話したいときにデスクトップ通知を受け取ります。",
    close: "閉じる",
    confirm: "確認する",
    goBackToOnlineStatusLabel: "オンラインに戻りますか？",
    allowNotification: "通知を許可しますか？",
    audioPlaybackBlocked: "ブラウザが音声の再生をブロックしました。",
    audioPlaybackInterrupted: "ブラウザまたはオペレーティングシステムにより音声の再生が中断されました。",
    turnSoundOn: "音声を有効にする",
    stayInCurrentStatus: "このままにする",
    stillInStatus: "ステータスが {status} になって {hours} 時間たちました。",
    askAgainIn: "このままにすると、{hours} 時間後にもう一度お聞きします。",
    restoredStatus: "ステータスは前回のまま {status} です。",
    restoredMediaOff: "カメラとマイクはオフです。",
    restoredQuiet: "通知と音は一時停止中です。",
};

export default statusModal;
