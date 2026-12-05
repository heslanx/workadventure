import type { WAMFileFormat } from "@workadventure/map-editor";
import { runDrains } from "@workadventure/shared-utils/src/ShutdownDrains";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FileSystemInterface } from "../Upload/FileSystemInterface";

const { storage } = vi.hoisted(() => {
    process.env.API_URL = "http://admin.test";
    process.env.MAP_STORAGE_API_TOKEN = "token";
    process.env.PUSHER_URL = "http://play.test";

    const unsupported = (): never => {
        throw new Error("Not used by shutdown drain tests");
    };

    class DrainTestStorage implements FileSystemInterface {
        public readonly files = new Map<string, string>();
        public writeMode: "succeed" | "hold" = "succeed";
        private heldResolvers: (() => void)[] = [];

        public reset(): void {
            this.files.clear();
            this.writeMode = "succeed";
            this.heldResolvers = [];
        }

        public releaseHeldWrites(): void {
            for (const resolve of this.heldResolvers.splice(0)) {
                resolve();
            }
        }

        public readFileAsString(virtualPath: string): Promise<string> {
            const file = this.files.get(virtualPath);
            return file === undefined ? Promise.reject(new Error(`No file at ${virtualPath}`)) : Promise.resolve(file);
        }

        public writeStringAsFile(virtualPath: string, content: string): Promise<void> {
            if (this.writeMode === "hold") {
                return new Promise<void>((resolve) => {
                    this.heldResolvers.push(() => {
                        this.files.set(virtualPath, content);
                        resolve();
                    });
                });
            }
            this.files.set(virtualPath, content);
            return Promise.resolve();
        }

        public deleteFiles = unsupported;
        public deleteFilesExceptWAM = unsupported;
        public writeFile = unsupported;
        public exist = unsupported;
        public move = unsupported;
        public copy = unsupported;
        public serveStaticFile = unsupported;
        public listFiles = unsupported;
        public archiveDirectory = unsupported;
        public writeByteArrayAsFile = unsupported;
    }

    return { storage: new DrainTestStorage() };
});

vi.mock("../fileSystem", () => ({ fileSystem: storage }));

import { mapsManager } from "../MapsManager";

const DOMAIN = "play.test";
let mapCounter = 0;

function seedMap(): string {
    const key = `${DOMAIN}/drain-${++mapCounter}.wam`;
    storage.files.set(
        key,
        JSON.stringify({
            version: "1.0.0",
            mapUrl: "http://play.test/map.tmj",
            entities: {},
            areas: [],
            entityCollections: [],
        }),
    );
    return key;
}

async function editMap(mapKey: string, commandId: string): Promise<void> {
    await mapsManager.waitForLock(mapKey, async () => {
        const wamFile = await mapsManager.getOrLoadWamFile(mapKey);
        await mapsManager.executeCommand(mapKey, DOMAIN, {
            commandId,
            execute: () => {
                wamFile.getWam().metadata = { name: `edited by ${commandId}` };
                return Promise.resolve();
            },
        });
        mapsManager.addCommandToQueue(mapKey, { id: commandId, editMapMessage: undefined });
    });
}

function readStoredWam(mapKey: string): WAMFileFormat | undefined {
    const raw = storage.files.get(mapKey);
    return raw ? (JSON.parse(raw) as WAMFileFormat) : undefined;
}

describe("MapsManager shutdown drain", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.spyOn(console, "info").mockImplementation(() => undefined);
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        storage.reset();
    });

    afterEach(() => {
        mapsManager.stop();
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("flushes dirty WAM edits through runDrains without waiting for the 15s autosave interval", async () => {
        const mapKey = seedMap();
        await editMap(mapKey, "cmd-shutdown-1");
        expect(readStoredWam(mapKey)?.metadata).toBeUndefined();

        await runDrains(5_000);

        expect(readStoredWam(mapKey)?.metadata).toEqual({ name: "edited by cmd-shutdown-1" });
    });

    it("waits for an in-flight write and flushes edits that arrived while it was running", async () => {
        const mapKey = seedMap();
        await editMap(mapKey, "cmd-shutdown-1");
        storage.writeMode = "hold";
        await vi.advanceTimersByTimeAsync(15_000);
        storage.writeMode = "succeed";

        await editMap(mapKey, "cmd-shutdown-2");

        let finished = false;
        const draining = mapsManager.drain(5_000).then(() => {
            finished = true;
        });
        await vi.advanceTimersByTimeAsync(0);
        expect(finished).toBe(false);

        storage.releaseHeldWrites();
        await draining;

        expect(finished).toBe(true);
        expect(readStoredWam(mapKey)?.metadata).toEqual({ name: "edited by cmd-shutdown-2" });
    });
});
