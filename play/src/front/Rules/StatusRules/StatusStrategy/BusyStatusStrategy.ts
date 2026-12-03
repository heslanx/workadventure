import { AvailabilityStatus } from "@workadventure/messages";
import type { TimedRules } from "../statusRules";
import { STATUS_CHECK_IN_HOURS } from "../statusRules";
import { askIfUserWantToJoinBubbleOf, askToChangeStatus } from "../statusChangerFunctions";
import { helpNotificationSettingsVisibleStore } from "../../../Stores/HelpSettingsStore";
import { browserNotificationsAvailable } from "../../../Notification/Notification";
import { localUserStore } from "../../../Connection/LocalUserStore";
import { popupStore } from "../../../Stores/PopupStore";
import NotificationPermissionModal from "../../../Components/ActionBar/AvailabilityStatus/Modals/NotificationPermissionModal.svelte";
import { BasicStatusStrategy } from "./BasicStatusStrategy";

export class BusyStatusStrategy extends BasicStatusStrategy {
    constructor(
        protected status: AvailabilityStatus = AvailabilityStatus.BUSY,
        protected basicRules: Array<() => void> = [],
        protected timedRules: Array<TimedRules> = [],
        protected interactionRules: Array<() => void> = [],
    ) {
        super(status, basicRules, timedRules, interactionRules);
        timedRules.push({
            rule: () => askToChangeStatus(AvailabilityStatus.BUSY),
            applyIn: this.toMilliseconds(STATUS_CHECK_IN_HOURS[AvailabilityStatus.BUSY], 0, 0),
        });

        interactionRules.push(() => {
            askIfUserWantToJoinBubbleOf(this.userNameInteraction);
        });

        this.basicRules.push(this.showNotificationPermissionModal);
    }

    allowNotificationSound(): boolean {
        return true;
    }

    private lastNotificationPermissionRequestMoreThanTwoWeeks = (d1: Date): boolean => {
        const diffTime = Math.abs(new Date().getTime() - d1.getTime());
        const diffDays = diffTime / (1000 * 60 * 60 * 24);
        const diffWeeks = Math.floor(diffDays / 7);
        return diffWeeks >= 2;
    };

    // Ask while the browser has not decided yet. The request itself is made by the modal's button, which is a click of
    // the member, as the browser requires. Once the browser denied, it will not ask again: a button saying "allow"
    // could not work, so the help that says how to unblock opens instead, and again only every two weeks.
    // Where the browser has no Notification API (Safari on an iPhone outside an installed web app) there is nothing to
    // allow, so nothing is asked.
    private showNotificationPermissionModal = () => {
        if (!browserNotificationsAvailable() || Notification.permission === "granted") return;

        if (Notification.permission === "denied") {
            const lastRequest = localUserStore.getLastNotificationPermissionRequest();
            if (
                lastRequest !== null &&
                !this.lastNotificationPermissionRequestMoreThanTwoWeeks(new Date(lastRequest))
            ) {
                return;
            }
            helpNotificationSettingsVisibleStore.set(true);
        } else {
            this.openNotificationPermissionModal();
        }
        localUserStore.setLastNotificationPermissionRequest();
    };

    private openNotificationPermissionModal = () => {
        popupStore.addPopup(NotificationPermissionModal, {}, "notification_permission_modal");
    };
}
