import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";

const { toasts } = vi.hoisted(() => ({
    toasts: { addToast: vi.fn(), removeToast: vi.fn() },
}));

vi.mock("../Stores/ToastStoreSingleton", () => ({ toastStore: toasts }));
vi.mock("../Components/Toasts/ConnectionIssueToast.svelte", () => ({ default: {} }));
vi.mock("../Enum/ComputedConst", () => ({ ABSOLUTE_PUSHER_URL: "https://play.example.com/" }));

import { MAX_RETRIES, axiosWithRetry } from "./AxiosUtils";

const unreachable = (config: InternalAxiosRequestConfig) => new AxiosError("Network Error", "ERR_NETWORK", config);

describe("axiosWithRetry", () => {
    const adapter = vi.fn();
    const originalAdapter = axiosWithRetry.defaults.adapter;

    beforeEach(() => {
        vi.useFakeTimers();
        vi.spyOn(console, "info").mockImplementation(() => {});
        // The worst case of the retry delays: the full 20 % of jitter on each wait.
        vi.spyOn(Math, "random").mockReturnValue(1);
        axiosWithRetry.defaults.adapter = adapter;
    });

    afterEach(() => {
        axiosWithRetry.defaults.adapter = originalAdapter;
        vi.useRealTimers();
        vi.restoreAllMocks();
        vi.clearAllMocks();
        adapter.mockReset();
    });

    it("gives up after a bounded number of tries, in about half a minute, and takes the 'retrying' toast away", async () => {
        // What a request blocked by CORS or sent to a server that is down looks like: no response at all.
        adapter.mockImplementation((config: InternalAxiosRequestConfig) => Promise.reject(unreachable(config)));

        const result = axiosWithRetry.get("map", { params: { playUri: "https://play.example.com/_/global/map.wam" } });
        const settled = vi.fn();
        result.catch(settled);
        await vi.advanceTimersByTimeAsync(31_000);

        await expect(result).rejects.toMatchObject({ code: "ERR_NETWORK" });
        expect(adapter).toHaveBeenCalledTimes(MAX_RETRIES + 1);
        expect(toasts.addToast).toHaveBeenCalled();
        // The last thing the toast store heard is that the toast goes: "retrying automatically" is no longer true.
        expect(toasts.removeToast).toHaveBeenLastCalledWith("connection-issue-toast");
        expect(toasts.addToast.mock.invocationCallOrder.at(-1)).toBeLessThan(
            toasts.removeToast.mock.invocationCallOrder.at(-1) ?? 0,
        );
    });

    it("does not send the request again after the bound, however long it waits", async () => {
        adapter.mockImplementation((config: InternalAxiosRequestConfig) => Promise.reject(unreachable(config)));

        axiosWithRetry.get("map").catch(() => {});
        await vi.advanceTimersByTimeAsync(10 * 60_000);

        expect(adapter).toHaveBeenCalledTimes(MAX_RETRIES + 1);
    });

    it("still recovers when the network comes back before the bound", async () => {
        adapter
            .mockImplementationOnce((config: InternalAxiosRequestConfig) => Promise.reject(unreachable(config)))
            .mockImplementationOnce((config: InternalAxiosRequestConfig) => Promise.reject(unreachable(config)))
            .mockImplementation((config: InternalAxiosRequestConfig) =>
                Promise.resolve({
                    data: { mapUrl: "https://maps.example.com/a.tmj" },
                    status: 200,
                    statusText: "OK",
                    headers: {},
                    config,
                }),
            );

        const result = axiosWithRetry.get("map");
        await vi.advanceTimersByTimeAsync(5_000);

        await expect(result).resolves.toMatchObject({ data: { mapUrl: "https://maps.example.com/a.tmj" } });
        expect(adapter).toHaveBeenCalledTimes(3);
        expect(toasts.removeToast).toHaveBeenLastCalledWith("connection-issue-toast");
    });
});
