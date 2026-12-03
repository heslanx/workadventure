import { describe, expect, it } from "vitest";
import type { ChatMessage } from "../../Connection/ChatConnection";
import type { RoomTimelineRenderItem } from "./RoomTimelineRenderItems";
import {
    adjustWindowSizeOnItemsChange,
    computeTimelineWindow,
    TIMELINE_WINDOW_INITIAL_SIZE,
    TIMELINE_WINDOW_TARGET_BUFFER,
    windowSizeForTargetIndex,
} from "./RoomTimelineWindow";

function makeRenderItems(count: number, prefix = "m"): RoomTimelineRenderItem[] {
    return Array.from({ length: count }, (_, index) => {
        const id = `${prefix}${index}`;
        return {
            kind: "item",
            key: `message-${id}`,
            timelineItem: {
                kind: "message",
                id,
                date: new Date(2026, 0, 1, 8, index),
                message: { id } as ChatMessage,
            },
            showHeader: true,
            showTime: true,
        };
    });
}

describe("RoomTimelineWindow", () => {
    it("returns all items unchanged when list fits inside the window", () => {
        const items = makeRenderItems(25);
        const slice = computeTimelineWindow(items, TIMELINE_WINDOW_INITIAL_SIZE);

        expect(slice.startIndex).toBe(0);
        expect(slice.items).toBe(items);
    });

    it("slices large timelines to the trailing window", () => {
        const items = makeRenderItems(200);
        const slice = computeTimelineWindow(items, 80);

        expect(slice.startIndex).toBe(120);
        expect(slice.items).toHaveLength(80);
        expect(slice.items[0]?.key).toBe("message-m120");
        expect(slice.items[79]?.key).toBe("message-m199");
    });

    it("expands the window backward to keep a required unread key mounted with buffer", () => {
        const items = makeRenderItems(200);
        const slice = computeTimelineWindow(items, 80, "message-m50");

        expect(slice.startIndex).toBe(50 - TIMELINE_WINDOW_TARGET_BUFFER);
        expect(slice.items[0]?.key).toBe("message-m40");
        expect(slice.items[slice.items.length - 1]?.key).toBe("message-m199");
    });

    it("computes the window size needed to reveal an earlier focused event", () => {
        expect(windowSizeForTargetIndex(200, 80, 25)).toBe(200 - (25 - TIMELINE_WINDOW_TARGET_BUFFER));
        expect(windowSizeForTargetIndex(200, 80, 190)).toBe(80);
        expect(windowSizeForTargetIndex(200, 80, -1)).toBe(80);
    });

    it("grows the window when history prepends or new items arrive while reading history", () => {
        expect(
            adjustWindowSizeOnItemsChange({
                currentWindowSize: 80,
                previousLength: 80,
                nextLength: 110,
                previousFirstKey: "message-m0",
                nextFirstKey: "message-old0",
                autoScroll: true,
            }),
        ).toBe(110);

        expect(
            adjustWindowSizeOnItemsChange({
                currentWindowSize: 80,
                previousLength: 120,
                nextLength: 123,
                previousFirstKey: "message-m0",
                nextFirstKey: "message-m0",
                autoScroll: false,
            }),
        ).toBe(83);

        // At bottom with autoScroll active and new tail messages: window size stays bounded.
        expect(
            adjustWindowSizeOnItemsChange({
                currentWindowSize: 80,
                previousLength: 120,
                nextLength: 122,
                previousFirstKey: "message-m0",
                nextFirstKey: "message-m0",
                autoScroll: true,
            }),
        ).toBe(80);
    });
});
