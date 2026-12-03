import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const login: DeepPartial<Translation["login"]> = {
    genericError: "Ocurrió un error",
    input: {
        name: {
            placeholder: "Introduzca su nombre",
            empty: "El nombre está vacío",
            tooLongError: "El nombre es muy largo",
            notValidError: "El nombre no es válido",
            title: "What should we call you?",
            label: "Your name",
            hint: "Your colleagues see this name.",
            tooLong: "Use {max} characters or fewer. Now it is {count}.",
        },
    },
    terms: "Si continúa, está de acuerdo con nuestros {links}.",
    termsOfUse: "términos de uso",
    privacyPolicy: "política de privacidad",
    cookiePolicy: "política de cookie",
    continue: "Continuar",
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
