// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyToClipboard } from "./copyToClipboard";

describe("copyToClipboard", () => {
    const writeText = vi.fn<(text: string) => Promise<void>>();

    beforeEach(() => {
        writeText.mockResolvedValue(undefined);
        Object.defineProperty(navigator, "clipboard", {
            value: { writeText },
            configurable: true,
        });
        vi.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        Reflect.deleteProperty(navigator, "clipboard");
        vi.restoreAllMocks();
        vi.clearAllMocks();
        window.getSelection()?.removeAllRanges();
    });

    it("writes text to navigator.clipboard and returns ok: true", async () => {
        const result = await copyToClipboard("https://konclui.example/room");

        expect(result).toEqual({ ok: true });
        expect(writeText).toHaveBeenCalledWith("https://konclui.example/room");
    });

    it("selects fallbackElement and returns unavailable when clipboard is missing", async () => {
        Reflect.deleteProperty(navigator, "clipboard");
        const pre = document.createElement("pre");
        pre.textContent = "Error code INTERNAL_ERROR";
        document.body.appendChild(pre);

        const result = await copyToClipboard("Error code INTERNAL_ERROR", { fallbackElement: pre });

        expect(result).toEqual({ ok: false, reason: "unavailable" });
        expect(window.getSelection()?.toString()).toBe("Error code INTERNAL_ERROR");
        pre.remove();
    });

    it("logs, selects fallbackElement, and returns error when writeText rejects", async () => {
        const failure = new DOMException("denied", "NotAllowedError");
        writeText.mockRejectedValueOnce(failure);
        const pre = document.createElement("pre");
        pre.textContent = "recovery-key-1234";
        document.body.appendChild(pre);

        const result = await copyToClipboard("recovery-key-1234", { fallbackElement: pre });

        expect(result).toEqual({ ok: false, reason: "error", error: failure });
        expect(console.error).toHaveBeenCalledWith("Failed to copy text to clipboard", failure);
        expect(window.getSelection()?.toString()).toBe("recovery-key-1234");
        pre.remove();
    });
});
