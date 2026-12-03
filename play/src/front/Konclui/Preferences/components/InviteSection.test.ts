// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";

const mocks = vi.hoisted(() => ({
    reportLinkCopied: vi.fn(),
    setInviteChoosesEntry: vi.fn(),
    setInviteEntry: vi.fn(),
    setInviteWalksToMe: vi.fn(),
    startPositionNames: vi.fn(() => [] as string[]),
    playerPosition: vi.fn(() => undefined),
}));

vi.mock("../../../../i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    const path = (keys: string[]): unknown =>
        new Proxy((values?: unknown) => keys.join(".") + (values === undefined ? "" : JSON.stringify(values)), {
            get: (_target, key) => (typeof key === "string" ? path([...keys, key]) : undefined),
        });
    return { LL: readable(path([])), default: readable(path([])), locale: readable("en-US") };
});
vi.mock("../../../Stores/InvitePreferencesStore", async () => {
    const { writable } = await import("svelte/store");
    return {
        invitePreferencesStore: writable({
            entryPoint: "",
            walkAutomatically: false,
            showZoneSelect: false,
        }),
    };
});
vi.mock("../stores/generalSettings", () => ({
    reportLinkCopied: mocks.reportLinkCopied,
    setInviteChoosesEntry: mocks.setInviteChoosesEntry,
    setInviteEntry: mocks.setInviteEntry,
    setInviteWalksToMe: mocks.setInviteWalksToMe,
}));
vi.mock("../stores/gameCommands", () => ({
    startPositionNames: mocks.startPositionNames,
    playerPosition: mocks.playerPosition,
}));

import InviteSection from "./InviteSection.svelte";

describe("InviteSection", () => {
    const target = document.createElement("div");
    let mounted: ReturnType<typeof mount> | undefined;
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");

    beforeEach(() => {
        vi.clearAllMocks();
        document.body.append(target);
    });

    afterEach(async () => {
        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        target.remove();
        if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
        else Reflect.deleteProperty(navigator, "clipboard");
        vi.restoreAllMocks();
    });

    it("copies the office link via CopyButton and records the copy", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
        mounted = mount(InviteSection, { target });
        flushSync();

        const button = target.querySelector<HTMLButtonElement>('[data-testid="invite-copy-button"]');
        expect(button).not.toBeNull();
        button?.click();

        await vi.waitFor(() => {
            expect(writeText).toHaveBeenCalledOnce();
            expect(mocks.reportLinkCopied).toHaveBeenCalledOnce();
        });
        expect(target.querySelector(".k-pref-field")).toBeNull();
    });

    it("reveals and selects the readonly link field when clipboard write fails", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const writeText = vi.fn().mockRejectedValue(new Error("denied"));
        Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
        mounted = mount(InviteSection, { target });
        flushSync();

        target.querySelector<HTMLButtonElement>('[data-testid="invite-copy-button"]')?.click();

        await vi.waitFor(() => {
            flushSync();
            const field = target.querySelector<HTMLInputElement>(".k-pref-field");
            expect(field).not.toBeNull();
            expect(document.activeElement).toBe(field);
        });
        expect(mocks.reportLinkCopied).not.toHaveBeenCalled();
    });
});
