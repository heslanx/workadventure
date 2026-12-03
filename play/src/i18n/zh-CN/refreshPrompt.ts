import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const refreshPrompt: DeepPartial<Translation["refreshPrompt"]> = {
    refresh: "刷新",
    title: "地图已更改",
    description: "重新加载以查看新版本。尚未发送的内容会丢失。",
    countdown: "{seconds} 秒后将自动重新加载。",
    reloadNow: "立即重新加载",
    notNow: "暂不",
    pendingTitle: "地图有新版本",
    pendingDescription: "完成手头的事后再重新加载。",
};

export default refreshPrompt;
