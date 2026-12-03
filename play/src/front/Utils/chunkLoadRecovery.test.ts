// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { get } from "svelte/store";
import type { errorScreenStore as ErrorScreenStore } from "../Stores/ErrorScreenStore";
import type { gameSceneIsLoadedStore as GameSceneIsLoadedStore } from "../Stores/GameSceneStore";
import type * as ChunkLoadRecovery from "./chunkLoadRecovery";

type Recovery = typeof ChunkLoadRecovery;

const reload = vi.fn();
let recovery: Recovery;
let errorScreenStore: typeof ErrorScreenStore;
let gameSceneIsLoadedStore: typeof GameSceneIsLoadedStore;
let stop: (() => void) | undefined;

function preloadError(payload: unknown): void {
    window.dispatchEvent(Object.assign(new Event("vite:preloadError", { cancelable: true }), { payload }));
}

describe("chunk load recovery", () => {
    beforeEach(async () => {
        // A fresh module graph each time: the module remembers that a reload started, like the page it runs in, and
        // everything is imported after the reset so that the module and the test share the same stores.
        vi.resetModules();
        recovery = await import("./chunkLoadRecovery");
        ({ errorScreenStore } = await import("../Stores/ErrorScreenStore"));
        ({ gameSceneIsLoadedStore } = await import("../Stores/GameSceneStore"));
        const { loadLocale } = await import("../../i18n/i18n-util.sync");
        const { setLocale } = await import("../../i18n/i18n-svelte");
        loadLocale("en-US");
        setLocale("en-US");
        vi.spyOn(console, "error").mockImplementation(() => {});
        vi.spyOn(console, "warn").mockImplementation(() => {});
        vi.stubGlobal("location", { reload });
        sessionStorage.clear();
        gameSceneIsLoadedStore.set(false);
        stop = recovery.installChunkLoadRecovery();
    });

    afterEach(() => {
        stop?.();
        stop = undefined;
        errorScreenStore.delete();
        gameSceneIsLoadedStore.set(false);
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        vi.clearAllMocks();
    });

    describe("isChunkLoadError", () => {
        it.each([
            "Failed to fetch dynamically imported module: https://play.example.com/assets/Lazy-abc.js",
            "error loading dynamically imported module",
            "Importing a module script failed.",
            "Unable to preload CSS for /assets/index-abc.css",
        ])("recognises %s", (message) => {
            expect(recovery.isChunkLoadError(new TypeError(message))).toBe(true);
        });

        it("leaves every other failure alone", () => {
            expect(recovery.isChunkLoadError(new Error("Network Error"))).toBe(false);
            expect(recovery.isChunkLoadError(undefined)).toBe(false);
            expect(recovery.isChunkLoadError({ message: "Failed to fetch dynamically imported module" })).toBe(false);
        });
    });

    it("shows the error screen, with 'Reload the page' to follow, when a lazy part fails inside the office", () => {
        gameSceneIsLoadedStore.set(true);

        preloadError(new TypeError("Failed to fetch dynamically imported module: https://play.example.com/a.js"));

        expect(reload).not.toHaveBeenCalled();
        const screen = get(errorScreenStore);
        expect(screen).toMatchObject({ type: "error", code: recovery.CHUNK_LOAD_ERROR_CODE });
        expect(screen?.title).toBe("A new version is available.");
        expect(screen?.details).toContain("Reload the page to continue.");
        expect(screen?.technicalDetails).toContain("Failed to fetch dynamically imported module");
        expect(console.error).toHaveBeenCalled();
    });

    it("also catches a plain import() that nobody awaited", () => {
        gameSceneIsLoadedStore.set(true);

        const event = Object.assign(new Event("unhandledrejection"), {
            reason: new TypeError("Failed to fetch dynamically imported module: https://play.example.com/b.js"),
        });
        window.dispatchEvent(event);

        expect(get(errorScreenStore)?.code).toBe(recovery.CHUNK_LOAD_ERROR_CODE);
    });

    it("ignores an unhandled rejection that is not a failed import", () => {
        gameSceneIsLoadedStore.set(true);

        window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: new Error("Network Error") }));

        expect(get(errorScreenStore)).toBeUndefined();
        expect(reload).not.toHaveBeenCalled();
    });

    it("lets the failed import reject for the code that awaited it: the event is not cancelled", () => {
        gameSceneIsLoadedStore.set(true);
        const event = Object.assign(new Event("vite:preloadError", { cancelable: true }), {
            payload: new TypeError("Failed to fetch dynamically imported module"),
        });

        window.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(false);
    });

    it("reloads once by itself before the office is shown, and records it", () => {
        vi.useFakeTimers({ now: new Date("2026-11-27T10:00:00Z") });

        preloadError(new TypeError("Failed to fetch dynamically imported module"));

        expect(reload).toHaveBeenCalledTimes(1);
        expect(get(errorScreenStore)).toBeUndefined();
        expect(sessionStorage.getItem(recovery.AUTO_RELOAD_STORAGE_KEY)).toBe(String(Date.now()));
    });

    it("does not reload twice for the two events that one failure raises", () => {
        preloadError(new TypeError("Failed to fetch dynamically imported module"));
        window.dispatchEvent(
            Object.assign(new Event("unhandledrejection"), {
                reason: new TypeError("Failed to fetch dynamically imported module"),
            }),
        );

        expect(reload).toHaveBeenCalledTimes(1);
        expect(get(errorScreenStore)).toBeUndefined();
    });

    it("does not loop: a failure soon after the automatic reload shows the screen instead", () => {
        vi.useFakeTimers({ now: new Date("2026-11-27T10:00:00Z") });
        // The page that the reload produced fails again, 5 seconds later.
        sessionStorage.setItem(recovery.AUTO_RELOAD_STORAGE_KEY, String(Date.now() - 5_000));

        preloadError(new TypeError("Failed to fetch dynamically imported module"));

        expect(reload).not.toHaveBeenCalled();
        expect(get(errorScreenStore)?.code).toBe(recovery.CHUNK_LOAD_ERROR_CODE);
    });

    it("allows another automatic reload once the window has passed", () => {
        vi.useFakeTimers({ now: new Date("2026-11-27T10:00:00Z") });
        sessionStorage.setItem(
            recovery.AUTO_RELOAD_STORAGE_KEY,
            String(Date.now() - recovery.AUTO_RELOAD_WINDOW_MS - 1),
        );

        preloadError(new TypeError("Failed to fetch dynamically imported module"));

        expect(reload).toHaveBeenCalledTimes(1);
    });

    it("shows the screen, and does not reload, when the tab cannot remember an attempt", () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new DOMException("denied", "SecurityError");
        });

        preloadError(new TypeError("Failed to fetch dynamically imported module"));

        expect(reload).not.toHaveBeenCalled();
        expect(get(errorScreenStore)?.code).toBe(recovery.CHUNK_LOAD_ERROR_CODE);
        expect(console.warn).toHaveBeenCalled();
    });

    it("keeps the error that is already on screen", () => {
        gameSceneIsLoadedStore.set(true);
        errorScreenStore.setException(new Error("socket closed"));

        preloadError(new TypeError("Failed to fetch dynamically imported module"));

        expect(get(errorScreenStore)?.technicalDetails).toContain("socket closed");
    });

    it("falls back to the generic screen when no translation is loaded yet", async () => {
        gameSceneIsLoadedStore.set(true);
        vi.resetModules();
        vi.doMock("../../i18n/i18n-svelte", async () => {
            const { readable } = await import("svelte/store");
            return {
                LL: readable({
                    error: {
                        errorScreen: {
                            updateTitle: () => "",
                            updateNextStep: () => "",
                        },
                    },
                }),
            };
        });
        const bare = await import("./chunkLoadRecovery");
        const { errorScreenStore: freshStore } = await import("../Stores/ErrorScreenStore");
        const { gameSceneIsLoadedStore: freshLoaded } = await import("../Stores/GameSceneStore");
        freshLoaded.set(true);

        bare.handleChunkLoadFailure(new TypeError("Failed to fetch dynamically imported module"));

        expect(get(freshStore)).toMatchObject({ type: "error", clientErrorKind: "generic" });
        vi.doUnmock("../../i18n/i18n-svelte");
    });

    it("stops listening when asked, and installs only once", () => {
        gameSceneIsLoadedStore.set(true);
        expect(recovery.installChunkLoadRecovery()).toBe(stop);

        stop?.();
        stop = undefined;
        preloadError(new TypeError("Failed to fetch dynamically imported module"));

        expect(get(errorScreenStore)).toBeUndefined();
    });
});
