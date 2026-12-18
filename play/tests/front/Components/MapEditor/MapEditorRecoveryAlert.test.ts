// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import MapEditorRecoveryAlert from "../../../../src/front/Components/MapEditor/MapEditorRecoveryAlert.svelte";
import type { RecoveryAlert as RecoveryAlertState } from "../../../../src/front/Phaser/Game/MapEditor/MapEditorRecovery";

vi.mock("../../../../src/front/Phaser/Game/MapEditor/MapEditorRecovery", async () => {
    const { writable: createWritable } = await import("svelte/store");
    return {
        recoveryAlert: createWritable<RecoveryAlertState | undefined>(undefined),
    };
});

vi.mock("../../../../src/i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    return {
        default: readable({
            mapEditor: {
                map: {
                    draftStorageError: () => "Storage failed:",
                    draftPermission: () => "Permission denied",
                    draftTransient: () => "Retrying automatically",
                    draftSaved: () => "Draft saved locally",
                    draftExport: () => "Export draft",
                    draftRetry: () => "Retry",
                    draftDismiss: () => "Dismiss",
                    draftDiscard: () => "Discard",
                },
            },
        }),
    };
});

import { recoveryAlert } from "../../../../src/front/Phaser/Game/MapEditor/MapEditorRecovery";

describe("MapEditorRecoveryAlert", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;

    afterEach(async () => {
        const mountedComponent = component;
        component = undefined;
        if (mountedComponent) await unmount(mountedComponent, { outro: false });
        target.replaceChildren();
        recoveryAlert.set(undefined);
        vi.restoreAllMocks();
    });

    it("renders nothing when recoveryAlert is null", () => {
        component = mount(MapEditorRecoveryAlert, { target, intro: false });
        expect(target.querySelector("[role='alert']")).toBeNull();
    });

    it("renders exact reason and triggers retry and discard for recoverable errors", () => {
        const retry = vi.fn();
        const discard = vi.fn();
        recoveryAlert.set({
            reason: "Server refused edit: invalid area",
            category: "unknown",
            autoRetry: false,
            retrying: false,
            retry,
            discard,
            dismiss: vi.fn(),
            exportDraft: () => new Blob(["{}"], { type: "application/json" }),
        });

        component = mount(MapEditorRecoveryAlert, { target, intro: false });
        flushSync();

        const alert = target.querySelector("[role='alert']");
        expect(alert?.textContent).toContain("Server refused edit: invalid area");
        expect(alert?.textContent).toContain("Draft saved locally");

        const retryBtn = target.querySelector<HTMLButtonElement>("[data-testid='mapEditorRecoveryRetry']");
        const discardBtn = target.querySelector<HTMLButtonElement>("[data-testid='mapEditorRecoveryDiscard']");
        expect(retryBtn).not.toBeNull();
        expect(discardBtn).not.toBeNull();

        retryBtn?.click();
        discardBtn?.click();
        expect(retry).toHaveBeenCalledTimes(1);
        expect(discard).toHaveBeenCalledTimes(1);
    });

    it("renders export and dismiss for permission refusals", () => {
        const dismiss = vi.fn();
        const exportDraft = vi.fn(() => new Blob(["{\"draft\":true}"], { type: "application/json" }));
        const createObjectURL = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-url");
        const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

        recoveryAlert.set({
            reason: "Missing editor role",
            category: "permission",
            autoRetry: false,
            retrying: false,
            retry: vi.fn(),
            discard: vi.fn(),
            dismiss,
            exportDraft,
        });

        component = mount(MapEditorRecoveryAlert, { target, intro: false });
        flushSync();

        const alert = target.querySelector("[role='alert']");
        expect(alert?.textContent).toContain("Missing editor role");
        expect(alert?.textContent).toContain("Permission denied");

        const downloadBtn = target.querySelector<HTMLButtonElement>("[data-testid='mapEditorRecoveryDownload']");
        const dismissBtn = target.querySelector<HTMLButtonElement>("[data-testid='mapEditorRecoveryDismiss']");
        expect(downloadBtn).not.toBeNull();
        expect(dismissBtn).not.toBeNull();

        downloadBtn?.click();
        expect(exportDraft).toHaveBeenCalledTimes(1);
        expect(createObjectURL).toHaveBeenCalledTimes(1);
        expect(clickSpy).toHaveBeenCalledTimes(1);

        dismissBtn?.click();
        expect(dismiss).toHaveBeenCalledTimes(1);
    });

    it("renders storageError with export and discard", () => {
        recoveryAlert.set({
            reason: "Connection lost",
            category: "transient",
            autoRetry: true,
            retrying: false,
            storageError: "QuotaExceededError",
            retry: vi.fn(),
            discard: vi.fn(),
            dismiss: vi.fn(),
            exportDraft: () => new Blob(["{}"], { type: "application/json" }),
        });

        component = mount(MapEditorRecoveryAlert, { target, intro: false });
        flushSync();

        const alert = target.querySelector("[role='alert']");
        expect(alert?.textContent).toContain("Connection lost");
        expect(alert?.textContent).toContain("Storage failed: QuotaExceededError");
        expect(target.querySelector("[data-testid='mapEditorRecoveryDownload']")).not.toBeNull();
        expect(target.querySelector("[data-testid='mapEditorRecoveryDiscard']")).not.toBeNull();
    });
});
