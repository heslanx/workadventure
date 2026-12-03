import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const refreshPrompt: DeepPartial<Translation["refreshPrompt"]> = {
    refresh: "รีเฟรช",
    title: "แผนที่เปลี่ยนแล้ว",
    description: "โหลดใหม่เพื่อดูเวอร์ชันใหม่ สิ่งที่ยังไม่ได้ส่งจะหายไป",
    countdown: "จะโหลดใหม่เองใน {seconds} วินาที",
    reloadNow: "โหลดใหม่ตอนนี้",
    notNow: "ยังไม่ตอนนี้",
    pendingTitle: "แผนที่มีเวอร์ชันใหม่",
    pendingDescription: "โหลดใหม่เมื่อคุณทำงานเสร็จ",
};

export default refreshPrompt;
