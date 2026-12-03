// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { flushSync, mount, tick, unmount } from "svelte";
import { readable } from "svelte/store";
import type { ChatQuestionItem, ProximityChatSidePanelRoom } from "../../Connection/ChatConnection";
import { loadLocale } from "../../../../i18n/i18n-util.sync";
import { setLocale } from "../../../../i18n/i18n-svelte";
import ProximityRoomSidePanelQuestions from "./ProximityRoomSidePanelQuestions.svelte";

let component: ReturnType<typeof mount> | undefined;
let target: HTMLDivElement;

beforeAll(() => {
    loadLocale("en-US");
    setLocale("en-US");
});

afterEach(async () => {
    const mounted = component;
    component = undefined;
    if (mounted) await unmount(mounted);
    document.body.replaceChildren();
    vi.restoreAllMocks();
});

function fakeQuestion(overrides: Partial<ChatQuestionItem> = {}): ChatQuestionItem {
    return {
        id: "q1",
        state: readable({
            body: "Where is the demo?",
            senderName: "Alice",
            createdAt: 0,
            isAnswered: false,
            hasUpvoted: false,
            upvoteCount: 0,
            canUpvote: true,
            canMarkAnswered: true,
            canDelete: true,
        }),
        toggleUpvote: () => Promise.resolve(),
        markAnswered: () => Promise.resolve(),
        remove: () => Promise.resolve(),
        ...overrides,
    } as unknown as ChatQuestionItem;
}

function render(options: { canCreate: boolean; create?: () => Promise<void>; questions?: ChatQuestionItem[] }) {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const room = {
        qaItems: readable(options.questions ?? []),
        questionCreation: {
            canCreate: readable(options.canCreate),
            maxLength: 500,
            create: options.create ?? (() => Promise.resolve()),
        },
    } as unknown as ProximityChatSidePanelRoom;
    target = document.createElement("div");
    document.body.append(target);
    component = mount(ProximityRoomSidePanelQuestions, { target, props: { room } });
    flushSync();
}

async function settle() {
    await tick();
    await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
    });
    flushSync();
}

const input = () => target.querySelector<HTMLTextAreaElement>("[data-testid='proximityQuestionInput']");
const submit = () => target.querySelector<HTMLButtonElement>("[data-testid='proximityQuestionSubmit']");

function type(text: string) {
    const box = input();
    if (!box) throw new Error("no question box");
    box.value = text;
    box.dispatchEvent(new Event("input", { bubbles: true }));
    flushSync();
}

describe("the questions panel", () => {
    it("keeps the draft in the box and says the question was not sent, when the server refuses it", async () => {
        const create = vi.fn(() => Promise.reject(new Error("offline")));
        render({ canCreate: true, create });
        type("Where is the demo?");

        submit()?.click();
        await settle();

        expect(create).toHaveBeenCalledWith({ body: "Where is the demo?" });
        expect(input()?.value).toBe("Where is the demo?");
        const alert = target.querySelector("[data-testid='proximityQuestionCreateError']");
        expect(alert?.getAttribute("role")).toBe("alert");
        expect(alert?.textContent).toContain("Could not send your question. The text is still in the box. Try again.");
    });

    it("empties the box and shows no message when the question went through", async () => {
        render({ canCreate: true });
        type("Where is the demo?");

        submit()?.click();
        await settle();

        expect(input()?.value).toBe("");
        expect(target.querySelector("[data-testid='proximityQuestionCreateError']")).toBeNull();
    });

    it("keeps the box and the button focusable when the chat is off, and says why", async () => {
        const create = vi.fn(() => Promise.resolve());
        render({ canCreate: false, create });
        type("Where is the demo?");

        expect(input()?.hasAttribute("disabled")).toBe(false);
        expect(input()?.getAttribute("aria-disabled")).toBe("true");
        expect(submit()?.hasAttribute("disabled")).toBe(false);
        expect(submit()?.getAttribute("aria-disabled")).toBe("true");
        const reason = target.querySelector("[data-testid='proximityQuestionReason']");
        expect(reason?.textContent).toContain("The chat is turned off in this area. Leave the area to write again.");
        expect(submit()?.getAttribute("aria-describedby")).toBe(reason?.id);

        submit()?.click();
        await settle();
        expect(create).not.toHaveBeenCalled();
    });

    it("says under the question that an action on it was refused", async () => {
        render({
            canCreate: true,
            questions: [fakeQuestion({ markAnswered: () => Promise.reject(new Error("offline")) })],
        });

        target.querySelector<HTMLButtonElement>("[data-testid='proximityQuestionMarkAnsweredButton']")?.click();
        await settle();

        const alert = target.querySelector("[data-testid='proximityQuestionActionError']");
        expect(alert?.getAttribute("role")).toBe("alert");
        expect(alert?.textContent).toContain("That did not work. The question is unchanged. Try again.");
    });
});
