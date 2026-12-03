import type { AvailabilityStatus } from "@workadventure/messages";
import type { Readable, Unsubscriber } from "svelte/store";
import { statusChanger } from "../../Components/ActionBar/AvailabilityStatus/statusChanger";
import { localUserStore } from "../../Connection/LocalUserStore";
import { mediaHeldByStatus } from "../../Stores/MediaHeldByStatus";
import { gameSceneIsLoadedStore } from "../../Stores/GameSceneStore";
import { remindOfRestoredStatus } from "./statusChangerFunctions";
import type { RequestedStatus } from "./statusRules";

// The status the member picks is saved in this browser and comes back at the next entry, with no end. A member who
// left on Do not disturb opens the office on the next day still on it, and nobody can reach them. The rule of the
// restore is not changed here (the owner decides it): the entry only says, once, what the restored status silences.

export interface RestoredStatusNoticeDeps {
    /** The status saved from the visit before. */
    savedStatus: () => RequestedStatus | null;
    /** The status in effect now. */
    currentStatus: () => AvailabilityStatus;
    /** Whether the status turns the camera or the microphone off. */
    silences: (status: RequestedStatus) => boolean;
    /** True while the member is in a room, so the notice shows in the office and not on the entry screens. */
    sceneIsLoaded: Readable<boolean>;
    remind: (status: RequestedStatus) => void;
}

// Built when the notice starts, not when this module loads: the status modules and the stores import each other, and
// one of them may not exist yet while this module is evaluated.
const defaultDeps = (): RestoredStatusNoticeDeps => ({
    savedStatus: () => localUserStore.getRequestedStatus(),
    currentStatus: () => statusChanger.getActualStatus(),
    silences: (status) => {
        const held = mediaHeldByStatus(status, false, undefined);
        return held.camera || held.microphone;
    },
    sceneIsLoaded: gameSceneIsLoadedStore,
    remind: (status) => remindOfRestoredStatus(status),
});

/**
 * Once, when the member first stands in a room: if the status saved from a visit before is back in effect and it
 * silences them, shows the notice that says so and offers to go back online. It shows nothing for a member who is
 * online, or whose status the map or the browser has replaced in the meantime. Returns what stops the wait.
 */
export function startRestoredStatusNotice(deps: RestoredStatusNoticeDeps = defaultDeps()): Unsubscriber {
    let done = false;
    const unsubscribe = deps.sceneIsLoaded.subscribe((loaded) => {
        if (!loaded || done) {
            return;
        }
        done = true;
        const saved = deps.savedStatus();
        if (saved !== null && deps.currentStatus() === saved && deps.silences(saved)) {
            deps.remind(saved);
        }
    });
    return () => {
        done = true;
        unsubscribe();
    };
}
