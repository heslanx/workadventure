import http from "http";
import dns from "dns";
import dnsPromises from "dns/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { mapFetcher } from "../src/MapFetcher";
import { LocalUrlError } from "../src/LocalUrlError";

describe("MapFetcher DNS rebinding security repro", () => {
    let localServer: http.Server;
    let localPort: number;
    let localHits = 0;

    beforeAll(async () => {
        localServer = http.createServer((_req, res) => {
            localHits += 1;
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ secret: "internal-metadata" }));
        });
        await new Promise<void>((resolve) => {
            localServer.listen(0, "127.0.0.1", () => {
                const address = localServer.address();
                if (address && typeof address !== "string") {
                    localPort = address.port;
                }
                resolve();
            });
        });
    });

    afterAll(async () => {
        await new Promise<void>((resolve, reject) => {
            localServer.close((err) => (err ? reject(err) : resolve()));
        });
    });

    beforeEach(() => {
        localHits = 0;
        vi.restoreAllMocks();
    });

    it("blocks DNS rebinding where first lookup returns public IP and socket lookup returns 127.0.0.1", async () => {
        vi.spyOn(dnsPromises, "lookup").mockResolvedValue([
            { address: "51.12.42.42", family: 4 },
        ] as Awaited<ReturnType<typeof dnsPromises.lookup>>);

        const dnsLookupSpy = vi.spyOn(dns, "lookup").mockImplementation(((_hostname: string, options: unknown, callback?: unknown) => {
            const cb = (typeof options === "function" ? options : callback) as (
                err: NodeJS.ErrnoException | null,
                address: string | dns.LookupAddress[],
                family?: number,
            ) => void;
            if (typeof options === "object" && options !== null && "all" in options && (options as { all?: boolean }).all) {
                cb(null, [{ address: "127.0.0.1", family: 4 }]);
                return;
            }
            cb(null, "127.0.0.1", 4);
        }) as typeof dns.lookup);

        const url = `http://rebind.example.com:${localPort}/secret.json`;

        let outcome: "fetched_local" | "network_error" | "blocked" = "network_error";
        try {
            await mapFetcher.fetchFile(url, false, false);
            outcome = "fetched_local";
        } catch (err) {
            if (err instanceof LocalUrlError) {
                outcome = "blocked";
            }
        }

        console.log(`[repro:dns-rebinding] outcome=${outcome} localHits=${localHits} dnsLookupCalls=${dnsLookupSpy.mock.calls.length}`);
        expect(localHits).toBe(0);
        expect(dnsLookupSpy).not.toHaveBeenCalled();
        expect(outcome).not.toBe("fetched_local");
    });
});
