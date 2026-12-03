import { describe, expect, it, vi } from "vitest";
import type { Page } from "@playwright/test";
import { ENTER_OFFICE, NAME_INPUT_SELECTOR, SKIP_MEDIA, USE_CHARACTER, enterRoomAsGuest } from "../frame-probe/entry";

describe("frame-probe guest entry", () => {
    it("accepts Wave 1 LoginScene attributes and fallback placeholder", () => {
        expect(NAME_INPUT_SELECTOR).toContain('data-testid="loginSceneNameInput"');
        expect(NAME_INPUT_SELECTOR).toContain('name="fname"');
        expect(NAME_INPUT_SELECTOR).toContain('placeholder="Digite seu nome"');
    });

    it("enters via NAME_INPUT_SELECTOR, walks through woka/camera, and dismisses media prompt", async () => {
        const steps: string[] = [];
        const nameFirst = {
            waitFor: vi.fn().mockResolvedValue(undefined),
            fill: vi.fn().mockResolvedValue(undefined),
        };
        const useCharFirst = {
            waitFor: vi.fn().mockResolvedValue(undefined),
            click: vi.fn().mockResolvedValue(undefined),
        };
        const enterFirst = {
            waitFor: vi.fn().mockResolvedValue(undefined),
            click: vi.fn().mockResolvedValue(undefined),
        };
        const skipFirst = {
            click: vi.fn().mockResolvedValue(undefined),
        };
        const skipLocator = {
            count: vi.fn().mockResolvedValue(1),
            first: () => skipFirst,
        };

        const page = {
            goto: vi.fn().mockResolvedValue(undefined),
            locator: vi.fn().mockReturnValue({ first: () => nameFirst }),
            keyboard: { press: vi.fn().mockResolvedValue(undefined) },
            getByRole: vi.fn((_role: string, opts?: { name?: RegExp }) => {
                if (opts?.name === USE_CHARACTER) return { first: () => useCharFirst };
                if (opts?.name === ENTER_OFFICE) return { first: () => enterFirst };
                if (opts?.name === SKIP_MEDIA) return skipLocator;
                throw new Error(`Unexpected role query: ${String(opts?.name)}`);
            }),
            waitForFunction: vi.fn().mockResolvedValue(undefined),
            waitForTimeout: vi.fn().mockResolvedValue(undefined),
        } as unknown as Page;

        await enterRoomAsGuest(page, "http://example.test/room", {
            name: "ProbeUser",
            onStep: async (step) => {
                steps.push(step);
            },
        });

        expect(page.goto).toHaveBeenCalledWith("http://example.test/room");
        expect(page.locator).toHaveBeenCalledWith(NAME_INPUT_SELECTOR);
        expect(nameFirst.fill).toHaveBeenCalledWith("ProbeUser");
        expect(page.keyboard.press).toHaveBeenCalledWith("Enter");
        expect(useCharFirst.click).toHaveBeenCalledOnce();
        expect(enterFirst.click).toHaveBeenCalledOnce();
        expect(page.waitForFunction).toHaveBeenCalledOnce();
        expect(skipFirst.click).toHaveBeenCalledOnce();
        expect(steps).toEqual(["login", "woka", "camera"]);
    });
});
