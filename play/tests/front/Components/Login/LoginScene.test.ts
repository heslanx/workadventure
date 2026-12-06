// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, tick, unmount } from "svelte";
import LoginScene from "../../../../src/front/Components/Login/LoginScene.svelte";
import { NameNotValidError } from "../../../../src/front/Exception/NameError";
import type { Game } from "../../../../src/front/Phaser/Game/Game";

const MAX = 10;

vi.mock("../../../../src/front/Enum/EnvironmentVariable", () => ({ MAX_USERNAME_LENGTH: 10 }));

vi.mock("../../../../src/front/Phaser/Login/LoginScene", () => ({ LoginSceneName: "LoginScene" }));

vi.mock("../../../../src/front/Phaser/Game/GameManager", () => ({
    gameManager: {
        getPlayerName: () => "",
        currentStartedRoom: { legals: {} },
    },
}));

vi.mock("../../../../src/i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    return {
        locale: readable("en-US"),
        LL: readable({
            a11y: { compRoomLogo: () => "Room logo", compPoweredByWorkAdventure: () => "Powered by WorkAdventure" },
            login: {
                input: {
                    name: {
                        placeholder: () => "Enter your name",
                        empty: () => "The name is empty",
                        tooLongError: ({ max }: { max: number }) => `Shorten it to ${max} characters or fewer.`,
                        characterCount: ({ count, max }: { count: number; max: number }) =>
                            `${count}/${max} characters`,
                        notValidError: () => "Incorrect name format",
                    },
                },
                genericError: () => "Your name was not saved.",
                terms: () => "",
                termsOfUse: () => "",
                privacyPolicy: () => "",
                cookiePolicy: () => "",
                continue: () => "Enter the world",
            },
            messageScreen: { connecting: () => "Connecting..." },
        }),
    };
});

describe("LoginScene", () => {
    const target = document.createElement("div");
    const login = vi.fn<(name: string) => Promise<void>>();
    let component: ReturnType<typeof mount> | undefined;

    const game = { scene: { getScene: () => ({ login }) } } as unknown as Game;
    const input = () => target.querySelector<HTMLInputElement>("[data-testid='loginSceneNameInput']")!;
    const submitButton = () => target.querySelector<HTMLButtonElement>("button[type='submit']")!;
    const describedText = () =>
        (input().getAttribute("aria-describedby") ?? "")
            .split(" ")
            .map((id) => document.getElementById(id)?.textContent?.trim())
            .join(" | ");
    const type = (value: string) => {
        input().value = value;
        input().dispatchEvent(new Event("input", { bubbles: true }));
        flushSync();
    };

    beforeEach(() => {
        login.mockReset();
        document.body.appendChild(target);
        component = mount(LoginScene, { target, props: { game } });
        flushSync();
    });

    afterEach(async () => {
        const mountedComponent = component;
        component = undefined;
        if (mountedComponent) await unmount(mountedComponent);
        target.replaceChildren();
        target.remove();
    });

    it("labels the field and explains an empty submission on the focused, invalid input", () => {
        expect(input().labels?.[0]?.textContent?.trim()).toBe("Enter your name");

        submitButton().focus();
        submitButton().click();
        flushSync();

        expect(login).not.toHaveBeenCalled();
        expect(submitButton().disabled).toBe(false);
        expect(document.activeElement).toBe(input());
        expect(input().getAttribute("aria-invalid")).toBe("true");
        expect(describedText()).toBe(`0/${MAX} characters | The name is empty`);
    });

    it("keeps an overlong draft whole and blocks the login with an actionable message", () => {
        const longName = "Ana Beatriz da Silva Albuquerque Monteiro";
        expect(input().hasAttribute("maxlength")).toBe(false);

        type(longName);
        expect(input().value).toBe(longName);
        expect(describedText()).toBe(
            `${longName.length}/${MAX} characters | Shorten it to ${MAX} characters or fewer.`,
        );

        submitButton().click();
        flushSync();

        expect(login).not.toHaveBeenCalled();
        expect(input().value).toBe(longName);
        expect(document.activeElement).toBe(input());
    });

    it("keeps the draft after a refused login, clears the stale error on edit and submits the correction", async () => {
        login.mockRejectedValueOnce(new NameNotValidError()).mockResolvedValueOnce(undefined);

        type("  Ana  ");
        submitButton().click();
        await vi.waitFor(() =>
            expect(target.querySelector("[role='alert']")?.textContent?.trim()).toBe("Incorrect name format"),
        );
        expect(login).toHaveBeenLastCalledWith("Ana");
        expect(input().value).toBe("  Ana  ");
        expect(input().getAttribute("aria-invalid")).toBe("true");
        expect(input().className).toContain("border-danger-400");
        expect(describedText()).toBe(`3/${MAX} characters | Incorrect name format`);

        type("Ana B");
        expect(target.querySelector("[role='alert']")).toBeNull();
        expect(input().hasAttribute("aria-invalid")).toBe(false);

        submitButton().click();
        await tick();
        expect(login).toHaveBeenLastCalledWith("Ana B");
        expect(login).toHaveBeenCalledTimes(2);
    });

    it("retries the same draft after a generic failure without requiring an edit", async () => {
        const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
        login.mockRejectedValueOnce(new Error("network down")).mockResolvedValueOnce(undefined);

        type("Ana");
        submitButton().click();
        await vi.waitFor(() =>
            expect(target.querySelector("[role='alert']")?.textContent?.trim()).toBe("Your name was not saved."),
        );
        expect(input().value).toBe("Ana");
        expect(input().hasAttribute("aria-invalid")).toBe(false);
        expect(input().className).not.toContain("border-danger-400");
        expect(describedText()).toBe(`3/${MAX} characters | Your name was not saved.`);

        submitButton().click();
        flushSync();
        expect(target.querySelector("[role='alert']")).toBeNull();
        await vi.waitFor(() => expect(login).toHaveBeenCalledTimes(2));
        expect(login).toHaveBeenLastCalledWith("Ana");
        await vi.waitFor(() => expect(submitButton().getAttribute("aria-busy")).toBeNull());
        expect(target.querySelector("[role='alert']")).toBeNull();
        consoleError.mockRestore();
    });

    it("shows progress, locks the draft and ignores a second submit while the login is pending", async () => {
        let finish: (() => void) | undefined;
        login.mockReturnValueOnce(
            new Promise<void>((resolve) => {
                finish = resolve;
            }),
        );

        type("Ana");
        submitButton().click();
        flushSync();

        expect(submitButton().getAttribute("aria-busy")).toBe("true");
        expect(submitButton().textContent?.trim()).toBe("Connecting...");
        expect(target.querySelector("[data-testid='loginScenePending']")).not.toBeNull();
        expect(input().readOnly).toBe(true);
        expect(input().matches(":read-only")).toBe(true);

        submitButton().click();
        flushSync();
        expect(login).toHaveBeenCalledTimes(1);

        finish?.();
        await vi.waitFor(() => expect(submitButton().getAttribute("aria-busy")).toBeNull());
        expect(input().readOnly).toBe(false);
        expect(submitButton().textContent?.trim()).toBe("Enter the world");
        expect(target.querySelector("[data-testid='loginScenePending']")).toBeNull();
    });

    it("unlocks the draft after a refused login so it can be corrected", async () => {
        login.mockRejectedValueOnce(new NameNotValidError());

        type("Ana");
        submitButton().click();
        flushSync();
        expect(input().readOnly).toBe(true);

        await vi.waitFor(() => expect(input().readOnly).toBe(false));
        expect(submitButton().hasAttribute("aria-busy")).toBe(false);
        expect(document.activeElement).toBe(input());
    });
});
