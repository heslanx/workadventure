import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const refreshPrompt: DeepPartial<Translation["refreshPrompt"]> = {
    refresh: "重新整理",
    title: "地圖已變更",
    description: "重新載入以查看新版本。尚未傳送的內容會遺失。",
    countdown: "{seconds} 秒後將自動重新載入。",
    reloadNow: "立即重新載入",
    notNow: "暫時不要",
    pendingTitle: "地圖有新版本",
    pendingDescription: "完成手邊的事再重新載入。",
};

export default refreshPrompt;
