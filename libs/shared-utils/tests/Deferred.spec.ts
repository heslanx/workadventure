import { describe, expect, it } from "vitest";
import { Deferred } from "../src/Deferred";

describe("Deferred", () => {
    it("resolves with the provided value", async () => {
        const deferred = new Deferred<number>();
        deferred.resolve(42);
        await expect(deferred.promise).resolves.toBe(42);
    });

    it("rejects with the provided reason", async () => {
        const deferred = new Deferred<number>();
        const error = new Error("boom");
        deferred.reject(error);
        await expect(deferred.promise).rejects.toThrow("boom");
    });

    it("ignores subsequent resolve or reject calls after resolving", async () => {
        const deferred = new Deferred<string>();
        deferred.resolve("first");
        deferred.resolve("second");
        deferred.reject(new Error("late error"));
        await expect(deferred.promise).resolves.toBe("first");
    });

    it("ignores subsequent reject or resolve calls after rejecting", async () => {
        const deferred = new Deferred<string>();
        deferred.reject(new Error("first error"));
        deferred.reject(new Error("second error"));
        deferred.resolve("late value");
        await expect(deferred.promise).rejects.toThrow("first error");
    });
});
