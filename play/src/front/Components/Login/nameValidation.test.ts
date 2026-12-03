import { describe, expect, it } from "vitest";
import { nameProblem } from "./nameValidation";

describe("nameProblem", () => {
    it("asks for a name when nothing, or only spaces, is typed", () => {
        expect(nameProblem("", 25)).toBe("empty");
        expect(nameProblem("   ", 25)).toBe("empty");
    });

    it("accepts a name up to the limit, counted without the spaces around it", () => {
        expect(nameProblem("Ana", 25)).toBeUndefined();
        expect(nameProblem("a".repeat(25), 25)).toBeUndefined();
        expect(nameProblem(`  ${"a".repeat(25)}  `, 25)).toBeUndefined();
    });

    it("says the name is too long one character past the limit", () => {
        expect(nameProblem("a".repeat(26), 25)).toBe("tooLong");
    });
});
