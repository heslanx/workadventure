import type { BaseTranslation } from "../i18n-types";

const login: BaseTranslation = {
    input: {
        name: {
            placeholder: "Digite seu nome",
            empty: "O nome está vazio",
            tooLongError: "O nome é muito longo. Reduza para {max} caracteres ou menos.",
            characterCount: "{count}/{max} caracteres",
            notValidError: "O nome não é válido",
        },
    },
    genericError: "Seu nome não foi salvo. Você ainda não pode entrar. Tente de novo.",
    terms: "Ao continuar, você concorda com nossos {links}.",
    termsOfUse: "termos de uso",
    privacyPolicy: "política de privacidade",
    cookiePolicy: "política de cookies",
    continue: "Entrar no mundo",
};

export default login;
