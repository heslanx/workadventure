// @vitest-environment jsdom
import { AvailabilityStatus } from "@workadventure/messages";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { get } from "svelte/store";
import { i18nObject } from "../../../../i18n/i18n-util";
import { loadAllLocales } from "../../../../i18n/i18n-util.sync";
import { installGameCommands, type GameCommands } from "../../Preferences/stores/gameCommands";
import { closePreferences, preferencesStore } from "../../Preferences/stores/preferencesStore";
import { installCameraScene } from "../stores/cameraScene";
import { sharedGroupTitle, sharedMenu, sharedRowOf, statusRowOf } from "./sharedMenu";

// The rows the office menu and the profile menu share, read straight from where both read them.

vi.mock("../../../Rules/StatusRules/statusChangerFunctions", () => ({ resetAllStatusStoreExcept: vi.fn() }));
vi.mock("../../../Stores/MediaStore", async () => {
    const { writable } = await import("svelte/store");
    const { AvailabilityStatus } = await import("@workadventure/messages");
    return { availabilityStatusStore: writable(AvailabilityStatus.ONLINE) };
});
vi.mock("../../../Utils/AvailabilityStatus", () => ({ getColorHexOfStatus: () => "#000000" }));
vi.mock("../stores/statusEffects", async () => {
    const { AvailabilityStatus } = await import("@workadventure/messages");
    return {
        statusEffectsOf: (status: AvailabilityStatus) => ({
            mediaOff: status === AvailabilityStatus.BUSY,
            notificationsOff: status === AvailabilityStatus.DO_NOT_DISTURB,
        }),
    };
});

loadAllLocales();
const texts = i18nObject("en-US");

describe("the shared rows", () => {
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
        for (const command of Object.values(commands)) command.mockClear();
        openCameraScene.mockClear();
        installGameCommands(commands);
        installCameraScene({ openCameraScene });
        closePreferences();
    });

    it("reads each row's words in the language it is given", () => {
        expect(
            ["editName", "avatar", "companion", "cameraMicrophone", "settings"].map(
                (id) => sharedRowOf(id as never, texts).label,
            ),
        ).toEqual(["Edit name", "Customize avatar", "Add companion", "Camera and microphone", "All settings"]);
        expect(sharedRowOf("editName", i18nObject("pt-BR")).label).toBe("Editar nome");
    });

    it("gives each row an icon", () => {
        for (const id of ["editName", "avatar", "companion", "cameraMicrophone", "settings"] as const) {
            expect(sharedRowOf(id, texts).icon, id).toBeDefined();
        }
    });

    it("runs each row through the command the office menu always used", () => {
        sharedRowOf("editName", texts).run();
        sharedRowOf("avatar", texts).run();
        sharedRowOf("companion", texts).run();
        sharedRowOf("cameraMicrophone", texts).run();

        expect(commands.openNameEditor).toHaveBeenCalledTimes(1);
        expect(commands.openWokaEditor).toHaveBeenCalledTimes(1);
        expect(commands.openCompanionEditor).toHaveBeenCalledTimes(1);
        expect(openCameraScene).toHaveBeenCalledTimes(1);
    });

    it("opens the preferences dialog from the settings row, and gives the focus back to the control it is given", () => {
        const from = document.createElement("button");
        document.body.append(from);

        sharedRowOf("settings", texts).run(from);
        expect(get(preferencesStore)).toEqual({ open: true, pane: "general" });
        closePreferences();

        expect(document.activeElement).toBe(from);
        from.remove();
    });

    it("titles the three shared groups", () => {
        expect(["status", "profile", "settings"].map((id) => sharedGroupTitle(id as never, texts))).toEqual([
            "Status",
            "Profile",
            "Settings",
        ]);
    });

    it("says a line under a status that turns something off, and none under one that turns nothing off", () => {
        expect(statusRowOf("online", texts)).toEqual({ label: "Available", hint: undefined });
        expect(statusRowOf("busy", texts)).toEqual({ label: "Busy", hint: "Camera and microphone off" });
        expect(statusRowOf("doNotDisturb", texts)).toEqual({ label: "Do not disturb", hint: "Notifications off" });
    });

    it("answers the port for the statuses the menu lists and leaves the others to upstream's row", () => {
        expect(sharedMenu.status(AvailabilityStatus.BUSY, texts)).toEqual({
            label: "Busy",
            hint: "Camera and microphone off",
        });
        expect(sharedMenu.status(AvailabilityStatus.JITSI, texts)).toBeUndefined();
    });
});
