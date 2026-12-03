import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { get, writable } from "svelte/store";
import type { SpaceInterface } from "../../../Space/SpaceInterface";
import { createWorldRoster, type WorldRoster } from "./worldRoster";

// The list that did not come, asked for again. The space is a stand-in with the three things the roster reads: the
// state with the headcount, the users store whose subscription asks the pusher for the list, and `getUsers`, which
// settles when the whole list has arrived or could not.
function fakeSpace() {
    const loads: Array<{ resolve: () => void; reject: (error: Error) => void }> = [];
    let subscriptions = 0;
    const users = writable(new Map());
    const space = {
        state: { store: writable({ headcount: 3 }), isInitialized: () => true },
        usersStore: {
            subscribe: (run: (value: Map<string, unknown>) => void) => {
                subscriptions += 1;
                return users.subscribe(run);
            },
        },
        getUsers: () =>
            new Promise<void>((resolve, reject) => {
                loads.push({ resolve, reject });
            }),
    } as unknown as SpaceInterface;
    return { space, loads, subscriptions: () => subscriptions };
}

/** Lets the promise of a load that was just settled reach the roster. */
const settled = () => Promise.resolve().then(() => Promise.resolve());

describe("the world roster: asking again for a list that did not come", () => {
    let fake: ReturnType<typeof fakeSpace>;
    let roster: WorldRoster;

    beforeEach(() => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        fake = fakeSpace();
        roster = createWorldRoster(fake.space, writable(true));
    });

    afterEach(() => {
        roster.destroy();
        vi.restoreAllMocks();
    });

    async function failLoad(index: number) {
        fake.loads[index].reject(new Error("the pusher did not answer"));
        await settled();
    }

    it("says the list failed when the pusher does not send it", async () => {
        await failLoad(0);

        expect(get(roster.view)).toMatchObject({ failed: true, synced: false });
    });

    it("asks the pusher again on retry, and says it is loading meanwhile, not that it failed", async () => {
        await failLoad(0);

        roster.retry();

        expect(fake.loads).toHaveLength(2);
        expect(fake.subscriptions()).toBe(2);
        expect(get(roster.view)).toMatchObject({ failed: false, synced: false, watching: true });
    });

    it("has the list after a retry that works", async () => {
        await failLoad(0);
        roster.retry();

        fake.loads[1].resolve();
        await settled();

        expect(get(roster.view)).toMatchObject({ failed: false, synced: true });
    });

    it("says it failed again when the retry fails, and can be asked once more", async () => {
        await failLoad(0);
        roster.retry();

        await failLoad(1);
        expect(get(roster.view)).toMatchObject({ failed: true, synced: false });

        roster.retry();
        expect(fake.loads).toHaveLength(3);
    });

    it("does not ask again for a list that is loading or is there: retry is for a failure", async () => {
        roster.retry();
        expect(fake.loads).toHaveLength(1);

        fake.loads[0].resolve();
        await settled();
        roster.retry();

        expect(fake.loads).toHaveLength(1);
    });
});
