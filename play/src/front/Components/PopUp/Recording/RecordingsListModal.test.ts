// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, tick, unmount } from "svelte";
import { loadLocale } from "../../../../i18n/i18n-util.sync";
import { setLocale } from "../../../../i18n/i18n-svelte";
import RecordingsListModal from "./RecordingsListModal.svelte";

const { connectionMock, notificationMock } = vi.hoisted(() => ({
    connectionMock: {
        queryRecordings: vi.fn(),
        deleteRecording: vi.fn(),
        getSignedUrl: vi.fn(),
        queryRecordingThumbnails: vi.fn(() => Promise.resolve([])),
    },
    notificationMock: {
        playNotification: vi.fn(),
    },
}));

vi.mock("../../../Phaser/Game/GameManager", () => ({
    gameManager: {
        getCurrentGameScene: () => ({
            connection: connectionMock,
        }),
    },
}));
vi.mock("../../../Stores/RecordingStore", async () => {
    const { writable } = await import("svelte/store");
    return { showRecordingList: writable(true) };
});
vi.mock("../../../Stores/NotificationStore", () => ({
    notificationPlayingStore: notificationMock,
}));
vi.mock("../../../Stores/CoWebsiteStore", () => ({
    coWebsites: { add: vi.fn() },
}));
vi.mock("../../../Connection/LocalUserStore", () => ({
    localUserStore: {
        getRecordingsViewMode: () => "list",
        setRecordingsViewMode: vi.fn(),
    },
}));

function timestamp(daysAgo: number): string {
    const date = new Date(Date.now() - daysAgo * 86_400_000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:00`;
}

function makeRecording(daysAgo: number, size = 312_000_000) {
    const ts = timestamp(daysAgo);
    return {
        timestamp: ts,
        baseFilename: `recording-${ts}`,
        posterUrl: "",
        videoFile: {
            filename: `recording-${ts}.mp4`,
            key: `recordings/recording-${ts}.mp4`,
            size,
        },
    };
}

describe("RecordingsListModal", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        connectionMock.queryRecordings.mockResolvedValue([makeRecording(1), makeRecording(85, 1_200_000_000)]);
        connectionMock.deleteRecording.mockResolvedValue({ success: true });
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        target.remove();
        target.innerHTML = "";
        vi.clearAllMocks();
    });

    it("only flags the recording that is about to expire", async () => {
        component = mount(RecordingsListModal, { target });
        await Promise.resolve();
        await Promise.resolve();
        await tick();
        flushSync();

        const items = target.querySelectorAll("li");
        expect(items).toHaveLength(2);
        expect(items[0].textContent).not.toContain("Expires in");
        expect(items[1].textContent).toContain("Expires in");
    });

    it("requires explicit confirmation with Cancel default-focused before deleting a recording", async () => {
        const first = makeRecording(1);
        connectionMock.queryRecordings.mockResolvedValue([first]);

        component = mount(RecordingsListModal, { target });
        await Promise.resolve();
        await Promise.resolve();
        await tick();
        flushSync();

        const deleteBtn = target.querySelector<HTMLButtonElement>('[data-testid="recording-delete-0"]');
        expect(deleteBtn).not.toBeNull();
        deleteBtn?.click();
        await tick();
        flushSync();

        // Single click opens confirmation and does NOT delete immediately.
        expect(connectionMock.deleteRecording).not.toHaveBeenCalled();
        const confirmDialog = target.querySelector('[data-testid="recording-delete-dialog"]');
        expect(confirmDialog?.getAttribute("role")).toBe("alertdialog");
        const cancelBtn = target.querySelector<HTMLButtonElement>('[data-testid="recording-delete-cancel"]');
        const confirmBtn = target.querySelector<HTMLButtonElement>('[data-testid="recording-delete-confirm"]');
        expect(document.activeElement).toBe(cancelBtn);
        expect(confirmBtn?.textContent).toContain("Delete recording");

        // Cancelling returns without deleting.
        cancelBtn?.click();
        await tick();
        flushSync();
        expect(connectionMock.deleteRecording).not.toHaveBeenCalled();
        expect(target.querySelector('[data-testid="recording-delete-dialog"]')).toBeNull();

        // Re-opening and confirming actually deletes the recording.
        target.querySelector<HTMLButtonElement>('[data-testid="recording-delete-0"]')?.click();
        await tick();
        flushSync();
        target.querySelector<HTMLButtonElement>('[data-testid="recording-delete-confirm"]')?.click();
        await Promise.resolve();
        await Promise.resolve();
        await tick();
        flushSync();

        expect(connectionMock.deleteRecording).toHaveBeenCalledWith(first.videoFile.filename);
    });
});
