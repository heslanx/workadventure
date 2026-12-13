import http from "http";
import type { AddressInfo } from "net";
import express from "express";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("../../src/pusher/enums/EnvironmentVariable", () => ({
    OPID_CLIENT_ISSUER: "https://idp.example",
}));

const checkTokenAuth = vi.fn();
vi.mock("../../src/pusher/services/OpenIDClient", () => ({
    openIDClient: { checkTokenAuth: (...args: unknown[]) => checkTokenAuth(...args) },
}));

import { OpenIdProfileController } from "../../src/pusher/controllers/OpenIdProfileController";

// Security repro (local only): real Express app + real controller. Only the identity provider call is stubbed: it
// returns the profile an attacker-controlled account would have (markup in name/email, javascript: picture URL).

describe("OpenIdProfileController (security repro)", () => {
    let server: http.Server;
    let port: number;

    beforeAll(async () => {
        const app = express();
        new OpenIdProfileController(app);
        server = http.createServer(app);
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        port = (server.address() as AddressInfo).port;
    });

    afterAll(async () => {
        await new Promise((resolve) => server.close(resolve));
    });

    async function getProfileHtml(): Promise<string> {
        const res = await fetch(`http://127.0.0.1:${port}/profile?accessToken=throwaway`);
        return await res.text();
    }

    it("escapes markup in name and email", async () => {
        checkTokenAuth.mockResolvedValue({
            name: "<img src=x onerror=alert(1)>",
            email: "</p><script>alert(2)</script>",
            profile: undefined,
            tags: undefined,
        });
        const html = await getProfileHtml();
        console.log(
            `[repro:C01-4a] rawImgTag=${html.includes("<img src=x onerror=alert(1)>")} rawScript=${html.includes("<script>alert(2)</script>")}`,
        );
        expect(html).not.toContain("<img src=x onerror=alert(1)>");
        expect(html).not.toContain("<script>alert(2)</script>");
        expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    });

    it("escapes markup in tags", async () => {
        checkTokenAuth.mockResolvedValue({
            name: "n",
            email: "e",
            profile: undefined,
            tags: ["<b onmouseover=alert(3)>"],
        });
        const html = await getProfileHtml();
        expect(html).not.toContain("<b onmouseover=alert(3)>");
    });

    it("refuses a javascript: picture URL", async () => {
        checkTokenAuth.mockResolvedValue({ name: "n", email: "e", profile: "javascript:alert(4)", tags: undefined });
        const html = await getProfileHtml();
        console.log(`[repro:C01-4b] javascriptUrlInImgSrc=${html.includes('src="javascript:alert(4)"')}`);
        expect(html).not.toContain("javascript:");
    });

    it("does not let a picture URL break out of the src attribute", async () => {
        checkTokenAuth.mockResolvedValue({
            name: "n",
            email: "e",
            profile: 'https://x.example/a.png" onerror="alert(5)',
            tags: undefined,
        });
        const html = await getProfileHtml();
        console.log(`[repro:C01-4c] attributeBreakout=${html.includes('" onerror="alert(5)')}`);
        expect(html).not.toContain('" onerror="alert(5)');
    });
});
