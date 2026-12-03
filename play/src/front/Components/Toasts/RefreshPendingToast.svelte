<script lang="ts">
    import { LL } from "../../../i18n/i18n-svelte";
    import ToastContainer from "./ToastContainer.svelte";

    interface Props {
        toastUuid?: string;
    }

    let { toastUuid = "" }: Props = $props();

    function reloadNow(): void {
        window.location.reload();
    }
</script>

<!-- What is left once the member chose "Not now" on the map prompt: the way to reload stays, and nothing times it out. -->
<ToastContainer
    theme="secondary"
    extraClasses="w-full min-w-72 max-w-sm sm:min-w-80 sm:max-w-md"
    title={$LL.refreshPrompt.pendingTitle()}
    description={$LL.refreshPrompt.pendingDescription()}
    {toastUuid}
>
    {#snippet buttons()}
        <button
            type="button"
            class="btn btn-secondary btn-sm cursor-pointer"
            data-testid="refresh-pending-reload-now"
            onclick={(event) => {
                event.stopPropagation();
                event.preventDefault();
                reloadNow();
            }}
        >
            {$LL.refreshPrompt.reloadNow()}
        </button>
    {/snippet}
</ToastContainer>
