// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, tick, unmount } from "svelte";
import type { writable } from "svelte/store";
import { loadLocale } from "../../../../src/i18n/i18n-util.sync";
import { setLocale } from "../../../../src/i18n/i18n-svelte";

const trackAdminEvent = vi.hoisted(() => vi.fn());
const inviteActivated = vi.hoisted(() => ({ store: undefined as ReturnType<typeof writable<boolean>> | undefined }));

vi.mock("../../../../src/front/Administration/AnalyticsClient", () => ({
    analyticsClient: { trackAdminEvent },
}));
vi.mock("../../../../src/front/Phaser/Game/GameManager", () => ({
    gameManager: {
        getCurrentGameScene: () => ({
            room: { roomName: "Test HQ" },
            CurrentPlayer: { x: 128.7, y: 256.2 },
        }),
    },
}));
vi.mock("../../../../src/front/Stores/MenuStore", async () => {
    const { writable: mkWritable } = await import("svelte/store");
    const store = mkWritable(true);
    inviteActivated.store = store;
    return { inviteUserActivated: store };
});
vi.mock("../../../../src/front/Stores/OnboardingStore", async () => {
    const { writable: mkWritable } = await import("svelte/store");
    return {
        isMobileOnboarding: mkWritable(false),
        onboardingProgressStore: mkWritable({ current: 7, total: 7 }),
    };
});
vi.mock("../../../../src/front/Utils/reducedMotion", () => ({
    fly: () => ({ duration: 0 }),
}));

import CompleteStep from "../../../../src/front/Components/Onboarding/Steps/CompleteStep.svelte";

describe("CompleteStep post-onboarding invite action", () => {
    let component: ReturnType<typeof mount> | undefined;
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    const originalShare = Object.getOwnPropertyDescriptor(navigator, "share");

    beforeEach(() => {
        vi.clearAllMocks();
        loadLocale("en-US");
        setLocale("en-US");
        inviteActivated.store?.set(true);
        Reflect.deleteProperty(navigator, "share");
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        document.body.replaceChildren();
        if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
        else Reflect.deleteProperty(navigator, "clipboard");
        if (originalShare) Object.defineProperty(navigator, "share", originalShare);
        else Reflect.deleteProperty(navigator, "share");
    });

    it("copies a moveTo invite link on click and shows copied feedback", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });

        component = mount(CompleteStep, { target: document.body, props: {} });
        await tick();

        const inviteBtn = document.querySelector<HTMLButtonElement>('[data-testid="onboarding-invite-button"]');
        expect(inviteBtn).not.toBeNull();
        expect(inviteBtn?.textContent?.trim()).toBe("Share");

        inviteBtn?.click();
        await vi.waitFor(() => expect(inviteBtn?.textContent?.trim()).toBe("Copied"));
        expect(writeText).toHaveBeenCalledOnce();
        expect(writeText.mock.calls[0][0]).toContain("#moveTo=128,256");
        expect(trackAdminEvent).toHaveBeenCalledWith("invite.sent", { inviteType: "copy_link" });
    });
});
