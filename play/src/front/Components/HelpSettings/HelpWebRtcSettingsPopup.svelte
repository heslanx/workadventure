<script lang="ts">
    import { onMount } from "svelte";
    import { focusTrap } from "../../Utils/focusTrap";
    import { surface } from "../../Utils/surfaceTransition";
    import { helpWebRtcSettingsVisibleStore } from "../../Stores/HelpSettingsStore";
    import { LL } from "../../../i18n/i18n-svelte";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import { warningMessageStore } from "../../Stores/ErrorStore";
    import { localUserStore } from "../../Connection/LocalUserStore";
    import Spinner from "../Icons/Spinner.svelte";
    import InputCheckbox from "../Input/InputCheckbox.svelte";
    import Button from "../UI/Button.svelte";

    const uid = $props.id();
    const titleId = `help-webrtc-title-${uid}`;

    let notAskAgain = $state(false);

    function refresh() {
        window.location.reload();
    }

    function close() {
        helpWebRtcSettingsVisibleStore.set("hidden");
    }

    function getBackgroundColor() {
        if (!gameManager.currentStartedRoom) return undefined;
        return gameManager.currentStartedRoom.backgroundColor;
    }

    function onChangesAskAgain() {
        localUserStore.setNotAskAgainHelpWebRtcSettingsPopup(notAskAgain);
    }

    function onKeyDown(event: KeyboardEvent) {
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close();
        }
    }

    onMount(() => {
        if (localUserStore.getNotAskAgainHelpWebRtcSettingsPopup()) {
            // Close this popup but show warning message
            warningMessageStore.addWarningMessage($LL.camera.webrtc.content());
            close();
        }
    });

    /* eslint-disable svelte/no-at-html-tags */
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
        class="helpCameraSettings k-chrome k-dialog max-w-lg text-(--k-fg) pointer-events-auto text-sm md:text-base"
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
                {#if $helpWebRtcSettingsVisibleStore === "error"}
                    <h2 id={titleId} class="m-0 mb-2 text-lg font-bold text-(--k-fg)">{$LL.camera.webrtc.title()}</h2>
                {:else}
                    <h2 id={titleId} class="m-0 mb-2 text-lg font-bold text-(--k-fg)">
                        <div class="text-left">
                            <div role="status" class="flex flex-row w-full gap-3">
                                <span class="grow">
                                    {$LL.camera.webrtc.titlePending()}
                                </span>
                                <Spinner />
                            </div>
                        </div>
                    </h2>
                {/if}
                <p class="err blue-title">{$LL.camera.webrtc.error()}</p>
                <p class="text-(--k-fg-2)">{$LL.camera.webrtc.content()}</p>
                <ul class="text-(--k-fg-2)">
                    <li>{@html $LL.camera.webrtc.solutionVpn()}</li>
                    <li>{@html $LL.camera.webrtc.solutionHotspot()}</li>
                    <!-- TODO: Bring the link to the network guide from the admin -->
                    <!--<li>{@html $LL.camera.webrtc.solutionNetworkAdmin()}<a href="" target="_blank">{$LL.camera.webrtc.preparingYouNetworkGuide()}</a></li>-->
                </ul>
                <div class="flex row justify-start content-center items-center text-xs pt-2">
                    <InputCheckbox
                        id="askagain"
                        bind:value={notAskAgain}
                        onchange={onChangesAskAgain}
                        label={$LL.camera.webrtc.solutionVpnNotAskAgain()}
                    />
                </div>
            </section>
            <section
                class="justify-center bottom-0 w-full bg-(--k-card) border-t border-solid border-(--k-border-subtle) p-4 flex flex-row gap-3"
            >
                <Button
                    variant="neutral"
                    class="grow min-h-11"
                    onclick={(event) => {
                        event.preventDefault();
                        refresh();
                    }}
                >
                    {$LL.camera.webrtc.refresh()}
                </Button>
                <Button
                    type="submit"
                    variant="secondary"
                    class="grow min-h-11"
                    onclick={(event) => {
                        event.preventDefault();
                        close();
                    }}
                >
                    {$LL.camera.webrtc.continue()}
                </Button>
            </section>
        </form>
    </div>
</div>
