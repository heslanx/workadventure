<script lang="ts">
    import ToastContainer from "./ToastContainer.svelte";

    interface Props {
        message: string;
        toastUuid?: string;
        duration?: number;
        theme?: "success" | "error" | "secondary";
        /**
         * A failure stays until it is closed: a toast alone is not enough evidence, and nothing else shows it. A notice
         * (success, information) leaves by itself after `duration`.
         */
        persistent?: boolean;
    }

    let { message, toastUuid = "", duration = 5000, theme = "error", persistent = undefined }: Props = $props();
</script>

<ToastContainer
    extraClasses="w-full min-w-72 max-w-sm sm:min-w-80 sm:max-w-md"
    {toastUuid}
    {duration}
    {theme}
    persistent={persistent ?? theme === "error"}
>
    <span>{message}</span>
</ToastContainer>
