<script lang="ts">
    import LL from "../../../i18n/i18n-svelte";
    import ToastContainer from "./ToastContainer.svelte";
    import { IconNetworkOff } from "@wa-icons";

    interface Props {
        toastUuid?: string;
    }

    let { toastUuid = "" }: Props = $props();
</script>

<ToastContainer theme="error" extraClasses="" showIcon={false} {toastUuid}>
    <div class="flex items-start gap-2 text-start">
        <IconNetworkOff class="mt-0.5 shrink-0 text-(--k-danger-text)" aria-hidden="true" />
        <div class="flex min-w-0 flex-col">
            <span>{$LL.error.connectionRetry.unableConnect()}</span>
            <!-- The next step: nothing to do, the requests are retried and this goes away once they pass. -->
            <span class="text-xs text-(--k-fg-2)">{$LL.error.connectionRetry.retrying()}</span>
        </div>
    </div>
</ToastContainer>
