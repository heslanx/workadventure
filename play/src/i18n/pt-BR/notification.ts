import type { BaseTranslation } from "../i18n-types";

const notification: BaseTranslation = {
    discussion: "{name} quer falar com você",
    message: "{name} envia uma mensagem",
    mention: "{name} mencionou você",
    askToMuteMicrophone: "Posso silenciar seu microfone?",
    askToMuteCamera: "Posso silenciar sua câmera?",
    muteRequest: {
        acceptMicrophone: "Silenciar meu microfone",
        acceptCamera: "Desligar minha câmera",
        refuse: "Manter ligado",
    },
    microphoneMuted: "Seu microfone foi silenciado por um moderador",
    cameraMuted: "Sua câmera foi silenciada por um moderador",
    givenTheFloor: "É a sua vez de falar",
    givenTheFloorEnableMicrophone: "É a sua vez de falar. Ligue o microfone.",
    floorRevoked: "Você não tem mais a palavra",
    announcement: "Anúncio",
    help: {
        title: "Acesso às notificações negado",
        permissionDenied: "Permissão negada",
        content:
            "O navegador bloqueou as notificações deste site e não vai perguntar de novo. Para saber quando alguém quiser falar com você, permita as notificações nas configurações do site (o ícone ao lado do endereço) e atualize a página.",
        firefoxContent:
            'Por favor, clique na caixa de seleção "Lembrar desta decisão", se você não quiser que o Firefox continue pedindo a autorização.',
        refresh: "Atualizar",
        continue: "Continuar sem notificação",
        screen: {
            chrome: "/resources/help-setting-notification-permission/en-US-chrome.png",
        },
        screenAlt: "Permitir notificações na barra de endereços do Chrome",
    },
    addNewTag: "adicionar uma nova tag: '{tag}'",
    floorGivenBack: "Você devolveu a palavra",
    handLowered: "Um moderador baixou sua mão",
    removedFromConversation: "Um moderador tirou você da conversa.",
    actionFailed: "Não foi possível aplicar a mudança. Nada mudou para as outras pessoas. Tente de novo em instantes.",
    screenSharingError:
        "O compartilhamento de tela não começou. As outras pessoas não veem sua tela. Permita o compartilhamento de tela no navegador e tente de novo.",
    recordingStarted: "Uma pessoa na discussão iniciou uma gravação.",
    urlCopiedToClipboard: "URL copiada para a área de transferência",
    copyFailed:
        "Não foi possível copiar: o navegador bloqueou a área de transferência. Selecione o texto e pressione Ctrl+C (Cmd+C no Mac).",
    closeToast: "Fechar notificação",
};

export default notification;
