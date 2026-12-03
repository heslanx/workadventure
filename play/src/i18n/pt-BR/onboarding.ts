import type { Translation } from "../i18n-types";

export default {
    welcome: {
        title: "Bem-vindo ao {worldName}",
        description:
            "Um tour de um minuto: onde estão as pessoas, como falar com elas, seu status, sua mesa e os avisos. Você pode pular quando quiser.",
        start: "Começar o tour",
        skip: "Agora não",
    },
    movement: {
        title: "Ande pelo escritório",
        descriptionDesktop:
            "Use as setas ou as teclas W, A, S e D para andar. Você também pode clicar com o botão direito no mapa. Tente agora.",
        descriptionTouch: "Toque no mapa para andar até lá. Tente agora.",
        next: "Próximo",
    },
    communication: {
        title: "Bolhas de comunicação",
        description:
            "Quando você se aproxima de outros jogadores, entra automaticamente em uma bolha de comunicação. Você pode conversar com outros na mesma bolha!",
        video: "./static/Videos/Meet.mp4",
        next: "Entendi!",
    },
    lockBubble: {
        title: "Bloquear sua conversa",
        description:
            "Clique no botão de bloqueio para impedir que outros se juntem à sua bolha de conversa. Isso é útil para discussões privadas!",
        video: "./static/Videos/LockBubble.mp4",
        hint: "Clique no botão de bloqueio destacado para experimentar!",
        next: "Próximo",
    },
    screenSharing: {
        title: "Compartilhar sua tela",
        description:
            "Compartilhe sua tela com outros na sua bolha de conversa. Perfeito para apresentações e colaboração!",
        video: "./static/images/screensharing.mp4",
        hint: "Clique no botão de compartilhamento de tela destacado para começar a compartilhar!",
        next: "Próximo",
    },
    pictureInPicture: {
        title: "Picture in Picture",
        description:
            "Use o modo Picture in Picture para manter as chamadas de vídeo visíveis enquanto navega pelo mapa. Ótimo para multitarefa!",
        video: "./static/Videos/PictureInPicture.mp4",
        hint: "Clique no botão PiP destacado para ativá-lo!",
        next: "Próximo",
    },
    complete: {
        title: "Pronto",
        description:
            "Você já conhece o {worldName}. Para ver as dicas de novo, abra Configurações e escolha Rever as dicas.",
        finish: "Terminar o tour",
    },
    skipTour: "Pular o tour",
    position: "Dica {current} de {total}",
    or: "ou",
    officeName: "escritório",
    people: {
        title: "Veja quem está aqui",
        description: "Abra Pessoas para ver quem está no escritório e onde. Pesquise pelo nome para achar alguém.",
        next: "Próximo",
    },
    talk: {
        title: "Chegue perto para falar",
        description:
            "Ande até alguém e a conversa começa quando vocês ficam perto. Na lista de Pessoas, use Ir até para chegar mais rápido.",
        next: "Próximo",
    },
    status: {
        title: "Diga como você está",
        description:
            "No menu do escritório, escolha Disponível, Ocupado, Ausente ou Não perturbe. Seus colegas veem seu status ao lado do seu nome.",
        next: "Próximo",
    },
    desk: {
        title: "Escolha sua mesa",
        description:
            "Vá até uma cadeira livre e aperte Espaço para reivindicar a mesa. Depois, use Ir para minha mesa para voltar a ela.",
        next: "Próximo",
    },
    notifications: {
        title: "Receba avisos",
        description:
            "Em Configurações, abra Notificações e ligue as notificações do navegador. Assim você sabe quando falam com você, mesmo com o escritório fora da tela.",
        next: "Próximo",
    },
} satisfies Translation["onboarding"];
