import type { Translation } from "../i18n-types";

export default {
    welcome: {
        title: "Bienvenue sur {worldName} ! 🚀",
        description:
            "Préparez-vous à explorer un monde virtuel où vous pouvez vous déplacer, discuter avec d'autres personnes et collaborer en temps réel. Faisons un petit tour pour vous aider à démarrer !",
        start: "C'est parti !",
        skip: "Passer le tutoriel",
    },
    movement: {
        title: "Se déplacer",
        descriptionDesktop:
            "Utilisez les touches fléchées ou WASD pour déplacer votre personnage. Vous pouvez aussi cliquer droit pour vous déplacer. Essayez de bouger maintenant !",
        descriptionTouch:
            "Appuyez sur la carte pour vous y rendre, et faites-la glisser pour regarder autour de vous. Essayez de bouger maintenant !",
        next: "Suivant",
    },
    communication: {
        title: "Bulles de communication",
        description:
            "Lorsque vous vous approchez d'autres joueurs, vous entrez automatiquement dans une bulle de communication. Vous pouvez discuter avec les autres dans la même bulle !",
        video: "./static/Videos/Meet.mp4",
        next: "Compris !",
    },
    lockBubble: {
        title: "Verrouiller votre conversation",
        description:
            "Cliquez sur le bouton de verrouillage pour empêcher les autres de rejoindre votre bulle de conversation. C'est utile pour les discussions privées !",
        video: "./static/Videos/LockBubble.mp4",
        hint: "Cliquez sur le bouton de verrouillage mis en évidence pour l'essayer !",
        next: "Suivant",
    },
    screenSharing: {
        title: "Partager votre écran",
        description:
            "Partagez votre écran avec les autres dans votre bulle de conversation. Parfait pour les présentations et la collaboration !",
        video: "./static/images/screensharing.mp4",
        hint: "Cliquez sur le bouton de partage d'écran mis en évidence pour commencer à partager !",
        next: "Suivant",
    },
    pictureInPicture: {
        title: "Picture in Picture",
        description:
            "Utilisez le mode Picture in Picture pour garder les appels vidéo visibles pendant que vous naviguez sur la carte. Idéal pour le multitâche !",
        video: "./static/Videos/PictureInPicture.mp4",
        hint: "Cliquez sur le bouton PiP mis en évidence pour l'activer !",
        next: "Suivant",
    },
    complete: {
        title: "Vous êtes prêt ! 🎉",
        description:
            "Vous avez appris les bases de {worldName} ! N'hésitez pas à explorer, rencontrer de nouvelles personnes et vous amuser. Vous pouvez toujours accéder à l'aide depuis le menu si nécessaire.",
        finish: "Commencer à explorer !",
    },
    skipTour: "Skip the tour",
    position: "Tip {current} of {total}",
    or: "or",
    officeName: "office",
    people: {
        title: "See who is here",
        description: "Open People to see who is in the office and where. Search by name to find someone.",
        next: "Next",
    },
    talk: {
        title: "Get close to talk",
        description:
            "Walk up to someone and the conversation starts when you are close. In the People list, the Go to action takes you there faster.",
        next: "Next",
    },
    status: {
        title: "Say how you are",
        description:
            "In the office menu, choose Available, Busy, Away or Do not disturb. Your colleagues see your status next to your name.",
        next: "Next",
    },
    desk: {
        title: "Pick your desk",
        description:
            "Go to a free chair and press Space to claim the desk. Later, use Go to my desk to come back to it.",
        next: "Next",
    },
    notifications: {
        title: "Get notified",
        description:
            "In Settings, open Notifications and turn on browser notifications. You will know when someone talks to you, even when the office is not on screen.",
        next: "Next",
    },
} satisfies Translation["onboarding"];
