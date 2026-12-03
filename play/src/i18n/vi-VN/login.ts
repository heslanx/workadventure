import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const login: DeepPartial<Translation["login"]> = {
    input: {
        name: {
            placeholder: "Nhập tên của bạn",
            empty: "Tên đang để trống",
            tooLongError: "Tên quá dài",
            notValidError: "Định dạng tên không hợp lệ",
            title: "What should we call you?",
            label: "Your name",
            hint: "Your colleagues see this name.",
            tooLong: "Use {max} characters or fewer. Now it is {count}.",
        },
    },
    genericError: "Đã xảy ra lỗi",
    terms: "Bằng việc tiếp tục, bạn đồng ý với {links} của chúng tôi.",
    termsOfUse: "điều khoản sử dụng",
    privacyPolicy: "chính sách quyền riêng tư",
    cookiePolicy: "chính sách cookie",
    continue: "Tiếp tục",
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
