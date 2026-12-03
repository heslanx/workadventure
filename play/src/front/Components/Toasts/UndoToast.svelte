<script lang="ts">
    import { toastStore } from "../../Stores/ToastStoreSingleton";
    import ToastContainer from "./ToastContainer.svelte";

    interface Props {
        toastUuid: string;
        /** What just happened, naming what and who. */
        message: string;
        /** The specific verb of the way back, e.g. "Unblock". */
        actionLabel: string;
        onAction: () => void;
        /**
         * How long the way back stays, before the container's floor for a toast with an action (30 s). The
         * countdown pauses under the pointer and while the focus is inside (WCAG 2.2.1), and waits at least 2 s more
         * after either leaves, so the way back never vanishes while someone reaches for it.
         */
        duration?: number;
    }

    let { toastUuid, message, actionLabel, onAction, duration = 10000 }: Props = $props();

    function closeToast(): void {
        toastStore.removeToast(toastUuid);
    }
</script>

<div data-testid="undo-toast">
    <ToastContainer
        extraClasses="w-full min-w-72 max-w-sm sm:min-w-80 sm:max-w-md"
        theme="secondary"
        {toastUuid}
        {duration}
    >
        <span>{message}</span>
        {#snippet buttons()}
            <button
                type="button"
                class="btn btn-light btn-sm cursor-pointer"
                data-testid="undo-toast-action"
                onclick={(event) => {
                    event.stopPropagation();
                    event.preventDefault();
                    closeToast();
                    onAction();
                }}
            >
                {actionLabel}
            </button>
        {/snippet}
    </ToastContainer>
</div>
