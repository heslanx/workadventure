import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const refreshPrompt: DeepPartial<Translation["refreshPrompt"]> = {
    refresh: "更新",
    title: "マップが変わりました",
    description: "新しいバージョンを見るには再読み込みしてください。送信していない内容は失われます。",
    countdown: "{seconds}秒後に自動で再読み込みします。",
    reloadNow: "今すぐ再読み込み",
    notNow: "今はしない",
    pendingTitle: "マップに新しいバージョンがあります",
    pendingDescription: "作業が終わったら再読み込みしてください。",
};

export default refreshPrompt;
