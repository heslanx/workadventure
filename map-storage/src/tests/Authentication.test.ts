import type { Request, Response, NextFunction } from "express";
import { describe, expect, it, vi, afterEach } from "vitest";

vi.hoisted(() => {
    process.env.API_URL = "http://admin.test";
    process.env.MAP_STORAGE_API_TOKEN = "token";
    process.env.PUSHER_URL = "http://play.test";
    process.env.ENABLE_BEARER_AUTHENTICATION = "true";
    process.env.AUTHENTICATION_TOKEN = "super-secret-bearer-token-123";
});

import passport from "passport";
import { passportAuthenticator, passportStrategies } from "../Services/Authentication";

for (const strategy of passportStrategies) {
    passport.use(strategy);
}

describe("map-storage Authentication", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("authenticates valid bearer tokens without logging raw tokens", async () => {
        const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
        const token = "super-secret-bearer-token-123";
        const next = vi.fn();
        let ended = false;

        await new Promise<void>((resolve) => {
            const req = {
                headers: { authorization: `Bearer ${token}` },
                query: {},
                body: {},
            } as unknown as Request;
            const res = {
                statusCode: 200,
                setHeader: vi.fn(),
                end: () => {
                    ended = true;
                    resolve();
                },
            } as unknown as Response;
            const onNext: NextFunction = (err?: unknown) => {
                next(err);
                resolve();
            };
            passportAuthenticator(req, res, onNext);
        });

        expect(ended).toBe(false);
        expect(next).toHaveBeenCalledOnce();
        expect(next).toHaveBeenCalledWith(undefined);
        const loggedText = infoSpy.mock.calls.flat().map(String).join(" ");
        expect(loggedText).not.toContain(token);
    });
});
