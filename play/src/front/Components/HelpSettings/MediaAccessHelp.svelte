<script lang="ts">
    import { LL, locale } from "../../../i18n/i18n-svelte";
    import type {
        MediaAccessDevice,
        MediaAccessDiagnosis,
        MediaAccessStepsKind,
    } from "../../WebRtc/MediaAccessDiagnosis";
    import {
        accessStepsFor,
        isMobileUserAgent,
        parseBrowserFamily,
        permissionHelpScreenshot,
    } from "../../WebRtc/MediaAccessDiagnosis";
    import { IconInfoCircle } from "@wa-icons";

    /**
     * What stops the camera or the microphone, in one line each, and the steps that fix it for this browser. Shared by
     * the camera access popup, the entry check and the Media pane. It only shows: the caller reads the diagnosis
     * (createMediaAccessDiagnosisStore) and decides which devices to pass and when the steps show.
     */
    interface Props {
        diagnoses: { device: MediaAccessDevice; diagnosis: MediaAccessDiagnosis }[];
        // The steps under the causes. False for a caller that reveals them on a click.
        showSteps?: boolean;
        // The browser's picture, when one exists in the language of the reader (see permissionHelpScreenshot).
        withScreenshot?: boolean;
        // The block of steps, to move the focus to it after the click that revealed it.
        stepsElement?: HTMLElement | undefined;
    }

    let { diagnoses, showSteps = true, withScreenshot = false, stepsElement = $bindable() }: Props = $props();

    function causeOf({ device, diagnosis }: { device: MediaAccessDevice; diagnosis: MediaAccessDiagnosis }): string {
        const camera = device === "camera";
        switch (diagnosis.status) {
            case "denied-by-user":
                return camera ? $LL.camera.help.blockedCamera() : $LL.camera.help.blockedMicrophone();
            case "denied-by-system":
                return camera ? $LL.camera.help.systemBlockedCamera() : $LL.camera.help.systemBlockedMicrophone();
            case "insecure-context":
                return $LL.camera.help.insecureContext();
            case "no-device":
                return camera
                    ? $LL.camera.help.tooltip.noDeviceDesc()
                    : $LL.camera.help.microphoneTooltip.noDeviceDesc();
            case "device-in-use":
                return camera
                    ? $LL.camera.help.tooltip.deviceInUseDesc()
                    : $LL.camera.help.microphoneTooltip.deviceInUseDesc();
            case "prompt":
                return camera ? $LL.camera.help.cameraContent() : $LL.camera.help.microphoneContent();
            case "granted":
            case "unknown":
                return "";
        }
    }

    let causes = $derived(
        diagnoses.map((entry) => ({ ...entry, text: causeOf(entry) })).filter((entry) => entry.text !== ""),
    );

    // One text per kind of steps: both devices blocked in the browser share the same steps.
    let stepKinds = $derived.by(() => {
        const kinds: MediaAccessStepsKind[] = [];
        for (const { diagnosis } of diagnoses) {
            const kind = accessStepsFor(diagnosis);
            if (kind !== undefined && !kinds.includes(kind)) kinds.push(kind);
        }
        return kinds;
    });

    let blockedInBrowser = $derived(diagnoses.find((entry) => entry.diagnosis.status === "denied-by-user"));

    // The user agent does not change while the page is open.
    const mobile = isMobileUserAgent(navigator.userAgent);
    let screenshot = $derived(
        withScreenshot && blockedInBrowser !== undefined
            ? permissionHelpScreenshot(parseBrowserFamily(navigator.userAgent), $locale, mobile)
            : undefined,
    );
</script>

{#if causes.length > 0}
    <div class="flex flex-col gap-2 text-start" data-testid="media-access-help">
        <ul class="m-0 flex list-none flex-col gap-2 p-0">
            {#each causes as cause (cause.device)}
                <li
                    class="flex items-start gap-2 text-sm leading-5"
                    data-testid="media-access-cause"
                    data-device={cause.device}
                    data-status={cause.diagnosis.status}
                >
                    <IconInfoCircle class="mt-0.5 min-w-4 shrink-0" font-size="16" aria-hidden="true" />
                    <span>{cause.text}</span>
                </li>
            {/each}
        </ul>
        {#if showSteps && stepKinds.length > 0}
            <div
                bind:this={stepsElement}
                tabindex="-1"
                class="flex flex-col gap-2 text-sm leading-5"
                data-testid="media-access-steps"
            >
                {#if blockedInBrowser}
                    <p class="m-0 font-bold">{$LL.camera.help.wontAskAgain()}</p>
                {/if}
                {#each stepKinds as kind (kind)}
                    <p class="m-0" data-steps={kind}>{$LL.camera.help.steps[kind]()}</p>
                {/each}
                {#if screenshot}
                    <img
                        draggable="false"
                        src={screenshot}
                        alt={$LL.a11y.compHelpCameraPermission()}
                        class="m-auto max-h-72 w-full rounded object-cover object-top"
                    />
                {/if}
            </div>
        {/if}
    </div>
{/if}
