// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { get } from "svelte/store";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";

vi.mock("../../Stores/HelpSettingsStore", async () => {
    const { writable } = await import("svelte/store");
    return {
        helpNotificationSettingsVisibleStore: writable(true),
    };
});
vi.mock("../../WebRtc/DeviceUtils", () => ({
    getNavigatorType: () => "chrome",
    isAndroid: () => false,
    NavigatorType: { firefox: "firefox", chrome: "chrome" },
}));
vi.mock("../../Phaser/Game/GameManager", () => ({
    gameManager: { currentStartedRoom: undefined },
}));

const { helpNotificationSettingsVisibleStore } = await import("../../Stores/HelpSettingsStore");
const { default: HelpNotificationSettingPopup } = await import("./HelpNotificationSettingPopup.svelte");

describe("HelpNotificationSettingPopup", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        helpNotificationSettingsVisibleStore.set(true);
        document.body.append(target);
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        target.replaceChildren();
        vi.restoreAllMocks();
    });

    it("is a modal dialog with k-chrome, dismisses on Escape, and styles Continue as secondary rather than danger", () => {
        component = mount(HelpNotificationSettingPopup, { target });
        flushSync();

        const dialog = target.querySelector<HTMLElement>('[role="dialog"]');
        expect(dialog).not.toBeNull();
        expect(dialog?.getAttribute("aria-modal")).toBe("true");
        expect(dialog?.classList.contains("k-chrome")).toBe(true);

        const continueBtn = target.querySelector<HTMLButtonElement>('button[type="submit"]');
        expect(continueBtn?.classList.contains("btn-secondary")).toBe(true);
        expect(continueBtn?.classList.contains("btn-danger")).toBe(false);

        dialog?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
        expect(get(helpNotificationSettingsVisibleStore)).toBe(false);
    });
});
