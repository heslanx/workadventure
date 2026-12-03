// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";
import WokaSelectScene from "./WokaSelectScene.svelte";
import WokaCustomizeScene from "./WokaCustomizeScene.svelte";
import type { WokaData, WokaLayer } from "./WokaTypes";

const { game } = vi.hoisted(() => ({
    game: {
        loadWokaData: vi.fn<() => Promise<unknown>>(),
        savedTextures: null as string[] | null,
    },
}));
vi.mock("../../Phaser/Game/GameManager", () => {
    class GameSceneNotFoundError extends Error {}
    return {
        GameSceneNotFoundError,
        gameManager: {
            currentStartedRoom: { href: "https://play.example.com/_/global/map.wam", skipCameraPage: false },
            getCharacterTextureIds: () => game.savedTextures,
            getCurrentGameScene: () => {
                throw new GameSceneNotFoundError("Not the Game Scene");
            },
            loadWokaData: game.loadWokaData,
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
vi.mock("../../Connection/LocalUserStore", () => ({ localUserStore: { getAuthToken: () => "token" } }));
vi.mock("../../Enum/ComputedConst", () => ({ ABSOLUTE_PUSHER_URL: "https://play.example.com/" }));
vi.mock("../../Administration/AnalyticsClient", () => ({ analyticsClient: { trackAdminEvent: vi.fn() } }));

const layer = (prefix: string): WokaLayer => ({
    collections: [
        {
            name: `${prefix} set`,
            position: 0,
            textures: [{ id: `${prefix}-1`, name: `${prefix} one`, url: `${prefix}-1.png`, position: 0 }],
        },
    ],
});
const emptyLayer = (): WokaLayer => ({ collections: [] });
const wokaData = (): WokaData => ({
    woka: layer("woka"),
    body: layer("body"),
    eyes: layer("eyes"),
    hair: layer("hair"),
    clothes: layer("clothes"),
    hat: layer("hat"),
    accessory: layer("accessory"),
});

describe("avatar screens, recovery", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;

    const settle = async () => {
        await new Promise<void>((resolve) => {
            setTimeout(resolve, 0);
        });
        flushSync();
    };
    const retryButton = () => target.querySelector<HTMLButtonElement>('[data-testid="woka-retry"]');
    const finishButton = () => target.querySelector<HTMLButtonElement>("button.selectCharacterSceneFormSubmit");

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        vi.spyOn(console, "error").mockImplementation(() => {});
        vi.spyOn(console, "warn").mockImplementation(() => {});
        // jsdom has no canvas: the avatar pictures are not what is under test.
        vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
        document.body.appendChild(target);
        game.savedTextures = null;
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        target.remove();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        vi.clearAllMocks();
    });

    it("select: a failed load says so in the member's language, and 'Try again' shows the avatars", async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce({ ok: false })
            .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(wokaData()) });
        vi.stubGlobal("fetch", fetchMock);

        component = mount(WokaSelectScene, { target, props: { customize: vi.fn(), saveAndContinue: vi.fn() } });
        await settle();
        expect(target.querySelector('[role="alert"]')?.textContent).toContain("We could not load the avatars.");
        expect(retryButton()?.textContent?.trim()).toBe("Try again");

        retryButton()?.click();
        flushSync();
        // Progress while the retry runs.
        expect(target.querySelector('[role="status"]')).not.toBeNull();
        await settle();

        expect(target.querySelector('[role="alert"]')).toBeNull();
        expect(target.querySelector("#woka-woka-1")).not.toBeNull();
        expect(finishButton()).not.toBeNull();
    });

    it("customize: a failed load recovers with 'Try again'", async () => {
        game.loadWokaData.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(wokaData());

        component = mount(WokaCustomizeScene, { target, props: { back: vi.fn(), saveAndContinue: vi.fn() } });
        await settle();
        expect(target.querySelector('[role="alert"]')?.textContent).toContain("We could not load the avatars.");

        retryButton()?.click();
        await settle();

        expect(target.querySelector('[role="alert"]')).toBeNull();
        expect(target.querySelector("#texture-body-body-1")).not.toBeNull();
    });

    it("customize: 'Finish' with nothing selected keeps the editor and says what to do, then saves once fixed", async () => {
        const data = wokaData();
        // Nothing is preselected for a member whose saved avatar is not in the lists and whose lists start empty.
        game.loadWokaData.mockResolvedValue({
            woka: emptyLayer(),
            body: { collections: [{ name: "late", position: 0, textures: [] }, ...data.body.collections] },
            eyes: emptyLayer(),
            hair: emptyLayer(),
            clothes: emptyLayer(),
            hat: emptyLayer(),
            accessory: emptyLayer(),
        });
        const saveAndContinue = vi.fn();

        component = mount(WokaCustomizeScene, { target, props: { back: vi.fn(), saveAndContinue } });
        await settle();
        finishButton()?.click();
        flushSync();

        const problem = target.querySelector('[data-testid="woka-save-problem"]');
        expect(problem?.getAttribute("role")).toBe("alert");
        expect(problem?.textContent).toContain("Your avatar has no part selected yet.");
        expect(saveAndContinue).not.toHaveBeenCalled();
        // The editor is still there: no dead "Try again" in its place.
        expect(retryButton()).toBeNull();
        const option = target.querySelector<HTMLButtonElement>("#texture-body-body-1");
        expect(option).not.toBeNull();

        option?.click();
        flushSync();
        expect(target.querySelector('[data-testid="woka-save-problem"]')).toBeNull();
        finishButton()?.click();
        expect(saveAndContinue).toHaveBeenCalledWith(["body-1"]);
    });

    it("customize: a save that throws is said above the footer, with the editor in place", async () => {
        game.loadWokaData.mockResolvedValue(wokaData());
        const saveAndContinue = vi.fn(() => {
            throw new Error("scene gone");
        });

        component = mount(WokaCustomizeScene, { target, props: { back: vi.fn(), saveAndContinue } });
        await settle();
        finishButton()?.click();
        flushSync();

        expect(target.querySelector('[data-testid="woka-save-problem"]')?.textContent).toContain(
            "We could not save your avatar.",
        );
        expect(target.querySelector("#texture-body-body-1")).not.toBeNull();
    });
});
