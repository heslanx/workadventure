import fs from "fs";
import type { AddressInfo } from "net";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { MapListService } from "../../Services/MapListService";
import type { FileSystemInterface } from "../FileSystemInterface";
import { UploadController } from "../UploadController";

vi.mock("../../Services/Authentication", () => ({
    passportAuthenticator: (_req: Request, _res: Response, next: NextFunction) => {
        next();
    },
}));

vi.mock("../../Services/UploadDetector", () => ({
    uploadDetector: {
        refresh: vi.fn().mockResolvedValue(undefined),
    },
}));

describe("UploadController temporary file cleanup", () => {
    let baseUrl: string;
    let server: ReturnType<express.Express["listen"]>;

    beforeAll(async () => {
        const app = express();
        const fileSystem = {
            writeStringAsFile: vi.fn().mockResolvedValue(undefined),
            writeByteArrayAsFile: vi.fn().mockResolvedValue(undefined),
            readFileAsString: vi.fn().mockResolvedValue("{}"),
            exist: vi.fn().mockResolvedValue(false),
            listFiles: vi.fn().mockResolvedValue([]),
            deleteFiles: vi.fn().mockResolvedValue(undefined),
            archiveDirectory: vi.fn(),
            copyFile: vi.fn().mockResolvedValue(undefined),
            moveFile: vi.fn().mockResolvedValue(undefined),
            getSize: vi.fn().mockResolvedValue(0),
        } as unknown as FileSystemInterface;

        const mapListService = {
            generateCacheFile: vi.fn().mockResolvedValue(undefined),
            updateWAMFileInCache: vi.fn().mockResolvedValue(undefined),
            deleteWAMFileInCache: vi.fn().mockResolvedValue(undefined),
        } as unknown as MapListService;

        new UploadController(app, fileSystem, mapListService);

        await new Promise<void>((resolve) => {
            server = app.listen(0, "127.0.0.1", () => {
                const addr = server.address() as AddressInfo;
                baseUrl = `http://127.0.0.1:${addr.port}`;
                resolve();
            });
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    afterAll(async () => {
        await new Promise<void>((resolve, reject) => {
            server.close((err) => {
                if (err) {
                    reject(err);
                    return;
                }
                resolve();
            });
        });
    });

    it("deletes the temporary file when POST /upload is rejected with 400", async () => {
        const unlinkSpy = vi.spyOn(fs, "unlink");

        const form = new FormData();
        form.append("directory", "../elsewhere");
        form.append("file", new Blob(["dummy zip"]), "maps.zip");

        const response = await fetch(`${baseUrl}/upload`, {
            method: "POST",
            body: form,
        });

        expect(response.status).toBe(400);
        await vi.waitFor(() => {
            expect(unlinkSpy).toHaveBeenCalledTimes(1);
        });
    });

    it("deletes the temporary file when POST /upload fails with 500", async () => {
        const unlinkSpy = vi.spyOn(fs, "unlink");

        const form = new FormData();
        form.append("directory", "/test-dir");
        form.append("file", new Blob(["not a zip"]), "maps.zip");

        const response = await fetch(`${baseUrl}/upload`, {
            method: "POST",
            body: form,
        });

        expect(response.status).toBe(500);
        await vi.waitFor(() => {
            expect(unlinkSpy).toHaveBeenCalledTimes(1);
        });
    });

    it("deletes the temporary file when PUT /test.wam is rejected with 400", async () => {
        const unlinkSpy = vi.spyOn(fs, "unlink");

        const form = new FormData();
        form.append("file", new Blob(["{ invalid json"]), "test.wam");

        const response = await fetch(`${baseUrl}/test.wam`, {
            method: "PUT",
            body: form,
        });

        expect(response.status).toBe(400);
        await vi.waitFor(() => {
            expect(unlinkSpy).toHaveBeenCalledTimes(1);
        });
    });
});
