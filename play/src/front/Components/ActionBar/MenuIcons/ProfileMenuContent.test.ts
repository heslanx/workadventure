// @vitest-environment jsdom
import { AvailabilityStatus } from "@workadventure/messages";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import {
    registerSettingsOpener,
    registerSharedMenu,
    type SharedMenuExtension,
} from "../../../ExternalModule/ClientExtensionPoints";
import { showMenuItem, SubMenusInterface } from "../../../Stores/MenuStore";
import ProfileMenuContent from "./ProfileMenuContent.svelte";

// The profile menu is upstream's: with no extension registered it is the menu it always was, and with one registered
// it lists the shared rows as that extension says them. The extension here is a stand-in; Konclui's own is read in
// Konclui/OfficeMenu/components/MenusAgree.test.ts.

vi.mock("../../../../i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    // Every key reads as its own path, so a test finds a text by the key that names it.
    const path = (keys: string[]): unknown =>
        new Proxy(() => keys.join("."), {
            get: (_target, key) => (typeof key === "string" ? path([...keys, key]) : undefined),
        });
    const LL = readable(path([]));
    return { LL, default: LL, locale: readable("en-US") };
});
vi.mock("../../../Stores/MenuStore", async () => {
    const { readable, writable } = await import("svelte/store");
    return {
        openedMenuStore: Object.assign(writable<string | undefined>("profileMenu"), {
            close: vi.fn(),
            toggle: vi.fn(),
        }),
        rightActionBarMenuItems: writable([]),
        helpTextDisabledStore: readable(false),
        showMenuItem: vi.fn(),
        userIsConnected: readable(false),
        SubMenusInterface: { settings: "settings" },
    };
});
vi.mock("../../../Stores/MediaStore", async () => {
    const { writable } = await import("svelte/store");
    const { AvailabilityStatus } = await import("@workadventure/messages");
    return {
        availabilityStatusStore: writable(AvailabilityStatus.ONLINE),
        enableCameraSceneVisibilityStore: { showEnableCameraScene: vi.fn() },
    };
});
const { leaveGame, trackAdminEvent } = vi.hoisted(() => ({ leaveGame: vi.fn(), trackAdminEvent: vi.fn() }));
vi.mock("../../../Administration/AnalyticsClient", () => ({ analyticsClient: { trackAdminEvent } }));
vi.mock("../../../Connection/ConnectionManager", () => ({
    connectionManager: { currentRoom: undefined, logout: vi.fn() },
}));
vi.mock("../../../Enum/EnvironmentVariable", () => ({ ENABLE_OPENID: false, SENTRY_DSN_FRONT: undefined }));
vi.mock("../../../Phaser/Game/GameManager", () => ({ gameManager: { leaveGame } }));
vi.mock("../../../Phaser/Login/EnableCameraScene", () => ({
    EnableCameraScene: class {},
    EnableCameraSceneName: "EnableCameraScene",
}));
vi.mock("../../../Phaser/Login/LoginScene", () => ({ LoginScene: class {}, LoginSceneName: "LoginScene" }));
vi.mock("../../../Phaser/Login/PwaInstallScene", () => ({
    PwaInstallScene: class {},
    PwaInstallSceneName: "PwaInstallScene",
}));
vi.mock("../../../Phaser/Login/SelectCharacterScene", () => ({
    SelectCharacterScene: class {},
    SelectCharacterSceneName: "SelectCharacterScene",
}));
vi.mock("../../../Phaser/Login/SelectCompanionScene", () => ({
    SelectCompanionScene: class {},
    SelectCompanionSceneName: "SelectCompanionScene",
}));
vi.mock("../../../Rules/StatusRules/statusChangerFunctions", () => ({ resetAllStatusStoreExcept: vi.fn() }));
vi.mock("../../../Stores/OnboardingStore", () => ({ onboardingStore: { restart: vi.fn() } }));
vi.mock("../../../Stores/PwaInstallStore", async () => {
    const { readable } = await import("svelte/store");
    return { pwaInstallProfileMenuEligibleStore: readable(false) };
});
vi.mock("../../../Stores/SelectCharacterStore", async () => {
    const { writable } = await import("svelte/store");
    return { selectCharacterSceneVisibleStore: writable(false) };
});
vi.mock("../../../Stores/SelectCompanionStore", async () => {
    const { writable } = await import("svelte/store");
    return { selectCompanionSceneVisibleStore: writable(false) };
});
vi.mock("../../../Utils/AvailabilityStatus", () => ({
    getColorHexOfStatus: () => "#68e97a",
    getStatusLabel: () => "status",
    getStatusInformation: (statuses: AvailabilityStatus[]) =>
        statuses.map((status) => ({
            AvailabilityStatus: status,
            label: `upstream status ${status}`,
            colorHex: "#68e97a",
        })),
}));
vi.mock("../../../Utils/glide", () => ({ glide: () => () => undefined }));
vi.mock("../../ExternalModules/ExternalComponents.svelte", () => ({ default: () => undefined }));
vi.mock("./AdditionalMenuItems.svelte", () => ({ default: () => undefined }));
vi.mock("./ContextualMenuItems.svelte", () => ({ default: () => undefined }));
vi.mock("../Tooltip/HelpTooltip.svelte", () => ({ default: () => undefined }));
vi.mock("../../Tooltip/HelpTooltip.svelte", () => ({ default: () => undefined }));
vi.mock("@sentry/svelte", () => ({ feedbackIntegration: vi.fn() }));

describe("the profile menu", () => {
    const target = document.createElement("div");
    let menu: ReturnType<typeof mount> | undefined;
    const opener = document.createElement("div");

    function open(): void {
        menu = mount(ProfileMenuContent, { target, props: { showContextualMenuItems: false, opener } });
        flushSync();
    }

    const buttons = () => [...target.querySelectorAll<HTMLButtonElement>("button.k-menu-row")];
    const labelOf = (button: HTMLElement) => button.querySelector(".k-menu-label")?.textContent?.trim();
    const labels = () => buttons().map(labelOf);
    const button = (label: string) => {
        const found = buttons().find((candidate) => labelOf(candidate) === label);
        if (!found) throw new Error(`no row ${label}`);
        return found;
    };
    const titles = () => [...target.querySelectorAll(".k-menu-title")].map((title) => title.textContent?.trim());

    beforeEach(() => {
        document.body.append(target);
        vi.mocked(showMenuItem).mockClear();
        leaveGame.mockClear();
        trackAdminEvent.mockClear();
    });

    afterEach(async () => {
        const mounted = menu;
        menu = undefined;
        if (mounted) await unmount(mounted);
        target.remove();
        target.replaceChildren();
    });

    // The first describe runs while nothing is registered: the port has no way back to empty, and each test file has
    // its own copy of the module.
    describe("with no extension registered", () => {
        it("lists the rows upstream always listed, with upstream's own words", () => {
            open();

            expect(titles()).toEqual(["actionbar.listStatusTitle.enable", "menu.sub.profile", "menu.sub.settings"]);
            expect(labels()).toEqual([
                `upstream status ${AvailabilityStatus.ONLINE}`,
                `upstream status ${AvailabilityStatus.BUSY}`,
                `upstream status ${AvailabilityStatus.BACK_IN_A_MOMENT}`,
                `upstream status ${AvailabilityStatus.DO_NOT_DISTURB}`,
                "actionbar.profil",
                "actionbar.woka",
                "actionbar.companion",
                "actionbar.editCamMic",
                "actionbar.allSettings",
                "menu.profile.helpAndTips",
            ]);
        });

        it("opens upstream's settings menu from the settings row, tells analytics and closes the menu", () => {
            open();

            button("actionbar.allSettings").click();

            expect(showMenuItem).toHaveBeenCalledExactlyOnceWith(SubMenusInterface.settings);
            expect(trackAdminEvent).toHaveBeenCalledWith("menu.opened");
        });

        it("leaves the office for the name editor from the name row", () => {
            open();

            button("actionbar.profil").click();

            expect(leaveGame).toHaveBeenCalledExactlyOnceWith("LoginScene", expect.anything());
            expect(trackAdminEvent).toHaveBeenCalledWith("profile.name_edit_opened");
        });

        it("shows no line under a status", () => {
            open();

            expect(target.querySelector('[data-testid="status-hint"]')).toBeNull();
        });
    });

    describe("with an extension registered", () => {
        const run = vi.fn();
        const settingsOpener = vi.fn();
        const extension: SharedMenuExtension = {
            row: vi.fn((id) => ({
                label: `shared ${id}`,
                icon: (() => undefined) as never,
                run: (from?: HTMLElement) => run(id, from),
            })),
            groupTitle: vi.fn((id) => `shared title ${id}`),
            status: vi.fn((status) =>
                status === AvailabilityStatus.ONLINE
                    ? { label: "shared online" }
                    : { label: `shared status ${status}`, hint: `hint ${status}` },
            ),
        };

        beforeEach(() => {
            run.mockClear();
            registerSharedMenu(extension);
            registerSettingsOpener(settingsOpener);
        });

        it("lists the shared rows, titles and statuses as the extension says them, in upstream's order", () => {
            open();

            expect(titles()).toEqual(["shared title status", "shared title profile", "shared title settings"]);
            expect(labels()).toEqual([
                "shared online",
                `shared status ${AvailabilityStatus.BUSY}`,
                `shared status ${AvailabilityStatus.BACK_IN_A_MOMENT}`,
                `shared status ${AvailabilityStatus.DO_NOT_DISTURB}`,
                "shared editName",
                "shared avatar",
                "shared companion",
                "shared cameraMicrophone",
                "shared settings",
                "menu.profile.helpAndTips",
            ]);
        });

        it("says under a status what the extension says, and nothing under one with no line", () => {
            open();

            const hint = (label: string) =>
                button(label).querySelector('[data-testid="status-hint"]')?.textContent?.trim();
            expect(hint("shared online")).toBeUndefined();
            expect(hint(`shared status ${AvailabilityStatus.BUSY}`)).toBe(`hint ${AvailabilityStatus.BUSY}`);
        });

        it("does what the extension's row does, with the menu's button for the focus, and not what upstream did", () => {
            open();

            button("shared settings").click();

            expect(run).toHaveBeenCalledExactlyOnceWith("settings", opener);
            expect(showMenuItem).not.toHaveBeenCalled();
            expect(trackAdminEvent).toHaveBeenCalledWith("menu.opened");
        });

        it("does what the extension's name row does, and leaves the office's scene alone itself", () => {
            open();

            button("shared editName").click();

            expect(run).toHaveBeenCalledExactlyOnceWith("editName", opener);
            expect(leaveGame).not.toHaveBeenCalled();
        });
    });
});
