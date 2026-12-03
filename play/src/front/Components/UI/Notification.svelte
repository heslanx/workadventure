<script lang="ts">
    import { onDestroy, onMount } from "svelte";
    import { surface } from "../../Utils/surfaceTransition";
    import type { Notification } from "../../Stores/NotificationStore";
    import { notificationPlayingStore } from "../../Stores/NotificationStore";
    import microphoneOffImg from "../images/mic.svg";
    import cameraOffImg from "../images/cam.svg";
    import jistiImg from "../images/jitsi.png";
    import waImg from "../images/icon-workadventure-white.png";
    import AreaToolImg from "../images/icon-tool-area.png";
    import megaphoneImg from "./images/megaphone.svg";
    import recordingStopImg from "./images/recording-stop.svg";
    import recordingStartImg from "./images/recording-start.svg";

    const icons = new Map<string, string>([
        ["microphone-off.png", microphoneOffImg],
        ["camera-off.png", cameraOffImg],
        ["jitsi.png", jistiImg],
        ["icon-tool-area.png", AreaToolImg],
        ["megaphone", megaphoneImg],
        ["recording-stop", recordingStopImg],
        ["recording-start", recordingStartImg],
    ]);

    interface Props {
        notification: Notification;
    }

    let { notification }: Props = $props();

    let dismissTimeout: ReturnType<typeof setTimeout> | undefined;

    onMount(() => {
        // Clear notification after 5 seconds
        dismissTimeout = setTimeout(() => {
            notificationPlayingStore.removeNotification(notification);
        }, 5000);
    });

    onDestroy(() => {
        if (dismissTimeout !== undefined) {
            clearTimeout(dismissTimeout);
        }
    });
</script>

<div
    class="notification-playing k-chrome pointer-events-auto relative inline-flex items-center gap-2.5 rounded-lg p-2 ps-3 mr-3 text-(--k-fg)"
    style="--k-enter-x: 16px; --k-enter-y: 0px;"
    role="status"
    aria-live="polite"
    transition:surface
>
    <span class="pointer-events-none absolute inset-y-0 start-0 w-[3px] rounded-s-lg bg-(--k-accent)" aria-hidden="true"
    ></span>
    <img
        src={notification.icon ? (icons.get(notification.icon) ?? notification.icon) : waImg}
        alt=""
        class="h-10 w-10 shrink-0 rounded-(--k-radius-inner) bg-(--k-elevated) p-1.5 object-contain"
        draggable="false"
    />
    <p class="m-0 pe-1 text-sm leading-5 text-(--k-fg)">{notification.text}</p>
</div>

<style>
    .notification-playing {
        top: 40px;
        z-index: var(--k-z-toast);
    }
</style>
