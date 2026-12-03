import { derived, type Readable } from "svelte/store";
import { matrixUnreadMessagesCountStore } from "../../../Chat/Stores/UnreadMessagesCountStore";
import { gameSceneStore } from "../../../Stores/GameSceneStore";

// The unread messages the chat button counts: the same two counters the dock's chat button adds up
// (`Components/ActionBar/MenuIcons/ChatMenuItem.svelte`), the Matrix rooms and the proximity rooms of the scene. The
// rail's chat button reads them here, so the two buttons show the same number.

const proximityUnreadStore: Readable<number> = derived(
    gameSceneStore,
    (scene, set) => {
        if (scene === undefined) {
            set(0);
            return undefined;
        }
        return scene.proximityChatRoomManager.unreadMessagesCount.subscribe(set);
    },
    0,
);

/** How many messages are unread, in every conversation. 0 while there is no scene. */
export const chatUnreadStore: Readable<number> = derived(
    [matrixUnreadMessagesCountStore, proximityUnreadStore],
    ([matrix, proximity]) => matrix + proximity,
);
