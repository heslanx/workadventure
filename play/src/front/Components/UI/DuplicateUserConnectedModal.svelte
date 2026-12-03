<script lang="ts">
    import { duplicateUserConnectedStore } from "../../Stores/DuplicateUserConnectedStore";
    import { LL } from "../../../i18n/i18n-svelte";
    import { localUserStore } from "../../Connection/LocalUserStore";
    import { focusTrap } from "../../Utils/focusTrap";
    import { surface } from "../../Utils/surfaceTransition";
    import Button from "./Button.svelte";

    const uid = $props.id();
    const titleId = `duplicate-user-title-${uid}`;
    const messageId = `duplicate-user-message-${uid}`;

    let dontRemindAgain = $state(false);

    function confirmAndContinue() {
        if (dontRemindAgain) {
            try {
                localUserStore.setDuplicateUserDontRemind(true);
            } catch {
                console.error("Failed to set DUPLICATE_USER_DONT_REMIND_KEY");
            }
        }
        duplicateUserConnectedStore.setDuplicateConnected(false);
    }

    function onKeyDown(event: KeyboardEvent): void {
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            confirmAndContinue();
        }
    }
</script>

{#if $duplicateUserConnectedStore}
    <div class="k-scrim z-[9999]" role="presentation">
        <div class="k-scrim-dim" aria-hidden="true" transition:surface={{ x: 0, y: 0, scale: 1 }}></div>
        <div
            class="k-chrome k-dialog max-w-md p-6"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={messageId}
            tabindex="-1"
            use:focusTrap
            transition:surface
            onkeydown={onKeyDown}
        >
            <h2 id={titleId} class="m-0 text-xl font-bold text-(--k-fg)">
                {$LL.warning.duplicateUserConnected.title()}
            </h2>
            <p id={messageId} class="mt-3 mb-0 text-sm text-(--k-fg-2)">
                {$LL.warning.duplicateUserConnected.message()}
            </p>
            <label class="hit-area-lg mt-4 flex cursor-pointer items-center gap-2 text-sm text-(--k-fg-2)">
                <input
                    type="checkbox"
                    bind:checked={dontRemindAgain}
                    class="rounded"
                    data-testid="duplicate-user-dont-remind-again"
                />
                <span>{$LL.warning.duplicateUserConnected.dontRemindAgain()}</span>
            </label>
            <div class="mt-6 flex justify-center">
                <Button
                    type="button"
                    variant="secondary"
                    onclick={confirmAndContinue}
                    dataTestId="duplicate-user-confirm-continue"
                >
                    {$LL.warning.duplicateUserConnected.confirmContinue()}
                </Button>
            </div>
        </div>
    </div>
{/if}
