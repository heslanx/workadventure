// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { flushSync, mount, tick, unmount } from "svelte";
import { readable } from "svelte/store";
import type { ChatQuestionItem } from "../../Connection/ChatConnection";
import { loadLocale } from "../../../../i18n/i18n-util.sync";
import { setLocale } from "../../../../i18n/i18n-svelte";
import QuestionCard from "./QuestionCard.svelte";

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

async function render(question: ChatQuestionItem) {
    vi.spyOn(console, "error").mockImplementation(() => {});
    target = document.createElement("div");
    document.body.append(target);
    component = mount(QuestionCard, { target, props: { question } });
    flushSync();
    await tick();
}

async function settle() {
    await tick();
    await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
    });
    flushSync();
}

describe("a question card", () => {
    it("says under the question that the action was refused, and that the question is unchanged", async () => {
        await render(fakeQuestion({ markAnswered: () => Promise.reject(new Error("offline")) }));
        expect(target.querySelector("[data-testid='questionActionError']")).toBeNull();

        target.querySelector<HTMLButtonElement>("[data-testid='questionMarkAnsweredButton']")?.click();
        await settle();

        const alert = target.querySelector("[data-testid='questionActionError']");
        expect(alert?.getAttribute("role")).toBe("alert");
        expect(alert?.textContent).toContain("That did not work. The question is unchanged. Try again.");
    });

    it("takes the message away when the next press is under way, and keeps it away when that one works", async () => {
        const markAnswered = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(undefined);
        await render(fakeQuestion({ markAnswered }));
        const button = () => target.querySelector<HTMLButtonElement>("[data-testid='questionMarkAnsweredButton']");

        button()?.click();
        await settle();
        expect(target.querySelector("[data-testid='questionActionError']")).not.toBeNull();

        button()?.click();
        await settle();
        expect(markAnswered).toHaveBeenCalledTimes(2);
        expect(target.querySelector("[data-testid='questionActionError']")).toBeNull();
    });
});
