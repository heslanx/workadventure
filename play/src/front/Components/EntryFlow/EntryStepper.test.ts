// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/unbound-method -- expect() on vi.fn() members of module mocks */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";
import type { EntrySceneManager } from "./entryFlowSession";
import { endEntryFlow, joinEntryFlow } from "./entryFlowSession";
import EntryStepper from "./EntryStepper.svelte";

const { room, manager } = vi.hoisted(() => ({
    room: { skipCameraPage: false },
    manager: { textures: [] as string[], inRoom: false },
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

function createScenes(): EntrySceneManager & {
    run: ReturnType<typeof vi.fn<EntrySceneManager["run"]>>;
    stop: ReturnType<typeof vi.fn<EntrySceneManager["stop"]>>;
} {
    return {
        getScene: () => ({}),
        add: vi.fn<EntrySceneManager["add"]>(),
        run: vi.fn<EntrySceneManager["run"]>(),
        stop: vi.fn<EntrySceneManager["stop"]>(),
    };
}

describe("EntryStepper navigable steps", () => {
    const target = document.createElement("div");
    let mounted: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        endEntryFlow();
        room.skipCameraPage = false;
        manager.textures = [];
        manager.inRoom = false;
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        target.remove();
        target.innerHTML = "";
        endEntryFlow();
    });

    it("makes completed steps clickable to jump back, leaves current/future non-clickable, and runs onleave", () => {
        const scenes = createScenes();
        const game = { scene: scenes };
        joinEntryFlow("name", game);
        joinEntryFlow("avatar");

        const onleave = vi.fn();
        mounted = mount(EntryStepper, { target, props: { screen: "camera", game, onleave } });
        flushSync();

        const completedButtons = [...target.querySelectorAll<HTMLButtonElement>("[data-entry-step-target]")];
        expect(completedButtons.map((btn) => btn.dataset.entryStepTarget)).toEqual(["name", "avatar"]);

        // Keyboard ArrowRight / Home / End moves focus between completed step triggers.
        completedButtons[0].focus();
        completedButtons[0].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
        expect(document.activeElement).toBe(completedButtons[1]);
        completedButtons[1].dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
        expect(document.activeElement).toBe(completedButtons[0]);
        completedButtons[0].dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
        expect(document.activeElement).toBe(completedButtons[1]);

        completedButtons[0].click();
        expect(onleave).toHaveBeenCalledOnce();
        expect(scenes.stop).toHaveBeenCalledWith("EnableCameraScene");
        expect(scenes.run).toHaveBeenCalledWith("LoginScene");
    });
});
