import { get } from "svelte/store";
import LL from "../../../../i18n/i18n-svelte";
import { warningMessageStore } from "../../../Stores/ErrorStore";
import type { ChatRoomNotificationControl } from "../../Connection/ChatConnection";

/**
 * Flips the mute rule of a room. The switch changes only once the server took the new rule, so a refusal leaves it
 * where it was: say that, and what the member can do, in the warning the shell shows.
 */
export function toggleRoomMute(
    room: Pick<ChatRoomNotificationControl, "muteNotification" | "unmuteNotification">,
    currentlyMuted: boolean,
): void {
    const request = currentlyMuted ? room.unmuteNotification() : room.muteNotification();
    request.catch((error: unknown) => {
        console.error(error);
        const translations = get(LL).chat;
        warningMessageStore.addWarningMessage(
            currentlyMuted ? translations.unmuteFailed() : translations.muteFailed(),
            { closable: true },
        );
    });
}
