import type { NextFunction, Request, Response } from "express";
import { SignJWT } from "jose";
import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
    process.env.API_URL = "http://admin.test";
    process.env.MAP_STORAGE_API_TOKEN = "token";
    process.env.PUSHER_URL = "http://play.test";
    delete process.env.SECRET_KEY;
});

import { verifyJWT } from "../Services/VerifyJwt";

describe("verifyJWT", () => {
    it("fails closed when SECRET_KEY is not configured", async () => {
        const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
        const token = await new SignJWT({ wamUrl: "http://play.test/map.wam" })
            .setProtectedHeader({ alg: "HS256" })
            .sign(new TextEncoder().encode("any-non-empty-key-for-signing"));

        let statusCode = 200;
        let body = "";
        const req = {
            query: { token },
            headers: {},
            url: "/private/files/secret.pdf?token=" + token,
            protocol: "http",
            get: () => "map-storage.test",
        } as unknown as Request;
        const res = {
            status(code: number) {
                statusCode = code;
                return res;
            },
            send(payload: string) {
                body = payload;
                return res;
            },
        } as unknown as Response;
        const next: NextFunction = vi.fn();

        await verifyJWT(req, res, next);

        expect(next).not.toHaveBeenCalled();
        expect(statusCode).toBe(403);
        expect(body).toContain("Forbidden");
        expect(errorSpy).toHaveBeenCalledWith("SECRET_KEY is not configured for JWT verification");
        errorSpy.mockRestore();
    });
});
