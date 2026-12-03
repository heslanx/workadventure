<script lang="ts">
    import { onDestroy } from "svelte";
    import { showModalGlobalComminucationVisibilityStore } from "../../Stores/ModalStore";
    import {
        cameraListStore,
        displayedMegaphoneScreenStore,
        localVolumeStore,
        microphoneListStore,
        requestedCameraDeviceIdStore,
        requestedCameraState,
        requestedMicrophoneDeviceIdStore,
        requestedMicrophoneState,
        streamingMegaphoneStore,
        localStreamStore,
        usedCameraDeviceIdStore,
        usedMicrophoneDeviceIdStore,
    } from "../../Stores/MediaStore";
    import LL from "../../../i18n/i18n-svelte";
    import { srcObject } from "../Video/utils";
    import SoundMeterWidget from "../SoundMeterWidget.svelte";
    import { localUserStore } from "../../Connection/LocalUserStore";
    import { StringUtils } from "../../Utils/StringUtils";
    import { analyticsClient } from "../../Administration/AnalyticsClient";
    import { requestedMegaphoneStore } from "../../Stores/MegaphoneStore";
    import { startMegaphoneLive, stopMegaphoneLive } from "../ActionBar/MenuIcons/megaphoneActions";
    import { focusTrap } from "../../Utils/focusTrap";
    import { surface } from "../../Utils/surfaceTransition";
    import ButtonClose from "../Input/ButtonClose.svelte";
    import Select from "../Input/Select.svelte";
    import Button from "../UI/Button.svelte";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import {
        IconAlertTriangle,
        IconCamera,
        IconCameraOff,
        IconMicrophone,
        IconSpeakerPhone,
        IconUsers,
        IconWorld,
    } from "@wa-icons";

    let stream: MediaStream | undefined = $state();

    const unsubscribeLocalStreamStore = localStreamStore.subscribe((value) => {
        if (value.type === "success") {
            stream = value.stream;
        } else {
            stream = undefined;
        }
    });

    onDestroy(() => {
        unsubscribeLocalStreamStore();
        displayedMegaphoneScreenStore.set(false);
    });

    // "Go live" in the map menu opens this sheet straight on the megaphone.
    activateLiveMessage();

    function close() {
        streamingMegaphoneStore.set(false);
        showModalGlobalComminucationVisibilityStore.set(false);
    }

    function onKeyDown(e: KeyboardEvent) {
        if (e.key === "Escape") {
            close();
        }
    }

    function activateLiveMessage() {
        streamingMegaphoneStore.set(true);
        displayedMegaphoneScreenStore.set(true);
        analyticsClient.trackAdminEvent("megaphone.opened");
    }

    // Sync with MediaSettingsList: prefer used store, then requested, then current stream
    let cameraSelectValue = $derived(
        $usedCameraDeviceIdStore ??
            $requestedCameraDeviceIdStore ??
            stream?.getVideoTracks()[0]?.getSettings()?.deviceId,
    );

    let microphoneSelectValue = $derived(
        $usedMicrophoneDeviceIdStore ??
            $requestedMicrophoneDeviceIdStore ??
            stream?.getAudioTracks()[0]?.getSettings()?.deviceId,
    );

    function selectCamera(deviceId: string) {
        requestedCameraDeviceIdStore.set(deviceId);
        localUserStore.setPreferredVideoInputDevice(deviceId);
    }

    function selectMicrophone(deviceId: string) {
        requestedMicrophoneDeviceIdStore.set(deviceId);
        localUserStore.setPreferredAudioInputDevice(deviceId);
    }

    function onCameraSelectChange(e: Event) {
        const target = e.target as HTMLSelectElement;
        if (target?.value) selectCamera(target.value);
    }

    function onMicrophoneSelectChange(e: Event) {
        const target = e.target as HTMLSelectElement;
        if (target?.value) selectMicrophone(target.value);
    }

    // Who hears the live is set in the map settings (megaphone scope), not chosen here: shown, not asked.
    const reachesWholeWorld =
        gameManager.getCurrentGameScene().getGameMap().getWamFile()?.getWam()?.settings?.megaphone?.scope !== "ROOM";

    let hasVideo = $derived(Boolean($requestedCameraState && stream?.getVideoTracks().length));
    let canGoLive = $derived($requestedCameraState || $requestedMicrophoneState);
    const uid = $props.id();
    const titleId = `go-live-title-${uid}`;
    const blockedReasonId = `go-live-blocked-${uid}`;

    function startLive() {
        startMegaphoneLive();
    }

    function stopLive() {
        stopMegaphoneLive();
        close();
    }
</script>

<svelte:window onkeydown={onKeyDown} />

<div
    class="k-scrim pointer-events-auto z-[308]"
    role="presentation"
    onpointerdown={(event) => {
        if (event.target === event.currentTarget) {
            close();
        }
    }}
>
    <div class="k-scrim-dim" aria-hidden="true" transition:surface={{ x: 0, y: 0, scale: 1 }}></div>
    <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabindex="-1"
        use:focusTrap
        transition:surface
        class="pointer-events-auto k-chrome k-dialog max-w-[46rem] k-scroll-y overscroll-contain text-(--k-fg)"
        data-testid="go-live-sheet"
    >
        <header
            class="flex flex-row items-center justify-between border-b border-solid border-(--k-border-subtle) p-4 pb-3"
        >
            <h2 id={titleId} class="text-base md:text-xl m-0 flex items-center gap-2 text-(--k-fg)">
                <IconSpeakerPhone font-size="22" aria-hidden="true" />
                {$LL.actionbar.goLive()}
            </h2>
            <ButtonClose onclick={close} />
        </header>
        {#if $displayedMegaphoneScreenStore}
            <div class="flex flex-col gap-4 p-4">
                <!-- Camera off by default: the live can be the microphone alone. -->
                <div
                    class="relative aspect-video rounded-md bg-(--k-card) border border-solid border-(--k-border-subtle) overflow-hidden flex items-center justify-center"
                >
                    {#if hasVideo}
                        <video
                            class="h-full w-full object-cover"
                            style="transform: scaleX(-1);"
                            use:srcObject={stream}
                            autoplay
                            muted
                            playsinline
                        ></video>
                    {:else}
                        <div class="flex flex-col items-center gap-1 text-center px-4">
                            <IconCameraOff font-size="28" aria-hidden="true" />
                            <span class="font-bold text-(--k-fg)">{$LL.megaphone.modal.liveMessage.cameraOff()}</span>
                            <span class="text-sm text-(--k-fg-muted)">
                                {$LL.megaphone.modal.liveMessage.cameraOffHint()}
                            </span>
                        </div>
                    {/if}
                    {#if $requestedMegaphoneStore}
                        <span
                            class="absolute top-2 left-2 rounded-full bg-danger-1000 text-white text-sm font-bold px-3 py-1"
                        >
                            <span aria-hidden="true">●</span>
                            {$LL.megaphone.modal.liveMessage.live()}
                        </span>
                    {/if}
                    {#if $requestedMicrophoneState}
                        <div class="absolute bottom-2 right-2">
                            <SoundMeterWidget
                                volume={$localVolumeStore}
                                cssClass="!bg-none !bg-transparent"
                                barColor="blue"
                            />
                        </div>
                    {/if}
                </div>

                <section class="flex flex-col gap-2">
                    <h3 class="text-sm uppercase text-(--k-fg-muted) m-0">
                        {$LL.megaphone.modal.liveMessage.devices()}
                    </h3>
                    <div class="flex flex-row items-center gap-3">
                        <IconCamera font-size="20" aria-hidden="true" />
                        <div class="w-full">
                            <Select
                                value={$requestedCameraState ? cameraSelectValue : ""}
                                onchange={onCameraSelectChange}
                            >
                                {#if $requestedCameraState && $cameraListStore && $cameraListStore.length > 0}
                                    {#each $cameraListStore as camera (camera.deviceId)}
                                        <option value={camera.deviceId}>
                                            {StringUtils.normalizeDeviceName(camera.label)}
                                        </option>
                                    {/each}
                                {:else}
                                    <option value="">{$LL.megaphone.modal.liveMessage.cameraOff()}</option>
                                {/if}
                            </Select>
                        </div>
                    </div>
                    <div class="flex flex-row items-center gap-3">
                        <IconMicrophone font-size="20" aria-hidden="true" />
                        <div class="w-full">
                            <Select
                                value={$requestedMicrophoneState ? microphoneSelectValue : ""}
                                onchange={onMicrophoneSelectChange}
                            >
                                {#if $requestedMicrophoneState && $microphoneListStore && $microphoneListStore.length > 0}
                                    {#each $microphoneListStore as microphone (microphone.deviceId)}
                                        <option value={microphone.deviceId}>
                                            {StringUtils.normalizeDeviceName(microphone.label)}
                                        </option>
                                    {/each}
                                {:else}
                                    <option value="">{$LL.megaphone.modal.liveMessage.microphoneOff()}</option>
                                {/if}
                            </Select>
                        </div>
                    </div>
                </section>

                <section>
                    <h3 class="text-sm uppercase text-(--k-fg-muted) mb-2">
                        {$LL.megaphone.modal.liveMessage.whoHears()}
                    </h3>
                    <p class="m-0 flex items-center gap-2">
                        {#if reachesWholeWorld}
                            <IconWorld font-size="18" aria-hidden="true" />
                            {$LL.megaphone.modal.liveMessage.wholeWorld()}
                        {:else}
                            <IconUsers font-size="18" aria-hidden="true" />
                            {$LL.megaphone.modal.liveMessage.thisRoom()}
                        {/if}
                    </p>
                </section>

                <footer class="flex flex-wrap items-center justify-end gap-2">
                    {#if !canGoLive}
                        <p id={blockedReasonId} class="m-0 me-auto text-sm flex items-center gap-1 text-warning-400">
                            <IconAlertTriangle font-size="16" aria-hidden="true" />
                            {$LL.warning.megaphoneNeeds()}
                        </p>
                        <!-- The way out of the block, right beside it: the microphone alone is enough to go live. -->
                        <Button
                            variant="light"
                            appearance="border"
                            onclick={() => requestedMicrophoneState.enableMicrophone()}
                            dataTestId="go-live-enable-microphone"
                        >
                            {#snippet icon()}<IconMicrophone font-size="16" aria-hidden="true" />{/snippet}
                            {$LL.megaphone.modal.liveMessage.enableMicrophone()}
                        </Button>
                    {/if}
                    {#if !$requestedMegaphoneStore}
                        <Button
                            variant="danger"
                            onclick={startLive}
                            disabled={!canGoLive}
                            disabledReasonId={blockedReasonId}
                            dataTestId="go-live-start"
                        >
                            {$LL.actionbar.goLive()}
                        </Button>
                    {:else}
                        <div
                            class="flex items-center justify-between gap-3 w-full rounded-md bg-danger-1000 px-4 py-2"
                            data-testid="go-live-on-air"
                        >
                            <span class="font-bold">
                                <span aria-hidden="true">●</span>
                                {$LL.megaphone.modal.liveMessage.live()}
                            </span>
                            <Button variant="light" appearance="border" onclick={stopLive} dataTestId="go-live-stop">
                                {$LL.megaphone.modal.liveMessage.stop()}
                            </Button>
                        </div>
                    {/if}
                </footer>
            </div>
        {/if}
    </div>
</div>
