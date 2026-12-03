// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";
import type { Locales } from "../../../i18n/i18n-types";
import WokaSelectScene from "./WokaSelectScene.svelte";
import WokaCustomizeScene from "./WokaCustomizeScene.svelte";
import type { WokaData, WokaLayer } from "./WokaTypes";

const { game } = vi.hoisted(() => ({
    game: { loadWokaData: vi.fn<() => Promise<unknown>>() },
}));
vi.mock("../../Phaser/Game/GameManager", () => {
    class GameSceneNotFoundError extends Error {}
    return {
        GameSceneNotFoundError,
        gameManager: {
            currentStartedRoom: { href: "https://play.example.com/_/global/map.wam", skipCameraPage: false },
            getCharacterTextureIds: () => null,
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

// Collection names are the admin's own text: neutral words here, so that no body-part word can come from them.
const COLLECTION_NAMES: Record<string, string> = {
    woka: "Alpha",
    body: "Bravo",
    eyes: "Charlie",
    hair: "Delta",
    clothes: "Echo",
    hat: "Foxtrot",
    accessory: "Golf",
};
const layer = (prefix: string): WokaLayer => ({
    collections: [
        {
            name: COLLECTION_NAMES[prefix],
            position: 0,
            textures: [{ id: `${prefix}-1`, name: `${prefix} one`, url: `${prefix}-1.png`, position: 0 }],
        },
    ],
});
const wokaData = (): WokaData => ({
    woka: layer("woka"),
    body: layer("body"),
    eyes: layer("eyes"),
    hair: layer("hair"),
    clothes: layer("clothes"),
    hat: layer("hat"),
    accessory: layer("accessory"),
});

const PARTS: Record<string, string[]> = {
    "en-US": ["Body", "Eyes", "Hair", "Clothes", "Hat", "Accessory"],
    "pt-BR": ["Corpo", "Olhos", "Cabelo", "Roupas", "Chapéu", "Acessório"],
    "de-DE": ["Körper", "Augen", "Haare", "Kleidung", "Hut", "Accessoire"],
};

describe("avatar screens, wording", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;

    const settle = async () => {
        await new Promise<void>((resolve) => {
            setTimeout(resolve, 0);
        });
        flushSync();
    };
    const useLocale = (locale: Locales) => {
        loadLocale(locale);
        setLocale(locale);
    };
    const tabs = () => Array.from(target.querySelectorAll<HTMLButtonElement>('[role="tablist"] button[role="tab"]'));
    const tabLabels = (list: Element[]) => list.map((tab) => tab.textContent?.trim());
    const heading = () => target.querySelector("h3")?.textContent?.trim();

    beforeEach(() => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        vi.spyOn(console, "warn").mockImplementation(() => {});
        // jsdom has no canvas: the avatar pictures are not what is under test.
        vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
        game.loadWokaData.mockResolvedValue(wokaData());
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        target.remove();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        vi.clearAllMocks();
        useLocale("en-US");
    });

    describe("customize", () => {
        it.each(Object.keys(PARTS))("names the six body parts in %s in one accessible tablist", async (locale) => {
            useLocale(locale as Locales);

            component = mount(WokaCustomizeScene, { target, props: { back: vi.fn(), saveAndContinue: vi.fn() } });
            await settle();

            const tablists = target.querySelectorAll('[role="tablist"]');
            expect(tablists).toHaveLength(1);
            const partTabs = tabs();
            expect(partTabs).toHaveLength(6);
            expect(tabLabels(partTabs)).toEqual(PARTS[locale]);
            expect(partTabs[0].getAttribute("aria-selected")).toBe("true");
            expect(partTabs[0].getAttribute("tabindex")).toBe("0");
            expect(partTabs[1].getAttribute("tabindex")).toBe("-1");
        });

        it("navigates body-part tabs with ArrowRight/ArrowLeft/Home/End", async () => {
            component = mount(WokaCustomizeScene, { target, props: { back: vi.fn(), saveAndContinue: vi.fn() } });
            await settle();

            const partTabs = tabs();
            partTabs[0].focus();
            partTabs[0].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
            await settle();
            expect(document.activeElement).toBe(partTabs[1]);
            expect(heading()).toBe("Eyes");

            partTabs[1].dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
            await settle();
            expect(document.activeElement).toBe(partTabs[5]);
            expect(heading()).toBe("Accessory");

            partTabs[5].dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
            await settle();
            expect(document.activeElement).toBe(partTabs[0]);
            expect(heading()).toBe("Body");
        });

        it("heads the options with the part's name in the member's language and follows the chosen tab", async () => {
            useLocale("pt-BR");
            component = mount(WokaCustomizeScene, { target, props: { back: vi.fn(), saveAndContinue: vi.fn() } });
            await settle();
            expect(heading()).toBe("Corpo");

            const eyesTab = tabs().find((tab) => tab.textContent?.trim() === "Olhos");
            eyesTab?.click();
            flushSync();

            expect(heading()).toBe("Olhos");
        });

        it("keeps no English word that was written into the markup", async () => {
            useLocale("pt-BR");
            component = mount(WokaCustomizeScene, { target, props: { back: vi.fn(), saveAndContinue: vi.fn() } });
            await settle();

            const text = target.textContent ?? "";
            for (const english of ["Options", "body", "eyes", "hair", "clothes", "accessory"]) {
                expect(text).not.toContain(english);
            }
        });
    });

    describe("select", () => {
        it.each([
            ["en-US", "Choose your avatar"],
            ["pt-BR", "Escolha seu avatar"],
        ])(
            "heads the list of avatars in %s with the scene's own title, not the word Woka",
            async (locale, expected) => {
                useLocale(locale as Locales);
                vi.stubGlobal(
                    "fetch",
                    vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(wokaData()) }),
                );

                component = mount(WokaSelectScene, { target, props: { customize: vi.fn(), saveAndContinue: vi.fn() } });
                await settle();

                expect(heading()).toBe(expected);
                expect(target.textContent).not.toMatch(/\bWoka\b/);
            },
        );
    });
});
