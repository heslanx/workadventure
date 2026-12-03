// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { get } from "svelte/store";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";
import { NameNotValidError } from "../../Exception/NameError";
import { loginSceneVisibleStore } from "../../Stores/LoginSceneStore";
import { endEntryFlow } from "../EntryFlow/entryFlowSession";
import LoginScene from "./LoginScene.svelte";

// The name screen: a real heading and label, a message that says what is wrong while the member types, and a button
// that stays focusable and says why it cannot continue (never a mute `disabled`).

const { session, goToNextScene } = vi.hoisted(() => ({
    session: { name: "", inRoom: false },
    goToNextScene: vi.fn(),
}));

vi.mock("../../Enum/EnvironmentVariable", () => ({ MAX_USERNAME_LENGTH: 25 }));
vi.mock("../../Phaser/Game/GameManager", () => {
    class GameSceneNotFoundError extends Error {}
    return {
        GameSceneNotFoundError,
        gameManager: {
            getPlayerName: () => session.name,
            getCharacterTextureIds: () => [],
            getCurrentGameScene: () => {
                if (!session.inRoom) throw new GameSceneNotFoundError("Not the Game Scene");
                return {};
            },
            goToNextScene,
            currentStartedRoom: {
                loginSceneLogo: undefined,
                legals: {},
                backgroundSceneImage: undefined,
                backgroundColor: undefined,
                showPoweredBy: true,
                skipCameraPage: false,
            },
        },
    };
});
vi.mock("../../Phaser/Login/LoginScene", () => ({ LoginSceneName: "LoginScene", LoginScene: class {} }));
vi.mock("../../Phaser/Login/SelectCharacterScene", () => ({
    SelectCharacterSceneName: "SelectCharacterScene",
    SelectCharacterScene: class {},
}));
vi.mock("../../Phaser/Login/SelectCompanionScene", () => ({
    SelectCompanionSceneName: "SelectCompanionScene",
    SelectCompanionScene: class {},
}));
vi.mock("../../Phaser/Login/EnableCameraScene", () => ({
    EnableCameraSceneName: "EnableCameraScene",
    EnableCameraScene: class {},
}));
vi.mock("../../Stores/MediaStore", async () => {
    const { writable } = await import("svelte/store");
    const visible = writable(true);
    return {
        enableCameraSceneVisibilityStore: {
            subscribe: visible.subscribe,
            hideEnableCameraScene: () => visible.set(false),
        },
    };
});

describe("LoginScene", () => {
    const target = document.createElement("div");
    const login = vi.fn();
    const stop = vi.fn();
    const remove = vi.fn();
    let component: ReturnType<typeof mount> | undefined;

    const game = {
        scene: { getScene: () => ({ login, scene: { stop, remove } }) },
    };
    const input = () => target.querySelector<HTMLInputElement>("input[data-testid=loginSceneNameInput]");
    const button = () => target.querySelector<HTMLButtonElement>("button.loginSceneFormSubmit");
    const reason = () => target.querySelector("[data-testid=login-name-reason]");
    const type = (value: string) => {
        const field = input();
        if (field === null) throw new Error("no field");
        field.value = value;
        field.dispatchEvent(new Event("input", { bubbles: true }));
        flushSync();
    };
    const open = () => {
        component = mount(LoginScene, { target, props: { game: game as never } });
        flushSync();
    };

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        endEntryFlow();
        session.name = "";
        session.inRoom = false;
        login.mockReset();
        stop.mockReset();
        remove.mockReset();
        goToNextScene.mockReset();
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted !== undefined) await unmount(mounted);
        target.remove();
        target.replaceChildren();
        endEntryFlow();
    });

    it("has one heading that asks, and a visible label tied to the field, with no placeholder repeating either", () => {
        open();
        expect(target.querySelector("h1")?.textContent?.trim()).toBe("What should we call you?");
        const label = target.querySelector<HTMLLabelElement>("label[for=login-name]");
        expect(label?.textContent?.trim()).toBe("Your name");
        expect(input()?.id).toBe("login-name");
        expect(input()?.getAttribute("placeholder")).toBeNull();
        expect(input()?.getAttribute("aria-label")).toBeNull();
    });

    it("speaks the owner's words in pt-BR", () => {
        loadLocale("pt-BR");
        setLocale("pt-BR");
        open();
        expect(target.querySelector("h1")?.textContent?.trim()).toBe("Como devemos chamar você?");
        expect(button()?.textContent?.trim()).toBe("Continuar");
        expect(reason()?.textContent?.trim()).toBe("Escreva seu nome para continuar.");
    });

    it("keeps the button focusable and says why it cannot continue, instead of a mute `disabled`", () => {
        open();
        const submit = button();
        expect(submit?.disabled).toBe(false);
        expect(submit?.getAttribute("aria-disabled")).toBe("true");
        expect(reason()?.textContent?.trim()).toBe("Write your name to continue.");
        const describedBy = submit?.getAttribute("aria-describedby");
        expect(describedBy).toBe("login-name-reason");
        expect(target.querySelector(`#${describedBy}`)).toBe(reason());
    });

    it("sends the member back to the field and announces the reason when the blocked button is pressed", () => {
        open();
        button()?.click();
        flushSync();
        expect(login).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(input());
        expect(target.querySelector("[role=alert]")?.textContent?.trim()).toBe("Write your name to continue.");
    });

    it("says what is wrong while the member types: too long, with the limit and the count", () => {
        open();
        type("a".repeat(30));
        expect(reason()?.textContent?.trim()).toBe("Use 25 characters or fewer. Now it is 30.");
        expect(input()?.getAttribute("aria-invalid")).toBe("true");
        expect(button()?.getAttribute("aria-disabled")).toBe("true");
        // The field no longer cuts the text off silently: the member sees the message and fixes it.
        expect(input()?.getAttribute("maxlength")).toBeNull();
    });

    it("does not scold an empty field the member has not touched, and does once they cleared what they typed", () => {
        open();
        expect(input()?.getAttribute("aria-invalid")).toBe("false");
        type("Ana");
        expect(reason()?.textContent?.trim()).toBe("");
        type("");
        expect(input()?.getAttribute("aria-invalid")).toBe("true");
        expect(reason()?.textContent?.trim()).toBe("Write your name to continue.");
    });

    it("continues with the trimmed name on Enter or on the button, once the name is usable", () => {
        open();
        type("  Ana  ");
        expect(button()?.getAttribute("aria-disabled")).toBeNull();
        expect(button()?.type).toBe("submit");
        target.querySelector("form")?.requestSubmit();
        expect(login).toHaveBeenCalledWith("Ana");
    });

    it("shows what the server said, in words, and lets the member try again", async () => {
        login.mockRejectedValueOnce(new NameNotValidError());
        open();
        type("Ana");
        target.querySelector("form")?.requestSubmit();
        await vi.waitFor(() => {
            expect(reason()?.textContent?.trim()).toBe("That name is not accepted. Try another one.");
        });
        expect(button()?.getAttribute("aria-disabled")).toBeNull();
    });

    it("has no way back to the office on the way in, and one when opened from the office", async () => {
        open();
        expect(target.querySelector("[data-testid=login-back-to-office]")).toBeNull();
        const mounted = component!;
        component = undefined;
        await unmount(mounted);
        target.replaceChildren();

        session.inRoom = true;
        open();
        const back = target.querySelector<HTMLButtonElement>("[data-testid=login-back-to-office]");
        expect(back?.textContent?.trim()).toBe("Back to the office");
        loginSceneVisibleStore.set(true);
        back?.click();
        expect(stop).toHaveBeenCalledWith("LoginScene");
        expect(goToNextScene).toHaveBeenCalledWith("LoginScene");
        expect(remove).toHaveBeenCalledWith("LoginScene");
        expect(get(loginSceneVisibleStore)).toBe(false);
    });

    it("shows the step count of a session that goes on to the avatar and the camera", () => {
        open();
        expect(target.querySelector("[data-testid=entry-stepper-position]")?.textContent?.trim()).toBe("Step 1 of 3");
    });
});
