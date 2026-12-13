import dns from "dns";
import dnsPromises from "dns/promises";
import http from "http";
import type { AddressInfo } from "net";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { mapFetcher } from "../src/MapFetcher";

// Security repro (local only): a public-looking host answers 302 -> an internal address.
// The test asserts the SAFE behavior: the internal server must never receive a request.
//
// Stubs (kept minimal, see the validation report for why they do not invalidate the result):
// - dnsPromises.lookup is what isLocalUrl() uses. We make the attacker host name resolve to a public address (51.12.42.42)
//   for that check only, so the first URL passes the "is it local?" check exactly as a real public host would.
// - dns.lookup is what the socket layer uses. We map the same attacker host name to 127.0.0.1 so the request reaches
//   the stub server that plays the attacker host. Only that one host name is rewritten.
// The redirect target is a raw IP literal (127.0.0.1:<port>): no DNS is involved on hop 2, nothing is stubbed there.

const ATTACKER_HOST = "public-attacker.example";

describe("MapFetcher redirect SSRF (security repro)", () => {
    let attacker: http.Server;
    let internal: http.Server;
    let internalHits: string[] = [];
    let attackerHits = 0;

    beforeAll(async () => {
        internal = http.createServer((req, res) => {
            internalHits.push(`${req.method} ${req.url}`);
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ secret: "internal-only" }));
        });
        await new Promise<void>((resolve) => internal.listen(0, "127.0.0.1", resolve));
        const internalPort = (internal.address() as AddressInfo).port;

        attacker = http.createServer((req, res) => {
            attackerHits++;
            res.statusCode = 302;
            res.setHeader("location", `http://127.0.0.1:${internalPort}/internal-secret`);
            res.end();
        });
        await new Promise<void>((resolve) => attacker.listen(0, "127.0.0.1", resolve));
    });

    afterAll(async () => {
        await new Promise((resolve) => attacker.close(resolve));
        await new Promise((resolve) => internal.close(resolve));
    });

    afterEach(() => {
        vi.restoreAllMocks();
        internalHits = [];
        attackerHits = 0;
    });

    it("does not reach an internal server through a redirect from a public host", async () => {
        const realPromisesLookup = dnsPromises.lookup.bind(dnsPromises);
        vi.spyOn(dnsPromises, "lookup").mockImplementation(((hostname: string, options: unknown) => {
            if (hostname === ATTACKER_HOST) {
                return Promise.resolve([{ address: "51.12.42.42", family: 4 }]);
            }
            return realPromisesLookup(hostname, options as never);
        }) as never);

        const realLookup = dns.lookup;
        vi.spyOn(dns, "lookup").mockImplementation(((hostname: string, options: unknown, callback: unknown) => {
            if (hostname === ATTACKER_HOST) {
                const cb = (typeof options === "function" ? options : callback) as (...args: unknown[]) => void;
                const wantsAll = typeof options === "object" && options !== null && (options as { all?: boolean }).all;
                if (wantsAll) {
                    cb(null, [{ address: "127.0.0.1", family: 4 }]);
                } else {
                    cb(null, "127.0.0.1", 4);
                }
                return undefined;
            }
            return (realLookup as (...args: unknown[]) => unknown)(hostname, options, callback);
        }) as never);

        const attackerPort = (attacker.address() as AddressInfo).port;
        const url = `http://${ATTACKER_HOST}:${attackerPort}/map.json`;

        // Same flags as an untrusted caller: no internalUrl, canLoadLocalUrl=false, storeVariableForLocalMaps=false
        await expect(mapFetcher.isLocalUrl(url)).resolves.toBe(false);
        const outcome = await mapFetcher.fetchFile(url, false, false).then(
            (r) => ({ ok: true as const, data: r.data }),
            (e: unknown) => ({ ok: false as const, error: String(e) }),
        );

        // Evidence line for the report
        console.log(
            `[repro:C01-1] attackerHits=${attackerHits} internalHits=${JSON.stringify(internalHits)} outcome=${JSON.stringify(outcome)}`,
        );

        expect(attackerHits).toBeGreaterThanOrEqual(1); // the first hop really happened (test is wired correctly)
        expect(internalHits).toEqual([]);
        expect(outcome.ok).toBe(false);
    });
});
