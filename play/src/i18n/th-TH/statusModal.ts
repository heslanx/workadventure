import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const statusModal: DeepPartial<Translation["statusModal"]> = {
    accept: "ยอมรับ",
    close: "ปิด",
    confirm: "ยืนยัน",
    goBackToOnlineStatusLabel: "คุณต้องการกลับมาออนไลน์หรือไม่?",
    allowNotification: "อนุญาตการแจ้งเตือนหรือไม่?",
    allowNotificationExplanation: "รับการแจ้งเตือนบนเดสก์ท็อปเมื่อมีคนต้องการพูดคุยกับคุณ",
    audioPlaybackBlocked: "เบราว์เซอร์ของคุณบล็อกการเล่นเสียง",
    audioPlaybackInterrupted: "การเล่นเสียงถูกขัดจังหวะโดยเบราว์เซอร์หรือระบบปฏิบัติการของคุณ",
    turnSoundOn: "เปิดเสียง",
    stayInCurrentStatus: "คงสถานะเดิม",
    stillInStatus: "สถานะของคุณเป็น {status} มาแล้ว {hours} ชม.",
    askAgainIn: "หากคงสถานะไว้ เราจะถามอีกครั้งใน {hours} ชม.",
    restoredStatus: "สถานะของคุณยังคงเป็น {status} ตามที่คุณทิ้งไว้",
    restoredMediaOff: "กล้องและไมโครโฟนของคุณปิดอยู่",
    restoredQuiet: "การแจ้งเตือนและเสียงถูกหยุดชั่วคราว",
};

export default statusModal;
