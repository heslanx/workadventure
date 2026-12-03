import type { BaseTranslation } from "../i18n-types";

const login: BaseTranslation = {
    input: {
        name: {
            placeholder: "Digite seu nome",
            empty: "Escreva seu nome para continuar.",
            tooLongError: "O nome é longo demais. Use um nome mais curto.",
            notValidError: "Esse nome não é aceito. Tente outro.",
            title: "Como devemos chamar você?",
            label: "Seu nome",
            hint: "Seus colegas veem este nome.",
            tooLong: "Use no máximo {max} caracteres. Agora são {count}.",
        },
    },
    genericError: "Seu nome não foi salvo. Você ainda não pode entrar. Tente de novo.",
    terms: "Ao continuar, você concorda com nossos {links}.",
    termsOfUse: "termos de uso",
    privacyPolicy: "política de privacidade",
    cookiePolicy: "política de cookies",
    continue: "Continuar",
    back: "Voltar",
    steps: {
        label: "Etapas da entrada",
        position: "Passo {current} de {total}",
        name: "Seu nome",
        avatar: "Seu avatar",
        companion: "Seu companheiro",
        camera: "Câmera e microfone",
    },
    backToOffice: "Voltar ao escritório",
};

export default login;
