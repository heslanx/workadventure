import { AvailabilityStatus } from "@workadventure/messages";

// How a row says a person's status: a colour class and a name. It reads the status enum, which a `domain/` file may not
// import, so it lives here; it is a pure function and is tested as one.

/** One colour per status. Each is a token of the theme (`--k-status-*`); the row's label says the same in words. */
export type StatusTone = "online" | "away" | "busy" | "dnd" | "unknown";

/** The names the office menu gives the statuses it offers (`konclui.menu.*`), and a row uses the same ones. */
export type MenuStatusName = "online" | "busy" | "away" | "doNotDisturb";

export function toneOfStatus(status: number | undefined): StatusTone {
    switch (status) {
        case AvailabilityStatus.ONLINE:
        case AvailabilityStatus.JITSI:
        case AvailabilityStatus.BBB:
        case AvailabilityStatus.LIVEKIT:
        case AvailabilityStatus.LISTENER:
        case AvailabilityStatus.SPEAKER:
            return "online";
        case AvailabilityStatus.AWAY:
        case AvailabilityStatus.IDLE:
        case AvailabilityStatus.BACK_IN_A_MOMENT:
            return "away";
        case AvailabilityStatus.BUSY:
            return "busy";
        case AvailabilityStatus.DO_NOT_DISTURB:
        case AvailabilityStatus.SILENT:
            return "dnd";
        default:
            return "unknown";
    }
}

/**
 * The office menu's name for a status, or `undefined` when the menu has none (a call, a place, away from the keyboard):
 * the row then says what upstream calls it. The menu offers "back in a moment" as Away, so a row says Away for it too.
 */
export function menuNameOfStatus(status: number | undefined): MenuStatusName | undefined {
    switch (status) {
        case AvailabilityStatus.ONLINE:
            return "online";
        case AvailabilityStatus.BUSY:
            return "busy";
        case AvailabilityStatus.AWAY:
        case AvailabilityStatus.BACK_IN_A_MOMENT:
            return "away";
        case AvailabilityStatus.DO_NOT_DISTURB:
            return "doNotDisturb";
        default:
            return undefined;
    }
}
