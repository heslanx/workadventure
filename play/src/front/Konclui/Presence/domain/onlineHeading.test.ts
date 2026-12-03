import { describe, expect, it } from "vitest";
import { onlineHeading } from "./onlineHeading";

describe("onlineHeading", () => {
    it("says the count when it is known, whatever the list is doing", () => {
        expect(onlineHeading({ count: 12, phase: "ready" })).toEqual({ kind: "count", count: 12 });
        expect(onlineHeading({ count: 1, phase: "loading" })).toEqual({ kind: "count", count: 1 });
        expect(onlineHeading({ count: 3, phase: "unavailable" })).toEqual({ kind: "count", count: 3 });
    });

    it("says only what it counts while the count is on its way", () => {
        expect(onlineHeading({ count: 0, phase: "loading" })).toEqual({ kind: "loading" });
    });

    it("says the count is unavailable, never zero, when it is not known and is not on its way", () => {
        expect(onlineHeading({ count: 0, phase: "unavailable" })).toEqual({ kind: "unavailable" });
        expect(onlineHeading({ count: 0, phase: "ready" })).toEqual({ kind: "unavailable" });
    });
});
