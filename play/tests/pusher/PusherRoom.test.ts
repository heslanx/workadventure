import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { type BatchToPusherRoomMessage, PusherToFrontWebSocketMessage, SubMessage } from "@workadventure/messages";

vi.mock("../../src/pusher/enums/EnvironmentVariable", () => import("./mocks/pusherEnvironmentVariableMock"));

import { PusherRoom } from "../../src/pusher/models/PusherRoom";
import { apiClientRepository } from "../../src/pusher/services/ApiClientRepository";
import { PusherWebSocket, type RawSocket } from "../../src/pusher/services/PusherWebSocket";
import type { ZoneEventListener } from "../../src/pusher/models/Zone";

describe("PusherRoom.isEmpty", () => {
    it("is not empty while a joined socket has not sent its viewport yet", () => {
        const room = new PusherRoom("/_/global/map.example.com/map.tmj", {} as ZoneEventListener);
        const socket = {
            getUserData: () => ({ listenedZones: new Set<string>(), pusherRoom: undefined }),
        } as unknown as PusherWebSocket;

        expect(room.isEmpty()).toBe(true);

        // Joined, but the first viewport (and therefore the first zone) has not arrived yet.
        room.join(socket);
        expect(room.isEmpty()).toBe(false);

        room.leave(socket);
        expect(room.isEmpty()).toBe(true);
    });
});

describe("PusherRoom broadcast encodeOnce sharing", () => {
    it("encodes areaPropertyVariableMessage once when broadcasting to 100 listeners", async () => {
        const stream = Object.assign(new EventEmitter(), {
            write: vi.fn(),
            end: vi.fn(),
        });
        const getClientSpy = vi.spyOn(apiClientRepository, "getClient").mockResolvedValue({
            listenRoom: () => stream,
        } as never);

        const room = new PusherRoom("/_/global/map.example.com/map.tmj", {
            onUserEnters: vi.fn(),
            onUserMoves: vi.fn(),
            onUserLeaves: vi.fn(),
            onGroupEnters: vi.fn(),
            onGroupMoves: vi.fn(),
            onGroupLeaves: vi.fn(),
            onGroupUsersUpdated: vi.fn(),
            onEmote: vi.fn(),
            onError: vi.fn(),
            onPlayerDetailsUpdated: vi.fn(),
        });
        await room.init();

        const framesBySocket: Uint8Array[][] = [];
        const sockets: PusherWebSocket[] = [];
        for (let i = 0; i < 100; i++) {
            const frames: Uint8Array[] = [];
            framesBySocket.push(frames);
            const userData = {
                userId: i + 1,
                userUuid: `uuid-${i + 1}`,
                tabId: `tab-${i + 1}`,
                connectionId: `conn-${i + 1}`,
                listenedZones: new Set<string>(),
                viewport: { left: 0, right: 0, top: 0, bottom: 0 },
                pusherRoom: undefined as PusherRoom | undefined,
            };
            const raw = {
                send: (payload: Uint8Array) => {
                    frames.push(Uint8Array.from(payload));
                    return 1;
                },
                ping: () => 1,
                end: () => undefined,
                getBufferedAmount: () => 0,
                getUserData: () => userData,
            } as unknown as RawSocket;
            const socket = new PusherWebSocket(raw);
            sockets.push(socket);
            room.join(socket);
        }

        const encodeSpy = vi.spyOn(SubMessage, "encode");
        const batch: BatchToPusherRoomMessage = {
            payload: [
                {
                    message: {
                        $case: "areaPropertyVariableMessage",
                        areaPropertyVariableMessage: {
                            areaId: "booth-1",
                            propertyId: "prop-1",
                            key: "maxUsersReached",
                            value: "true",
                        },
                    },
                },
            ],
        };
        stream.emit("data", batch);

        for (const socket of sockets) {
            socket.flushBatch();
        }

        expect(encodeSpy).toHaveBeenCalledTimes(1);
        for (const frames of framesBySocket) {
            expect(frames).toHaveLength(1);
            const decoded = PusherToFrontWebSocketMessage.decode(frames[0]);
            expect(decoded.message?.message).toMatchObject({
                $case: "batchMessage",
                batchMessage: {
                    payload: [
                        {
                            message: {
                                $case: "areaPropertyVariableMessage",
                                areaPropertyVariableMessage: {
                                    areaId: "booth-1",
                                    propertyId: "prop-1",
                                    key: "maxUsersReached",
                                    value: "true",
                                },
                            },
                        },
                    ],
                },
            });
        }

        for (const socket of sockets) {
            room.leave(socket);
            socket.end(1000, "done");
        }
        getClientSpy.mockRestore();
        encodeSpy.mockRestore();
    });
});
