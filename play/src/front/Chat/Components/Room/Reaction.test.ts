// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { flushSync, mount, tick, unmount } from "svelte";
import { get, readable } from "svelte/store";
import type { ChatMessageReaction } from "../../Connection/ChatConnection";
import { loadLocale } from "../../../../i18n/i18n-util.sync";
import { setLocale } from "../../../../i18n/i18n-svelte";
import { warningMessageStore } from "../../../Stores/ErrorStore";
import Reaction from "./Reaction.svelte";

let component: ReturnType<typeof mount> | undefined;

beforeAll(() => {
    loadLocale("en-US");
    setLocale("en-US");
});

afterEach(async () => {
    const mounted = component;
    component = undefined;
    if (mounted) await unmount(mounted);
    document.body.replaceChildren();
    for (const warning of get(warningMessageStore)) {
        if (warning.id) warningMessageStore.removeWarningMessage(warning.id);
    }
    vi.restoreAllMocks();
});

function fakeReaction(react: () => void | Promise<void>): ChatMessageReaction {
    return {
        key: "👍",
        users: readable(new Map([["@alice:test", { username: "Alice" }]])),
        myChatId: "@me:test",
        react,
        reacted: readable(false),
        canReact: readable(true),
        component: { component: () => ({}), props: {} },
    } as unknown as ChatMessageReaction;
}

async function press(reaction: ChatMessageReaction) {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const target = document.createElement("div");
    document.body.append(target);
    component = mount(Reaction, { target, props: { reaction } });
    flushSync();
    target.querySelector("button")?.click();
    await tick();
    await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
    });
}

describe("a reaction chip", () => {
    it("tells the member when the server refused the press, and that nothing changed", async () => {
        await press(fakeReaction(() => Promise.reject(new Error("M_FORBIDDEN"))));

        expect(get(warningMessageStore).map((warning) => warning.message)).toEqual([
            "Your reaction did not go through. Nothing changed. Press the emoji again to retry.",
        ]);
    });

    it("says nothing when the press went through", async () => {
        const react = vi.fn(() => Promise.resolve());

        await press(fakeReaction(react));

        expect(react).toHaveBeenCalledOnce();
        expect(get(warningMessageStore)).toHaveLength(0);
    });
});
