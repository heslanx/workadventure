import { describe, expect, it, vi } from "vitest";
import { mock } from "vitest-mock-extended";
import {
    SetPlayerDetailsMessage,
    PlayerDetailsUpdatedMessage,
    UserJoinedZoneMessage,
    type WokaList,
} from "@workadventure/messages";

vi.mock("../../src/pusher/enums/EnvironmentVariable", () => import("./mocks/pusherEnvironmentVariableMock"));

import { resolveAvatarTextures } from "../../src/pusher/services/AvatarUpdate";
import { SocketManager } from "../../src/pusher/services/SocketManager";
import { WokaService } from "../../src/pusher/services/WokaService";
import { Zone, type ZoneEventListener } from "../../src/pusher/models/Zone";
import type { PusherWebSocket } from "../../src/pusher/services/PusherWebSocket";

const catalog: WokaList = {
    body: { collections: [{ name: "Body", textures: [{ id: "body", name: "Body", url: "/body.png" }] }] },
    hair: { collections: [{ name: "Hair", textures: [{ id: "hair", name: "Hair", url: "/hair.png" }] }] },
};

describe("avatar update", () => {
    it("resolves IDs in layer order and rejects unknown, duplicate, or oversized selections", () => {
        expect(resolveAvatarTextures(["hair", "body"], catalog)).toEqual([
            { id: "hair", url: "/hair.png" },
            { id: "body", url: "/body.png" },
        ]);
        expect(resolveAvatarTextures(["https://evil.example/x"], catalog)).toBeUndefined();
        expect(resolveAvatarTextures(["body", "body"], catalog)).toBeUndefined();
        expect(resolveAvatarTextures(Array(8).fill("body"), catalog)).toBeUndefined();
        expect(resolveAvatarTextures(["body"], undefined)).toBeUndefined();
    });

    it("forwards catalog URLs and acknowledges valid updates, while rejecting forged IDs", async () => {
        const service = vi
            .spyOn(WokaService, "current")
            .mockReturnValue({ getWokaList: vi.fn().mockResolvedValue(catalog) });
        const data = {
            userId: 42,
            userUuid: "user",
            roomId: "room",
            spaces: new Set<string>(),
            backConnection: { write: vi.fn() },
            characterTextures: [],
        };
        const emitInBatch = vi.fn();
        const client = mock<PusherWebSocket>({ getUserData: vi.fn().mockReturnValue(data), emitInBatch });
        const manager = new SocketManager();
        const request = (textureIds: string[]) =>
            SetPlayerDetailsMessage.fromPartial({
                setVariable: {
                    name: "konclui.avatar",
                    value: JSON.stringify({ requestId: "request", textureIds, url: "https://evil.example/x" }),
                },
            });
        await manager.handleSetPlayerDetails(client, request(["body"]));
        expect(data.characterTextures).toEqual([{ id: "body", url: "/body.png" }]);
        expect(data.backConnection.write).toHaveBeenCalledOnce();
        const forwarded = data.backConnection.write.mock.calls[0][0].message.setPlayerDetailsMessage.setVariable;
        expect(JSON.parse(forwarded.value)).toEqual([{ id: "body", url: "/body.png" }]);
        expect(forwarded.public).toBe(true);
        expect(emitInBatch).toHaveBeenCalledOnce();
        await manager.handleSetPlayerDetails(client, request(["https://evil.example/x"]));
        expect(data.backConnection.write).toHaveBeenCalledOnce();
        expect(data.characterTextures).toEqual([{ id: "body", url: "/body.png" }]);
        expect(emitInBatch).toHaveBeenCalledTimes(2);
        service.mockRestore();
    });
    it("resolves remote snapshots using the sender catalog and ignores supplied URLs", async () => {
        const getWokaList = vi.fn().mockResolvedValue(catalog);
        const service = vi.spyOn(WokaService, "current").mockReturnValue({ getWokaList });
        const manager = new SocketManager();
        const events = {
            onUserEnters: vi.fn(),
            onUserAvatarUpdate: vi.fn(),
            resolveUserAvatar: manager.resolveUserAvatar.bind(manager),
        };
        const watcher = mock<PusherWebSocket>({
            getUserData: vi.fn().mockReturnValue({
                userId: 1,
                roomId: "room",
                listenedZones: new Set<string>(),
            }),
        });
        const zone = new Zone(events as unknown as ZoneEventListener, 0, 0);
        zone.startListening(watcher);
        zone.handleUserJoinedZone(
            UserJoinedZoneMessage.fromPartial({
                userId: 2,
                userUuid: "sender",
                position: { x: 0, y: 0 },
                characterTextures: [{ id: "body", url: "/old.png" }],
                variables: { "konclui.avatar": JSON.stringify([{ id: "hair", url: "https://evil.example/texture" }]) },
            }),
        );
        await vi.waitFor(() => expect(events.onUserAvatarUpdate).toHaveBeenCalledOnce());
        expect(getWokaList).toHaveBeenCalledWith("room", "sender");
        const descriptor = events.onUserAvatarUpdate.mock.calls[0][0];
        expect(descriptor.toUserJoinedMessage().characterTextures).toEqual([{ id: "hair", url: "/hair.png" }]);
        service.mockRestore();
    });
    it("does not let an invalid newer update suppress an earlier valid resolution", async () => {
        let finishFirst: (value: { id: string; url: string }[] | undefined) => void = () => undefined;
        const resolveUserAvatar = vi
            .fn()
            .mockImplementationOnce(
                () =>
                    new Promise((resolve) => {
                        finishFirst = resolve;
                    }),
            )
            .mockResolvedValueOnce(undefined);
        const events = {
            onUserEnters: vi.fn(),
            onPlayerDetailsUpdated: vi.fn(),
            onUserAvatarUpdate: vi.fn(),
            resolveUserAvatar,
        };
        const watcher = mock<PusherWebSocket>({
            getUserData: vi.fn().mockReturnValue({ userId: 1, roomId: "room", listenedZones: new Set<string>() }),
        });
        const zone = new Zone(events as unknown as ZoneEventListener, 0, 0);
        zone.startListening(watcher);
        zone.handleUserJoinedZone(
            UserJoinedZoneMessage.fromPartial({ userId: 2, userUuid: "sender", position: { x: 0, y: 0 } }),
        );
        const update = (id: string) =>
            PlayerDetailsUpdatedMessage.fromPartial({
                userId: 2,
                details: {
                    setVariable: {
                        name: "konclui.avatar",
                        value: JSON.stringify([{ id, url: "https://evil.example" }]),
                        public: true,
                    },
                },
            });
        zone.handlePlayerDetailsUpdated(update("hair"));
        zone.handlePlayerDetailsUpdated(update("unknown"));
        await Promise.resolve();
        finishFirst([{ id: "hair", url: "/hair.png" }]);
        await vi.waitFor(() => expect(events.onUserAvatarUpdate).toHaveBeenCalledOnce());
        expect(events.onUserAvatarUpdate.mock.calls[0][0].toUserJoinedMessage().characterTextures).toEqual([
            { id: "hair", url: "/hair.png" },
        ]);
    });
});
