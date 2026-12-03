import type { BaseTranslation } from "../i18n-types";

const woka: BaseTranslation = {
    customWoka: {
        title: "Personalize seu personagem",
        navigation: {
            finish: "Terminar",
            backToDefaultWoka: "Voltar ao personagem padrão",
        },
        randomize: "Randomizar",
        noPartSelected: "Seu avatar ainda não tem nenhuma parte escolhida. Escolha as opções e toque em Terminar.",
        saveError: "Não foi possível salvar seu avatar. Tente de novo.",
        parts: {
            body: "Corpo",
            eyes: "Olhos",
            hair: "Cabelo",
            clothes: "Roupas",
            hat: "Chapéu",
            accessory: "Acessório",
        },
    },
    selectWoka: {
        title: "Escolha seu avatar",
        continue: "Continuar",
        customize: "Personalizar avatar",
        randomize: "Selecionar aleatoriamente",
    },
    menu: {
        businessCard: "Cartão de visitas",
    },
    loadError: "Não foi possível carregar os avatares. Verifique sua internet e tente de novo.",
    retry: "Tentar de novo",
};

export default woka;
