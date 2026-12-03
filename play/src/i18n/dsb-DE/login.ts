import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const login: DeepPartial<Translation["login"]> = {
    genericError: "Zmólka jo póstawała",
    input: {
        name: {
            placeholder: "Zapódaj swójo mě",
            empty: "Žedno mě njejo zapódane",
            tooLongError: "Mě jo pśeliš dłujke",
            notValidError: "Mě njejo płaśece",
            title: "What should we call you?",
            label: "Your name",
            hint: "Your colleagues see this name.",
            tooLong: "Use {max} characters or fewer. Now it is {count}.",
        },
    },
    terms: "Jolic až kliknjoš na 'dalej', akceptěrujoš {links}.",
    termsOfUse: "Wustawki wužywanja",
    privacyPolicy: "Deklaracija dla woplěwanja datow",
    cookiePolicy: "Regule za placki (cookije)",
    continue: "Dalej",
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
