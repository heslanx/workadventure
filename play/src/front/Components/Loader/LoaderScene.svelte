<script lang="ts">
    import { fade } from "../../Utils/reducedMotion";
    import { loaderProgressStore } from "../../Stores/LoaderStore";
    import LL from "../../../i18n/i18n-svelte";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import defaultLoader from "../images/konclui-logo.svg";

    const logo = gameManager.currentStartedRoom.loadingLogo ?? defaultLoader;
    const sceneBg = gameManager.currentStartedRoom.backgroundSceneImage;
    const hasCustomBg = Boolean(gameManager.currentStartedRoom.backgroundColor);
    // Without a room colour the dim layer takes the root's own colour: it still dims a room image, and adds no tint.
    const bgColor = gameManager.currentStartedRoom.backgroundColor ?? "hsl(var(--contrast-1100))";
    const clampedProgress = $derived(Math.min(1, Math.max(0, $loaderProgressStore)));
    const percent = $derived(Math.round(clampedProgress * 100));
</script>

<!-- bg-contrast-1100: the loader must stay opaque without a background image, or the scene behind shows through. -->
<div
    class="absolute top-0 left-0 z-50 h-dvh w-dvw bg-contrast-1100"
    in:fade={{ duration: 100 }}
    out:fade={{ delay: 500, duration: 300 }}
>
    <div class="flex items-center min-h-dvh w-dvw relative z-30">
        <div class="flex flex-col items-center justify-center w-full h-full relative">
            <div class="mb-4 w-full flex justify-center">
                <img
                    draggable="false"
                    src={logo}
                    class="max-w-[300px] max-h-[150px] px-4"
                    alt={$LL.a11y.compRoomLogo()}
                />
            </div>
            <div class="relative w-[min(320px,calc(100vw-48px))] py-[2px]">
                <div
                    class="w-full h-2 rounded-full bg-(--k-well) border border-solid border-(--k-border-subtle) overflow-hidden"
                    role="progressbar"
                    aria-label={$LL.a11y.compLoading()}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                >
                    <!-- bg-secondary, not the room's primaryColor: the theme pins the accent so that a map cannot move it. -->
                    <div
                        class="h-full w-full rounded-full origin-left rtl:origin-right transition-transform duration-200 ease-(--k-ease-out-expo) motion-reduce:transition-none bg-secondary"
                        style="transform: scaleX({clampedProgress});"
                    ></div>
                </div>
                <div
                    class="absolute top-full inset-x-0 mt-2.5 flex items-center justify-between gap-2 text-xs font-medium text-(--k-fg-muted)"
                    aria-hidden="true"
                >
                    <span class="truncate">{$LL.a11y.compLoading()}…</span>
                    <span class="tabular-nums shrink-0">{percent}%</span>
                </div>
            </div>
        </div>
    </div>
    {#if sceneBg}
        <div
            class="absolute left-0 top-0 w-full h-full bg-cover z-10 blur"
            style="background-image: url({sceneBg});"
        ></div>
    {/if}
    <div
        class="absolute left-0 top-0 w-full h-full z-20 opacity-70"
        class:loader-backdrop={!sceneBg && !hasCustomBg}
        style="background-color: {bgColor};"
    ></div>
</div>

<style>
    .loader-backdrop {
        background-image: var(--k-page-backdrop);
    }
</style>
