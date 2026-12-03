// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { loadLocale } from "../../../../i18n/i18n-util.sync";
import { setLocale } from "../../../../i18n/i18n-svelte";
import { isMobileOnboarding } from "../../../Stores/OnboardingStore";
import { tourSteps, type TourStep as TourStepName } from "../tourSteps";
import TourStep from "./TourStep.svelte";

// The one card of the tour: every step can be skipped, says where it stands, and teaches the office in its words.

vi.mock("../../../Phaser/Game/GameManager", () => ({
    gameManager: { getCurrentGameScene: () => ({ room: { roomName: undefined } }) },
}));
// jsdom has no Web Animations: the card's entrance has no length here.
vi.mock("../../../Utils/reducedMotion", () => ({ fly: () => ({ delay: 0, duration: 0 }) }));
vi.mock("../../../Stores/OnboardingStore", async () => {
    const { writable } = await import("svelte/store");
    return { isMobileOnboarding: writable(false) };
});

describe("TourStep", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;
    const onnext = vi.fn();
    const onskip = vi.fn();

    const open = (step: Exclude<TourStepName, "movement">) => {
        component = mount(TourStep, { target, props: { step, onnext, onskip } });
        flushSync();
    };
    const text = (testId: string) => target.querySelector(`[data-testid=${testId}]`)?.textContent?.trim();

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        isMobileOnboarding.set(false);
        onnext.mockReset();
        onskip.mockReset();
        document.body.appendChild(target);
    });

    const close = async () => {
        const mounted = component;
        component = undefined;
        target.innerHTML = "";
        if (mounted !== undefined) await unmount(mounted);
    };

    afterEach(async () => {
        await close();
        target.remove();
    });

    it("can be skipped at every step but the last, which closes the tour", async () => {
        for (const step of tourSteps(false)) {
            if (step === "movement") continue;
            open(step);
            if (step === "complete") {
                expect(target.querySelector("[data-testid=tour-skip]")).toBeNull();
            } else {
                expect(target.querySelector("[data-testid=tour-skip]"), step).not.toBeNull();
            }
            // eslint-disable-next-line no-await-in-loop -- sequential DOM mount/unmount per step
            await close();
        }
    });

    it("says where it stands in a run, and runs through next and skip", () => {
        open("status");
        expect(text("tour-position")).toBe("Tip 5 of 8");
        target.querySelector<HTMLButtonElement>("[data-testid=tour-next]")?.click();
        target.querySelector<HTMLButtonElement>("[data-testid=tour-skip]")?.click();
        expect(onnext).toHaveBeenCalledOnce();
        expect(onskip).toHaveBeenCalledOnce();
    });

    it("counts a shorter run on a phone", () => {
        isMobileOnboarding.set(true);
        open("status");
        expect(text("tour-position")).toBe("Tip 5 of 6");
    });

    it("teaches people, talking, status, the desk and notifications, in the words of the shell", async () => {
        const words: Record<string, string[]> = {
            people: ["People"],
            talk: ["People", "Go to"],
            status: ["office menu", "Available", "Busy", "Away", "Do not disturb"],
            desk: ["desk"],
            notifications: ["Settings", "Notifications"],
        };
        for (const [step, expected] of Object.entries(words)) {
            open(step as "people");
            const card = target.querySelector("section")?.textContent ?? "";
            for (const word of expected) expect(card, `${step}: ${word}`).toContain(word);
            // eslint-disable-next-line no-await-in-loop -- sequential DOM mount/unmount per step
            await close();
        }
    });

    it('has no call tool, no "virtual world" and no dash in its copy, in either language', async () => {
        for (const locale of ["en-US", "pt-BR"] as const) {
            loadLocale(locale);
            setLocale(locale);
            for (const step of tourSteps(false)) {
                if (step === "movement") continue;
                open(step);
                const card = target.querySelector("section")?.textContent ?? "";
                expect(card, `${locale} ${step}`).not.toMatch(/virtual|mundo|bolha|bubble|players|jogadores|[—–]/i);
                // eslint-disable-next-line no-await-in-loop -- sequential DOM mount/unmount per step
                await close();
            }
        }
    });

    it("greets with the name of the office in pt-BR and offers Not now", () => {
        loadLocale("pt-BR");
        setLocale("pt-BR");
        open("welcome");
        expect(target.querySelector("h2")?.textContent?.trim()).toBe("Bem-vindo ao escritório");
        expect(text("tour-skip")).toBe("Agora não");
    });
});
