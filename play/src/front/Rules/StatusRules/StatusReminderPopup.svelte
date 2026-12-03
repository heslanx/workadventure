<script lang="ts">
    import { AvailabilityStatus } from "@workadventure/messages";
    import LL from "../../../i18n/i18n-svelte";
    import ConfirmationModal from "../../Components/ActionBar/AvailabilityStatus/Modals/ConfirmationModal.svelte";
    import { statusChanger } from "../../Components/ActionBar/AvailabilityStatus/statusChanger";
    import { closeChangeStatusConfirmationModal, resetAllStatusStoreExcept } from "./statusChangerFunctions";
    import { STATUS_CHECK_IN_HOURS, type RequestedStatus } from "./statusRules";

    // Asks whether the member wants to go back online, and says why it asks. It never takes the focus (so it does not
    // cut what the member is typing), and Escape, handled by ConfirmationModal, answers "stay as I am".
    // "stillThere": the status ran for the hours its rule waits. "restored": the status was saved from a visit before
    // and this entry restored it, so the member learns what it silences before anybody fails to reach them.
    interface Props {
        status: RequestedStatus;
        reason: "stillThere" | "restored";
    }

    let { status, reason }: Props = $props();

    let hours = $derived(STATUS_CHECK_IN_HOURS[status]);
    let statusName = $derived(
        status === AvailabilityStatus.BUSY
            ? $LL.actionbar.status.BUSY()
            : status === AvailabilityStatus.DO_NOT_DISTURB
              ? $LL.actionbar.status.DO_NOT_DISTURB()
              : $LL.actionbar.status.BACK_IN_A_MOMENT(),
    );
    // Busy keeps the notifications on (it asks to allow them); the other two pause them.
    let pausesNotifications = $derived(status !== AvailabilityStatus.BUSY);

    const confirmationModalProps = {
        handleAccept: () => {
            resetAllStatusStoreExcept();
            closeChangeStatusConfirmationModal();
        },
        handleClose: () => {
            // Keeping the status starts the same wait again: the one question per wait the status rule has always asked.
            if (reason === "stillThere") {
                statusChanger.applyTimedRules();
            }
            closeChangeStatusConfirmationModal();
        },
        acceptLabel: $LL.statusModal.confirm(),
        closeLabel: $LL.statusModal.stayInCurrentStatus(),
    };
</script>

<ConfirmationModal props={confirmationModalProps}>
    <div class="grow text-center leading-7" data-testid="status-reminder">
        {#if reason === "stillThere"}
            <p class="text-xl">{$LL.statusModal.stillInStatus({ status: statusName, hours })}</p>
            <p class="text-xl">{$LL.statusModal.goBackToOnlineStatusLabel()}</p>
            <p class="text-sm opacity-80">{$LL.statusModal.askAgainIn({ hours })}</p>
        {:else}
            <p class="text-xl">{$LL.statusModal.restoredStatus({ status: statusName })}</p>
            <p>{$LL.statusModal.restoredMediaOff()}</p>
            {#if pausesNotifications}
                <p>{$LL.statusModal.restoredQuiet()}</p>
            {/if}
            <p class="text-xl">{$LL.statusModal.goBackToOnlineStatusLabel()}</p>
        {/if}
    </div>
</ConfirmationModal>
