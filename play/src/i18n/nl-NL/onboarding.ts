import type { Translation } from "../i18n-types";

export default {
    welcome: {
        title: "Welkom bij {worldName}! 🚀",
        description:
            "Maak je klaar om een virtuele wereld te verkennen waar je kunt bewegen, chatten met anderen en in realtime samenwerken. Laten we een snelle rondleiding maken om je op weg te helpen!",
        start: "Laten we gaan!",
        skip: "Tutorial overslaan",
    },
    movement: {
        title: "Bewegen",
        descriptionDesktop:
            "Gebruik de pijltjestoetsen of WASD om je personage te bewegen. Je kunt ook rechtsklikken om te bewegen. Probeer nu te bewegen!",
        descriptionTouch: "Tik op de kaart om erheen te lopen en sleep om rond te kijken. Probeer nu te bewegen!",
        next: "Volgende",
    },
    communication: {
        title: "Communicatiebellen",
        description:
            "Wanneer je dicht bij andere spelers komt, kom je automatisch in een communicatiebel. Je kunt chatten met anderen in dezelfde bel!",
        video: "./static/Videos/Meet.mp4",
        next: "Begrepen!",
    },
    lockBubble: {
        title: "Je gesprek vergrendelen",
        description:
            "Klik op de vergrendelknop om te voorkomen dat anderen zich bij je communicatiebel voegen. Dit is handig voor privégesprekken!",
        video: "./static/Videos/LockBubble.mp4",
        hint: "Klik op de gemarkeerde vergrendelknop om het uit te proberen!",
        next: "Volgende",
    },
    screenSharing: {
        title: "Je scherm delen",
        description: "Deel je scherm met anderen in je communicatiebel. Perfect voor presentaties en samenwerking!",
        video: "./static/images/screensharing.mp4",
        hint: "Klik op de gemarkeerde schermdelingsknop om te beginnen met delen!",
        next: "Volgende",
    },
    pictureInPicture: {
        title: "Picture in Picture",
        description:
            "Gebruik de Picture in Picture-modus om videogesprekken zichtbaar te houden terwijl je op de kaart navigeert. Geweldig voor multitasking!",
        video: "./static/Videos/PictureInPicture.mp4",
        hint: "Klik op de gemarkeerde PiP-knop om deze te activeren!",
        next: "Volgende",
    },
    complete: {
        title: "Je bent klaar! 🎉",
        description:
            "Je hebt de basis van {worldName} geleerd! Voel je vrij om te verkennen, nieuwe mensen te ontmoeten en plezier te hebben. Je kunt altijd hulp openen via het menu als je het nodig hebt.",
        finish: "Begin met verkennen!",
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
