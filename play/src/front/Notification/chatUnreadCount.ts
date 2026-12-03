import { derived, type Readable } from "svelte/store";
import { matrixUnreadMessagesCountStore } from "../Chat/Stores/UnreadMessagesCountStore";
import { gameSceneStore } from "../Stores/GameSceneStore";

// How many chat messages wait to be read, in every conversation: the Matrix rooms and the proximity rooms of the
// scene, the two counters the dock's chat button adds up (`Components/ActionBar/MenuIcons/ChatMenuItem.svelte`). One
// store that any surface may read (the tab title, a rail badge), so they all show the same number.
//
// Import it late (a dynamic import, as the notification manager does): the stores it reads import the chat rooms,
// which import the notification manager, so a static import from there would read them before they exist.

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
export const chatUnreadCountStore: Readable<number> = derived(
    [matrixUnreadMessagesCountStore, proximityUnreadStore],
    ([matrix, proximity]) => matrix + proximity,
);
