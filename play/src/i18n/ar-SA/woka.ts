import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const woka: DeepPartial<Translation["woka"]> = {
    customWoka: {
        title: "قم بتحرير WOKA الخاص بك", // "Edit your WOKA"
        navigation: {
            finish: "تم", // "Finish"
            backToDefaultWoka: "العودة إلى WOKA الافتراضي", // "Back to default WOKA"
        },
        randomize: "عشوائي", // "Randomize"
        noPartSelected: "لم يتم اختيار أي جزء من WOKA الخاص بك بعد. اختر الخيارات ثم اضغط على تم.",
        saveError: "تعذر حفظ WOKA الخاص بك. حاول مرة أخرى.",
        parts: {
            body: "الجسم",
            eyes: "العينان",
            hair: "الشعر",
            clothes: "الملابس",
            hat: "القبعة",
            accessory: "الإكسسوار",
        },
    },
    selectWoka: {
        title: "اختر WOKA الخاص بك", // "Select your WOKA"
        continue: "متابعة", // "Continue"
        customize: "قم بتحرير WOKA الخاص بك", // "Customize your WOKA"
        randomize: "اختر عشوائيًا", // "Select Randomly"
    },
    menu: {
        businessCard: "بطاقة العمل", // "Business Card"
    },
    loadError: "تعذر تحميل شخصيات WOKA. تحقق من اتصالك ثم حاول مرة أخرى.",
    retry: "حاول مرة أخرى",
};

export default woka;
