<script lang="ts">
    import { focusTrap } from "../../Utils/focusTrap";
    import { surface } from "../../Utils/surfaceTransition";
    import { getNavigatorType } from "../../WebRtc/DeviceUtils";
    import { LL } from "../../../i18n/i18n-svelte";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import { helpSettingsPopupBlockedStore } from "../../Stores/HelpSettingsPopupBlockedStore";
    import Button from "../UI/Button.svelte";

    const uid = $props.id();
    const titleId = `help-popup-blocked-title-${uid}`;

    function getBackgroundColor() {
        if (!gameManager.currentStartedRoom) return undefined;
        return gameManager.currentStartedRoom.backgroundColor;
    }

    function close() {
        helpSettingsPopupBlockedStore.set(false);
    }

    function onKeyDown(event: KeyboardEvent) {
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close();
        }
    }
</script>

<div class="k-scrim z-[600]" role="presentation">
    <div class="k-scrim-dim" aria-hidden="true" transition:surface={{ x: 0, y: 0, scale: 1 }}></div>
    <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabindex="-1"
        use:focusTrap
        onkeydown={onKeyDown}
        class="helpCameraSettings k-chrome k-dialog max-w-md text-(--k-fg) pointer-events-auto text-sm md:text-base"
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
            <section class="k-scroll-y overscroll-contain mb-0 p-4 sm:p-6">
                <h2 id={titleId} class="m-0 mb-2 text-lg font-bold text-(--k-fg)">
                    {$LL.warning.popupBlocked.title()}
                </h2>
                <p class="text-(--k-fg-2)">{$LL.warning.popupBlocked.content()}</p>
                <p class="mb-0 flex justify-center flex-col">
                    <img
                        draggable="false"
                        class="rounded-lg w-5/6 md:w-80 m-auto"
                        src={`/resources/help-popup-blocked/${getNavigatorType()}-popupblocked.png`}
                        alt={$LL.warning.popupBlocked.content()}
                    />
                </p>
            </section>

            <section
                class="justify-center bottom-0 w-full bg-(--k-card) border-t border-solid border-(--k-border-subtle) p-4 flex flex-row gap-3"
            >
                <Button
                    variant="secondary"
                    class="grow"
                    onclick={(event) => {
                        event.preventDefault();
                        close();
                    }}
                >
                    {$LL.warning.popupBlocked.done()}
                </Button>
            </section>
        </form>
    </div>
</div>
