// @vitest-environment jsdom
import { AvailabilityStatus } from "@workadventure/messages";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { get, type Writable } from "svelte/store";
import { registerSettingsOpener, registerSharedMenu } from "../../../ExternalModule/ClientExtensionPoints";
import ProfileMenuContent from "../../../Components/ActionBar/MenuIcons/ProfileMenuContent.svelte";
import { stubWebAnimations, type WebAnimationsStub } from "../../../Utils/webAnimationsStub";
import { availabilityStatusStore } from "../../../Stores/MediaStore";
import { showMenuItem } from "../../../Stores/MenuStore";
import { installGameCommands, type GameCommands } from "../../Preferences/stores/gameCommands";
import { nameIsEditable } from "../../Preferences/stores/generalSettings";
import { closePreferences, openPreferences, preferencesStore } from "../../Preferences/stores/preferencesStore";
import { installCameraScene } from "../stores/cameraScene";
import { installMapTools } from "../stores/mapTools";
import { closeOfficeMenu, toggleOfficeMenu } from "../stores/officeMenuStore";
import OfficeMenu from "./OfficeMenu.svelte";
import { sharedMenu } from "./sharedMenu";

// CRIT-02 and UXH-05: the logo's office menu and the dock avatar's profile menu list the same rows. Here both are
// drawn from the real components, with the office menu's rows registered as upstream's profile menu reads them, and
// what the member sees and does is compared row by row. The words are the real en-US ones.

vi.mock("../../../../i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    const { i18nObject } = await import("../../../../i18n/i18n-util");
    const { loadAllLocales } = await import("../../../../i18n/i18n-util.sync");
    loadAllLocales();
    const LL = readable(i18nObject("en-US"));
    return { LL, default: LL, locale: readable("en-US") };
});
vi.mock("../../../Stores/MenuStore", async () => {
    const { readable, writable } = await import("svelte/store");
    return {
        mapEditorMenuVisibleStore: writable(false),
        mapManagerActivated: writable(false),
        inviteUserActivated: writable(true),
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
vi.mock("../../../Stores/MegaphoneStore", async () => {
    const { writable } = await import("svelte/store");
    return { megaphoneCanBeUsedStore: writable(false) };
});
vi.mock("../../../Stores/ChatStore", async () => {
    const { writable } = await import("svelte/store");
    return { chatVisibilityStore: writable(false) };
});
vi.mock("../../../Stores/InvitePreferencesStore", async () => {
    const { writable } = await import("svelte/store");
    return { invitePreferencesStore: writable({ entryPoint: "", walkAutomatically: false, showZoneSelect: false }) };
});
vi.mock("../../../Rules/StatusRules/statusChangerFunctions", () => ({
    askToChangeStatus: vi.fn(),
    askIfUserWantToJoinBubbleOf: vi.fn(),
    resetAllStatusStoreExcept: vi.fn(),
}));
vi.mock("../../../Stores/PopupStore", () => ({ popupStore: { addPopup: vi.fn(), removePopup: vi.fn() } }));
vi.mock("../../../Connection/LocalUserStore", () => ({
    localUserStore: {
        getLastNotificationPermissionRequest: vi.fn(),
        setLastNotificationPermissionRequest: vi.fn(),
    },
}));
vi.mock("../../../Connection/Room", () => ({ Room: {} }));
vi.mock("../../../Utils/AvailabilityStatus", () => ({
    getColorHexOfStatus: () => "#68e97a",
    getStatusLabel: () => "status",
    getStatusInformation: (statuses: AvailabilityStatus[]) =>
        statuses.map((status) => ({ AvailabilityStatus: status, label: `upstream ${status}`, colorHex: "#68e97a" })),
}));
vi.mock("../../../Utils/glide", () => ({ glide: () => () => undefined }));
vi.mock("../../../Administration/AnalyticsClient", () => ({ analyticsClient: { trackAdminEvent: vi.fn() } }));
vi.mock("../../Preferences/stores/generalSettings", () => ({ nameIsEditable: vi.fn(), reportLinkCopied: vi.fn() }));
vi.mock("../../../Connection/ConnectionManager", () => ({
    connectionManager: { currentRoom: undefined, logout: vi.fn() },
}));
vi.mock("../../../Enum/EnvironmentVariable", () => ({ ENABLE_OPENID: false, SENTRY_DSN_FRONT: undefined }));
vi.mock("../../../Phaser/Game/GameManager", () => ({ gameManager: { leaveGame: vi.fn() } }));
vi.mock("../../../Phaser/Login/EnableCameraScene", () => ({ EnableCameraScene: class {}, EnableCameraSceneName: "x" }));
vi.mock("../../../Phaser/Login/LoginScene", () => ({ LoginScene: class {}, LoginSceneName: "x" }));
vi.mock("../../../Phaser/Login/PwaInstallScene", () => ({ PwaInstallScene: class {}, PwaInstallSceneName: "x" }));
vi.mock("../../../Phaser/Login/SelectCharacterScene", () => ({
    SelectCharacterScene: class {},
    SelectCharacterSceneName: "x",
}));
vi.mock("../../../Phaser/Login/SelectCompanionScene", () => ({
    SelectCompanionScene: class {},
    SelectCompanionSceneName: "x",
}));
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
vi.mock("../../../Components/ExternalModules/ExternalComponents.svelte", () => ({ default: () => undefined }));
vi.mock("../../../Components/ActionBar/MenuIcons/AdditionalMenuItems.svelte", () => ({ default: () => undefined }));
vi.mock("../../../Components/ActionBar/MenuIcons/ContextualMenuItems.svelte", () => ({ default: () => undefined }));
vi.mock("../../../Components/Tooltip/HelpTooltip.svelte", () => ({ default: () => undefined }));
vi.mock("@sentry/svelte", () => ({ feedbackIntegration: vi.fn() }));

describe("the office menu and the profile menu", () => {
    const officeTarget = document.createElement("div");
    const profileTarget = document.createElement("div");
    let office: ReturnType<typeof mount> | undefined;
    let profile: ReturnType<typeof mount> | undefined;
    let animations: WebAnimationsStub | undefined;
    let logo: HTMLButtonElement;
    const avatar = document.createElement("div");
    const commands = {
        openNameEditor: vi.fn(),
        openWokaEditor: vi.fn(),
        openCompanionEditor: vi.fn(),
        openPwaInstall: vi.fn(),
        pauseTileAnimations: vi.fn(),
        startPositionNames: vi.fn(() => [] as string[]),
        playerPosition: vi.fn(() => undefined),
    } satisfies GameCommands;
    const openCameraScene = vi.fn();

    beforeEach(() => {
        animations = stubWebAnimations();
        vi.mocked(nameIsEditable).mockReturnValue(true);
        for (const command of Object.values(commands)) command.mockClear();
        openCameraScene.mockClear();
        vi.mocked(showMenuItem).mockClear();
        installGameCommands(commands);
        installMapTools({ equip: vi.fn() });
        installCameraScene({ openCameraScene });
        // What `installKonclui()` registers for these two ports.
        registerSharedMenu(sharedMenu);
        registerSettingsOpener(({ pane, from }) => openPreferences(pane, from));
        (availabilityStatusStore as unknown as Writable<AvailabilityStatus>).set(AvailabilityStatus.ONLINE);
        logo = document.createElement("button");
        document.body.append(logo, officeTarget, profileTarget, avatar);
        office = mount(OfficeMenu, { target: officeTarget });
        profile = mount(ProfileMenuContent, {
            target: profileTarget,
            props: { showContextualMenuItems: false, opener: avatar },
        });
        toggleOfficeMenu(logo);
        flushSync();
    });

    afterEach(async () => {
        closeOfficeMenu({ returnFocus: false });
        closePreferences();
        const mounted = [office, profile];
        office = undefined;
        profile = undefined;
        await Promise.all(mounted.flatMap((component) => (component ? [unmount(component)] : [])));
        animations?.restore();
        document.body.replaceChildren();
        officeTarget.replaceChildren();
        profileTarget.replaceChildren();
    });

    const labelOf = (row: Element) => row.querySelector(".k-menu-label")?.textContent?.trim();
    const hintOf = (row: Element) => row.querySelector('[data-testid="status-hint"]')?.textContent?.trim();
    const iconOf = (row: Element) =>
        [...row.querySelectorAll(".k-menu-lead svg path")].map((path) => path.getAttribute("d"));
    const officeRow = (id: string) => {
        const found = officeTarget.querySelector<HTMLElement>(`[data-testid="office-menu-${id}"]`);
        if (!found) throw new Error(`no office row ${id}`);
        return found;
    };
    const profileRows = () => [...profileTarget.querySelectorAll<HTMLElement>("button.k-menu-row")];
    // The profile menu's rows in the order it draws them: the four statuses, then the five shared rows, then its own.
    const profileStatuses = () => profileRows().slice(0, 4);
    const profileShared = () => profileRows().slice(4, 9);
    const SHARED = ["editName", "avatar", "companion", "cameraMicrophone", "settings"];

    it("says the same words, in the same order, for the five rows they share", () => {
        expect(profileShared().map(labelOf)).toEqual(SHARED.map((id) => labelOf(officeRow(id))));
        expect(profileShared().map(labelOf)).toEqual([
            "Edit name",
            "Customize avatar",
            "Add companion",
            "Camera and microphone",
            "All settings",
        ]);
    });

    it("draws the same icon for each shared row", () => {
        const profileIcons = profileShared().map(iconOf);

        expect(profileIcons).toEqual(SHARED.map((id) => iconOf(officeRow(id))));
        for (const icon of profileIcons) expect(icon.length).toBeGreaterThan(0);
    });

    it("titles the status, profile and settings groups with the same words", () => {
        const officeTitles = [...officeTarget.querySelectorAll(".k-menu-title")].map((title) =>
            title.textContent?.trim(),
        );
        const profileTitles = [...profileTarget.querySelectorAll(".k-menu-title")].map((title) =>
            title.textContent?.trim(),
        );

        expect(profileTitles).toEqual(officeTitles.slice(0, 3));
        expect(profileTitles).toEqual(["Status", "Profile", "Settings"]);
    });

    it("names the four statuses the same way, and says the same line under each", () => {
        const statuses = ["online", "busy", "away", "doNotDisturb"];

        expect(profileStatuses().map(labelOf)).toEqual(statuses.map((name) => labelOf(officeRow(`status-${name}`))));
        expect(profileStatuses().map(hintOf)).toEqual(statuses.map((name) => hintOf(officeRow(`status-${name}`))));
        expect(profileStatuses().map(hintOf)).toEqual([
            undefined,
            "Camera and microphone off",
            "Camera, microphone and notifications off",
            "Camera, microphone and notifications off",
        ]);
    });

    it.each([
        { id: "editName", calls: () => commands.openNameEditor },
        { id: "avatar", calls: () => commands.openWokaEditor },
        { id: "companion", calls: () => commands.openCompanionEditor },
        { id: "cameraMicrophone", calls: () => openCameraScene },
    ])("does the same thing for the $id row in both menus, through the same function", ({ id, calls }) => {
        profileShared()[SHARED.indexOf(id)].click();
        flushSync();
        expect(calls(), `profile menu, ${id}`).toHaveBeenCalledTimes(1);

        officeRow(id).click();
        flushSync();

        expect(calls(), `office menu, ${id}`).toHaveBeenCalledTimes(2);
    });

    it("opens the preferences dialog from the profile menu's settings row, as the office menu's does, and not upstream's menu", () => {
        profileShared()[4].click();
        flushSync();

        expect(showMenuItem).not.toHaveBeenCalled();
        expect(get(preferencesStore)).toEqual({ open: true, pane: "general" });

        closePreferences();
        officeRow("settings").click();
        flushSync();

        expect(get(preferencesStore)).toEqual({ open: true, pane: "general" });
    });

    it("gives the focus back to the dock avatar when the dialog the profile menu opened closes", () => {
        avatar.tabIndex = 0;
        profileShared()[4].click();
        flushSync();

        closePreferences();

        expect(document.activeElement).toBe(avatar);
    });
});
