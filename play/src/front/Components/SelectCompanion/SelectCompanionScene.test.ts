// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/unbound-method -- expect() on vi.fn() members of module mocks */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";
import { localUserStore } from "../../Connection/LocalUserStore";
import { gameManager } from "../../Phaser/Game/GameManager";
import { endEntryFlow } from "../EntryFlow/entryFlowSession";
import SelectCompanionScene from "./SelectCompanionScene.svelte";

// The companion screen: it shows its place in the session, and leaving it without choosing never loses the companion
// the member already had (the scene clears the saved one when it starts).

const { session } = vi.hoisted(() => ({ session: { inRoom: false } }));

vi.mock("../../Administration/AnalyticsClient", () => ({ analyticsClient: { trackAdminEvent: vi.fn() } }));
vi.mock("../../Connection/LocalUserStore", () => ({
    localUserStore: { getCompanionTextureId: vi.fn(() => "dog-1"), setCompanionTextureId: vi.fn() },
}));
vi.mock("../../Phaser/Game/GameManager", () => {
    class GameSceneNotFoundError extends Error {}
    return {
        GameSceneNotFoundError,
        gameManager: {
            setCompanionTextureId: vi.fn(),
            getCharacterTextureIds: () => ["body-1"],
            getCurrentGameScene: () => {
                if (!session.inRoom) throw new GameSceneNotFoundError("Not the Game Scene");
                return {};
            },
            currentStartedRoom: { skipCameraPage: false },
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
vi.mock("../../Stores/SelectCharacterSceneStore", async () => {
    const { writable } = await import("svelte/store");
    return { collectionsSizeStore: writable(1), selectedCollection: writable("") };
});
vi.mock("../../Stores/MediaStore", async () => {
    const { writable } = await import("svelte/store");
    const visible = writable(false);
    return {
        enableCameraSceneVisibilityStore: {
            subscribe: visible.subscribe,
            hideEnableCameraScene: () => visible.set(false),
        },
    };
});

describe("SelectCompanionScene", () => {
    const target = document.createElement("div");
    const closeScene = vi.fn();
    const game = {
        scene: {
            getScene: () => ({ closeScene, noCompagnion: vi.fn(), selectCompanion: vi.fn() }),
            add: vi.fn(),
            run: vi.fn(),
            stop: vi.fn(),
        },
    };
    let component: ReturnType<typeof mount> | undefined;
    const open = () => {
        component = mount(SelectCompanionScene, { target, props: { game: game as never } });
        flushSync();
    };

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        endEntryFlow();
        session.inRoom = false;
        vi.clearAllMocks();
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted !== undefined) await unmount(mounted);
        target.remove();
        target.replaceChildren();
        endEntryFlow();
    });

    it("shows its place in a session that goes on to the camera, with a heading", () => {
        open();
        expect(target.querySelector("h1")?.textContent?.trim()).toBe("Select your companion");
        expect(target.querySelector("[data-testid=entry-stepper-position]")?.textContent?.trim()).toBe("Step 1 of 2");
        // The companion screen starts a session: there is no screen before it to go back to.
        expect(target.querySelector("[data-testid=entry-back]")).toBeNull();
    });

    it("leaves for the office without losing the companion the member had", () => {
        session.inRoom = true;
        open();
        expect(target.querySelector("[data-testid=entry-stepper]")).toBeNull();
        const back = target.querySelector<HTMLButtonElement>("button.selectCompanionSceneBackToOffice");
        expect(back?.textContent?.trim()).toBe("Back to the office");

        back?.click();
        expect(localUserStore.setCompanionTextureId).toHaveBeenCalledWith("dog-1");
        expect(gameManager.setCompanionTextureId).toHaveBeenCalledWith("dog-1");
        expect(closeScene).toHaveBeenCalledOnce();
    });

    it("has no way back to the office on the way in", () => {
        open();
        expect(target.querySelector("button.selectCompanionSceneBackToOffice")).toBeNull();
    });
});
