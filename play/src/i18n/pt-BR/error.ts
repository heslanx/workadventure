import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const error: DeepPartial<Translation["error"]> = {
    accessLink: {
        title: "Link de acesso incorreto",
        subTitle: "Não foi possível encontrar o mapa. Verifique seu link de acesso.",
        details: "Se precisar de mais informações, fale com o administrador do escritório.",
    },
    connectionRejected: {
        title: "Conexão rejeitada",
        subTitle: "Você não pode se juntar ao mundo. Tente novamente mais tarde {error}.",
        details: "Se precisar de mais informações, fale com o administrador do escritório.",
    },
    connectionRetry: {
        unableConnect: "Conexão com o servidor perdida. Você não poderá falar com os outros.",
        retrying: "Tentando de novo automaticamente. Esta mensagem some quando o servidor responder.",
    },
    errorDialog: {
        title: "Erro 😱",
        hasReportIssuesUrl:
            "Se você quiser mais informações, entre em contato com o administrador ou informe um problema em:",
        noReportIssuesUrl: "Se você quiser mais informações, entre em contato com o administrador do mundo.",
        messageFAQ: "Você também pode verificar o nosso:",
        reload: "Recarregar",
        close: "Fechar",
        summaryClosable:
            "Algo deu errado e o que você pediu não terminou. Feche este aviso e tente de novo. Se continuar, recarregue a página.",
        summaryBlocking: "Algo deu errado e esta página não pode continuar. Recarregue a página para seguir.",
    },
    errorScreen: {
        genericTitle: "Não foi possível abrir este mundo.",
        genericNextStep: "Recarregue a página para tentar de novo. Se continuar, fale com o administrador.",
        networkTitle: "Não foi possível falar com o servidor.",
        networkNextStep: "Verifique sua internet e recarregue a página.",
        reload: "Recarregar a página",
        showDetails: "Mostrar detalhes",
        code: "Código do erro {code}",
        updateTitle: "Há uma versão nova.",
        updateNextStep:
            "Uma parte desta página não carregou porque ela foi atualizada. Recarregue a página para continuar.",
        copyDetails: "Copiar detalhes",
        detailsCopied: "Detalhes copiados",
        copyFailed: "Não foi possível copiar. Selecione o texto e copie você mesmo.",
    },
};

export default error;
