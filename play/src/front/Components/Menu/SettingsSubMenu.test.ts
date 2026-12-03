// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, tick, unmount } from "svelte";
import { get } from "svelte/store";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale, locale } from "../../../i18n/i18n-svelte";
import { warningMessageStore } from "../../Stores/ErrorStore";
import type * as reducedMotionModule from "../../Utils/reducedMotion";

const { locales, storage } = vi.hoisted(() => ({
    locales: { setCurrentLocale: vi.fn<(locale: string) => Promise<void>>() },
    storage: { notification: false, setNotification: vi.fn<(on: boolean) => void>() },
}));

// A store that holds a value, and answers every method the menu calls on it (`setEnabled`, `set`, `refresh`...).
// `then` and symbols are left alone: a proxy that answers `then` is taken for a promise that never settles, and the
// `await` of the factory that returns it waits for ever.
async function storeOf(value: unknown) {
    const { writable } = await import("svelte/store");
    const base = writable(value);
    return new Proxy(base, {
        get: (target, property, receiver) =>
            property in target || property === "then" || typeof property === "symbol"
                ? Reflect.get(target, property, receiver)
                : vi.fn(),
    });
}

vi.mock("../../Utils/locales", () => ({
    setCurrentLocale: locales.setCurrentLocale,
    displayableLocales: [
        { id: "en-US", language: "English", region: "United States" },
        { id: "pt-BR", language: "Portuguese", region: "Brazil" },
    ],
}));
vi.mock("../../Phaser/Game/GameManager", () => ({ gameManager: { currentStartedRoomOrNull: undefined } }));
vi.mock("../../Connection/Room", () => ({
    Room: { DEFAULT_CAMERA_PRIVACY_SETTINGS: "any", DEFAULT_MICROPHONE_PRIVACY_SETTINGS: "any" },
}));
vi.mock("../../Administration/AnalyticsClient", () => ({ analyticsClient: { trackAdminEvent: vi.fn() } }));
vi.mock("../../Connection/LocalUserStore", () => ({
    localUserStore: new Proxy(
        {
            getNotification: () => storage.notification,
            setNotification: storage.setNotification,
            getVideoQuality: () => "recommended",
            getScreenShareQuality: () => "recommended",
            getCameraPrivacySettings: () => "any",
            getMicrophonePrivacySettings: () => "any",
            getVolumeProximityDiscussion: () => 1,
            getBubbleSound: () => "ding",
            getBandwidthConstrainedScreenSharePreference: () => "balanced",
        },
        {
            get: (target, property) =>
                property in target || property === "then" || typeof property === "symbol"
                    ? Reflect.get(target, property)
                    : () => false,
        },
    ),
}));
vi.mock("../../Stores/AudioManagerStore", async () => ({
    audioManagerFileStore: await storeOf(undefined),
    audioManagerVisibilityStore: await storeOf("closed"),
    audioManagerVolumeStore: await storeOf(1),
    bubbleSoundStore: await storeOf("ding"),
}));
vi.mock("../../Stores/MediaStore", async () => ({ videoQualityStore: await storeOf("recommended") }));
vi.mock("../../Stores/ScreenSharingStore", async () => ({ screenShareQualityStore: await storeOf("recommended") }));
vi.mock("../../Stores/PeerStore", async () => ({
    allowPictureInPictureStore: await storeOf(true),
    volumeProximityDiscussionStore: await storeOf(1),
}));
vi.mock("../../Stores/BandwidthConstrainedPreferenceStore", async () => ({
    bandwidthConstrainedPreferenceStore: await storeOf("balanced"),
}));
vi.mock("../../Stores/DisplayVideoQualityStore", async () => ({ displayVideoQualityStore: await storeOf(false) }));
vi.mock("../../Stores/HelpSettingsStore", async () => ({ helpNotificationSettingsVisibleStore: await storeOf(false) }));
vi.mock("../../Stores/MenuStore", async () => ({ settingsSubMenuTargetStore: await storeOf(undefined) }));
vi.mock("../../Stores/BrowserNotificationStore", () => ({ browserNotificationStore: { refresh: vi.fn() } }));
vi.mock("../../Stores/NoiseSuppressionStore", async () => ({
    browserNoiseSuppressionSupportedStore: await storeOf(true),
    effectiveNoiseSuppressionProviderStore: await storeOf("browser"),
    microphoneAutoGainControlStore: await storeOf(true),
    microphoneBrowserNoiseSuppressionStore: await storeOf(true),
    microphoneEchoCancellationStore: await storeOf(true),
    noiseSuppressionEnabledStore: await storeOf(false),
    noiseSuppressionProviderStore: await storeOf("browser"),
    noiseSuppressionEngineStore: await storeOf("deepfilternet"),
    noiseSuppressionStateStore: await storeOf("idle"),
    voiceIsolationSupportedStore: await storeOf(false),
}));
vi.mock("./DesktopApplicationSettings.svelte", () => ({ default: () => {} }));
// jsdom has no Web Animations: the menu's entrance is instant here.
vi.mock("../../Utils/reducedMotion", async (importOriginal) => ({
    ...(await importOriginal<typeof reducedMotionModule>()),
    fly: () => ({ duration: 0 }),
}));

import SettingsSubMenu from "./SettingsSubMenu.svelte";

describe("SettingsSubMenu", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;

    const toggle = () => target.querySelector<HTMLInputElement>("#notification-toggle");
    const languageSelect = () =>
        Array.from(target.querySelectorAll<HTMLSelectElement>("select")).find((select) =>
            Array.from(select.options).some((option) => option.value === "pt-BR"),
        );
    const note = () => target.querySelector('[data-testid="notifications-unavailable"]');

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        loadLocale("pt-BR");
        vi.spyOn(console, "error").mockImplementation(() => {});
        vi.spyOn(console, "warn").mockImplementation(() => {});
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        target.remove();
        for (const warning of get(warningMessageStore)) {
            if (warning.id) warningMessageStore.removeWarningMessage(warning.id);
        }
        Reflect.deleteProperty(globalThis, "Notification");
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        vi.clearAllMocks();
        storage.notification = false;
    });

    describe("in a browser with no Notification API", () => {
        beforeEach(() => {
            // Safari on an iPhone, outside an installed web app: the global is not there, reading it throws.
            vi.stubGlobal("Notification", undefined);
            Reflect.deleteProperty(globalThis, "Notification");
        });

        it("opens without throwing, with the switch off and a line that says why", () => {
            storage.notification = true;

            expect(() => {
                component = mount(SettingsSubMenu, { target });
                flushSync();
            }).not.toThrow();

            expect(toggle()?.checked).toBe(false);
            expect(note()?.textContent?.trim()).toBe("This browser cannot show notifications.");
        });

        it("turns the switch back off, without asking for a permission that cannot exist", async () => {
            component = mount(SettingsSubMenu, { target });
            flushSync();

            const input = toggle();
            if (!input) throw new Error("Missing notification switch");
            input.checked = true;
            input.dispatchEvent(new Event("change", { bubbles: true }));
            await tick();

            expect(toggle()?.checked).toBe(false);
            expect(storage.setNotification).toHaveBeenLastCalledWith(false);
        });
    });

    describe("in a browser with notifications", () => {
        it("asks for the permission as before, and says nothing about a missing API", async () => {
            const requestPermission = vi.fn<() => Promise<NotificationPermission>>().mockResolvedValue("granted");
            vi.stubGlobal("Notification", Object.assign(vi.fn(), { permission: "default", requestPermission }));
            component = mount(SettingsSubMenu, { target });
            flushSync();

            const input = toggle();
            if (!input) throw new Error("Missing notification switch");
            input.checked = true;
            input.dispatchEvent(new Event("change", { bubbles: true }));
            await tick();

            expect(note()).toBeNull();
            expect(requestPermission).toHaveBeenCalledTimes(1);
            await vi.waitFor(() => expect(storage.setNotification).toHaveBeenLastCalledWith(true));
        });
    });

    describe("the language switch", () => {
        beforeEach(() => {
            vi.stubGlobal("Notification", Object.assign(vi.fn(), { permission: "granted" }));
        });

        const choose = async (value: string) => {
            const select = languageSelect();
            if (!select) throw new Error("Missing language select");
            select.value = value;
            select.dispatchEvent(new Event("change", { bubbles: true }));
            await tick();
            await Promise.resolve();
            flushSync();
        };

        it("changes the language and shows no warning when it works", async () => {
            locales.setCurrentLocale.mockResolvedValue(undefined);
            component = mount(SettingsSubMenu, { target });
            flushSync();

            await choose("pt-BR");

            expect(locales.setCurrentLocale).toHaveBeenCalledWith("pt-BR");
            expect(get(warningMessageStore)).toHaveLength(0);
        });

        it("puts the select back and says it did not work, in the language the page is still in, when the load fails", async () => {
            locales.setCurrentLocale.mockRejectedValue(new TypeError("Failed to fetch dynamically imported module"));
            component = mount(SettingsSubMenu, { target });
            flushSync();

            await choose("pt-BR");
            await vi.waitFor(() => expect(get(warningMessageStore)).toHaveLength(1));
            flushSync();

            expect(get(warningMessageStore)[0]?.message).toBe(
                "We could not change the language. Check your connection and try again.",
            );
            expect(languageSelect()?.value).toBe(get(locale));
            expect(console.error).toHaveBeenCalled();
        });
    });
});
