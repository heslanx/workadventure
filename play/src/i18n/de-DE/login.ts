import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const login: DeepPartial<Translation["login"]> = {
    input: {
        name: {
            placeholder: "Trage deinen Namen ein",
            empty: "Kein Name angegeben",
            tooLongError: "Der Name ist zu lang",
            notValidError: "Der Name ist ungültig",
            title: "What should we call you?",
            label: "Your name",
            hint: "Your colleagues see this name.",
            tooLong: "Use {max} characters or fewer. Now it is {count}.",
        },
    },
    genericError: "Ein Fehler ist aufgetreten",
    terms: "Wenn du fortfährst, akzeptierst du die {links}.",
    termsOfUse: "Nutzungsbedingungen",
    privacyPolicy: "Datenschutzerklärung",
    cookiePolicy: "Cookierichtlinien",
    continue: "Fortfahren",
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
