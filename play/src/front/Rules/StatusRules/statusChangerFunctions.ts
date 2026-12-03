import { requestedStatusStore } from "../../Stores/MediaStore";
import { localUserStore } from "../../Connection/LocalUserStore";
import { popupStore } from "../../Stores/PopupStore";
import { idleStore } from "../../Stores/IdleStore";
import BubbleConfirmationModal from "../../Components/ActionBar/AvailabilityStatus/Modals/BubbleConfirmationModal.svelte";
import type { RequestedStatus } from "./statusRules";
import StatusReminderPopup from "./StatusReminderPopup.svelte";

const STATUS_REMINDER_POPUP_ID = "changeStatusConfirmationModal";

/** Asks, after the wait of the status rule, whether the member wants to go back online, and says how long it has been. */
export const askToChangeStatus = (status: RequestedStatus) => {
    popupStore.addPopup(StatusReminderPopup, { status, reason: "stillThere" }, STATUS_REMINDER_POPUP_ID);
};

/** Tells, at entry, that the status saved from a visit before is back, and what it silences. */
export const remindOfRestoredStatus = (status: RequestedStatus) => {
    popupStore.addPopup(StatusReminderPopup, { status, reason: "restored" }, STATUS_REMINDER_POPUP_ID);
};

export const closeChangeStatusConfirmationModal = () => {
    popupStore.removePopup(STATUS_REMINDER_POPUP_ID);
};

export const hideBubbleConfirmationModal = () => {
    closeBubbleConfirmationModal();
};

export const resetAllStatusStoreExcept = (status: RequestedStatus | null = null) => {
    requestedStatusStore.set(status);
    localUserStore.setRequestedStatus(status);
};

export const passStatusToOnline = () => {
    resetAllStatusStoreExcept();
    // Only ever called on something the user does (moving, accepting a bubble, turning a device on): they are back.
    idleStore.set(false);
    closeChangeStatusConfirmationModal();
    closeBubbleConfirmationModal();
};

export const closeBubbleConfirmationModal = () => {
    popupStore.removePopup("bubbleConfirmationModal");
};

export const askIfUserWantToJoinBubbleOf = (name: string) => {
    popupStore.addPopup(
        BubbleConfirmationModal,
        {
            name,
        },
        "bubbleConfirmationModal",
    );
};
