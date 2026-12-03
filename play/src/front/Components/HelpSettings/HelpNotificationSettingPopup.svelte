<script lang="ts">
    import { focusTrap } from "../../Utils/focusTrap";
    import { surface } from "../../Utils/surfaceTransition";
    import { helpNotificationSettingsVisibleStore } from "../../Stores/HelpSettingsStore";
    import { getNavigatorType, isAndroid as isAndroidFct, NavigatorType } from "../../WebRtc/DeviceUtils";
    import { LL } from "../../../i18n/i18n-svelte";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import Button from "../UI/Button.svelte";
    import { IconInfoCircle } from "@wa-icons";

    const uid = $props.id();
    const titleId = `help-notification-title-${uid}`;

    let isAndroid = isAndroidFct();
    let isFirefox = getNavigatorType() === NavigatorType.firefox;
    let isChrome = getNavigatorType() === NavigatorType.chrome;

    function refresh() {
        window.location.reload();
    }

    function close() {
        helpNotificationSettingsVisibleStore.set(false);
    }

    function getBackgroundColor() {
        if (!gameManager.currentStartedRoom) return undefined;
        return gameManager.currentStartedRoom.backgroundColor;
    }

    function onKeyDown(event: KeyboardEvent) {
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close();
        }
    }
</script>

<div class="k-scrim z-[901]" role="presentation">
    <div class="k-scrim-dim" aria-hidden="true" transition:surface={{ x: 0, y: 0, scale: 1 }}></div>
    <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabindex="-1"
        use:focusTrap
        onkeydown={onKeyDown}
        class="helpNotificationSettings k-chrome k-dialog max-w-[380px] text-center text-(--k-fg) pointer-events-auto text-sm md:text-base"
        style={getBackgroundColor() ? `background-color: ${getBackgroundColor()};` : ""}
        transition:surface
    >
        <form
            class="flex flex-col min-h-0"
            onsubmit={(event) => {
                event.preventDefault();
                close();
            }}
        >
            <section class="k-scroll-y overscroll-contain mb-0">
                <div class="flex flex-row items-start justify-between border-b border-solid border-(--k-border-subtle)">
                    <h2 id={titleId} class="m-0 text-xl font-bold px-4 py-3 text-(--k-fg)">
                        {$LL.notification.help.title()}
                    </h2>
                    <div class="px-4 mt-3.5">
                        <p class="help-text m-0 inline-flex items-center text-(--k-danger-text)">
                            <IconInfoCircle class="mr-2 min-w-5" font-size="18" aria-hidden="true" />
                            {$LL.notification.help.permissionDenied()}
                        </p>
                    </div>
                </div>
                <div class="p-4 text-(--k-fg-muted) text-sm leading-6">
                    {$LL.notification.help.content()}
                </div>
                <div class="max-h-72 overflow-hidden">
                    {#if isFirefox}
                        <p class="err px-4">
                            {$LL.notification.help.firefoxContent()}
                        </p>
                    {:else if isChrome && !isAndroid}
                        <img
                            draggable="false"
                            src={$LL.notification.help.screen.chrome()}
                            alt={$LL.notification.help.screenAlt()}
                            class="w-full m-auto"
                        />
                    {/if}
                </div>
            </section>
            <section class="flex flex-col gap-2 p-4 bg-(--k-card) border-t border-solid border-(--k-border-subtle)">
                <Button
                    variant="neutral"
                    class="w-full min-h-11 whitespace-normal"
                    onclick={(event) => {
                        event.preventDefault();
                        refresh();
                    }}
                >
                    {$LL.notification.help.refresh()}
                </Button>
                <Button
                    type="submit"
                    variant="secondary"
                    class="w-full min-h-11 whitespace-normal"
                    onclick={(event) => {
                        event.preventDefault();
                        close();
                    }}
                >
                    {$LL.notification.help.continue()}
                </Button>
            </section>
        </form>
    </div>
</div>
