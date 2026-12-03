<script lang="ts">
    import { tick } from "svelte";
    import { focusTrap } from "../../Utils/focusTrap";
    import { surface } from "../../Utils/surfaceTransition";
    import { LL } from "../../../i18n/i18n-svelte";
    import { popupStore } from "../../Stores/PopupStore";
    import { requestedCameraState, requestedMicrophoneState } from "../../Stores/MediaStore";
    import { createMediaAccessDiagnosisStore } from "../../Stores/MediaAccessDiagnosisStore";
    import { canRequestAccess, devicesToHelp } from "../../WebRtc/MediaAccessDiagnosis";
    import Button from "../UI/Button.svelte";
    import MediaAccessHelp from "./MediaAccessHelp.svelte";

    const cameraDiagnosis = createMediaAccessDiagnosisStore("camera");
    const microphoneDiagnosis = createMediaAccessDiagnosisStore("microphone");

    // The devices this popup is about: the ones something blocks, else the ones that wait for the browser's prompt.
    let helped = $derived(
        devicesToHelp([
            { device: "camera" as const, diagnosis: $cameraDiagnosis },
            { device: "microphone" as const, diagnosis: $microphoneDiagnosis },
        ]),
    );
    // With nothing to tell, the popup asks for both, as it always did.
    let aboutCamera = $derived(helped.length === 0 || helped.some((entry) => entry.device === "camera"));
    let aboutMicrophone = $derived(helped.length === 0 || helped.some((entry) => entry.device === "microphone"));

    let stepsOpen = $state(false);
    let stepsElement = $state<HTMLElement | undefined>();
    // Set by the first click on the main button that asked the browser, so that the popup leaves once all works.
    let asked = $state(false);

    // Closing is "continue without": the devices stay off and the dock keeps saying why.
    function close() {
        popupStore.removePopup("cameraAccessDenied");
    }

    // The devices the main button asks the browser for: the ones it can still be asked for. With nothing blocked or
    // waiting, the popup is about both devices, as it always was, and asks for both.
    let toAsk = $derived(
        helped.length === 0
            ? ["camera", "microphone"]
            : helped.filter((entry) => canRequestAccess(entry.diagnosis)).map((entry) => entry.device),
    );
    // The ones it cannot: blocked in the browser or by the system, or no HTTPS. Only the user can lift those.
    let stuck = $derived(helped.some((entry) => !canRequestAccess(entry.diagnosis)));

    // The main button asks for what can be asked, through the same request the dock's camera and microphone buttons
    // make, so that the browser's own prompt appears. What cannot be asked for gets its cause and its steps, shown
    // by the click, and the focus moves to them.
    async function allow() {
        if (toAsk.includes("camera")) requestedCameraState.enableWebcam();
        if (toAsk.includes("microphone")) requestedMicrophoneState.enableMicrophone();
        asked = true;
        if (stuck) {
            stepsOpen = true;
            await tick();
            stepsElement?.focus();
        }
    }

    // Everything that was asked now works, or nobody can say it does not: nothing is left to help with.
    $effect(() => {
        if (asked && helped.length === 0) close();
    });
</script>

<svelte:window
    onkeydown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) {
            event.preventDefault();
            close();
        }
    }}
/>

<div
    class="helpCameraSettings z-[600] k-chrome rounded-(--k-radius-surface) text-(--k-fg) self-center pointer-events-auto flex flex-col w-full md:w-[380px] text-sm md:text-base overflow-hidden"
    aria-labelledby="help-camera-settings-title"
    role="dialog"
    aria-modal="false"
    tabindex="-1"
    use:focusTrap={{ cycle: false }}
    transition:surface
>
    <form
        aria-labelledby="help-camera-settings-title"
        onsubmit={(event) => {
            event.preventDefault();
            close();
        }}
    >
        <section class="mb-0">
            <h2
                id="help-camera-settings-title"
                class="m-0 mb-0 text-lg font-bold border-0 border-b border-solid border-(--k-border-subtle) bg-(--k-elevated) px-4 py-3 text-(--k-fg)"
            >
                {#if aboutCamera && aboutMicrophone}
                    {$LL.camera.help.title()}
                {:else if aboutCamera}
                    {$LL.camera.help.cameraTitle()}
                {:else}
                    {$LL.camera.help.microphoneTitle()}
                {/if}
            </h2>
            <div class="flex flex-col gap-3 px-4 py-4">
                {#if helped.length === 0}
                    <p class="m-0 text-sm text-start text-(--k-fg-2)">
                        {#if aboutCamera && aboutMicrophone}
                            {$LL.camera.help.content()}
                        {:else if aboutCamera}
                            {$LL.camera.help.cameraContent()}
                        {:else}
                            {$LL.camera.help.microphoneContent()}
                        {/if}
                    </p>
                {:else}
                    <MediaAccessHelp diagnoses={helped} showSteps={stepsOpen} withScreenshot bind:stepsElement />
                {/if}
            </div>
        </section>
        <section class="flex flex-col gap-2 p-4 bg-(--k-card) border-t border-solid border-(--k-border-subtle)">
            <Button
                variant="primary"
                size="sm"
                class="w-full min-h-11 whitespace-normal"
                dataTestId="help-camera-allow"
                onclick={allow}
            >
                {#if aboutCamera && aboutMicrophone}
                    {$LL.camera.help.allowCameraMicrophone()}
                {:else if aboutCamera}
                    {$LL.camera.help.allow()}
                {:else}
                    {$LL.camera.help.allowMicrophone()}
                {/if}
            </Button>
            <Button
                type="submit"
                variant="light"
                appearance="ghost"
                size="sm"
                class="w-full min-h-11 whitespace-normal"
                dataTestId="help-camera-continue"
            >
                {#if aboutCamera && aboutMicrophone}
                    {$LL.camera.help.continueCameraMicrophone()}
                {:else if aboutCamera}
                    {$LL.camera.help.continue()}
                {:else}
                    {$LL.camera.help.continueWithoutMicrophone()}
                {/if}
            </Button>
        </section>
    </form>
</div>
