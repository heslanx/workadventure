import { describe, expect, it } from "vitest";
import { sendBlockReason } from "./sendBlockReason";

const free = {
    isMessageInputDisabled: false,
    sendingFiles: false,
    applicationPropertyInProcessing: false,
    hasFileErrors: false,
};

describe("sendBlockReason", () => {
    it("has no reason when the message can go", () => {
        expect(sendBlockReason(free)).toBeUndefined();
    });

    it("names each thing that holds the send back", () => {
        expect(sendBlockReason({ ...free, isMessageInputDisabled: true })).toBe("input-disabled");
        expect(sendBlockReason({ ...free, sendingFiles: true })).toBe("uploading");
        expect(sendBlockReason({ ...free, applicationPropertyInProcessing: true })).toBe("link-check");
        expect(sendBlockReason({ ...free, hasFileErrors: true })).toBe("files");
    });

    it("gives the reason the member can act on first when several hold", () => {
        expect(sendBlockReason({ ...free, isMessageInputDisabled: true, sendingFiles: true })).toBe("input-disabled");
        expect(sendBlockReason({ ...free, sendingFiles: true, hasFileErrors: true })).toBe("uploading");
    });
});
