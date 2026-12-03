import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { get } from "svelte/store";
import { tourSteps } from "../Components/Onboarding/tourSteps";
import { isMobileOnboarding, onboardingStore } from "./OnboardingStore";

// The tour walks the steps of tourSteps.ts in order, in its desktop and phone runs, and a skip is remembered.

const { scene, touch } = vi.hoisted(() => ({
    scene: {
        setVariableFromApp: vi.fn(),
        variables: new Map<string, unknown>(),
    },
    touch: { primaryTouchDevice: false },
}));

vi.mock("../Phaser/Game/GameManager", () => ({
    gameManager: {
        getCurrentGameScene: () => ({
            room: { metadata: { enableTutorial: true } },
            getPlayerVariablesManager: () => ({
                variables: scene.variables,
                setVariableFromApp: scene.setVariableFromApp,
            }),
            getCameraManager: () => ({ stopFollowRemotePlayer: vi.fn() }),
        }),
    },
}));
vi.mock("../Enum/EnvironmentVariable", () => ({ ENABLE_TUTORIAL: true }));
vi.mock("../Touch/TouchScreenManager", () => ({ touchScreenManager: touch }));
vi.mock("./MediaStore", async () => {
    const { writable } = await import("svelte/store");
    return { inBbbStore: writable(false), inJitsiStore: writable(false), inLivekitStore: writable(false) };
});

function walk(): (string | null)[] {
    const seen: (string | null)[] = [get(onboardingStore)];
    for (let guard = 0; guard < 20 && get(onboardingStore) !== null; guard++) {
        onboardingStore.next();
        seen.push(get(onboardingStore));
    }
    return seen;
}

describe("onboardingStore", () => {
    beforeEach(() => {
        scene.variables.clear();
        scene.setVariableFromApp.mockReset();
        touch.primaryTouchDevice = false;
    });

    afterEach(() => {
        onboardingStore.skip();
        vi.useRealTimers();
    });

    it("walks the office tour on a desktop, then ends", () => {
        onboardingStore.start();
        expect(walk()).toEqual([...tourSteps(false), null]);
    });

    it("walks the shorter run on a phone", () => {
        touch.primaryTouchDevice = true;
        onboardingStore.start();
        expect(get(isMobileOnboarding)).toBe(true);
        expect(walk()).toEqual([...tourSteps(true), null]);
    });

    it("remembers a skip, so the tour does not come back on its own", () => {
        onboardingStore.start();
        onboardingStore.next();
        onboardingStore.skip();
        expect(get(onboardingStore)).toBeNull();
        expect(scene.setVariableFromApp).toHaveBeenCalledWith("tutorialDone", true, {
            persist: true,
            scope: "world",
        });
    });

    it("can be replayed from the preferences: restart clears the memory and opens the first card", () => {
        vi.useFakeTimers();
        onboardingStore.restart();
        expect(scene.setVariableFromApp).toHaveBeenCalledWith("tutorialDone", false, {
            persist: true,
            scope: "world",
        });
        vi.advanceTimersByTime(100);
        expect(get(onboardingStore)).toBe("welcome");
    });
});
