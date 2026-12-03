import { AvailabilityStatus } from "@workadventure/messages";
import type { TimedRules } from "../statusRules";
import { STATUS_CHECK_IN_HOURS } from "../statusRules";
import { askToChangeStatus } from "../statusChangerFunctions";
import { BasicStatusStrategy } from "./BasicStatusStrategy";

export class DoNotDisturbStatusStrategy extends BasicStatusStrategy {
    constructor(
        protected status: AvailabilityStatus = AvailabilityStatus.DO_NOT_DISTURB,
        protected basicRules: Array<() => void> = [],
        protected timedRules: Array<TimedRules> = [],
        protected interactionRules: Array<() => void> = [],
    ) {
        super(status, basicRules, timedRules, interactionRules);
        timedRules.push({
            rule: () => askToChangeStatus(AvailabilityStatus.DO_NOT_DISTURB),
            applyIn: this.toMilliseconds(STATUS_CHECK_IN_HOURS[AvailabilityStatus.DO_NOT_DISTURB], 0, 0),
        });
    }

    allowNotificationSound(): boolean {
        return false;
    }
}
