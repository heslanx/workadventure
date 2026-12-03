import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const refreshPrompt: DeepPartial<Translation["refreshPrompt"]> = {
    refresh: "새로 고침",
    title: "지도가 바뀌었습니다",
    description: "새 버전을 보려면 새로 고치세요. 보내지 않은 내용은 사라집니다.",
    countdown: "{seconds}초 후 자동으로 새로 고칩니다.",
    reloadNow: "지금 새로 고침",
    notNow: "지금은 안 함",
    pendingTitle: "지도에 새 버전이 있습니다",
    pendingDescription: "하던 일을 마치면 새로 고치세요.",
};

export default refreshPrompt;
