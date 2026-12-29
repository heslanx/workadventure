import { describe, expect, it, vi } from "vitest";
import { ProtobufUtils } from "../src/Model/Websocket/ProtobufUtils";

describe("ProtobufUtils.toItemEvent", () => {
    it("parses valid JSON objects, arrays, and primitives", () => {
        const result = ProtobufUtils.toItemEvent({
            itemId: 42,
            event: "click",
            parametersJson: JSON.stringify({ key: "value", count: 3 }),
            stateJson: JSON.stringify([1, true, "ok", null]),
        });

        expect(result).toEqual({
            itemId: 42,
            event: "click",
            parameters: { key: "value", count: 3 },
            state: [1, true, "ok", null],
        });
    });

    it("returns undefined for malformed parametersJson without throwing", () => {
        const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

        const result = ProtobufUtils.toItemEvent({
            itemId: 7,
            event: "interact",
            parametersJson: "{not-valid-json",
            stateJson: JSON.stringify({ open: true }),
        });

        expect(result).toEqual({
            itemId: 7,
            event: "interact",
            parameters: undefined,
            state: { open: true },
        });
        expect(warnSpy).toHaveBeenCalledTimes(1);

        warnSpy.mockRestore();
    });

    it("returns undefined for malformed stateJson without throwing", () => {
        const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

        const result = ProtobufUtils.toItemEvent({
            itemId: 8,
            event: "interact",
            parametersJson: JSON.stringify("hello"),
            stateJson: "[1, 2,",
        });

        expect(result).toEqual({
            itemId: 8,
            event: "interact",
            parameters: "hello",
            state: undefined,
        });
        expect(warnSpy).toHaveBeenCalledTimes(1);

        warnSpy.mockRestore();
    });

    it("returns undefined for empty strings without throwing", () => {
        const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

        const result = ProtobufUtils.toItemEvent({
            itemId: 9,
            event: "empty",
            parametersJson: "",
            stateJson: "",
        });

        expect(result).toEqual({
            itemId: 9,
            event: "empty",
            parameters: undefined,
            state: undefined,
        });
        expect(warnSpy).toHaveBeenCalledTimes(2);

        warnSpy.mockRestore();
    });

    it("is idempotent on repeated malformed input", () => {
        const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
        const msg = {
            itemId: 10,
            event: "repeat",
            parametersJson: "{bad",
            stateJson: "bad}",
        };

        const first = ProtobufUtils.toItemEvent(msg);
        const second = ProtobufUtils.toItemEvent(msg);

        expect(first).toEqual({
            itemId: 10,
            event: "repeat",
            parameters: undefined,
            state: undefined,
        });
        expect(second).toEqual(first);

        warnSpy.mockRestore();
    });
});
