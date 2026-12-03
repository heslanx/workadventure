import { describe, expect, it } from "vitest";
import { messageInputText } from "./messageInputText";
import { restoreFailedMessage } from "./restoreFailedMessage";

describe("restoreFailedMessage", () => {
    it("puts the text back as it was typed when the box is empty", () => {
        expect(restoreFailedMessage("Hello\nworld", "")).toBe("Hello<br>world");
    });

    it("treats what an erased box leaves behind as empty", () => {
        expect(restoreFailedMessage("Hello", "<br>")).toBe("Hello");
        expect(restoreFailedMessage("Hello", "&nbsp;")).toBe("Hello");
    });

    it("keeps what was typed since, after the text that failed", () => {
        expect(restoreFailedMessage("First", "Second")).toBe("First<br>Second");
    });

    it("hands the composer a text that sends the same message again", () => {
        const sent = messageInputText("A &lt;b&gt;<br>B");
        expect(sent).toBeDefined();
        expect(messageInputText(restoreFailedMessage(sent ?? "", ""))).toBe(sent);
    });
});
