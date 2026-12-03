import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const login: DeepPartial<Translation["login"]> = {
    input: {
        name: {
            placeholder: "กรอกชื่อของคุณ",
            empty: "ยังไม่ได้กรอกชื่อ",
            tooLongError: "ชื่อยาวเกินไป",
            notValidError: "รูปแบบชื่อไม่ถูกต้อง",
            title: "What should we call you?",
            label: "Your name",
            hint: "Your colleagues see this name.",
            tooLong: "Use {max} characters or fewer. Now it is {count}.",
        },
    },
    genericError: "เกิดข้อผิดพลาด",
    terms: "เมื่อดำเนินการต่อ แสดงว่าคุณยอมรับ {links} ของเรา",
    termsOfUse: "ข้อกำหนดการใช้งาน",
    privacyPolicy: "นโยบายความเป็นส่วนตัว",
    cookiePolicy: "นโยบายคุกกี้",
    continue: "ดำเนินการต่อ",
    back: "Back",
    steps: {
        label: "Entry steps",
        position: "Step {current} of {total}",
        name: "Your name",
        avatar: "Your avatar",
        companion: "Your companion",
        camera: "Camera and microphone",
    },
    backToOffice: "Back to the office",
};

export default login;
