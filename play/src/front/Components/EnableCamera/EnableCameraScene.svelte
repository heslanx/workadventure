<script lang="ts">
    import { onDestroy, onMount } from "svelte";
    import { derived } from "svelte/store";
    import type { EnableCameraScene } from "../../Phaser/Login/EnableCameraScene";
    import { EnableCameraSceneName } from "../../Phaser/Login/EnableCameraScene";
    import {
        requestedCameraDeviceIdStore,
        batchGetUserMediaStore,
        cameraListStore,
        localVolumeStore,
        requestedMicrophoneDeviceIdStore,
        microphoneListStore,
        speakerListStore,
        requestedCameraState,
        requestedMicrophoneState,
        speakerSelectedStore,
        localStreamStore,
        cameraAccessDeniedStore,
        cameraAccessIssueStore,
        microphoneAccessDeniedStore,
        microphoneAccessIssueStore,
        deviceListStore,
        enableCameraSceneVisibilityStore,
    } from "../../Stores/MediaStore";
    import { cameraPermissionStateStore, microphonePermissionStateStore } from "../../Stores/MediaStatusStore";
    import type { Game } from "../../Phaser/Game/Game";
    import { LL, locale } from "../../../i18n/i18n-svelte";
    import { myCameraStore, myMicrophoneStore } from "../../Stores/MyMediaStore";
    import { localUserStore } from "../../Connection/LocalUserStore";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import { playSpeakerTestSound } from "../../WebRtc/AudioOutputManager";

    import Button from "../UI/Button.svelte";
    import EntryStepper from "../EntryFlow/EntryStepper.svelte";
    import EntryBackButton from "../EntryFlow/EntryBackButton.svelte";
    import { endEntryFlow, isOpenedFromRoom } from "../EntryFlow/entryFlowSession";
    import Spinner from "../Icons/Spinner.svelte";
    import DeviceStateLine from "./DeviceStateLine.svelte";
    import type { DeviceAccess, DeviceState } from "./deviceState";
    import { accessOf, deviceState } from "./deviceState";
    import HorizontalSoundMeterWidget from "./HorizontalSoundMeterWidget.svelte";
    import SelectMicrophone from "./SelectMicrophone.svelte";
    import SelectCamera from "./SelectCamera.svelte";
    import SelectSpeaker from "./SelectSpeaker.svelte";
    import { IconAlertTriangle, IconCamera, IconLock, IconMicrophoneOn, IconVideoOff } from "@wa-icons";

    interface Props {
        game: Game;
    }

    let { game }: Props = $props();

    let enableCameraScene = $derived(game.scene.getScene(EnableCameraSceneName) as EnableCameraScene);
    const roomBackgroundColor = gameManager.currentStartedRoom.backgroundColor;
    const sceneBg = gameManager.currentStartedRoom.backgroundSceneImage;
    let legals = gameManager.currentStartedRoom?.legals ?? {};

    // A game scene exists when the page was opened from the profile menu (the room was left to edit the devices), and
    // not on the way into the room. The button saves the settings in the first case and enters the office in the
    // second; the same fact shows a way back to the office in the first and the step count in the second.
    const openedFromRoom = isOpenedFromRoom();

    let selectedCamera: string | undefined = $state(undefined);
    let selectedMicrophone: string | undefined = $state(undefined);
    // The member picked "turn off" for the device, as against a device that delivers nothing because it is blocked.
    let cameraChosenOff = $state(false);
    let microphoneChosenOff = $state(false);

    // What the browser and the media pipeline report for each device; deviceState.ts turns it into what the screen says.
    const secureContext = globalThis.isSecureContext !== false;
    const cameraAccess = derived(
        [cameraPermissionStateStore, cameraAccessDeniedStore, cameraAccessIssueStore, deviceListStore],
        ([permission, blocked, issue, devices]): DeviceAccess =>
            accessOf({
                permission,
                blocked,
                issue,
                listed: devices === undefined ? undefined : devices.some((device) => device.kind === "videoinput"),
                secureContext,
            }),
    );
    const microphoneAccess = derived(
        [microphonePermissionStateStore, microphoneAccessDeniedStore, microphoneAccessIssueStore, deviceListStore],
        ([permission, blocked, issue, devices]): DeviceAccess =>
            accessOf({
                permission,
                blocked,
                issue,
                listed: devices === undefined ? undefined : devices.some((device) => device.kind === "audioinput"),
                secureContext,
            }),
    );
    let streamFailed = $derived($localStreamStore.type === "error");
    let hasCameraStream = $derived(
        selectedCamera !== undefined && $localStreamStore.type === "success" && $localStreamStore.stream !== undefined,
    );
    let cameraState = $derived(
        deviceState({
            access: $cameraAccess,
            streaming: hasCameraStream,
            chosenOff: cameraChosenOff,
            failed: streamFailed,
        }),
    );
    let microphoneState = $derived(
        deviceState({
            access: $microphoneAccess,
            streaming: selectedMicrophone !== undefined,
            chosenOff: microphoneChosenOff,
            failed: streamFailed,
        }),
    );

    // One line per state: what is true of the device and what to do about it. Nothing for a device that works.
    function stateText(device: "camera" | "microphone", state: DeviceState): string {
        const text = $LL.camera.state[device];
        switch (state.id) {
            case "chosen-off":
                return text.chosenOff();
            case "waiting":
                return text.waiting();
            case "blocked-by-browser":
                return text.blockedByBrowser();
            case "blocked-by-system":
                return text.blockedBySystem();
            case "missing":
                return text.missing();
            case "busy":
                return text.busy();
            case "insecure":
                return text.insecure();
            case "failed":
                return text.failed();
            default:
                return "";
        }
    }
    // A choice and a wait are plain facts; the rest is something to fix.
    const isProblem = (state: DeviceState): boolean => state.id !== "chosen-off" && state.id !== "waiting";

    let legalStrings: string[] = [];
    if (legals?.termsOfUseUrl) {
        legalStrings.push(
            '<a href="' +
                encodeURI(legals.termsOfUseUrl) +
                '" target="_blank" class="text-white no-underline hover:underline bold hover:text-white">' +
                $LL.login.termsOfUse() +
                "</a>",
        );
    }
    if (legals?.privacyPolicyUrl) {
        legalStrings.push(
            '<a href="' +
                encodeURI(legals.privacyPolicyUrl) +
                '" target="_blank" class="text-white no-underline hover:underline bold hover:text-white">' +
                $LL.login.privacyPolicy() +
                "</a>",
        );
    }
    if (legals?.cookiePolicyUrl) {
        legalStrings.push(
            '<a href="' +
                encodeURI(legals.cookiePolicyUrl) +
                '" target="_blank" class="text-white no-underline hover:underline bold hover:text-white">' +
                $LL.login.cookiePolicy() +
                "</a>",
        );
    }

    let legalString: string | undefined = $state();
    if (legalStrings.length > 0) {
        if (Intl.ListFormat) {
            const formatter = new Intl.ListFormat($locale, { style: "long", type: "conjunction" });
            legalString = formatter.format(legalStrings);
        } else {
            // For old browsers
            legalString = legalStrings.join(", ");
        }
    }

    function submit() {
        // Picking a device or "Disable" is applied at click time (see handleSelect*). Re-applying the displayed
        // selection here would turn off a device whose track is not delivered yet, and pin the browser's default device
        // as the preferred one. A saved preferred device is what marks this page as done (see GameManager): "" means
        // no preference, follow the system default.
        localUserStore.setPreferredVideoInputDevice(localUserStore.getPreferredVideoInputDevice() ?? "");
        localUserStore.setPreferredAudioInputDevice(localUserStore.getPreferredAudioInputDevice() ?? "");
        if (!openedFromRoom) endEntryFlow();
        enableCameraScene.login();
    }

    // Leaves for the office without "Save settings". What was picked here is applied when it is picked (see
    // handleSelect*), so leaving keeps it: the way out is a way back to the office, not an undo.
    function backToOffice() {
        enableCameraSceneVisibilityStore.hideEnableCameraScene();
        game.scene.sleep(EnableCameraSceneName);
        gameManager.goToStartingMap();
    }

    function onKeydown(event: KeyboardEvent) {
        if (event.key !== "Escape" || !openedFromRoom || event.defaultPrevented) return;
        event.preventDefault();
        backToOffice();
    }

    // Going back to the screen before: the devices were on only for this screen, so they go off with it.
    function releaseDevices() {
        batchGetUserMediaStore.startBatch();
        requestedCameraState.disableWebcam();
        requestedMicrophoneState.disableMicrophone();
        batchGetUserMediaStore.commitChanges();
    }

    function srcObject(node: HTMLVideoElement, stream: MediaStream) {
        node.srcObject = stream;
        return {
            update(newStream: MediaStream) {
                if (node.srcObject != newStream) {
                    node.srcObject = newStream;
                }
            },
        };
    }

    let stream: MediaStream | undefined;

    const unsubscribeLocalStreamStore = localStreamStore.subscribe((value) => {
        if (value.type === "success") {
            stream = value.stream;

            if (stream !== undefined) {
                const videoTracks = stream.getVideoTracks();
                if (videoTracks.length > 0) {
                    selectedCamera = videoTracks[0].getSettings().deviceId;
                } else {
                    selectedCamera = undefined;
                }
                const audioTracks = stream.getAudioTracks();
                if (audioTracks.length > 0) {
                    selectedMicrophone = audioTracks[0].getSettings().deviceId;
                } else {
                    selectedMicrophone = undefined;
                }
            }
        } else {
            stream = undefined;
            selectedCamera = undefined;
            selectedMicrophone = undefined;
        }
    });

    onDestroy(() => {
        unsubscribeLocalStreamStore();
    });

    // Asks for the camera and the microphone. Also the retry: the request is made again, and the state lines follow.
    function requestDevices() {
        cameraChosenOff = false;
        microphoneChosenOff = false;
        batchGetUserMediaStore.startBatch();
        myCameraStore.set(true);
        myMicrophoneStore.set(true);
        requestedCameraState.enableWebcam();

        requestedMicrophoneState.enableMicrophone();

        batchGetUserMediaStore.commitChanges();
    }

    onMount(() => {
        //init the component to enable webcam and microphone
        requestDevices();
    });

    function handleSelectCamera(deviceId: string | undefined) {
        selectCamera(deviceId);
    }

    function handleSelectMicrophone(device: string | undefined) {
        selectMicrophone(device);
    }

    function handleSelectSpeaker(deviceId: string | undefined) {
        selectSpeaker(deviceId);
    }

    function selectCamera(newCameraSelected: string | undefined = undefined) {
        selectedCamera = newCameraSelected;
        cameraChosenOff = !selectedCamera;
        if (!selectedCamera) {
            localUserStore.setPreferredVideoInputDevice("");
            requestedCameraState.disableWebcam();
            return;
        }
        requestedCameraState.enableWebcam();
        requestedCameraDeviceIdStore.set(selectedCamera);
        localUserStore.setPreferredVideoInputDevice(selectedCamera);
    }

    function selectMicrophone(newMicrophoneSelected: string | undefined = undefined) {
        selectedMicrophone = newMicrophoneSelected;
        microphoneChosenOff = !selectedMicrophone;
        if (!selectedMicrophone) {
            localUserStore.setPreferredAudioInputDevice("");
            requestedMicrophoneState.disableMicrophone();
            return;
        }
        requestedMicrophoneState.enableMicrophone();
        requestedMicrophoneDeviceIdStore.set(selectedMicrophone);
        localUserStore.setPreferredAudioInputDevice(selectedMicrophone);
    }

    function selectSpeaker(deviceId: string | undefined) {
        localUserStore.setSpeakerDeviceId(deviceId ?? "");
        speakerSelectedStore.set(deviceId);
    }

    function playSoundClick() {
        playSpeakerTestSound().catch((e) => console.error(e));
    }
    /* eslint-disable svelte/no-at-html-tags */
</script>

<svelte:window onkeydown={onKeydown} />

<form
    class="enableCameraScene pointer-events-auto relative z-30 m-0 px-2"
    onsubmit={(event) => {
        event.preventDefault();
        submit();
    }}
>
    <section class="flex min-h-dvh">
        <div
            class="text-(--k-fg) justify-start items-center overflow-x-hidden overflow-y-auto overscroll-contain w-[100vw] container flex flex-col min-h-dvh pb-42 md:pb-36 pt-8 relative"
        >
            <section class="mb-4 text-center w-full px-4">
                <EntryStepper screen="camera" {game} onleave={releaseDevices} />
                <h1 class="h4 normal-case leading-[1.2] tracking-[-0.01em] text-(--k-fg) m-0 mt-4">
                    {$LL.camera.enable.title()}
                </h1>
                <!-- One line, for the member on the way in. The title already says what to do on a phone. -->
                {#if !openedFromRoom}
                    <p class="text-(--k-fg-2) m-auto pt-2 hidden md:block">
                        {$LL.camera.enable.start()}
                    </p>
                {/if}
            </section>

            <div
                class="flex md:flex-wrap flex-col gap-4 w-full items-center justify-center lg:flex-row lg:items-stretch lg:px-4 lg:pb-4"
            >
                <!-- MICROPHONE -->

                <SelectMicrophone
                    onselectdevice={handleSelectMicrophone}
                    deviceList={$microphoneListStore ?? []}
                    selectedDevice={selectedMicrophone}
                    offChosen={microphoneState.offChosen}
                >
                    {#snippet status()}
                        <DeviceStateLine
                            text={stateText("microphone", microphoneState)}
                            problem={isProblem(microphoneState)}
                            retryLabel={microphoneState.canRetry ? $LL.camera.state.retry() : undefined}
                            onretry={microphoneState.canRetry ? requestDevices : undefined}
                            testId="microphone-state"
                        />
                    {/snippet}
                    {#snippet icon()}
                        <IconMicrophoneOn font-size="24" aria-hidden="true" />
                    {/snippet}
                    {#snippet title()}
                        <span>{$LL.actionbar.subtitle.microphone()}</span>
                    {/snippet}
                    {#snippet widget()}
                        <div class="absolute top-4 start-0 flex justify-center w-full">
                            <HorizontalSoundMeterWidget spectrum={$localVolumeStore} />
                        </div>
                    {/snippet}
                </SelectMicrophone>

                <!-- CAMERA -->
                <SelectCamera
                    onselectdevice={handleSelectCamera}
                    deviceList={$cameraListStore ?? []}
                    selectedDevice={selectedCamera}
                    offChosen={cameraState.offChosen}
                >
                    {#snippet status()}
                        <DeviceStateLine
                            text={stateText("camera", cameraState)}
                            problem={isProblem(cameraState)}
                            retryLabel={cameraState.canRetry ? $LL.camera.state.retry() : undefined}
                            onretry={cameraState.canRetry ? requestDevices : undefined}
                            testId="camera-state"
                        />
                    {/snippet}
                    {#snippet icon()}
                        <IconCamera font-size="24" aria-hidden="true" />
                    {/snippet}
                    {#snippet title()}
                        <span>{$LL.camera.editCam()}</span>
                    {/snippet}
                    {#snippet widget()}
                        <span>
                            {#if selectedCamera !== undefined && $localStreamStore.type === "success" && $localStreamStore.stream}
                                <video
                                    class="myCamVideoSetup bg-(--k-page) flex items-center justify-center w-full aspect-video rounded-(--k-radius-inner) overflow-hidden scale-x-[-1]"
                                    use:srcObject={$localStreamStore.stream}
                                    autoplay
                                    muted
                                    playsinline
                                ></video>
                            {:else}
                                <div
                                    class="webrtcsetup flex flex-col items-center justify-center gap-2 px-4 text-center text-sm w-full aspect-video rounded-(--k-radius-inner) overflow-hidden bg-(--k-page) text-(--k-fg-2)"
                                    data-testid="camera-preview-state"
                                    data-camera-state={cameraState.id}
                                >
                                    {#if cameraState.id === "chosen-off"}
                                        <IconVideoOff font-size="28" class="text-(--k-fg-muted)" aria-hidden="true" />
                                        <span>{$LL.camera.my.cameraOff()}</span>
                                    {:else if cameraState.id === "blocked-by-browser" || cameraState.id === "blocked-by-system" || cameraState.id === "insecure"}
                                        <IconLock font-size="28" class="text-(--k-danger-text)" aria-hidden="true" />
                                        <span class="text-(--k-danger-text)">{$LL.camera.my.cameraBlocked()}</span>
                                    {:else if cameraState.id === "missing"}
                                        <IconVideoOff
                                            font-size="28"
                                            class="text-(--k-danger-text)"
                                            aria-hidden="true"
                                        />
                                        <span class="text-(--k-danger-text)">{$LL.camera.my.cameraMissing()}</span>
                                    {:else if cameraState.id === "failed" || cameraState.id === "busy"}
                                        <IconAlertTriangle
                                            font-size="28"
                                            class="text-(--k-danger-text)"
                                            aria-hidden="true"
                                        />
                                        <span class="text-(--k-danger-text)">{$LL.camera.my.cameraFailed()}</span>
                                    {:else if cameraState.id === "waiting"}
                                        <IconLock font-size="28" class="text-(--k-fg-2)" aria-hidden="true" />
                                        <span>{$LL.camera.my.cameraWaiting()}</span>
                                    {:else}
                                        <Spinner size="md" />
                                        <span>{$LL.camera.my.loading()}</span>
                                    {/if}
                                </div>
                            {/if}
                        </span>
                    {/snippet}
                </SelectCamera>

                <!-- SPEAKER -->
                {#if $speakerSelectedStore != undefined && $speakerListStore && $speakerListStore.length > 0}
                    <SelectSpeaker
                        onplaysound={playSoundClick}
                        onselectdevice={handleSelectSpeaker}
                        deviceList={$speakerListStore ?? []}
                        selectedDevice={$speakerSelectedStore}
                    />
                {/if}
            </div>
            <div
                class="fixed bottom-0 start-0 !w-[100vw] bg-(--k-page) border border-solid border-t border-b-0 border-x-0 border-(--k-border)"
            >
                <section
                    class="container m-auto p-4 flex flex-col-reverse md:flex-row items-center justify-center space-y-2 md:space-y-0 md:space-x-4"
                >
                    {#if openedFromRoom}
                        <!-- Opened from the office: the office is behind this page, so there is a way back to it. -->
                        <Button
                            type="button"
                            variant="light"
                            appearance="ghost"
                            size="lg"
                            class="w-full md:w-1/2 h-12 rounded-full text-base font-semibold enableCameraSceneBackToOffice"
                            onclick={backToOffice}
                        >
                            {$LL.login.backToOffice()}
                        </Button>
                    {:else}
                        <EntryBackButton screen="camera" {game} onleave={releaseDevices} class="w-full md:w-auto" />
                    {/if}
                    <Button
                        type="submit"
                        variant="secondary"
                        class="w-full md:w-1/2 h-12 rounded-full text-base font-semibold block enableCameraSceneFormSubmit"
                    >
                        {openedFromRoom ? $LL.menu.settings.save() : $LL.camera.enable.join()}
                    </Button>
                </section>
                {#if legalString}
                    <section class="terms-and-conditions h-fit z-40 text-center w-full">
                        <p class="text-(--k-fg-muted) text-xs not-italic">
                            {@html $LL.login.terms({
                                links: legalString,
                            })}
                        </p>
                    </section>
                {/if}
            </div>
        </div>
    </section>
</form>
{#if sceneBg}
    <div class="fixed start-0 top-0 w-dvw h-dvh bg-cover z-10" style="background-image: url('{sceneBg}');"></div>
{/if}
{#if roomBackgroundColor !== undefined || sceneBg}
    <div
        class="fixed start-0 top-0 w-dvw h-dvh z-20 bg-contrast opacity-80"
        style={roomBackgroundColor !== undefined ? `background-color: ${roomBackgroundColor};` : ""}
    ></div>
{:else}
    <div class="fixed start-0 top-0 w-dvw h-dvh z-20 bg-(--k-page)"></div>
{/if}

<style>
    .enableCameraScene {
        section.text-center {
            text-align: center;
        }
    }
</style>
