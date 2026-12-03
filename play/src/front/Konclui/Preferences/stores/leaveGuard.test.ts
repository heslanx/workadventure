import { afterEach, describe, expect, it } from "vitest";
import { get } from "svelte/store";
import { askedToLeave, askToLeave, stopAsking } from "./leaveGuard";

describe("the row that asks about leaving the office", () => {
    afterEach(() => stopAsking());

    it("is none until a row asks", () => {
        expect(get(askedToLeave)).toBeUndefined();
    });

    it("is one row at a time: a second row that asks takes the question from the first", () => {
        askToLeave("avatar");
        askToLeave("companion");

        expect(get(askedToLeave)).toBe("companion");
    });

    it("is closed by the row that asked, and by nobody else", () => {
        askToLeave("avatar");

        stopAsking("companion");
        expect(get(askedToLeave)).toBe("avatar");

        stopAsking("avatar");
        expect(get(askedToLeave)).toBeUndefined();
    });

    it("is closed for every row when no row is named", () => {
        askToLeave("avatar");

        stopAsking();

        expect(get(askedToLeave)).toBeUndefined();
    });
});
