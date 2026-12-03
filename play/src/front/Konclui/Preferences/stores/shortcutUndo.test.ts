// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { get } from "svelte/store";
import { shortcutOverridesStore, type KeyBinding } from "../../../Stores/ShortcutsStore";
import { restoreShortcutSnapshot, takeShortcutSnapshot } from "./shortcutUndo";

const key = (code: string, mod = false): KeyBinding => ({
    code: `Key${code}`,
    label: code,
    mod,
    alt: false,
    shift: false,
});

describe("the step back from a reset of the shortcuts", () => {
    beforeEach(() => shortcutOverridesStore.resetAll());

    afterEach(() => {
        vi.restoreAllMocks();
        shortcutOverridesStore.resetAll();
        localStorage.clear();
    });

    it("puts back every binding the user had, in the store and in the browser's storage", () => {
        shortcutOverridesStore.assign("follow", key("K", true));
        shortcutOverridesStore.assign("openChat", key("J"));
        const snapshot = takeShortcutSnapshot();
        shortcutOverridesStore.resetAll();

        restoreShortcutSnapshot(snapshot);

        expect(get(shortcutOverridesStore)).toEqual({ follow: key("K", true), openChat: key("J") });
        expect(JSON.parse(localStorage.getItem("keyboardShortcuts") ?? "")).toEqual(snapshot);
    });

    it("puts back an action that was left without a shortcut, beside the one that took its keys", () => {
        shortcutOverridesStore.assign("follow", key("C"), "openChat");
        const snapshot = takeShortcutSnapshot();
        shortcutOverridesStore.resetAll();

        restoreShortcutSnapshot(snapshot);

        expect(get(shortcutOverridesStore)).toEqual({ follow: key("C"), openChat: null });
    });

    it("puts back an action without a shortcut when no other action is changed", () => {
        shortcutOverridesStore.assign("follow", key("C"), "openChat");
        shortcutOverridesStore.reset("follow");
        const snapshot = takeShortcutSnapshot();
        expect(snapshot).toEqual({ openChat: null });
        shortcutOverridesStore.resetAll();

        restoreShortcutSnapshot(snapshot);

        expect(get(shortcutOverridesStore)).toEqual({ openChat: null });
    });

    it("is not changed by what happens to the store after it was taken", () => {
        shortcutOverridesStore.assign("follow", key("K"));
        const snapshot = takeShortcutSnapshot();

        shortcutOverridesStore.assign("openChat", key("J"));

        expect(snapshot).toEqual({ follow: key("K") });
    });

    it("throws when the browser refuses to save, so the caller can say it failed", () => {
        shortcutOverridesStore.assign("follow", key("K"));
        const snapshot = takeShortcutSnapshot();
        shortcutOverridesStore.resetAll();
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("quota");
        });

        expect(() => restoreShortcutSnapshot(snapshot)).toThrow("quota");
    });
});
