import crypto from "crypto";
import http from "http";
import type { AddressInfo } from "net";
import express from "express";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
    process.env.API_URL = "http://admin.test";
    process.env.MAP_STORAGE_API_TOKEN = "throwaway-token";
    process.env.PUSHER_URL = "http://play.test";
    process.env.ENABLE_BEARER_AUTHENTICATION = "true";
    process.env.AUTHENTICATION_TOKEN = "throwaway-valid-bearer-token-aaa111";
    process.env.ENABLE_BASIC_AUTHENTICATION = "true";
    process.env.AUTHENTICATION_USER = "admin-user";
    process.env.AUTHENTICATION_PASSWORD = "throwaway-basic-password-xyz";
});

import passport from "passport";
import { passportAuthenticator, passportStrategies } from "../Services/Authentication";

// Security repro (local only): the raw bearer token must not reach the process output, for a valid or an invalid attempt.

describe("map-storage bearer authentication logging (security repro)", () => {
    let server: http.Server;
    let port: number;
    const captured: string[] = [];

    beforeAll(async () => {
        for (const strategy of passportStrategies) {
            passport.use(strategy);
        }
        for (const method of ["log", "info", "warn", "error", "debug"] as const) {
            vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
                captured.push(args.map(String).join(" "));
            });
        }
        const app = express();
        app.use(passportAuthenticator);
        app.get("/ok", (_req, res) => {
            res.send("ok");
        });
        server = http.createServer(app);
        await new Promise<void>((resolve) => {
            server.listen(0, "127.0.0.1", () => resolve());
        });
        port = (server.address() as AddressInfo).port;
    });

    afterAll(async () => {
        vi.restoreAllMocks();
        await new Promise<void>((resolve) => {
            server.close(() => resolve());
        });
    });

    it.each([
        ["valid", "throwaway-valid-bearer-token-aaa111", 200],
        ["invalid", "throwaway-WRONG-bearer-token-bbb222", 401],
        ["unequal-length", "short", 401],
    ])("does not write a %s bearer token to console output and uses timingSafeEqual", async (_label, token, expectedStatus) => {
        const timingSpy = vi.spyOn(crypto, "timingSafeEqual");
        const res = await fetch(`http://127.0.0.1:${port}/ok`, { headers: { authorization: `Bearer ${token}` } });
        expect(res.status).toBe(expectedStatus);
        expect(timingSpy).toHaveBeenCalled();
        timingSpy.mockRestore();
        const leaked = captured.some((line) => line.includes(token));
        process.stdout.write(`[repro:C02a-6] ${_label} token attempt -> status=${res.status} tokenInLogs=${leaked}\n`);
        expect(leaked).toBe(false);
    });

    it.each([
        ["valid", "admin-user", "throwaway-basic-password-xyz", 200],
        ["invalid-unequal", "admin-user", "wrong", 401],
        ["empty-password", "admin-user", "", 401],
    ])("handles %s basic auth with timingSafeEqual and zero log leakage", async (_label, user, pass, expectedStatus) => {
        const timingSpy = vi.spyOn(crypto, "timingSafeEqual");
        const encoded = Buffer.from(`${user}:${pass}`).toString("base64");
        const res = await fetch(`http://127.0.0.1:${port}/ok`, { headers: { authorization: `Basic ${encoded}` } });
        expect(res.status).toBe(expectedStatus);
        if (pass.length > 0) {
            expect(timingSpy).toHaveBeenCalled();
        }
        timingSpy.mockRestore();
        const leaked = pass.length > 0 && captured.some((line) => line.includes(pass));
        process.stdout.write(`[repro:C02a-6] basic ${_label} -> status=${res.status} passInLogs=${leaked}\n`);
        expect(leaked).toBe(false);
    });

    it.each([
        ["missing", undefined],
        ["empty", ""],
        ["whitespace-only", "   "],
    ])("fails closed at startup when AUTHENTICATION_TOKEN is %s", async (_label, tokenValue) => {
        vi.resetModules();
        vi.doMock("axios-cache-interceptor", () => ({ setupCache: (x: unknown) => x }));
        vi.stubEnv("AUTHENTICATION_TOKEN", tokenValue);
        vi.stubEnv("AUTHENTICATION_VALIDATOR_URL", undefined);
        vi.stubEnv("ENABLE_BASIC_AUTHENTICATION", "false");
        try {
            await expect(import("../Services/Authentication")).rejects.toThrow(
                "Missing AUTHENTICATION_TOKEN or AUTHENTICATION_VALIDATOR_URL environment variables",
            );
        } finally {
            vi.doUnmock("axios-cache-interceptor");
            vi.unstubAllEnvs();
        }
    });

    it.each([
        ["missing", undefined],
        ["empty", ""],
        ["whitespace-only", "   "],
    ])("fails closed at startup when AUTHENTICATION_PASSWORD is %s", async (_label, passValue) => {
        vi.resetModules();
        vi.doMock("axios-cache-interceptor", () => ({ setupCache: (x: unknown) => x }));
        vi.stubEnv("AUTHENTICATION_PASSWORD", passValue);
        vi.stubEnv("ENABLE_BEARER_AUTHENTICATION", "false");
        try {
            await expect(import("../Services/Authentication")).rejects.toThrow(
                "Missing AUTHENTICATION_PASSWORD environment variable",
            );
        } finally {
            vi.doUnmock("axios-cache-interceptor");
            vi.unstubAllEnvs();
        }
    });
});
