// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, tick, unmount } from "svelte";
import { readable } from "svelte/store";
import type { ChatConversation } from "../../Connection/ChatConnection";
import { loadLocale } from "../../../../i18n/i18n-util.sync";
import { setLocale } from "../../../../i18n/i18n-svelte";
import MessageInputBar from "./MessageInputBar.svelte";

const draft = vi.hoisted(() => ({ message: undefined as string | undefined }));
const available = vi.hoisted(() => ({ youtube: true, upload: false }));
const mountedForm = vi.hoisted(() => vi.fn());
const mountedFileInput = vi.hoisted(() => vi.fn());

vi.mock("../../../Phaser/Game/GameManager", () => ({
    gameManager: {
        getCurrentGameScene: () => ({
            applicationManager: { applications: [], youtubeToolActivated: available.youtube },
            room: { isChatUploadEnabled: available.upload },
        }),
    },
}));
vi.mock(
    "../../../Enum/EnvironmentVariable",
    () => import("../../../../../tests/front/mocks/frontEnvironmentVariableMock"),
);
vi.mock("../../Connection/Proximity/ProximityChatRoom", () => ({ ProximityChatRoom: class {} }));
vi.mock("../../Connection/Proximity/ProximityFileTransferService", () => ({
    PROXIMITY_FILE_TRANSFER_MAX_FILE_SIZE: 1,
    PROXIMITY_FILE_TRANSFER_MAX_FILES: 1,
    validateProximityFiles: () => ({ tooManyFiles: false, tooLargeFiles: [] }),
}));
vi.mock("../../Services/DraftMessageService", () => ({
    draftMessageService: {
        loadDraft: () => Promise.resolve(draft.message === undefined ? null : { message: draft.message }),
        saveDraft: vi.fn(),
    },
}));
vi.mock("../../../Administration/AnalyticsClient", () => ({ analyticsClient: { trackAdminEvent: vi.fn() } }));
vi.mock("../PollCreateDialog.svelte", () => ({ default: () => ({}) }));
vi.mock("../../../Components/EmoteMenu/LazyEmote.svelte", () => ({ default: () => ({}) }));
vi.mock("./Application/ApplicationFormWrapper.svelte", () => ({
    default: (_anchor: unknown, props: unknown) => {
        mountedForm(props);
        return {};
    },
}));
vi.mock("./Message/MessageFileInput.svelte", () => ({
    default: () => {
        mountedFileInput();
        return {};
    },
}));
vi.mock("./MentionSuggestions.svelte", () => ({ default: () => ({}) }));

let component: ReturnType<typeof mount> | undefined;
let target: HTMLDivElement;

beforeAll(() => {
    loadLocale("en-US");
    setLocale("en-US");
});

beforeEach(() => {
    draft.message = undefined;
    available.youtube = true;
    available.upload = false;
    mountedForm.mockClear();
    mountedFileInput.mockClear();
});

afterEach(async () => {
    const mounted = component;
    component = undefined;
    if (mounted) await unmount(mounted);
    document.body.replaceChildren();
    vi.restoreAllMocks();
});

function fakeRoom(sendMessage: (message: string) => void | Promise<void>) {
    return {
        id: "!room:test",
        conversationKind: "room",
        canSendMessages: readable(true),
        sendMessage,
        startTyping: () => Promise.resolve({}),
        stopTyping: () => Promise.resolve({}),
        sendFiles: () => Promise.resolve(),
    } as unknown as ChatConversation;
}

async function settle() {
    await tick();
    await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
    });
    flushSync();
}

async function render(room: ChatConversation, disabled = false) {
    vi.spyOn(console, "error").mockImplementation(() => {});
    target = document.createElement("div");
    document.body.append(target);
    component = mount(MessageInputBar, { target, props: { room, disabled } });
    await settle();
}

const box = () => {
    const element = target.querySelector<HTMLElement>("[data-testid='messageInput']");
    if (!element) throw new Error("no composer");
    return element;
};
const query = (testId: string) => target.querySelector<HTMLElement>(`[data-testid='${testId}']`);

async function typeAndPressEnter(text: string) {
    box().innerHTML = text;
    box().dispatchEvent(new Event("input", { bubbles: true }));
    flushSync();
    box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    await settle();
}

describe("the message composer", () => {
    it("has a transparent, borderless text area with a visible placeholder", async () => {
        await render(fakeRoom(vi.fn()));
        expect(box().getAttribute("data-text")).toBe("Enter your message...");
        const style = getComputedStyle(box());
        expect(style.backgroundColor).toBe("rgba(0, 0, 0, 0)");
    });

    it("omits the actions button when this chat has no available actions", async () => {
        available.youtube = false;
        await render(fakeRoom(vi.fn()));
        expect(query("addApplicationButton")).toBeNull();
    });

    it("offers only enabled integrations and opens their action menu", async () => {
        await render(fakeRoom(vi.fn()));
        query("addApplicationButton")?.click();
        await tick();
        expect(query("youtubeApplicationButton")).not.toBeNull();
        expect(query("klaxoonApplicationButton")).toBeNull();
        expect(query("fileAttachmentButton")).toBeNull();
    });

    it("opens the selected application form", async () => {
        await render(fakeRoom(vi.fn()));
        query("addApplicationButton")?.click();
        await tick();
        query("youtubeApplicationButton")?.click();
        await settle();
        expect(mountedForm).toHaveBeenCalledWith(
            expect.objectContaining({ property: expect.objectContaining({ title: "YouTube" }) }),
        );
    });

    it("opens file selection when uploads are available", async () => {
        available.upload = true;
        await render(fakeRoom(vi.fn()));
        query("addApplicationButton")?.click();
        await tick();
        query("fileAttachmentButton")?.click();
        await settle();
        expect(mountedFileInput).toHaveBeenCalledOnce();
    });

    it("gives the text back and offers a retry when the server did not take the message", async () => {
        const sendMessage = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
        await render(fakeRoom(sendMessage));

        await typeAndPressEnter("Hello<br>world");

        expect(sendMessage).toHaveBeenCalledWith("Hello\nworld");
        expect(box().innerHTML).toBe("Hello<br>world");
        const alert = query("sendFailedAlert");
        expect(alert?.getAttribute("role")).toBe("alert");
        expect(alert?.textContent).toContain(
            "Could not send the message. Your text is back in the box, nothing was lost.",
        );

        query("retrySendMessage")?.click();
        await settle();

        expect(sendMessage).toHaveBeenCalledTimes(2);
        expect(sendMessage).toHaveBeenLastCalledWith("Hello\nworld");
        expect(query("sendFailedAlert")).toBeNull();
        expect(box().innerHTML).toBe("");
    });

    it("clears the box and shows nothing when the message went through", async () => {
        const sendMessage = vi.fn().mockResolvedValue(undefined);
        await render(fakeRoom(sendMessage));

        await typeAndPressEnter("Hello");

        expect(sendMessage).toHaveBeenCalledWith("Hello");
        expect(box().innerHTML).toBe("");
        expect(query("sendFailedAlert")).toBeNull();
    });

    it("keeps the send button focusable, and says in words why it cannot send, when the chat is not ready", async () => {
        draft.message = "Hello";
        const sendMessage = vi.fn();
        await render(fakeRoom(sendMessage), true);

        const send = query("sendMessageButton");
        expect(send).not.toBeNull();
        expect(send?.hasAttribute("disabled")).toBe(false);
        expect(send?.getAttribute("aria-disabled")).toBe("true");
        const reason = query("sendBlockReason");
        expect(reason?.textContent?.trim()).toBe("The chat is connecting. You can write again in a moment.");
        expect(send?.getAttribute("aria-describedby")).toBe(reason?.id);

        send?.click();
        await settle();
        expect(sendMessage).not.toHaveBeenCalled();
    });

    it("keeps the emoji and application buttons focusable too while the chat is not ready", async () => {
        await render(fakeRoom(vi.fn()), true);

        for (const button of [
            query("addApplicationButton"),
            target.querySelector<HTMLElement>("button[aria-label='Emoji']"),
        ]) {
            expect(button).not.toBeNull();
            expect(button?.hasAttribute("disabled")).toBe(false);
            expect(button?.getAttribute("aria-disabled")).toBe("true");
        }
    });
});
