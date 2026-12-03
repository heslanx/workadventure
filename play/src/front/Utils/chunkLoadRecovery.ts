import { get } from "svelte/store";
import { ErrorScreenMessage } from "@workadventure/messages";
import { LL } from "../../i18n/i18n-svelte";
import { errorScreenStore, type ErrorScreenState } from "../Stores/ErrorScreenStore";
import { gameSceneIsLoadedStore } from "../Stores/GameSceneStore";

/**
 * What to do when a part of the page that loads on demand (a lazy chunk, a locale, a stylesheet) cannot be fetched.
 *
 * An office tab stays open for days. A deploy replaces the hashed files, so the next lazy part that tab asks for is
 * gone (404) and the import rejects. Nothing said so: the member kept a page that looked alive and could not open
 * some part of it. Here that failure raises the error screen with one way out, "Reload the page".
 *
 * Reloading by itself is allowed once, and only while the office is not shown yet (a reload there loses nothing). In
 * the office it would end a call and drop what the member is typing, so the member decides.
 */

/** The code the error screen shows, for support. */
export const CHUNK_LOAD_ERROR_CODE = "CHUNK_LOAD_FAILED";

/** Where the time of the last automatic reload is kept, for this tab only. */
export const AUTO_RELOAD_STORAGE_KEY = "chunkLoadRecovery.autoReloadAt";

/** A second failure within this time of an automatic reload does not reload again: that would be a loop. */
export const AUTO_RELOAD_WINDOW_MS = 60_000;

// Chrome and Edge, Firefox, Safari, Vite's stylesheet preload, and webpack-style chunk errors.
const CHUNK_ERROR_PATTERN =
    /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|unable to preload css|ChunkLoadError/i;

/** Whether a rejection is a failed dynamic import, from the message each browser gives. */
export function isChunkLoadError(reason: unknown): boolean {
    if (reason instanceof Error) {
        return CHUNK_ERROR_PATTERN.test(`${reason.name} ${reason.message}`);
    }
    return typeof reason === "string" && CHUNK_ERROR_PATTERN.test(reason);
}

let reloadStarted = false;

/** True once per minute and per tab: the first caller may reload by itself, the next ones may not. */
function claimAutomaticReload(): boolean {
    try {
        const now = Date.now();
        const last = Number(sessionStorage.getItem(AUTO_RELOAD_STORAGE_KEY));
        if (Number.isFinite(last) && last > 0 && now - last < AUTO_RELOAD_WINDOW_MS) {
            return false;
        }
        sessionStorage.setItem(AUTO_RELOAD_STORAGE_KEY, String(now));
        return true;
    } catch (error) {
        // With no storage (a private tab, storage turned off) an attempt cannot be remembered, so a reload could loop.
        console.warn("[chunk-load] sessionStorage is not available, the page is not reloaded by itself", error);
        return false;
    }
}

function describe(reason: unknown): string {
    if (reason instanceof Error) {
        return `${reason.name}. ${reason.message}`;
    }
    return String(reason);
}

function showReloadScreen(reason: unknown): void {
    let title = "";
    let details = "";
    try {
        const text = get(LL).error.errorScreen;
        title = text.updateTitle();
        details = text.updateNextStep();
    } catch (error) {
        // No locale is loaded yet (the failure is the locale's own): the generic screen below has no text of ours.
        console.warn("[chunk-load] no translation loaded to explain the failure", error);
    }

    if (!title || !details) {
        errorScreenStore.setException(reason instanceof Error ? reason : new Error(describe(reason)));
        return;
    }

    const screen: ErrorScreenState = {
        ...ErrorScreenMessage.fromPartial({ type: "error", code: CHUNK_LOAD_ERROR_CODE, title, details }),
        technicalDetails: describe(reason),
    };
    errorScreenStore.setError(screen);
}

/** Reports one failed dynamic import: the error screen, or a single automatic reload before the office is shown. */
export function handleChunkLoadFailure(reason: unknown): void {
    console.error("[chunk-load] a part of the page could not be loaded", reason);
    // A reload is on its way, or an error is already on screen (the first one stays, as GameScene does).
    if (reloadStarted || get(errorScreenStore) !== undefined) {
        return;
    }
    if (!get(gameSceneIsLoadedStore) && claimAutomaticReload()) {
        reloadStarted = true;
        window.location.reload();
        return;
    }
    showReloadScreen(reason);
}

let stopListening: (() => void) | undefined;

/**
 * Listens for the failed imports of the page: Vite's `vite:preloadError` (a chunk or a stylesheet it preloads) and the
 * unhandled rejection of a plain `import()`. Both are left to run, so the code that awaited the import still gets its
 * error. Call it once, before the first lazy part loads. Returns the function that stops listening.
 */
export function installChunkLoadRecovery(target: Window = window): () => void {
    if (stopListening) {
        return stopListening;
    }
    const onPreloadError = (event: Event): void => {
        handleChunkLoadFailure((event as Event & { payload?: unknown }).payload ?? event);
    };
    const onRejection = (event: PromiseRejectionEvent): void => {
        if (isChunkLoadError(event.reason)) {
            handleChunkLoadFailure(event.reason);
        }
    };
    target.addEventListener("vite:preloadError", onPreloadError);
    target.addEventListener("unhandledrejection", onRejection);
    stopListening = () => {
        target.removeEventListener("vite:preloadError", onPreloadError);
        target.removeEventListener("unhandledrejection", onRejection);
        stopListening = undefined;
    };
    return stopListening;
}
