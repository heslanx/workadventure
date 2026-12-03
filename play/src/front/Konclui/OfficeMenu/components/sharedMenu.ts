import type { AvailabilityStatus } from "@workadventure/messages";
import type { Component } from "svelte";
import type { TranslationFunctions } from "../../../../i18n/i18n-types";
import type {
    SharedMenuExtension,
    SharedMenuGroupId,
    SharedMenuRow,
    SharedMenuRowId,
    SharedStatusRow,
} from "../../../ExternalModule/ClientExtensionPoints";
import { openCompanionEditor, openNameEditor, openWokaEditor } from "../../Preferences/stores/gameCommands";
import { openPreferences } from "../../Preferences/stores/preferencesStore";
import type { StatusChoice } from "../domain/officeMenu";
import { statusHintOf, type StatusHint } from "../domain/statusHint";
import { openCameraScene } from "../stores/cameraScene";
import { statusOfChoice, statusStateOf } from "../stores/menuStatus";
import { statusEffectsOf } from "../stores/statusEffects";
import { IconCamera, IconPencil, IconSettings, IconUserEdit, IconUserPlus } from "@wa-icons";

// The rows the logo's office menu and the dock avatar's profile menu both list, defined once: what each says, its
// icon and what it does. The office menu reads them from here and the profile menu (upstream's, which cannot import
// this folder) reads them through the shared menu port (`installKonclui()` registers `sharedMenu`), so the two
// menus cannot say, draw or do the same thing two ways.

type MenuTexts = TranslationFunctions["konclui"]["menu"];

interface RowDefinition {
    readonly label: (texts: MenuTexts) => string;
    readonly icon: Component;
    readonly run: (from?: HTMLElement) => void;
}

const ROWS: Readonly<Record<SharedMenuRowId, RowDefinition>> = {
    editName: { label: (texts) => texts.editName(), icon: IconPencil, run: openNameEditor },
    avatar: { label: (texts) => texts.avatar(), icon: IconUserEdit, run: openWokaEditor },
    companion: { label: (texts) => texts.companion(), icon: IconUserPlus, run: openCompanionEditor },
    // The screen upstream's profile menu opens for "Edit cam / mic", with the preview and the save button.
    cameraMicrophone: { label: (texts) => texts.cameraMicrophone(), icon: IconCamera, run: openCameraScene },
    settings: {
        label: (texts) => texts.allSettings(),
        icon: IconSettings,
        run: (from) => openPreferences(undefined, from),
    },
};

const STATUS_LABELS: Readonly<Record<StatusChoice, (texts: MenuTexts) => string>> = {
    online: (texts) => texts.online(),
    busy: (texts) => texts.busy(),
    away: (texts) => texts.away(),
    doNotDisturb: (texts) => texts.doNotDisturb(),
};

const STATUS_HINTS: Readonly<Record<StatusHint, (texts: MenuTexts) => string>> = {
    mediaOff: (texts) => texts.statusHintMediaOff(),
    mediaAndNotificationsOff: (texts) => texts.statusHintMediaAndNotificationsOff(),
    notificationsOff: (texts) => texts.statusHintNotificationsOff(),
};

const GROUP_TITLES: Readonly<Record<SharedMenuGroupId, (texts: MenuTexts) => string>> = {
    status: (texts) => texts.statusGroup(),
    profile: (texts) => texts.profileGroup(),
    settings: (texts) => texts.settingsGroup(),
};

/** A shared row: its text in the language of `texts`, its icon and what it does. */
export function sharedRowOf(id: SharedMenuRowId, texts: TranslationFunctions): SharedMenuRow {
    const row = ROWS[id];
    return { label: row.label(texts.konclui.menu), icon: row.icon, run: row.run };
}

/** A shared group's title, in the language of `texts`. */
export function sharedGroupTitle(id: SharedMenuGroupId, texts: TranslationFunctions): string {
    return GROUP_TITLES[id](texts.konclui.menu);
}

/**
 * A status row: its name, and the line that says what the status changes besides the dot (the camera and microphone
 * going off, the notifications going quiet), derived from upstream's rules for it.
 */
export function statusRowOf(choice: StatusChoice, texts: TranslationFunctions): SharedStatusRow {
    const menuTexts = texts.konclui.menu;
    const hint = statusHintOf(statusEffectsOf(statusOfChoice(choice)));
    return {
        label: STATUS_LABELS[choice](menuTexts),
        hint: hint === undefined ? undefined : STATUS_HINTS[hint](menuTexts),
    };
}

/** What the office menu says about the shared rows, for upstream's profile menu to read through its port. */
export const sharedMenu: SharedMenuExtension = {
    row: sharedRowOf,
    groupTitle: sharedGroupTitle,
    status(status: AvailabilityStatus, texts: TranslationFunctions): SharedStatusRow | undefined {
        const { choice } = statusStateOf(status);
        return choice === undefined ? undefined : statusRowOf(choice, texts);
    },
};
