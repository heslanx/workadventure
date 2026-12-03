import { AvailabilityStatus } from "@workadventure/messages";

export type TimedRules = {
    applyIn: number;
    rule: () => void;
};

export type RequestedStatus =
    AvailabilityStatus.DO_NOT_DISTURB | AvailabilityStatus.BACK_IN_A_MOMENT | AvailabilityStatus.BUSY;

/**
 * After how many hours in a requested status the member is asked whether they want to go back online. The strategies
 * arm their timer with these values and the prompt says them, so the reason it gives is the rule that triggered it.
 */
export const STATUS_CHECK_IN_HOURS: Readonly<Record<RequestedStatus, number>> = {
    [AvailabilityStatus.BUSY]: 1,
    [AvailabilityStatus.BACK_IN_A_MOMENT]: 1,
    [AvailabilityStatus.DO_NOT_DISTURB]: 4,
};
