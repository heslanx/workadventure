import { describe, expect, it, vi } from "vitest";
import type { Application, Request, Response } from "express";

vi.mock("../../src/pusher/enums/EnvironmentVariable", () => import("./mocks/pusherEnvironmentVariableMock"));

import { SwaggerController } from "../../src/pusher/controllers/SwaggerController";

type Handler = (req: Request, res: Response) => void;

function setupSwaggerStaticHandler(): Handler {
    const routes = new Map<string, Handler>();
    const app = {
        get: (routePath: string, handler: Handler) => routes.set(routePath, handler),
    } as unknown as Application;
    new SwaggerController(app);
    const handler = routes.get("/swagger-ui/{*splat}");
    if (!handler) {
        throw new Error("Missing /swagger-ui/{*splat} route");
    }
    return handler;
}

describe("SwaggerController static asset route", () => {
    it("rejects directory traversal paths outside swagger-ui-dist", () => {
        const handler = setupSwaggerStaticHandler();
        let statusCode = 200;
        let body: unknown;

        const req = {
            method: "GET",
            path: "/swagger-ui/../../package.json",
            originalUrl: "/swagger-ui/../../package.json",
            ip: "127.0.0.1",
        } as unknown as Request;

        const res = {
            status(code: number) {
                statusCode = code;
                return res;
            },
            send(payload: unknown) {
                body = payload;
                return res;
            },
            type() {
                return res;
            },
        } as unknown as Response;

        handler(req, res);

        expect(statusCode).toBe(404);
        expect(body).toBe("");
    });
});
