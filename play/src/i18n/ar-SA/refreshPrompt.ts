import type { Translation } from "../i18n-types";
import type { DeepPartial } from "../DeepPartial";

const refreshPrompt: DeepPartial<Translation["refreshPrompt"]> = {
    refresh: "تحديث", // Refresh
    title: "تغيّرت الخريطة",
    description: "أعد التحميل لرؤية النسخة الجديدة. ما لم ترسله يضيع.",
    countdown: "إعادة التحميل تلقائيًا بعد {seconds} ثانية.",
    reloadNow: "أعد التحميل الآن",
    notNow: "ليس الآن",
    pendingTitle: "للخريطة نسخة جديدة",
    pendingDescription: "أعد التحميل عندما تنتهي مما تفعله.",
};

export default refreshPrompt;
