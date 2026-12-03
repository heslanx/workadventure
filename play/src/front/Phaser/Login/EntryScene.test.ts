import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { get } from "svelte/store";
import { AxiosError } from "axios";
import { errorScreenStore } from "../../Stores/ErrorScreenStore";
import { EntryScene } from "./EntryScene";

const { boot } = vi.hoisted(() => ({
    boot: {
        localeDetector: vi.fn<() => Promise<void>>(),
        init: vi.fn<() => Promise<string>>(),
        loadLocaleAsync: vi.fn<(locale: string) => Promise<void>>(),
        setLocale: vi.fn<(locale: string) => void>(),
        applyNewSize: vi.fn<() => void>(),
        installChunkLoadRecovery: vi.fn<() => () => void>(),
    },
}));

// The scene only needs a base class here: the real Phaser needs a canvas.
vi.mock("phaser", () => ({ Scene: class {} }));
vi.mock("../Game/GameManager", () => ({ gameManager: { init: boot.init } }));
vi.mock("../Services/WaScaleManager", () => ({ waScaleManager: { applyNewSize: boot.applyNewSize } }));
vi.mock("../Reconnecting/ReconnectingScene", () => ({ ReconnectingTextures: { mainFont: "main_font" } }));
vi.mock("../../Utils/locales", () => ({ localeDetector: boot.localeDetector }));
vi.mock("../../Utils/chunkLoadRecovery", () => ({ installChunkLoadRecovery: boot.installChunkLoadRecovery }));
vi.mock("../../../i18n/i18n-util.async", () => ({ loadLocaleAsync: boot.loadLocaleAsync }));
vi.mock("../../../i18n/i18n-svelte", () => ({ setLocale: boot.setLocale }));

type BootableScene = { create: () => void; scene: { start: (name: string) => void }; load: { rexAwait?: unknown } };

function startScene(): BootableScene {
    const scene = new EntryScene() as unknown as BootableScene;
    scene.scene = { start: vi.fn() };
    scene.load = { rexAwait: {} };
    scene.create();
    return scene;
}

describe("EntryScene boot failures", () => {
    const unhandled = vi.fn();

    beforeEach(() => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        boot.loadLocaleAsync.mockResolvedValue(undefined);
        process.on("unhandledRejection", unhandled);
    });

    afterEach(() => {
        process.off("unhandledRejection", unhandled);
        errorScreenStore.delete();
        vi.restoreAllMocks();
        vi.clearAllMocks();
    });

    it("shows the error screen, with the base locale loaded for its text, when the locale does not load", async () => {
        boot.localeDetector.mockRejectedValue(new TypeError("Failed to fetch dynamically imported module"));

        startScene();

        await vi.waitFor(() => expect(get(errorScreenStore)).toBeDefined());
        expect(get(errorScreenStore)).toMatchObject({ type: "error", clientErrorKind: "generic" });
        expect(get(errorScreenStore)?.technicalDetails).toContain("Failed to fetch dynamically imported module");
        expect(boot.loadLocaleAsync).toHaveBeenCalledWith("en-US");
        expect(boot.setLocale).toHaveBeenCalledWith("en-US");
        expect(console.error).toHaveBeenCalled();
        expect(boot.init).not.toHaveBeenCalled();
        await new Promise<void>((resolve) => {
            setTimeout(resolve, 0);
        });
        expect(unhandled).not.toHaveBeenCalled();
    });

    it("still shows the error screen when the base locale does not load either", async () => {
        boot.localeDetector.mockRejectedValue(new Error("offline"));
        boot.loadLocaleAsync.mockRejectedValue(new Error("offline too"));

        startScene();

        await vi.waitFor(() => expect(get(errorScreenStore)).toBeDefined());
        expect(boot.setLocale).not.toHaveBeenCalled();
    });

    it("shows the error screen when the step after the plugin load fails", async () => {
        boot.localeDetector.mockResolvedValue(undefined);
        boot.init.mockResolvedValue("LoginScene");
        boot.applyNewSize.mockImplementation(() => {
            throw new Error("no canvas");
        });

        const scene = startScene();

        await vi.waitFor(() => expect(get(errorScreenStore)).toBeDefined());
        expect(get(errorScreenStore)?.technicalDetails).toContain("no canvas");
        expect(scene.scene.start).not.toHaveBeenCalled();
        await new Promise<void>((resolve) => {
            setTimeout(resolve, 0);
        });
        expect(unhandled).not.toHaveBeenCalled();
    });

    it("starts the next scene when nothing fails", async () => {
        boot.localeDetector.mockResolvedValue(undefined);
        boot.init.mockResolvedValue("LoginScene");
        boot.applyNewSize.mockImplementation(() => {});

        const scene = startScene();

        await vi.waitFor(() => expect(scene.scene.start).toHaveBeenCalledWith("LoginScene"));
        expect(get(errorScreenStore)).toBeUndefined();
    });

    it("listens for failed lazy imports before it asks for the locale, which is the first lazy part", () => {
        const order: string[] = [];
        boot.installChunkLoadRecovery.mockImplementation(() => {
            order.push("install");
            return () => {};
        });
        boot.localeDetector.mockImplementation(() => {
            order.push("locale");
            return Promise.resolve();
        });
        boot.init.mockReturnValue(new Promise(() => {}));

        startScene();

        expect(order).toEqual(["install", "locale"]);
    });

    it("shows the network error screen, with a way to reload, when the server never answers /map", async () => {
        boot.localeDetector.mockResolvedValue(undefined);
        // What the shared axios instance rejects with once its bounded retries are spent: no response at all.
        boot.init.mockRejectedValue(new AxiosError("Network Error", "ERR_NETWORK"));

        const scene = startScene();

        await vi.waitFor(() => expect(get(errorScreenStore)).toBeDefined());
        expect(get(errorScreenStore)).toMatchObject({
            type: "error",
            code: "NETWORK_ERROR",
            clientErrorKind: "network",
        });
        expect(get(errorScreenStore)?.technicalDetails).toBe("Network Error");
        expect(scene.scene.start).not.toHaveBeenCalled();
    });
});
