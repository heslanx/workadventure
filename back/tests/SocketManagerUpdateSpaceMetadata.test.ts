import { afterEach, describe, expect, it, vi } from "vitest";
import type { UpdateSpaceMetadataPusherToBackMessage } from "@workadventure/messages";
import type { SpacesWatcher } from "../src/Model/SpacesWatcher";

const { SocketManager } = await import("../src/Services/SocketManager");

describe("SocketManager.handleUpdateSpaceMetadataMessage", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("logs and ignores malformed JSON instead of throwing SyntaxError", () => {
        const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
        const publishMetadata = vi.fn();
        const fakeManager = {
            spaces: new Map([["space-1", { publishMetadata }]]),
        };
        const message = {
            spaceName: "space-1",
            metadata: "{not valid json",
        } as UpdateSpaceMetadataPusherToBackMessage;

        expect(() => {
            SocketManager.prototype.handleUpdateSpaceMetadataMessage.call(fakeManager, {} as SpacesWatcher, message);
        }).not.toThrow();
        expect(publishMetadata).not.toHaveBeenCalled();
        expect(errorSpy).toHaveBeenCalledWith("Metadata is not a valid json object");
    });

    it("publishes valid JSON object metadata", () => {
        const publishMetadata = vi.fn();
        const fakeManager = {
            spaces: new Map([["space-1", { publishMetadata }]]),
        };
        const message = {
            spaceName: "space-1",
            metadata: JSON.stringify({ topic: "standup" }),
        } as UpdateSpaceMetadataPusherToBackMessage;

        SocketManager.prototype.handleUpdateSpaceMetadataMessage.call(fakeManager, {} as SpacesWatcher, message);

        expect(publishMetadata).toHaveBeenCalledWith({ topic: "standup" });
    });
});
