// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";

vi.mock("../../Stores/GameStore", async () => {
    const { writable } = await import("svelte/store");
    return {
        requestVisitCardsStore: writable<string | null>("https://example.com/card"),
        selectedChatIDRemotePlayerStore: writable<string | undefined>("user-123"),
    };
});
vi.mock("../../Phaser/Game/GameManager", async () => {
    const { writable } = await import("svelte/store");
    return {
        gameManager: {
            chatConnectionStore: writable(undefined),
            getCurrentGameScene: () => ({
                CurrentPlayer: { emitAskPosition: vi.fn() },
            }),
        },
    };
});
vi.mock("../../Chat/Utils", () => ({
    openDirectChatRoom: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../../Stores/ToastStoreSingleton", () => ({
    toastStore: { addToast: vi.fn() },
}));

const { default: VisitCard } = await import("./VisitCard.svelte");

describe("VisitCard", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        document.body.append(target);
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        target.replaceChildren();
        vi.restoreAllMocks();
    });

    it("shows an error fallback instead of a blank iframe when loading fails and explains disabled send button", () => {
        component = mount(VisitCard, { target, props: { visitCardUrl: "https://example.com/card" } });
        flushSync();

        const iframe = target.querySelector("iframe");
        expect(iframe).not.toBeNull();
        iframe?.dispatchEvent(new Event("error"));
        flushSync();

        expect(target.querySelector('[data-testid="visit-card-error"]')).not.toBeNull();
        expect(target.querySelector('[data-testid="visit-card-retry"]')).not.toBeNull();

        const sendBtn = target.querySelector<HTMLButtonElement>('[data-testid="sendMessagefromVisitCardButton"]');
        expect(sendBtn?.getAttribute("aria-disabled")).toBe("true");
        expect(sendBtn?.getAttribute("aria-busy")).toBe("true");
        expect(
            target.querySelector('[data-testid="sendMessagefromVisitCardButton-disabled-reason"]')?.textContent?.trim(),
        ).toBe("Room creation in progress");
    });
});
