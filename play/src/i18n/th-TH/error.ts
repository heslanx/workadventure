import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const error: DeepPartial<Translation["error"]> = {
    accessLink: {
        title: "ลิงก์เข้าถึงไม่ถูกต้อง",
        subTitle: "ไม่พบแผนที่ กรุณาตรวจสอบลิงก์เข้าถึงของคุณ",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRejected: {
        title: "การเชื่อมต่อถูกปฏิเสธ",
        subTitle: "คุณไม่สามารถเข้าร่วมโลกนี้ได้ กรุณาลองใหม่ภายหลัง {error}",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRetry: {
        unableConnect: "การเชื่อมต่อกับเซิร์ฟเวอร์ขาดหาย คุณจะไม่สามารถพูดคุยกับผู้อื่นได้",
        retrying: "กำลังลองใหม่โดยอัตโนมัติ ข้อความนี้จะหายไปเมื่อเซิร์ฟเวอร์ตอบกลับ",
    },
    errorDialog: {
        title: "ข้อผิดพลาด 😱",
        hasReportIssuesUrl: "หากต้องการข้อมูลเพิ่มเติม คุณสามารถติดต่อผู้ดูแลระบบ หรือรายงานปัญหาได้ที่:",
        noReportIssuesUrl: "หากต้องการข้อมูลเพิ่มเติม คุณสามารถติดต่อผู้ดูแลของโลกนี้",
        messageFAQ: "คุณยังสามารถดูได้ที่:",
        reload: "โหลดใหม่",
        close: "ปิด",
        summaryClosable: "เกิดข้อผิดพลาด และสิ่งที่คุณขอไม่เสร็จสมบูรณ์ ปิดประกาศนี้แล้วลองอีกครั้ง หากยังเกิดขึ้นอยู่ ให้โหลดหน้าใหม่",
        summaryBlocking: "เกิดข้อผิดพลาด และหน้านี้ทำงานต่อไม่ได้ โหลดหน้าใหม่เพื่อดำเนินการต่อ",
    },
    errorScreen: {
        genericTitle: "เราเปิดโลกนี้ไม่ได้",
        genericNextStep: "โหลดหน้าใหม่เพื่อลองอีกครั้ง หากยังเกิดขึ้นอยู่ ให้ติดต่อผู้ดูแลระบบ",
        networkTitle: "เราเชื่อมต่อเซิร์ฟเวอร์ไม่ได้",
        networkNextStep: "ตรวจสอบการเชื่อมต่ออินเทอร์เน็ต แล้วโหลดหน้าใหม่",
        reload: "โหลดหน้าใหม่",
        showDetails: "แสดงรายละเอียด",
        code: "รหัสข้อผิดพลาด {code}",
        updateTitle: "มีเวอร์ชันใหม่",
        updateNextStep: "บางส่วนของหน้านี้โหลดไม่ได้เพราะมีการอัปเดต โหลดหน้าใหม่เพื่อดำเนินการต่อ",
        copyDetails: "คัดลอกรายละเอียด",
        detailsCopied: "คัดลอกรายละเอียดแล้ว",
        copyFailed: "คัดลอกไม่ได้ เลือกข้อความแล้วคัดลอกด้วยตัวเอง",
    },
};

export default error;
