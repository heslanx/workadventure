/* eslint-disable @typescript-eslint/unbound-method -- expect() on vi.fn() members of module mocks */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { get } from "svelte/store";
import { gameManager } from "../../Phaser/Game/GameManager";
import { loginSceneVisibleStore } from "../../Stores/LoginSceneStore";
import { selectCharacterSceneVisibleStore } from "../../Stores/SelectCharacterStore";
import { enableCameraSceneVisibilityStore } from "../../Stores/MediaStore";
import type { EntrySceneManager } from "./entryFlowSession";
import {
    endEntryFlow,
    goBackInEntryFlow,
    goToStepInEntryFlow,
    isOpenedFromRoom,
    joinEntryFlow,
} from "./entryFlowSession";

// What the session decides: the plan from the first screen, and the move back from one screen to the one before. The
// scenes, the stores and the game manager are the real wiring's edges, so they are the doubles here.

const { room, manager } = vi.hoisted(() => ({
    room: { skipCameraPage: false },
    manager: {
        textures: [] as string[] | null,
        inRoom: false,
    },
}));

vi.mock("../../Phaser/Game/GameManager", () => {
    class GameSceneNotFoundError extends Error {}
    return {
        GameSceneNotFoundError,
        gameManager: {
            getCurrentGameScene: () => {
                if (!manager.inRoom) throw new GameSceneNotFoundError("Not the Game Scene");
                return {};
            },
            getCharacterTextureIds: () => manager.textures,
            get currentStartedRoom() {
                return room;
            },
        },
    };
});
vi.mock("../../Phaser/Login/LoginScene", () => ({ LoginSceneName: "LoginScene", LoginScene: class {} }));
vi.mock("../../Phaser/Login/SelectCharacterScene", () => ({
    SelectCharacterSceneName: "SelectCharacterScene",
    SelectCharacterScene: class {},
}));
vi.mock("../../Phaser/Login/SelectCompanionScene", () => ({
    SelectCompanionSceneName: "SelectCompanionScene",
    SelectCompanionScene: class {},
}));
vi.mock("../../Phaser/Login/EnableCameraScene", () => ({
    EnableCameraSceneName: "EnableCameraScene",
    EnableCameraScene: class {},
}));
vi.mock("../../Stores/MediaStore", async () => {
    const { writable } = await import("svelte/store");
    const visible = writable(true);
    return {
        enableCameraSceneVisibilityStore: {
            subscribe: visible.subscribe,
            hideEnableCameraScene: () => visible.set(false),
        },
    };
});

function sceneManager(registered: string[]): EntrySceneManager & {
    add: ReturnType<typeof vi.fn<EntrySceneManager["add"]>>;
    run: ReturnType<typeof vi.fn<EntrySceneManager["run"]>>;
    stop: ReturnType<typeof vi.fn<EntrySceneManager["stop"]>>;
} {
    return {
        getScene: (key: string) => (registered.includes(key) ? {} : undefined),
        add: vi.fn<EntrySceneManager["add"]>(),
        run: vi.fn<EntrySceneManager["run"]>(),
        stop: vi.fn<EntrySceneManager["stop"]>(),
    };
}

describe("the entry flow session", () => {
    beforeEach(() => {
        endEntryFlow();
        room.skipCameraPage = false;
        manager.textures = [];
        manager.inRoom = false;
        loginSceneVisibleStore.set(false);
        selectCharacterSceneVisibleStore.set(false);
    });

    afterEach(() => {
        endEntryFlow();
    });

    it("tells a screen opened from the office from one on the way in", () => {
        expect(isOpenedFromRoom()).toBe(false);
        manager.inRoom = true;
        expect(isOpenedFromRoom()).toBe(true);
    });

    it("plans the session from the first screen and counts each screen against it", () => {
        const scenes = sceneManager([]);
        expect(joinEntryFlow("name", { scene: scenes })).toMatchObject({ number: 1, total: 3, previous: undefined });
        expect(joinEntryFlow("avatar")).toMatchObject({ number: 2, total: 3, previous: "name" });
        expect(joinEntryFlow("camera", { scene: scenes })).toMatchObject({ number: 3, total: 3, previous: "avatar" });
    });

    it("counts only the screens this session shows: a chosen avatar and a skipped camera page are out", () => {
        manager.textures = ["body-1"];
        room.skipCameraPage = true;
        expect(joinEntryFlow("name", { scene: sceneManager([]) })).toMatchObject({ number: 1, total: 1 });
    });

    it("shows nothing for a screen opened from the office: that is an edit, not the way in", () => {
        manager.inRoom = true;
        expect(joinEntryFlow("camera", { scene: sceneManager([]) })).toBeUndefined();
    });

    it("goes back by stopping the screen it leaves and running the one before, which is put back if it is gone", () => {
        const scenes = sceneManager(["EnableCameraScene"]);
        joinEntryFlow("name", { scene: scenes });
        joinEntryFlow("avatar");
        joinEntryFlow("camera", { scene: scenes });

        expect(goBackInEntryFlow("camera")).toBe(true);
        expect(scenes.stop).toHaveBeenCalledWith("EnableCameraScene");
        expect(get(enableCameraSceneVisibilityStore)).toBe(false);
        // The avatar scene is not registered here: it is added, then run.
        expect(scenes.add).toHaveBeenCalledWith("SelectCharacterScene", expect.anything(), false);
        expect(scenes.run).toHaveBeenCalledWith("SelectCharacterScene");
    });

    it("runs a screen that is still registered without adding it twice, and lowers the flag of the one it leaves", () => {
        const scenes = sceneManager(["LoginScene"]);
        joinEntryFlow("name", { scene: scenes });
        joinEntryFlow("avatar");
        selectCharacterSceneVisibleStore.set(true);

        expect(goBackInEntryFlow("avatar")).toBe(true);
        expect(get(selectCharacterSceneVisibleStore)).toBe(false);
        expect(scenes.stop).toHaveBeenCalledWith("SelectCharacterScene");
        expect(scenes.add).not.toHaveBeenCalled();
        expect(scenes.run).toHaveBeenCalledWith("LoginScene");
    });

    it("has no way back from the first screen of the session", () => {
        const scenes = sceneManager([]);
        joinEntryFlow("name", { scene: scenes });
        expect(goBackInEntryFlow("name")).toBe(false);
        expect(scenes.stop).not.toHaveBeenCalled();
        expect(scenes.run).not.toHaveBeenCalled();
    });

    it("plans again after the session ends", () => {
        joinEntryFlow("name", { scene: sceneManager([]) });
        endEntryFlow();
        manager.textures = ["body-1"];
        expect(joinEntryFlow("camera", { scene: sceneManager([]) })).toMatchObject({ number: 1, total: 1 });
        expect(gameManager.getCharacterTextureIds()).toEqual(["body-1"]);
    });

    it("jumps directly back to an earlier completed step and refuses same or forward targets", () => {
        const scenes = sceneManager(["LoginScene", "EnableCameraScene"]);
        joinEntryFlow("name", { scene: scenes });
        joinEntryFlow("avatar");
        joinEntryFlow("camera", { scene: scenes });

        expect(goToStepInEntryFlow("camera", "camera")).toBe(false);
        expect(goToStepInEntryFlow("avatar", "camera")).toBe(false);
        expect(goToStepInEntryFlow("camera", "companion")).toBe(false);
        expect(scenes.stop).not.toHaveBeenCalled();

        expect(goToStepInEntryFlow("camera", "name")).toBe(true);
        expect(scenes.stop).toHaveBeenCalledWith("EnableCameraScene");
        expect(scenes.run).toHaveBeenCalledWith("LoginScene");
    });
});
