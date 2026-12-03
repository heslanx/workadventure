import { AvailabilityStatus } from "@workadventure/messages";
import type { Component } from "svelte";
import { get, readable, writable } from "svelte/store";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameScene } from "../Phaser/Game/GameScene";
import type { TranslationFunctions } from "../../i18n/i18n-types";
import type {
    AppFrameComponent,
    SceneExtension,
    SceneFrameContext,
    SharedMenuExtension,
    SharedMenuRow,
} from "./ClientExtensionPoints";

const { captureException } = vi.hoisted(() => ({ captureException: vi.fn() }));
vi.mock("@sentry/svelte", () => ({ captureException }));

describe("gameViewportBounds", () => {
    beforeEach(() => {
        vi.resetModules();
    });

    async function loadPort() {
        return (await import("./ClientExtensionPoints")).gameViewportBounds;
    }

    it("is unset until an extension measures the game area, so that consumers fall back to the window", async () => {
        const gameViewportBounds = await loadPort();

        expect(get(gameViewportBounds)).toBeUndefined();
    });

    it("holds the area an extension registers and tells its subscribers each time it changes", async () => {
        const gameViewportBounds = await loadPort();
        const seen: Array<unknown> = [];
        const unsubscribe = gameViewportBounds.subscribe((bounds) => seen.push(bounds));

        gameViewportBounds.set({ left: 362, top: 6, width: 1072, height: 788 });
        gameViewportBounds.set({ left: 0, top: 0, width: 640, height: 480 });
        unsubscribe();

        expect(seen).toEqual([
            undefined,
            { left: 362, top: 6, width: 1072, height: 788 },
            { left: 0, top: 0, width: 640, height: 480 },
        ]);
    });

    it("goes back to the window when the extension clears its area", async () => {
        const gameViewportBounds = await loadPort();
        gameViewportBounds.set({ left: 362, top: 6, width: 1072, height: 788 });

        gameViewportBounds.set(undefined);

        expect(get(gameViewportBounds)).toBeUndefined();
    });
});

describe("gameViewportCoveredStart", () => {
    beforeEach(() => {
        vi.resetModules();
    });

    async function loadPort() {
        return (await import("./ClientExtensionPoints")).gameViewportCoveredStart;
    }

    it("is 0 until an extension floats a panel over the game, which is what upstream assumes", async () => {
        const gameViewportCoveredStart = await loadPort();

        expect(get(gameViewportCoveredStart)).toBe(0);
    });

    it("holds the width an extension reports and tells its subscribers each time it changes", async () => {
        const gameViewportCoveredStart = await loadPort();
        const seen: number[] = [];
        const unsubscribe = gameViewportCoveredStart.subscribe((width) => seen.push(width));

        gameViewportCoveredStart.set(296);
        gameViewportCoveredStart.set(0);
        unsubscribe();

        expect(seen).toEqual([0, 296, 0]);
    });
});

describe("app frame", () => {
    beforeEach(() => {
        vi.resetModules();
    });

    const frame: AppFrameComponent = () => ({});

    it("is absent until an extension registers one, so that the app is not framed", async () => {
        const { getAppFrame } = await import("./ClientExtensionPoints");

        expect(getAppFrame()).toBeUndefined();
    });

    it("hands the registered frame to the app", async () => {
        const { getAppFrame, registerAppFrame } = await import("./ClientExtensionPoints");

        registerAppFrame(frame);

        expect(getAppFrame()).toBe(frame);
    });

    it("keeps the last frame registered", async () => {
        const { getAppFrame, registerAppFrame } = await import("./ClientExtensionPoints");
        const later: AppFrameComponent = () => ({});

        registerAppFrame(frame);
        registerAppFrame(later);

        expect(getAppFrame()).toBe(later);
    });
});

describe("world space extension", () => {
    beforeEach(() => {
        vi.resetModules();
    });

    const reading = (count: number) => ({ count: readable(count), users: readable(new Map()) });
    const extension = { joined: () => reading(7) };

    it("is absent until an extension registers one, so that the scene counts the world from the roster", async () => {
        const { getWorldSpaceExtension } = await import("./ClientExtensionPoints");

        expect(getWorldSpaceExtension()).toBeUndefined();
    });

    it("hands the registered extension to the scene, and keeps the last one registered", async () => {
        const { getWorldSpaceExtension, registerWorldSpaceExtension } = await import("./ClientExtensionPoints");
        const later = { joined: () => reading(9) };

        registerWorldSpaceExtension(extension);
        expect(getWorldSpaceExtension()).toBe(extension);
        registerWorldSpaceExtension(later);

        expect(getWorldSpaceExtension()).toBe(later);
    });
});

describe("activeActionBar", () => {
    beforeEach(() => {
        vi.resetModules();
    });

    const dock: Component = () => ({});
    const otherDock: Component = () => ({});

    async function loadPort() {
        return await import("./ClientExtensionPoints");
    }

    it("is undefined when no extension replaces the action bar, so that the default one shows", async () => {
        const { activeActionBar } = await loadPort();

        expect(get(activeActionBar)).toBeUndefined();
    });

    it("stays undefined while the registered override is not active", async () => {
        const { activeActionBar, registerActionBar } = await loadPort();

        registerActionBar({ component: dock, active: readable(false) });

        expect(get(activeActionBar)).toBeUndefined();
    });

    it("is the override component while the override is active", async () => {
        const { activeActionBar, registerActionBar } = await loadPort();

        registerActionBar({ component: dock, active: readable(true) });

        expect(get(activeActionBar)).toBe(dock);
    });

    it("follows the active store of the override and tells its subscribers each time it changes", async () => {
        const { activeActionBar, registerActionBar } = await loadPort();
        const active = writable(false);
        registerActionBar({ component: dock, active });
        const seen: Array<Component | undefined> = [];
        const unsubscribe = activeActionBar.subscribe((component) => seen.push(component));

        active.set(true);
        active.set(false);
        unsubscribe();

        expect(seen).toEqual([undefined, dock, undefined]);
    });

    it("picks up an override registered after a consumer subscribed", async () => {
        const { activeActionBar, registerActionBar } = await loadPort();
        const seen: Array<Component | undefined> = [];
        const unsubscribe = activeActionBar.subscribe((component) => seen.push(component));

        registerActionBar({ component: dock, active: readable(true) });
        unsubscribe();

        expect(seen).toEqual([undefined, dock]);
    });

    it("switches to the override registered last and ignores the active store of the one it replaced", async () => {
        const { activeActionBar, registerActionBar } = await loadPort();
        const firstActive = writable(true);
        registerActionBar({ component: dock, active: firstActive });
        const seen: Array<Component | undefined> = [];
        const unsubscribe = activeActionBar.subscribe((component) => seen.push(component));

        registerActionBar({ component: otherDock, active: readable(false) });
        firstActive.set(false);
        firstActive.set(true);
        unsubscribe();

        expect(seen).toEqual([dock, undefined]);
    });

    it("stops listening to the active store of the override once nothing reads the action bar", async () => {
        const { activeActionBar, registerActionBar } = await loadPort();
        let listeners = 0;
        const active = readable(true, () => {
            listeners += 1;
            return () => {
                listeners -= 1;
            };
        });
        registerActionBar({ component: dock, active });

        const unsubscribe = activeActionBar.subscribe(() => undefined);
        expect(listeners).toBe(1);
        unsubscribe();

        expect(listeners).toBe(0);
    });
});

describe("activeMapTools", () => {
    beforeEach(() => {
        vi.resetModules();
    });

    const tools: Component = () => ({});
    const otherTools: Component = () => ({});

    async function loadPort() {
        return await import("./ClientExtensionPoints");
    }

    it("is undefined when no extension registers tools, so that the zoom column is upstream's own", async () => {
        const { activeMapTools } = await loadPort();

        expect(get(activeMapTools)).toBeUndefined();
    });

    it("stays undefined while the registered tools are not active", async () => {
        const { activeMapTools, registerMapTools } = await loadPort();

        registerMapTools({ component: tools, active: readable(false) });

        expect(get(activeMapTools)).toBeUndefined();
    });

    it("is the tools component while the tools are active", async () => {
        const { activeMapTools, registerMapTools } = await loadPort();

        registerMapTools({ component: tools, active: readable(true) });

        expect(get(activeMapTools)).toBe(tools);
    });

    it("follows the active store of the tools and tells its subscribers each time it changes", async () => {
        const { activeMapTools, registerMapTools } = await loadPort();
        const active = writable(false);
        registerMapTools({ component: tools, active });
        const seen: Array<Component | undefined> = [];
        const unsubscribe = activeMapTools.subscribe((component) => seen.push(component));

        active.set(true);
        active.set(false);
        unsubscribe();

        expect(seen).toEqual([undefined, tools, undefined]);
    });

    it("picks up tools registered after a consumer subscribed", async () => {
        const { activeMapTools, registerMapTools } = await loadPort();
        const seen: Array<Component | undefined> = [];
        const unsubscribe = activeMapTools.subscribe((component) => seen.push(component));

        registerMapTools({ component: tools, active: readable(true) });
        unsubscribe();

        expect(seen).toEqual([undefined, tools]);
    });

    it("switches to the tools registered last and ignores the active store of the ones it replaced", async () => {
        const { activeMapTools, registerMapTools } = await loadPort();
        const firstActive = writable(true);
        registerMapTools({ component: tools, active: firstActive });
        const seen: Array<Component | undefined> = [];
        const unsubscribe = activeMapTools.subscribe((component) => seen.push(component));

        registerMapTools({ component: otherTools, active: readable(false) });
        firstActive.set(false);
        firstActive.set(true);
        unsubscribe();

        expect(seen).toEqual([tools, undefined]);
    });

    it("stops listening to the active store of the tools once nothing reads the slot", async () => {
        const { activeMapTools, registerMapTools } = await loadPort();
        let listeners = 0;
        const active = readable(true, () => {
            listeners += 1;
            return () => {
                listeners -= 1;
            };
        });
        registerMapTools({ component: tools, active });

        const unsubscribe = activeMapTools.subscribe(() => undefined);
        expect(listeners).toBe(1);
        unsubscribe();

        expect(listeners).toBe(0);
    });
});

describe("embeddedChatHost", () => {
    beforeEach(() => {
        vi.resetModules();
    });

    async function loadPort() {
        return await import("./ClientExtensionPoints");
    }

    it("is false when no extension hosts the chat, so that the app keeps its own chat sidebar", async () => {
        const { embeddedChatHost } = await loadPort();

        expect(get(embeddedChatHost)).toBe(false);
    });

    it("is false while the registered host is not active", async () => {
        const { embeddedChatHost, setEmbeddedChatHost } = await loadPort();

        setEmbeddedChatHost(readable(false));

        expect(get(embeddedChatHost)).toBe(false);
    });

    it("is true while the registered host is active", async () => {
        const { embeddedChatHost, setEmbeddedChatHost } = await loadPort();

        setEmbeddedChatHost(readable(true));

        expect(get(embeddedChatHost)).toBe(true);
    });

    it("follows the active store of the host and tells its subscribers each time it changes", async () => {
        const { embeddedChatHost, setEmbeddedChatHost } = await loadPort();
        const active = writable(false);
        setEmbeddedChatHost(active);
        const seen: boolean[] = [];
        const unsubscribe = embeddedChatHost.subscribe((hosted) => seen.push(hosted));

        active.set(true);
        active.set(false);
        unsubscribe();

        expect(seen).toEqual([false, true, false]);
    });

    it("picks up a host registered after a consumer subscribed", async () => {
        const { embeddedChatHost, setEmbeddedChatHost } = await loadPort();
        const seen: boolean[] = [];
        const unsubscribe = embeddedChatHost.subscribe((hosted) => seen.push(hosted));

        setEmbeddedChatHost(readable(true));
        unsubscribe();

        expect(seen).toEqual([false, true]);
    });

    it("switches to the host registered last and ignores the active store of the one it replaced", async () => {
        const { embeddedChatHost, setEmbeddedChatHost } = await loadPort();
        const firstActive = writable(true);
        setEmbeddedChatHost(firstActive);
        const seen: boolean[] = [];
        const unsubscribe = embeddedChatHost.subscribe((hosted) => seen.push(hosted));

        setEmbeddedChatHost(readable(false));
        firstActive.set(false);
        firstActive.set(true);
        unsubscribe();

        expect(seen).toEqual([true, false]);
    });

    it("releases the active store of a replaced host while a consumer keeps reading", async () => {
        const { embeddedChatHost, setEmbeddedChatHost } = await loadPort();
        let firstListeners = 0;
        const first = readable(true, () => {
            firstListeners += 1;
            return () => {
                firstListeners -= 1;
            };
        });
        setEmbeddedChatHost(first);
        const unsubscribe = embeddedChatHost.subscribe(() => undefined);
        expect(firstListeners).toBe(1);

        setEmbeddedChatHost(readable(false));
        const releasedWhileReading = firstListeners === 0;
        unsubscribe();

        expect(releasedWhileReading).toBe(true);
    });

    it("stops listening to the active store of the host once nothing reads the chat host", async () => {
        const { embeddedChatHost, setEmbeddedChatHost } = await loadPort();
        let listeners = 0;
        const active = readable(true, () => {
            listeners += 1;
            return () => {
                listeners -= 1;
            };
        });
        setEmbeddedChatHost(active);

        const unsubscribe = embeddedChatHost.subscribe(() => undefined);
        expect(listeners).toBe(1);
        unsubscribe();

        expect(listeners).toBe(0);
    });
});

describe("scene extensions", () => {
    const scene = {} as unknown as GameScene;

    beforeEach(() => {
        vi.resetModules();
        captureException.mockClear();
        vi.spyOn(console, "error").mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    async function loadPort() {
        return await import("./ClientExtensionPoints");
    }

    function frameContext(time = 0): SceneFrameContext {
        return {
            scene,
            time,
            delta: 16,
            baseUrl: "http://localhost:8090/~/office.wam",
            currentPlayer: undefined,
            remoteCharacters: new Map(),
            remotePlayers: new Map(),
            getPlayerVariable: () => undefined,
        };
    }

    function recordingExtension(id: string, calls: string[]): SceneExtension {
        return {
            id,
            onFrame: (context) => calls.push(`${id} frame ${context.time}`),
            onShutdown: () => calls.push(`${id} shutdown`),
        };
    }

    describe("registration", () => {
        it("has no extension until one registers, so that the scene runs as if there were no port", async () => {
            const { notifySceneShutdown, runSceneFrame } = await loadPort();

            expect(() => runSceneFrame(frameContext())).not.toThrow();
            expect(() => notifySceneShutdown(scene)).not.toThrow();
            expect(captureException).not.toHaveBeenCalled();
        });

        it("keeps the extensions in the order they registered, on a frame and on shutdown", async () => {
            const { notifySceneShutdown, registerSceneExtension, runSceneFrame } = await loadPort();
            const calls: string[] = [];
            registerSceneExtension(recordingExtension("first", calls));
            registerSceneExtension(recordingExtension("second", calls));

            runSceneFrame(frameContext(1));
            notifySceneShutdown(scene);

            expect(calls).toEqual(["first frame 1", "second frame 1", "first shutdown", "second shutdown"]);
        });

        it("removes only the extension that unregisters", async () => {
            const { notifySceneShutdown, registerSceneExtension, runSceneFrame } = await loadPort();
            const calls: string[] = [];
            registerSceneExtension(recordingExtension("first", calls));
            const unregisterSecond = registerSceneExtension(recordingExtension("second", calls));
            registerSceneExtension(recordingExtension("third", calls));

            unregisterSecond();
            runSceneFrame(frameContext(1));
            notifySceneShutdown(scene);

            expect(calls).toEqual(["first frame 1", "third frame 1", "first shutdown", "third shutdown"]);
        });

        it("does nothing when an extension unregisters twice", async () => {
            const { registerSceneExtension, runSceneFrame } = await loadPort();
            const calls: string[] = [];
            const extension = recordingExtension("twice", calls);
            const unregisterFirst = registerSceneExtension(extension);
            registerSceneExtension(extension);

            unregisterFirst();
            unregisterFirst();
            runSceneFrame(frameContext(1));

            expect(calls).toEqual(["twice frame 1"]);
        });
    });

    describe("runSceneFrame", () => {
        it("calls each extension once per frame in registration order, with the context of the frame", async () => {
            const { registerSceneExtension, runSceneFrame } = await loadPort();
            const calls: string[] = [];
            const received: SceneFrameContext[] = [];
            registerSceneExtension({ id: "first", onFrame: (context) => received.push(context) });
            registerSceneExtension(recordingExtension("second", calls));
            registerSceneExtension(recordingExtension("third", calls));
            const context = frameContext(100);

            runSceneFrame(context);
            runSceneFrame(frameContext(116));

            expect(calls).toEqual(["second frame 100", "third frame 100", "second frame 116", "third frame 116"]);
            expect(received).toHaveLength(2);
            expect(received[0]).toBe(context);
        });

        it("skips an extension that has no frame hook", async () => {
            const { registerSceneExtension, runSceneFrame } = await loadPort();
            const calls: string[] = [];
            registerSceneExtension({ id: "shutdown only", onShutdown: () => calls.push("shutdown") });
            registerSceneExtension(recordingExtension("framed", calls));

            runSceneFrame(frameContext(1));

            expect(calls).toEqual(["framed frame 1"]);
        });

        it("stops calling an extension once it unregisters", async () => {
            const { registerSceneExtension, runSceneFrame } = await loadPort();
            const calls: string[] = [];
            registerSceneExtension(recordingExtension("first", calls));
            const unregisterSecond = registerSceneExtension(recordingExtension("second", calls));
            registerSceneExtension(recordingExtension("third", calls));
            unregisterSecond();

            runSceneFrame(frameContext(1));

            expect(calls).toEqual(["first frame 1", "third frame 1"]);
        });

        it("runs the extensions it started with when one unregisters or registers during the frame", async () => {
            const { registerSceneExtension, runSceneFrame } = await loadPort();
            const calls: string[] = [];
            const late = recordingExtension("late", calls);
            const unregisterFirst = registerSceneExtension({
                id: "first",
                onFrame: (context) => {
                    calls.push(`first frame ${context.time}`);
                    unregisterFirst();
                    registerSceneExtension(late);
                },
            });
            registerSceneExtension(recordingExtension("second", calls));

            runSceneFrame(frameContext(1));
            runSceneFrame(frameContext(2));

            expect(calls).toEqual(["first frame 1", "second frame 1", "second frame 2", "late frame 2"]);
        });

        it("reports an extension that throws and still runs the others", async () => {
            const { registerSceneExtension, runSceneFrame } = await loadPort();
            const calls: string[] = [];
            const failure = new Error("pose failed");
            registerSceneExtension(recordingExtension("before", calls));
            registerSceneExtension({
                id: "faulty",
                onFrame: () => {
                    throw failure;
                },
            });
            registerSceneExtension(recordingExtension("after", calls));

            expect(() => runSceneFrame(frameContext(5))).not.toThrow();

            expect(calls).toEqual(["before frame 5", "after frame 5"]);
            expect(captureException).toHaveBeenCalledTimes(1);
            expect(captureException).toHaveBeenCalledWith(failure, {
                extra: { extensionId: "faulty", failuresSinceLastReport: 1 },
            });
            expect(console.error).toHaveBeenCalledWith(expect.stringContaining('"faulty"'), failure);
        });

        it("reports a value that is not an Error as an Error", async () => {
            const { registerSceneExtension, runSceneFrame } = await loadPort();
            const thrown: unknown = "not an error";
            registerSceneExtension({
                id: "faulty",
                onFrame: () => {
                    throw thrown;
                },
            });

            runSceneFrame(frameContext(5));

            expect(captureException).toHaveBeenCalledTimes(1);
            expect(captureException.mock.calls[0][0]).toBeInstanceOf(Error);
        });

        it("reports a failing extension at most once per interval and counts the failures it held back", async () => {
            const { registerSceneExtension, runSceneFrame } = await loadPort();
            registerSceneExtension({
                id: "faulty",
                onFrame: () => {
                    throw new Error("still failing");
                },
            });

            runSceneFrame(frameContext(1_000));
            runSceneFrame(frameContext(2_000));
            runSceneFrame(frameContext(5_000));
            expect(captureException).toHaveBeenCalledTimes(1);

            runSceneFrame(frameContext(11_000));

            expect(captureException).toHaveBeenCalledTimes(2);
            expect(captureException.mock.calls[1][1]).toEqual({
                extra: { extensionId: "faulty", failuresSinceLastReport: 3 },
            });
        });

        it("keeps the interval of each failing extension apart", async () => {
            const { registerSceneExtension, runSceneFrame } = await loadPort();
            for (const id of ["one", "two"]) {
                registerSceneExtension({
                    id,
                    onFrame: () => {
                        throw new Error(`${id} failing`);
                    },
                });
            }

            runSceneFrame(frameContext(1_000));

            expect(captureException).toHaveBeenCalledTimes(2);
        });

        it("forgets the failures of an extension that unregisters, so that it reports again after it registers anew", async () => {
            const { registerSceneExtension, runSceneFrame } = await loadPort();
            const faulty: SceneExtension = {
                id: "faulty",
                onFrame: () => {
                    throw new Error("failing");
                },
            };
            const unregister = registerSceneExtension(faulty);
            runSceneFrame(frameContext(1_000));
            unregister();
            registerSceneExtension(faulty);

            runSceneFrame(frameContext(2_000));

            expect(captureException).toHaveBeenCalledTimes(2);
        });

        it("keeps the failure throttle while another registration of the same extension is active", async () => {
            const { registerSceneExtension, runSceneFrame } = await loadPort();
            const faulty: SceneExtension = {
                id: "faulty",
                onFrame: () => {
                    throw new Error("failing");
                },
            };
            const unregisterFirst = registerSceneExtension(faulty);
            registerSceneExtension(faulty);
            runSceneFrame(frameContext(1_000));
            expect(captureException).toHaveBeenCalledTimes(1);

            unregisterFirst();
            runSceneFrame(frameContext(2_000));
            expect(captureException).toHaveBeenCalledTimes(1);

            runSceneFrame(frameContext(11_000));
            expect(captureException).toHaveBeenCalledTimes(2);
            expect(captureException.mock.calls[1][1]).toEqual({
                extra: { extensionId: "faulty", failuresSinceLastReport: 3 },
            });
        });
    });

    describe("notifySceneShutdown", () => {
        it("tells each extension in registration order, with the scene", async () => {
            const { notifySceneShutdown, registerSceneExtension } = await loadPort();
            const calls: string[] = [];
            const received: GameScene[] = [];
            registerSceneExtension(recordingExtension("first", calls));
            registerSceneExtension({ id: "second", onShutdown: (closing) => received.push(closing) });
            registerSceneExtension(recordingExtension("third", calls));

            notifySceneShutdown(scene);

            expect(calls).toEqual(["first shutdown", "third shutdown"]);
            expect(received).toEqual([scene]);
        });

        it("skips an extension that has no shutdown hook and one that unregistered", async () => {
            const { notifySceneShutdown, registerSceneExtension } = await loadPort();
            const calls: string[] = [];
            registerSceneExtension({ id: "frame only", onFrame: () => calls.push("frame") });
            const unregister = registerSceneExtension(recordingExtension("gone", calls));
            registerSceneExtension(recordingExtension("kept", calls));
            unregister();

            notifySceneShutdown(scene);

            expect(calls).toEqual(["kept shutdown"]);
        });

        it("reports an extension that throws and still tells the others", async () => {
            const { notifySceneShutdown, registerSceneExtension } = await loadPort();
            const calls: string[] = [];
            const failure = new Error("could not give back");
            registerSceneExtension({
                id: "faulty",
                onShutdown: () => {
                    throw failure;
                },
            });
            registerSceneExtension(recordingExtension("after", calls));

            expect(() => notifySceneShutdown(scene)).not.toThrow();

            expect(calls).toEqual(["after shutdown"]);
            expect(captureException).toHaveBeenCalledTimes(1);
            expect(captureException).toHaveBeenCalledWith(failure, { extra: { extensionId: "faulty" } });
            expect(console.error).toHaveBeenCalledWith(expect.stringContaining('"faulty"'), failure);
        });
    });
});

describe("openSettings", () => {
    beforeEach(() => {
        vi.resetModules();
    });

    async function loadPort() {
        return await import("./ClientExtensionPoints");
    }

    it("opens upstream's settings menu with the caller's own way while no extension registered a screen", async () => {
        const { openSettings } = await loadPort();
        const upstream = vi.fn();

        openSettings({ pane: "microphone" }, upstream);

        expect(upstream).toHaveBeenCalledExactlyOnceWith();
    });

    it("opens the extension's screen with what the caller asked for, and leaves upstream's menu closed", async () => {
        const { openSettings, registerSettingsOpener } = await loadPort();
        const opener = vi.fn();
        const upstream = vi.fn();
        const from = {} as HTMLElement;
        registerSettingsOpener(opener);

        openSettings({ pane: "microphone", from }, upstream);

        expect(opener).toHaveBeenCalledExactlyOnceWith({ pane: "microphone", from });
        expect(upstream).not.toHaveBeenCalled();
    });

    it("uses the screen registered last", async () => {
        const { openSettings, registerSettingsOpener } = await loadPort();
        const first = vi.fn();
        const second = vi.fn();
        registerSettingsOpener(first);
        registerSettingsOpener(second);

        openSettings({}, vi.fn());

        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledTimes(1);
    });
});

describe("the shared menu rows", () => {
    beforeEach(() => {
        vi.resetModules();
    });

    async function loadPort() {
        return await import("./ClientExtensionPoints");
    }

    const texts = {} as TranslationFunctions;
    const upstreamRow: SharedMenuRow = { label: "Edit your name", icon: {} as Component, run: vi.fn() };

    it("keep upstream's row, title and status as they were while no extension is registered", async () => {
        const { sharedMenuGroupTitle, sharedMenuRow, sharedStatusRow } = await loadPort();
        const upstreamStatus = { label: "Busy" };

        expect(sharedMenuRow("editName", upstreamRow, texts)).toBe(upstreamRow);
        expect(sharedMenuGroupTitle("status", "Change your status", texts)).toBe("Change your status");
        expect(sharedStatusRow(AvailabilityStatus.BUSY, upstreamStatus, texts)).toBe(upstreamStatus);
    });

    it("take the extension's row, title and status, which they read in the language they are given", async () => {
        const { registerSharedMenu, sharedMenuGroupTitle, sharedMenuRow, sharedStatusRow } = await loadPort();
        const run = vi.fn();
        const rowOf = vi.fn((id: string) => ({ label: `row ${id}`, icon: {} as Component, run }));
        const extension: SharedMenuExtension = {
            row: rowOf,
            groupTitle: vi.fn((id) => `title ${id}`),
            status: vi.fn(() => ({ label: "Busy", hint: "Camera and microphone off" })),
        };
        registerSharedMenu(extension);

        const row = sharedMenuRow("avatar", upstreamRow, texts);

        expect(row.label).toBe("row avatar");
        expect(rowOf).toHaveBeenCalledWith("avatar", texts);
        expect(sharedMenuGroupTitle("profile", "Profile", texts)).toBe("title profile");
        expect(sharedStatusRow(AvailabilityStatus.BUSY, { label: "Occupied" }, texts)).toEqual({
            label: "Busy",
            hint: "Camera and microphone off",
        });
    });

    it("fall back to upstream's status when the extension does not list it", async () => {
        const { registerSharedMenu, sharedStatusRow } = await loadPort();
        registerSharedMenu({ row: vi.fn(), groupTitle: vi.fn(), status: () => undefined });
        const upstreamStatus = { label: "Busy" };

        expect(sharedStatusRow(AvailabilityStatus.BUSY, upstreamStatus, texts)).toBe(upstreamStatus);
    });
});
