import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const login: DeepPartial<Translation["login"]> = {
    input: {
        name: {
            placeholder: "Entrez votre nom",
            empty: "Le nom est vide",
            tooLongError: "Le nom est trop long",
            notValidError: "Le nom n'est pas valide",
            title: "What should we call you?",
            label: "Your name",
            hint: "Your colleagues see this name.",
            tooLong: "Use {max} characters or fewer. Now it is {count}.",
        },
    },
    genericError: "Une erreur est survenue",
    terms: "En continuant, vous acceptez {links}.",
    termsOfUse: "nos conditions d'utilisation",
    privacyPolicy: "notre politique de confidentialité",
    cookiePolicy: "notre politique relative aux cookies",
    continue: "Continuer",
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
