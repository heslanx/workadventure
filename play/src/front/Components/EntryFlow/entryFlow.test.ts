// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/unbound-method -- expect() on vi.fn() members of module mocks */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";
import type { EntrySceneManager } from "./entryFlowSession";
import { endEntryFlow } from "./entryFlowSession";
import EntryStepper from "./EntryStepper.svelte";
import EntryBackButton from "./EntryBackButton.svelte";

// The indicator and the Back control of the entry screens: what they show for a session, and what Back does.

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

function scenes(): EntrySceneManager & {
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

describe("the step indicator and the Back control", () => {
    const target = document.createElement("div");
    let components: ReturnType<typeof mount>[] = [];

    const show = (component: unknown, props: Record<string, unknown>) => {
        components.push(mount(component as typeof EntryStepper, { target, props: props as never }));
        flushSync();
    };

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
        const mounted = components;
        components = [];
        await Promise.all(mounted.map((component) => unmount(component)));
        target.remove();
        target.innerHTML = "";
        endEntryFlow();
    });

    it("shows the step on the second screen of a session that began on the name screen", () => {
        const game = { scene: scenes() };
        const first = document.createElement("div");
        components.push(mount(EntryStepper, { target: first, props: { screen: "name", game } }));
        flushSync();
        show(EntryStepper, { screen: "avatar", game });

        const position = target.querySelector("[data-testid=entry-stepper-position]");
        expect(position?.textContent?.trim()).toBe("Step 2 of 3");
        const current = target.querySelectorAll("li[aria-current=step]");
        expect(current).toHaveLength(1);
        expect(current[0].textContent?.trim()).toBe("Your avatar");
        expect(target.querySelector("nav")?.getAttribute("aria-label")).toBe("Entry steps");
    });

    it("shows no indicator for a session of one screen", () => {
        manager.textures = ["body-1"];
        room.skipCameraPage = true;
        show(EntryStepper, { screen: "name", game: { scene: scenes() } });
        expect(target.querySelector("[data-testid=entry-stepper]")).toBeNull();
    });

    it("shows no indicator and no Back on a screen opened from the office", () => {
        manager.inRoom = true;
        show(EntryStepper, { screen: "camera", game: { scene: scenes() } });
        show(EntryBackButton, { screen: "camera", game: { scene: scenes() } });
        expect(target.querySelector("[data-testid=entry-stepper]")).toBeNull();
        expect(target.querySelector("[data-testid=entry-back]")).toBeNull();
    });

    it("has no Back on the first screen, and a Back on the next that runs the screen before", () => {
        const game = { scene: scenes() };
        const first = document.createElement("div");
        components.push(mount(EntryBackButton, { target: first, props: { screen: "name", game } }));
        flushSync();
        expect(first.querySelector("[data-testid=entry-back]")).toBeNull();

        const onleave = vi.fn();
        show(EntryBackButton, { screen: "avatar", game, onleave });
        const back = target.querySelector<HTMLButtonElement>("[data-testid=entry-back]");
        expect(back?.textContent?.trim()).toBe("Back");
        back?.click();
        expect(onleave).toHaveBeenCalledOnce();
        expect(game.scene.stop).toHaveBeenCalledWith("SelectCharacterScene");
        expect(game.scene.run).toHaveBeenCalledWith("LoginScene");
    });
});
