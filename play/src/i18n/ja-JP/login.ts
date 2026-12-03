import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const login: DeepPartial<Translation["login"]> = {
    input: {
        name: {
            placeholder: "名前を入力してください",
            empty: "名前が入力されていません",
            tooLongError: "名前が長すぎます",
            notValidError: "名前の形式が正しくありません",
            title: "What should we call you?",
            label: "Your name",
            hint: "Your colleagues see this name.",
            tooLong: "Use {max} characters or fewer. Now it is {count}.",
        },
    },
    genericError: "エラーが発生しました",
    terms: "続行すると、{links} に同意したことになります。",
    termsOfUse: "利用規約",
    privacyPolicy: "プライバシーポリシー",
    cookiePolicy: "クッキーに関する方針",
    continue: "続ける",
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
