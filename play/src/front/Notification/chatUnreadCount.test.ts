import { beforeEach, describe, expect, it, vi } from "vitest";
import { get, writable, type Writable } from "svelte/store";

// The two counters the dock's chat button adds up, replaced by stores the test writes: the Matrix rooms, and the
// proximity rooms of the scene that runs.
vi.mock("../Chat/Stores/UnreadMessagesCountStore", async () => {
    const { writable } = await import("svelte/store");
    return { matrixUnreadMessagesCountStore: writable(0) };
});
vi.mock("../Stores/GameSceneStore", async () => {
    const { writable } = await import("svelte/store");
    return { gameSceneStore: writable(undefined) };
});

import { matrixUnreadMessagesCountStore } from "../Chat/Stores/UnreadMessagesCountStore";
import { gameSceneStore } from "../Stores/GameSceneStore";
import { chatUnreadCountStore } from "./chatUnreadCount";

const matrix = matrixUnreadMessagesCountStore as unknown as Writable<number>;
const scene = gameSceneStore as unknown as Writable<unknown>;
const sceneWith = (unreadMessagesCount: Writable<number>) => ({ proximityChatRoomManager: { unreadMessagesCount } });

describe("chatUnreadCountStore (the sum the tab title and the badges read)", () => {
    beforeEach(() => {
        matrix.set(0);
        scene.set(undefined);
    });

    it("counts nothing while there is no scene and no chat connection", () => {
        expect(get(chatUnreadCountStore)).toBe(0);
    });

    it("adds the Matrix rooms and the proximity rooms of the scene, as the dock's chat button does", () => {
        const proximity = writable(2);
        scene.set(sceneWith(proximity));
        matrix.set(3);

        expect(get(chatUnreadCountStore)).toBe(5);
    });

    it("follows both counters while it is read", () => {
        const proximity = writable(0);
        scene.set(sceneWith(proximity));
        const seen: number[] = [];
        const stop = chatUnreadCountStore.subscribe((count) => seen.push(count));

        proximity.set(1);
        matrix.set(4);
        proximity.set(0);
        stop();

        expect(seen).toEqual([0, 1, 5, 4]);
    });

    it("reads the proximity rooms of the next scene, and drops the ones of the scene that ended", () => {
        const first = writable(7);
        scene.set(sceneWith(first));
        const seen: number[] = [];
        const stop = chatUnreadCountStore.subscribe((count) => seen.push(count));

        scene.set(undefined);
        first.set(9);
        scene.set(sceneWith(writable(1)));
        stop();

        expect(seen).toEqual([7, 0, 1]);
    });
});
