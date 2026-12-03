// What a status changes besides the dot others see, as one line under its row in the menus. The facts come from
// upstream's own rules (stores/statusEffects.ts); this decides only which of the lines says them.

/** What choosing a status does that the user would not guess from its name. */
export interface StatusEffects {
    /** The camera and the microphone go off: upstream's `mediaHeldByStatus` holds them. */
    readonly mediaOff: boolean;
    /** No notification is sent while the status lasts: upstream's `allowNotificationSound` is false. */
    readonly notificationsOff: boolean;
}

/** Which line a status row shows. */
export type StatusHint = "mediaOff" | "mediaAndNotificationsOff" | "notificationsOff";

/** The line a status with these effects shows, or undefined for a status that changes nothing but the dot. */
export function statusHintOf(effects: StatusEffects): StatusHint | undefined {
    if (effects.mediaOff) return effects.notificationsOff ? "mediaAndNotificationsOff" : "mediaOff";
    return effects.notificationsOff ? "notificationsOff" : undefined;
}
