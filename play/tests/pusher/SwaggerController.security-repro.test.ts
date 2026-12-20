import http from "http";
import net from "net";
import type { AddressInfo } from "net";
import express from "express";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("../../src/pusher/enums/EnvironmentVariable", () => import("./mocks/pusherEnvironmentVariableMock"));

import { SwaggerController } from "../../src/pusher/controllers/SwaggerController";

// Security repro (local only): real Express app on 127.0.0.1, raw HTTP requests over a TCP socket so that no client
// normalizes the path. The route resolves "../node_modules/swagger-ui-dist" relative to the cwd, which is play/
// when the tests run from the play package (as the controller expects in production too).

function rawGet(port: number, target: string): Promise<{ status: number; body: string }> {
    return new Promise((resolve, reject) => {
        const socket = net.connect(port, "127.0.0.1", () => {
            socket.write(`GET ${target} HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n`);
        });
        let data = "";
        socket.on("data", (chunk) => (data += chunk.toString("utf8")));
        socket.on("end", () => {
            const [head, ...rest] = data.split("\r\n\r\n");
            const status = Number(head.split(" ")[1]);
            resolve({ status, body: rest.join("\r\n\r\n") });
        });
        socket.on("error", reject);
    });
}

describe("SwaggerController static route (security repro)", () => {
    let server: http.Server;
    let port: number;

    beforeAll(async () => {
        const app = express();
        new SwaggerController(app);
        server = http.createServer(app);
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        port = (server.address() as AddressInfo).port;
    });

    afterAll(async () => {
        await new Promise((resolve) => server.close(resolve));
    });

    it("serves a legitimate swagger-ui-dist file (sanity)", async () => {
        const res = await rawGet(port, "/swagger-ui/swagger-ui.css");
        expect(res.status).toBe(200);
    });

    // Both targets end in an allowed extension (.json). "../../package.json" from node_modules/swagger-ui-dist is the
    // repo root package.json, which is outside swagger-ui-dist.
    it.each([
        ["raw dot-dot", "/swagger-ui/../../package.json"],
        ["encoded dot-dot (%2e%2e)", "/swagger-ui/%2e%2e/%2e%2e/package.json"],
        ["encoded slash (..%2f)", "/swagger-ui/..%2f..%2fpackage.json"],
        ["backslash (..\\)", "/swagger-ui/..\\..\\package.json"],
        ["encoded backslash (%5c)", "/swagger-ui/..%5c..%5cpackage.json"],
        ["double-encoded (%252e%252e)", "/swagger-ui/%252e%252e/%252e%252e/package.json"],
        ["null byte (%00)", "/swagger-ui/swagger-ui.css%00.json"],
        ["sibling-prefix confusion", "/swagger-ui/../swagger-ui-dist-evil/package.json"],
    ])("does not serve a file outside swagger-ui-dist: %s", async (_label, target) => {
        const res = await rawGet(port, target);
        const leaked = res.body.includes('"name": "workadventure"');
        console.log(`[repro:C01-3] ${target} -> status=${res.status} leakedRootPackageJson=${leaked}`);
        expect(leaked).toBe(false);
        expect(res.status).not.toBe(200);
    });
});
