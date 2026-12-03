import { describe, expect, it } from "vitest";
import type { BrowserDeviceReport, DeviceStateInput } from "./deviceState";
import { accessOf, deviceState } from "./deviceState";

const report = (overrides: Partial<BrowserDeviceReport> = {}): BrowserDeviceReport => ({
    permission: "granted",
    blocked: false,
    issue: null,
    listed: true,
    secureContext: true,
    ...overrides,
});

const input = (overrides: Partial<DeviceStateInput> = {}): DeviceStateInput => ({
    access: "granted",
    streaming: false,
    chosenOff: false,
    failed: false,
    ...overrides,
});

describe("accessOf", () => {
    it("reads a granted permission as granted", () => {
        expect(accessOf(report())).toBe("granted");
    });

    it("tells a block in the browser from a block by the system", () => {
        expect(accessOf(report({ permission: "denied" }))).toBe("denied-by-user");
        expect(accessOf(report({ permission: "prompt", blocked: true }))).toBe("denied-by-user");
        expect(accessOf(report({ permission: "granted", blocked: true }))).toBe("denied-by-system");
    });

    it("reads the cause of a failed request", () => {
        expect(accessOf(report({ issue: "no_device" }))).toBe("no-device");
        expect(accessOf(report({ issue: "device_in_use" }))).toBe("device-in-use");
    });

    it("does not call a page insecure only because the browser says nothing", () => {
        expect(accessOf(report({ permission: null }))).toBe("unknown");
        expect(accessOf(report({ secureContext: false }))).toBe("insecure-context");
    });

    it("trusts an empty device list only once the permission is granted", () => {
        expect(accessOf(report({ listed: false }))).toBe("no-device");
        expect(accessOf(report({ listed: false, permission: "prompt" }))).toBe("prompt");
    });
});

describe("deviceState", () => {
    it("is on while a stream arrives, and starting before it does", () => {
        expect(deviceState(input({ streaming: true })).id).toBe("on");
        expect(deviceState(input()).id).toBe("starting");
    });

    it("does not show a device the browser blocks as one the member turned off", () => {
        const blocked = deviceState(input({ access: "denied-by-user" }));
        const off = deviceState(input({ chosenOff: true, access: "granted" }));
        expect(blocked).toEqual({ id: "blocked-by-browser", canRetry: true, offChosen: false });
        expect(off).toEqual({ id: "chosen-off", canRetry: false, offChosen: true });
    });

    it("lets the member's own choice of off win over what the browser reports", () => {
        expect(deviceState(input({ chosenOff: true, access: "denied-by-user" })).id).toBe("chosen-off");
    });

    it("names each cause apart and offers a retry where asking again can work", () => {
        expect(deviceState(input({ access: "denied-by-system" }))).toMatchObject({
            id: "blocked-by-system",
            canRetry: true,
        });
        expect(deviceState(input({ access: "no-device" }))).toMatchObject({ id: "missing", canRetry: true });
        expect(deviceState(input({ access: "device-in-use" }))).toMatchObject({ id: "busy", canRetry: true });
        expect(deviceState(input({ access: "insecure-context" }))).toMatchObject({ id: "insecure", canRetry: false });
        expect(deviceState(input({ access: "prompt" }))).toMatchObject({ id: "waiting", canRetry: false });
        expect(deviceState(input({ access: "unknown", failed: true }))).toMatchObject({ id: "failed", canRetry: true });
    });

    it("keeps a working stream on even when an old failure is still recorded", () => {
        expect(deviceState(input({ streaming: true, failed: true })).id).toBe("on");
    });
});
