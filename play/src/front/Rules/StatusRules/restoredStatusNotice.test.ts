import { describe, expect, it, vi } from "vitest";
import { writable } from "svelte/store";
import { AvailabilityStatus } from "@workadventure/messages";
import { startRestoredStatusNotice, type RestoredStatusNoticeDeps } from "./restoredStatusNotice";
import type { RequestedStatus } from "./statusRules";

// The real wiring (the saved status, the status in effect, the media held, the scene and the popup) reaches stores whose
// module graph does not load in a unit test: the test passes its own.
vi.mock("../../Components/ActionBar/AvailabilityStatus/statusChanger", () => ({ statusChanger: {} }));
vi.mock("../../Connection/LocalUserStore", () => ({ localUserStore: {} }));
vi.mock("../../Stores/MediaHeldByStatus", () => ({ mediaHeldByStatus: vi.fn() }));
vi.mock("../../Stores/GameSceneStore", () => ({ gameSceneIsLoadedStore: {} }));
vi.mock("./statusChangerFunctions", () => ({ remindOfRestoredStatus: vi.fn() }));

// The status saved from a visit before comes back at entry. The notice says, once and only in a room, what it silences.
function setup(overrides: Partial<RestoredStatusNoticeDeps> & { loaded?: boolean } = {}) {
    const sceneIsLoaded = writable(overrides.loaded ?? false);
    const remind = vi.fn<(status: RequestedStatus) => void>();
    const deps: RestoredStatusNoticeDeps = {
        savedStatus: () => AvailabilityStatus.DO_NOT_DISTURB,
        currentStatus: () => AvailabilityStatus.DO_NOT_DISTURB,
        silences: () => true,
        sceneIsLoaded,
        remind,
        ...overrides,
    };
    const stop = startRestoredStatusNotice(deps);
    return { sceneIsLoaded, remind, stop };
}

describe("the notice of a restored status", () => {
    it("waits for the member to be in a room", () => {
        const { remind, sceneIsLoaded } = setup();

        expect(remind).not.toHaveBeenCalled();

        sceneIsLoaded.set(true);

        expect(remind).toHaveBeenCalledExactlyOnceWith(AvailabilityStatus.DO_NOT_DISTURB);
    });

    it("shows once, not again in the next room the member walks into", () => {
        const { remind, sceneIsLoaded } = setup();

        sceneIsLoaded.set(true);
        sceneIsLoaded.set(false);
        sceneIsLoaded.set(true);

        expect(remind).toHaveBeenCalledTimes(1);
    });

    it("shows at once when the room is already loaded", () => {
        const { remind } = setup({ loaded: true });

        expect(remind).toHaveBeenCalledExactlyOnceWith(AvailabilityStatus.DO_NOT_DISTURB);
    });

    it("says nothing to a member who left online", () => {
        const { remind, sceneIsLoaded } = setup({
            savedStatus: () => null,
            currentStatus: () => AvailabilityStatus.ONLINE,
        });

        sceneIsLoaded.set(true);

        expect(remind).not.toHaveBeenCalled();
    });

    it("says nothing when the map or the browser has put another status over the saved one", () => {
        const { remind, sceneIsLoaded } = setup({ currentStatus: () => AvailabilityStatus.SILENT });

        sceneIsLoaded.set(true);

        expect(remind).not.toHaveBeenCalled();
    });

    it("says nothing about a status that silences neither the camera nor the microphone", () => {
        const { remind, sceneIsLoaded } = setup({ silences: () => false });

        sceneIsLoaded.set(true);

        expect(remind).not.toHaveBeenCalled();
    });

    it("says it for each status the member can pick", () => {
        for (const status of [
            AvailabilityStatus.BUSY,
            AvailabilityStatus.BACK_IN_A_MOMENT,
            AvailabilityStatus.DO_NOT_DISTURB,
        ] as const) {
            const { remind } = setup({ loaded: true, savedStatus: () => status, currentStatus: () => status });

            expect(remind).toHaveBeenCalledExactlyOnceWith(status);
        }
    });

    it("shows nothing once it is stopped", () => {
        const { remind, sceneIsLoaded, stop } = setup();

        stop();
        sceneIsLoaded.set(true);

        expect(remind).not.toHaveBeenCalled();
    });
});
