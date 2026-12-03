<script lang="ts">
    import { surface } from "../../Utils/surfaceTransition";
    import { warningMessageStore } from "../../Stores/ErrorStore";
    import LL from "../../../i18n/i18n-svelte";
    import { IconAlertTriangle, IconX } from "@wa-icons";
</script>

<!-- The shell's material and motion, like every toast. The kind is the icon's shape and the 3 px edge, not two emoji
     in the text: the icon is hidden from assistive technology, so the message is read once and without decoration. -->
<div
    class="warning-toast k-chrome rounded-lg text-(--k-fg)"
    style="--k-enter-y: -16px;"
    transition:surface
    data-testid="warning-toast"
>
    <span class="pointer-events-none absolute inset-y-0 start-0 w-[3px] rounded-s-lg bg-(--k-danger)" aria-hidden="true"
    ></span>
    {#each $warningMessageStore as warningMessage, key (warningMessage.id ?? key)}
        <div class="flex items-start gap-3">
            <IconAlertTriangle
                class="mt-0.5 shrink-0 text-(--k-danger-text)"
                font-size="1.25rem"
                aria-hidden="true"
                data-testid="warning-toast-icon"
            />
            <div
                class="k-scroll-y min-w-0 grow text-start text-sm leading-5 whitespace-pre-line break-words max-h-[40vh] overflow-y-auto overscroll-contain"
                role="alert"
                data-testid="warning-toast-message"
            >
                {warningMessage.message}
            </div>
            {#if warningMessage.closable && warningMessage.id}
                {@const id = warningMessage.id}
                <button
                    type="button"
                    class="hit-area-lg k-focus-ring shrink-0 flex items-center justify-center w-8 h-8 p-0 -me-1 rounded cursor-pointer text-(--k-fg-2) bg-transparent border-0 hover:bg-(--k-hover) hover:text-(--k-fg)"
                    aria-label={$LL.notification.closeToast()}
                    title={$LL.notification.closeToast()}
                    data-testid="warning-toast-close"
                    onclick={() => warningMessageStore.removeWarningMessage(id)}
                >
                    <IconX font-size="1.125rem" aria-hidden="true" />
                </button>
            {/if}
        </div>
    {/each}
</div>
