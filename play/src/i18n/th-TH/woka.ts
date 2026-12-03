import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const woka: DeepPartial<Translation["woka"]> = {
    customWoka: {
        title: "สร้าง WOKA ของคุณ",
        navigation: {
            finish: "เสร็จสิ้น",
            backToDefaultWoka: "กลับไปใช้ WOKA เริ่มต้น",
        },
        randomize: "สุ่ม",
        noPartSelected: "WOKA ของคุณยังไม่ได้เลือกส่วนใดเลย เลือกตัวเลือก แล้วกดเสร็จสิ้น",
        saveError: "บันทึก WOKA ของคุณไม่ได้ ลองอีกครั้ง",
        parts: {
            body: "ร่างกาย",
            eyes: "ดวงตา",
            hair: "ผม",
            clothes: "เสื้อผ้า",
            hat: "หมวก",
            accessory: "เครื่องประดับ",
        },
    },
    selectWoka: {
        title: "เลือก WOKA ของคุณ",
        continue: "ดำเนินการต่อ",
        customize: "สร้าง WOKA ของคุณ",
        randomize: "เลือกแบบสุ่ม",
    },
    menu: {
        businessCard: "นามบัตร",
    },
    loadError: "โหลด WOKA ไม่ได้ ตรวจสอบการเชื่อมต่อ แล้วลองอีกครั้ง",
    retry: "ลองอีกครั้ง",
};

export default woka;
