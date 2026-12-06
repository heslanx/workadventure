import type { BaseTranslation } from "../i18n-types";

const login: BaseTranslation = {
    input: {
        name: {
            placeholder: "Enter your name",
            empty: "The name is empty",
            tooLongError: "Name is too long. Shorten it to {max:number} characters or fewer.",
            characterCount: "{count:number}/{max:number} characters",
            notValidError: "Incorrect name format",
        },
    },
    genericError: "Your name was not saved. You cannot enter yet. Try again.",
    terms: "By continuing, you are agreeing to our {links}.",
    termsOfUse: "terms of use",
    privacyPolicy: "privacy policy",
    cookiePolicy: "cookie policy",
    continue: "Enter the world",
};

export default login;
