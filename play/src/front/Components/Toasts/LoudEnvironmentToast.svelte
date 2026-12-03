<script lang="ts">
    import { LL } from "../../../i18n/i18n-svelte";
    import { noiseSuppressionEnabledStore } from "../../Stores/NoiseSuppressionStore";
    import { toastStore } from "../../Stores/ToastStoreSingleton";
    import ToastContainer from "./ToastContainer.svelte";

    interface Props {
        toastUuid: string;
    }

    let { toastUuid }: Props = $props();

    function closeToast(): void {
        toastStore.removeToast(toastUuid);
    }

    function enableNoiseSuppression(): void {
        noiseSuppressionEnabledStore.setEnabled(true);
        closeToast();
    }
</script>

<!-- One action. Ignoring is the close button: it removes the toast the same way, and it has a name. -->
<ToastContainer
    extraClasses="w-full min-w-72 max-w-sm sm:min-w-80 sm:max-w-md"
    theme="error"
    closeTestId="loud-environment-ignore"
    {toastUuid}
>
    <p class="m-0 text-sm leading-normal text-white">
        {$LL.actionbar.microphone.loudEnvironmentWarning()}
    </p>
    {#snippet buttons()}
        <button
            type="button"
            class="btn btn-danger btn-sm cursor-pointer"
            data-testid="loud-environment-enable-noise-suppression"
            onclick={(event) => {
                event.stopPropagation();
                event.preventDefault();
                enableNoiseSuppression();
            }}
        >
            {$LL.actionbar.microphone.enableNoiseSuppression()}
        </button>
    {/snippet}
</ToastContainer>
