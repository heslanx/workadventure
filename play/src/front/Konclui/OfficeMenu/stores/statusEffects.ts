import type { AvailabilityStatus } from "@workadventure/messages";
import { StatusStrategyFactory } from "../../../Rules/StatusRules/StatusFactory/StatusStrategyFactory";
import { mediaHeldByStatus } from "../../../Stores/MediaHeldByStatus";
import type { StatusEffects } from "../domain/statusHint";

/**
 * What a status does to the camera, the microphone and the notifications, read from the rules that do it: the set of
 * statuses `mediaHeldByStatus` holds the devices for, and the status strategy's own `allowNotificationSound`, which the
 * notification manager asks before it sends one. The menus' hints come from here, so a status that joins either rule
 * gets its hint without a line written for it.
 *
 * Away mode (the idle status) holds the devices by the user's privacy settings, not by the status: the menu offers no
 * choice that lands there, so only the status itself is asked.
 */
export function statusEffectsOf(status: AvailabilityStatus): StatusEffects {
    const held = mediaHeldByStatus(status, false, undefined);
    return {
        mediaOff: held.camera || held.microphone,
        notificationsOff: !StatusStrategyFactory.createStrategy(status).allowNotificationSound(),
    };
}
