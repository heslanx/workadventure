import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Subject } from "rxjs";

// The adapter reads the scene through the scene store and the name of one player event. Both modules reach Phaser,
// which does not load outside a browser, so they are replaced; the connection and the player are stand-ins that behave
// as the real ones do at the two points the adapter reads: the answer stream and the `hasMoved` event.
vi.mock("../../../Stores/GameSceneStore", async () => {
    const { writable } = await import("svelte/store");
    return { gameSceneStore: writable(undefined) };
});
vi.mock("../../../Phaser/Player/Player", () => ({ hasMovedEventName: "hasMoved" }));

import type { Writable } from "svelte/store";
import { gameSceneStore } from "../../../Stores/GameSceneStore";
import { presenceActions } from "./presenceActions";

type Point = { x: number; y: number };

function fakeScene() {
    const answers = new Subject<{ position?: Point }>();
    const listeners = new Set<(event: { moving: boolean }) => void>();
    let path: Point[] = [];
    const player = {
        getPathAhead: () => path,
        on: (_name: string, listener: (event: { moving: boolean }) => void) => listeners.add(listener),
        off: (_name: string, listener: (event: { moving: boolean }) => void) => listeners.delete(listener),
    };
    const connection = { emitAskPosition: vi.fn(), moveToPositionMessageStream: answers.asObservable() };
    return {
        scene: { connection, CurrentPlayer: player },
        connection,
        /** The back says where the person is. */
        answer: () => answers.next({ position: { x: 320, y: 96 } }),
        /** The player follows `next` and takes a step, or stands still on a frame. */
        step: (next: Point[] = path, moving = true) => {
            path = next;
            for (const listener of listeners) listener({ moving });
        },
        listening: () => listeners.size,
    };
}

const ana = { uuid: "ana-uuid", playUri: "https://office.example/map" };

describe("presenceActions.walkTo", () => {
    const sceneStore = gameSceneStore as unknown as Writable<unknown>;
    let fake: ReturnType<typeof fakeScene>;
    const report = vi.fn<(outcome: string) => void>();

    beforeEach(() => {
        vi.useFakeTimers();
        report.mockReset();
        fake = fakeScene();
        sceneStore.set(fake.scene);
    });

    afterEach(() => {
        vi.runOnlyPendingTimers();
        vi.useRealTimers();
        sceneStore.set(undefined);
    });

    it("asks the back where the person is, and reports nothing before anything is known", () => {
        presenceActions.walkTo(ana, report);

        expect(fake.connection.emitAskPosition).toHaveBeenCalledWith("ana-uuid", ana.playUri);
        expect(report).not.toHaveBeenCalled();
    });

    it("throws when there is no connection to ask, so the panel says the request was not sent", () => {
        sceneStore.set(undefined);

        expect(() => presenceActions.walkTo(ana, report)).toThrow(/no connection/);
        expect(report).not.toHaveBeenCalled();
    });

    it("reports that the person was not found when the back does not answer within five seconds", () => {
        presenceActions.walkTo(ana, report);

        vi.advanceTimersByTime(4999);
        expect(report).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);

        expect(report).toHaveBeenCalledTimes(1);
        expect(report).toHaveBeenCalledWith("notFound");
    });

    it("does not report a start on the answer alone: the path may not be found", () => {
        presenceActions.walkTo(ana, report);

        fake.answer();

        expect(report).not.toHaveBeenCalled();
    });

    it("reports the start once the player follows a path after the answer", () => {
        presenceActions.walkTo(ana, report);
        fake.answer();

        fake.step([
            { x: 64, y: 96 },
            { x: 320, y: 96 },
        ]);

        expect(report).toHaveBeenCalledTimes(1);
        expect(report).toHaveBeenCalledWith("started");
        // Nothing is left behind: no listener on the player, and no late second report.
        expect(fake.listening()).toBe(0);
        vi.advanceTimersByTime(10_000);
        expect(report).toHaveBeenCalledTimes(1);
    });

    it("reports that the walk did not start when the player takes no step within three seconds of the answer", () => {
        presenceActions.walkTo(ana, report);
        vi.advanceTimersByTime(2000);
        fake.answer();

        vi.advanceTimersByTime(2999);
        expect(report).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);

        expect(report).toHaveBeenCalledTimes(1);
        expect(report).toHaveBeenCalledWith("notStarted");
        expect(fake.listening()).toBe(0);
    });

    it("does not take a path the player already followed for the walk that was asked for", () => {
        const earlier = [
            { x: 0, y: 0 },
            { x: 32, y: 0 },
        ];
        fake.step(earlier);
        presenceActions.walkTo(ana, report);
        fake.answer();

        // The earlier walk goes on: the new path was not found.
        fake.step(earlier);
        expect(report).not.toHaveBeenCalled();

        vi.advanceTimersByTime(3000);
        expect(report).toHaveBeenCalledWith("notStarted");
    });

    it("does not take a frame on which the player stands still for a start", () => {
        presenceActions.walkTo(ana, report);
        fake.answer();

        fake.step([], false);

        expect(report).not.toHaveBeenCalled();
    });

    it("lets an earlier walk go, unreported, when another one is asked for", () => {
        const first = vi.fn<(outcome: string) => void>();
        presenceActions.walkTo(ana, first);

        presenceActions.walkTo({ ...ana, uuid: "bia-uuid" }, report);
        vi.advanceTimersByTime(5000);

        expect(first).not.toHaveBeenCalled();
        expect(report).toHaveBeenCalledTimes(1);
        expect(report).toHaveBeenCalledWith("notFound");
    });
});
