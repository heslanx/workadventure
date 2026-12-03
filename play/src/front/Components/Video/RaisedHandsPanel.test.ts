// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, tick, unmount } from "svelte";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";
import RaisedHandsPanel from "./RaisedHandsPanel.svelte";

const { sectionsStore, stateMock } = vi.hoisted(() => ({
    sectionsStore: { set: undefined as unknown as (v: unknown[]) => void },
    stateMock: {
        giveFloor: vi.fn(),
        revokeFloor: vi.fn(),
        lowerHand: vi.fn(),
    },
}));

vi.mock("../../Stores/RaisedHandsAdminVisibleStore", async () => {
    const { writable } = await import("svelte/store");
    const store = writable<unknown[]>([]);
    sectionsStore.set = store.set;
    return { visibleRaisedHandSectionsStore: store };
});
vi.mock("../../Administration/AnalyticsClient", () => ({
    analyticsClient: { trackAdminEvent: vi.fn() },
}));
vi.mock("../../Phaser/Game/GameManager", () => ({
    gameManager: {
        getCurrentGameScene: () => ({
            spaceRegistry: { getAll: () => [] },
        }),
    },
}));

describe("RaisedHandsPanel", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        vi.spyOn(console, "error").mockImplementation(() => {});
        sectionsStore.set([
            {
                space: {
                    getName: () => "main-space",
                    kind: "megaphone",
                    getSpaceUserBySpaceUserId: () => undefined,
                    state: stateMock,
                },
                hands: [{ spaceUserId: "u1", name: "Alice" }],
                speakers: [{ spaceUserId: "u2", name: "Bob" }],
                canModerate: true,
                floorControls: true,
            },
        ]);
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        target.remove();
        target.innerHTML = "";
        vi.restoreAllMocks();
        vi.clearAllMocks();
    });

    it("surfaces an alert when a moderation action fails instead of failing only in console", async () => {
        stateMock.giveFloor.mockRejectedValueOnce(new Error("network error"));

        component = mount(RaisedHandsPanel, { target });
        flushSync();

        target.querySelector<HTMLButtonElement>('[data-testid="panel-give-floor"]')?.click();
        await Promise.resolve();
        await Promise.resolve();
        await tick();
        flushSync();

        const alert = target.querySelector('[data-testid="raised-hands-error"]');
        expect(alert?.getAttribute("role")).toBe("alert");
        expect(alert?.textContent).toContain("Could not update the raised hand or speaker state. Try again.");

        alert?.querySelector("button")?.click();
        flushSync();
        expect(target.querySelector('[data-testid="raised-hands-error"]')).toBeNull();
    });
});
