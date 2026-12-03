import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { get } from "svelte/store";
import {
    clearWalkNotice,
    goToPerson,
    installPresenceCommands,
    walkNoticeStore,
    type PresenceCommands,
} from "./presenceCommands";

const ana = { name: "Ana Ribeiro", uuid: "ana-uuid", playUri: "https://office.example/map" };

describe("goToPerson", () => {
    const walkTo = vi.fn<PresenceCommands["walkTo"]>();

    beforeEach(() => {
        vi.useFakeTimers();
        walkTo.mockReset();
        installPresenceCommands({ walkTo });
        clearWalkNotice();
    });

    afterEach(() => {
        clearWalkNotice();
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    /** What the scene reports of the last walk that was asked for. */
    const report = (outcome: Parameters<Parameters<PresenceCommands["walkTo"]>[1]>[0], call = -1) => {
        const reporter = walkTo.mock.calls.at(call)?.[1];
        if (reporter === undefined) throw new Error("no walk was asked for");
        reporter(outcome);
    };

    it("asks to walk to the person, by the account and the room the server finds them by", () => {
        goToPerson(ana);

        expect(walkTo).toHaveBeenCalledTimes(1);
        expect(walkTo).toHaveBeenCalledWith(
            expect.objectContaining({ uuid: "ana-uuid", playUri: ana.playUri }),
            expect.any(Function),
        );
    });

    it("says it is looking for the person at once, and not that it is going: nothing is known yet", () => {
        goToPerson(ana);

        expect(get(walkNoticeStore)).toEqual({ kind: "asking", name: "Ana Ribeiro" });
    });

    it("says it is going only once the scene reports that the walk started", () => {
        goToPerson(ana);
        report("started");

        expect(get(walkNoticeStore)).toEqual({ kind: "going", name: "Ana Ribeiro" });
    });

    it("keeps saying it is looking for the person until the scene reports, however long it takes", () => {
        goToPerson(ana);

        vi.advanceTimersByTime(60_000);

        expect(get(walkNoticeStore)).toEqual({ kind: "asking", name: "Ana Ribeiro" });
    });

    it("lets the notice of a walk go six seconds after it started, not before", () => {
        goToPerson(ana);
        report("started");

        vi.advanceTimersByTime(5999);
        expect(get(walkNoticeStore)).toBeDefined();

        vi.advanceTimersByTime(1);
        expect(get(walkNoticeStore)).toBeUndefined();
    });

    it.each(["notFound", "notStarted"] as const)(
        "says why the walk did not happen (%s), and keeps saying it: a failure does not fade",
        (reason) => {
            goToPerson(ana);
            report(reason);

            expect(get(walkNoticeStore)).toEqual({ kind: "failed", name: "Ana Ribeiro", reason });

            vi.advanceTimersByTime(60_000);
            expect(get(walkNoticeStore)).toEqual({ kind: "failed", name: "Ana Ribeiro", reason });
        },
    );

    it("says nothing of an earlier walk once another one was asked for", () => {
        goToPerson(ana);
        goToPerson({ ...ana, name: "Bia Santos" });

        report("notFound", 0);

        expect(get(walkNoticeStore)).toEqual({ kind: "asking", name: "Bia Santos" });
    });

    it("says the walk could not be asked for, and reports why, when the request fails", () => {
        const error = new Error("no connection");
        const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
        walkTo.mockImplementation(() => {
            throw error;
        });

        goToPerson(ana);

        expect(get(walkNoticeStore)).toEqual({ kind: "failed", name: "Ana Ribeiro", reason: "unsent" });
        expect(logged).toHaveBeenCalledWith(expect.stringContaining("presence"), error);
    });

    it("clears the notice at once when the panel closes, and a report that comes after says nothing", () => {
        goToPerson(ana);

        clearWalkNotice();
        report("started");

        expect(get(walkNoticeStore)).toBeUndefined();
    });
});
