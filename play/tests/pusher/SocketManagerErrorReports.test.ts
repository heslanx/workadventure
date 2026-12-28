import { afterEach, describe, expect, it, vi } from "vitest";
import { mock } from "vitest-mock-extended";
import * as Sentry from "@sentry/node";
import type { JoinRoomFrontMessage, UserMovesMessage, ViewportMessage } from "@workadventure/messages";

vi.mock("../../src/pusher/enums/EnvironmentVariable", () => import("./mocks/pusherEnvironmentVariableMock"));
vi.mock("@sentry/node", () => ({
    captureException: vi.fn(),
}));

import { SocketManager } from "../../src/pusher/services/SocketManager";
import type { PusherWebSocket } from "../../src/pusher/services/PusherWebSocket";
import type { PusherRoom } from "../../src/pusher/models/PusherRoom";

const ROOM = "https://play.test/@/org/world/room";

describe("SocketManager error reporting", () => {
    afterEach(() => {
        vi.restoreAllMocks();
        vi.clearAllMocks();
    });

    function createClient(roomId = ROOM) {
        const socketData = {
            roomId,
            userUuid: "user-1",
            joinedRoom: false,
            spaces: new Set<string>(),
            currentChatRoomArea: [],
            backConnection: undefined,
        };
        return mock<PusherWebSocket>({
            getUserData: vi.fn().mockReturnValue(socketData),
        });
    }

    it("does not duplicate Sentry.captureException before throwing in handleJoinRoom when backConnection is missing", async () => {
        const manager = new SocketManager();
        const client = createClient();

        await expect(manager.handleJoinRoom(client, {} as JoinRoomFrontMessage)).rejects.toThrow(
            "Client has no back connection"
        );
        expect(Sentry.captureException).not.toHaveBeenCalled();
    });

    it("does not duplicate Sentry.captureException before throwing in handleUserMovesMessage when backConnection is missing", () => {
        const manager = new SocketManager();
        const client = createClient();

        expect(() => manager.handleUserMovesMessage(client, {} as UserMovesMessage)).toThrow(
            "Client has no back connection"
        );
        expect(Sentry.captureException).not.toHaveBeenCalled();
    });

    it("reports an Error instance to Sentry when handleViewport cannot find the room", () => {
        const manager = new SocketManager();
        const client = createClient();
        const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

        manager.handleViewport(client, {} as ViewportMessage);

        expect(errorSpy).toHaveBeenCalledTimes(1);
        expect(Sentry.captureException).toHaveBeenCalledTimes(1);
        const reported = vi.mocked(Sentry.captureException).mock.calls[0][0];
        expect(reported).toBeInstanceOf(Error);
        expect((reported as Error).message).toContain(ROOM);
    });

    it("wraps thrown errors in an Error with cause when room.setViewport fails", () => {
        const manager = new SocketManager();
        const client = createClient();
        const rootCause = new Error("viewport boom");
        const fakeRoom = mock<PusherRoom>({
            setViewport: vi.fn(() => {
                throw rootCause;
            }),
        });
        (manager as unknown as { rooms: Map<string, PusherRoom> }).rooms.set(ROOM, fakeRoom);
        const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

        manager.handleViewport(client, {} as ViewportMessage);

        expect(errorSpy).toHaveBeenCalledTimes(1);
        expect(Sentry.captureException).toHaveBeenCalledTimes(1);
        const reported = vi.mocked(Sentry.captureException).mock.calls[0][0];
        expect(reported).toBeInstanceOf(Error);
        expect((reported as Error).message).toContain("viewport boom");
        expect((reported as Error & { cause?: unknown }).cause).toBe(rootCause);
    });
});
