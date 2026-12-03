import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { get } from "svelte/store";

// The chat and its store are upstream's; the module under test only hands them what a row asks.
vi.mock("../../../Chat/Utils", async () => {
    const { writable } = await import("svelte/store");
    return { openDirectChatRoom: vi.fn(), openingDirectChatIdsStore: writable(new Set<string>()) };
});
vi.mock("../../../Stores/ChatStore", async () => {
    const { writable } = await import("svelte/store");
    return { isMatrixChatEnabledStore: writable(false) };
});

import { openDirectChatRoom, openingDirectChatIdsStore } from "../../../Chat/Utils";
import { isMatrixChatEnabledStore } from "../../../Stores/ChatStore";
import { chatEnabledStore, copyPersonName, messagePerson, openingChatIdsStore } from "./personActions";

describe("messagePerson", () => {
    beforeEach(() => {
        vi.mocked(openDirectChatRoom).mockReset().mockResolvedValue(undefined);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("opens the direct conversation by the chat account, named for the person, through upstream's own entry", () => {
        messagePerson({ chatId: "@ana:chat.example", name: "Ana" });

        expect(openDirectChatRoom).toHaveBeenCalledWith("@ana:chat.example", "Ana");
    });

    it("reports a failure that upstream let through, and does not swallow it", async () => {
        const report = vi.spyOn(console, "error").mockImplementation(() => undefined);
        vi.mocked(openDirectChatRoom).mockRejectedValue(new Error("no room"));

        messagePerson({ chatId: "@ana:chat.example", name: "Ana" });
        await vi.waitFor(() => expect(report).toHaveBeenCalled());
    });
});

describe("what the rows read of the chat", () => {
    it("follows whether the room has a chat", () => {
        (isMatrixChatEnabledStore as unknown as { set(value: boolean): void }).set(true);
        expect(get(chatEnabledStore)).toBe(true);

        (isMatrixChatEnabledStore as unknown as { set(value: boolean): void }).set(false);
        expect(get(chatEnabledStore)).toBe(false);
    });

    it("follows the conversations being opened", () => {
        (openingDirectChatIdsStore as unknown as { set(value: ReadonlySet<string>): void }).set(new Set(["@ana:chat"]));

        expect(get(openingChatIdsStore).has("@ana:chat")).toBe(true);
    });
});

describe("copyPersonName", () => {
    const clipboard = { writeText: vi.fn<(text: string) => Promise<void>>() };

    beforeEach(() => {
        vi.stubGlobal("navigator", { clipboard });
        clipboard.writeText.mockReset().mockResolvedValue(undefined);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("copies the whole name", async () => {
        await copyPersonName("Ana Ribeiro Costa");

        expect(clipboard.writeText).toHaveBeenCalledWith("Ana Ribeiro Costa");
    });

    it("rejects when the browser refuses, so the row can say so", async () => {
        clipboard.writeText.mockRejectedValue(new Error("denied"));

        await expect(copyPersonName("Ana")).rejects.toThrow("denied");
    });
});
