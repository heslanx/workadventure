import type { Translation } from "../i18n-types";

export default {
    welcome: {
        title: "Welcome to the {worldName}",
        description:
            "A one minute tour: where people are, how to talk to them, your status, your desk and notifications. You can skip it at any time.",
        start: "Start the tour",
        skip: "Not now",
    },
    movement: {
        title: "Walk around the office",
        descriptionDesktop:
            "Use the arrow keys or W, A, S and D to walk. You can also right-click the map. Try it now.",
        descriptionTouch: "Tap the map to walk there. Try it now.",
        next: "Next",
    },
    communication: {
        title: "Communication bubbles",
        description:
            "When you get close to other players, you'll automatically enter a communication bubble. You can chat with others in the same bubble!",
        video: "./static/Videos/Meet.mp4",
        next: "Got it!",
    },
    lockBubble: {
        title: "Lock your conversation",
        description:
            "Click the lock button to prevent others from joining your conversation bubble. This is useful for private discussions!",
        video: "./static/Videos/LockBubble.mp4",
        hint: "Click the highlighted lock button to try it out!",
        next: "Next",
    },
    screenSharing: {
        title: "Share your screen",
        description:
            "Share your screen with others in your conversation bubble. Perfect for presentations and collaboration!",
        video: "./static/images/screensharing.mp4",
        hint: "Click the highlighted screen share button to start sharing!",
        next: "Next",
    },
    pictureInPicture: {
        title: "Picture in Picture",
        description:
            "Use Picture in Picture mode to keep video calls visible while you navigate the map. Great for multitasking!",
        video: "./static/Videos/PictureInPicture.mp4",
        hint: "Click the highlighted PiP button to activate it!",
        next: "Next",
    },
    complete: {
        title: "All set",
        description:
            "You now know your way around the {worldName}. To see these tips again, open Settings and choose See the tips again.",
        finish: "Finish the tour",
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
