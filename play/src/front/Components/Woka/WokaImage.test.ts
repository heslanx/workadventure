// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { writable } from "svelte/store";
import type { WokaData } from "./WokaTypes";
import Harness from "./WokaImageTestHarness.svelte";

class FakeImage {
    static instances: FakeImage[] = [];
    static cached = new Set<string>();
    complete = false;
    naturalWidth = 0;
    onload: ((event: Event) => void) | null = null;
    onerror: ((event: Event) => void) | null = null;
    crossOrigin = "";
    crossOriginWhenRequested = "";
    private url = "";

    constructor() {
        FakeImage.instances.push(this);
    }

    set src(url: string) {
        this.url = url;
        this.crossOriginWhenRequested = this.crossOrigin;
        if (FakeImage.cached.has(url)) {
            this.complete = true;
            this.naturalWidth = 32;
        }
    }

    get src() {
        return this.url;
    }

    finish(ok = true) {
        this.complete = true;
        this.naturalWidth = ok ? 32 : 0;
        (ok ? this.onload : this.onerror)?.(new Event(ok ? "load" : "error"));
    }
}

const layer = (...ids: string[]) => ({
    collections: [
        { name: "", position: 0, textures: ids.map((id) => ({ id, name: id, url: `${id}.png`, position: 0 })) },
    ],
});
const catalog: WokaData = {
    body: layer("body"),
    eyes: layer(),
    hair: layer("hair", "other"),
    clothes: layer(),
    hat: layer(),
    accessory: layer(),
    woka: layer(),
};

describe("WokaImage", () => {
    let target: HTMLDivElement;
    let component: ReturnType<typeof mount> | undefined;
    let draws: ReturnType<typeof vi.fn>;
    let clears: ReturnType<typeof vi.fn>;
    let animation: ReturnType<typeof vi.spyOn>;
    const selected = writable<Record<string, string>>({ body: "body", hair: "hair" });
    const data = writable<WokaData | null>(catalog);
    const direction = writable(0);
    const size = writable(64);
    const mapper = writable<(url: string) => string>((url) => url);

    function show() {
        component = mount(Harness, { target, props: { selected, data, direction, size, mapper } });
        flushSync();
    }
    function image(url: string) {
        const found = FakeImage.instances.find((item) => item.src === url);
        if (!found) throw new Error(`Missing image ${url}`);
        return found;
    }

    beforeEach(() => {
        FakeImage.instances = [];
        FakeImage.cached.clear();
        selected.set({ body: "body", hair: "hair" });
        data.set(catalog);
        direction.set(0);
        size.set(64);
        mapper.set((url) => url);
        draws = vi.fn();
        clears = vi.fn();
        vi.stubGlobal("Image", FakeImage);
        vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
            clearRect: clears,
            drawImage: draws,
        } as unknown as CanvasRenderingContext2D);
        animation = vi.spyOn(window, "requestAnimationFrame");
        target = document.createElement("div");
        document.body.append(target);
    });

    afterEach(async () => {
        const mountedComponent = component;
        component = undefined;
        if (mountedComponent) await unmount(mountedComponent);
        target.remove();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it("draws loaded layers in body order without scheduling animation frames", () => {
        show();
        const body = image("body.png");
        const hair = image("hair.png");
        expect(body.crossOriginWhenRequested).toBe("anonymous");
        hair.finish();
        draws.mockClear();
        body.finish();
        expect(draws.mock.calls.map(([part]) => part)).toEqual([body, hair]);
        expect(draws).toHaveBeenLastCalledWith(hair, 0, 0, 32, 32, 0, 0, 64, 64);
        direction.set(2);
        flushSync();
        expect(draws).toHaveBeenLastCalledWith(hair, 0, 64, 32, 32, 0, 0, 64, 64);
        expect(FakeImage.instances).toHaveLength(2);
        expect(animation).not.toHaveBeenCalled();
    });

    it("redraws cached images on rotation and resize without requesting them again", () => {
        FakeImage.cached.add("body.png");
        FakeImage.cached.add("hair.png");
        show();
        expect(draws).toHaveBeenCalled();
        draws.mockClear();
        direction.set(3);
        size.set(96);
        flushSync();
        expect(FakeImage.instances).toHaveLength(2);
        expect(draws).toHaveBeenLastCalledWith(image("hair.png"), 0, 96, 32, 32, 0, 0, 96, 96);
        expect(target.querySelector("canvas")?.width).toBe(96);
    });

    it("ignores failed images and callbacks from replaced selections", () => {
        show();
        const oldHair = image("hair.png");
        const lateLoad = oldHair.onload;
        selected.set({ body: "body", hair: "other" });
        flushSync();
        expect(oldHair.onload).toBeNull();
        draws.mockClear();
        clears.mockClear();
        lateLoad?.(new Event("load"));
        expect(clears).not.toHaveBeenCalled();
        image("other.png").finish(false);
        expect(draws).not.toHaveBeenCalled();
        FakeImage.instances
            .filter((item) => item.src === "body.png")
            .at(-1)
            ?.finish();
        expect(draws).toHaveBeenCalledOnce();
    });

    it("clears missing data and reloads when the URL mapper changes", () => {
        show();
        image("body.png").finish();
        data.set(null);
        flushSync();
        draws.mockClear();
        clears.mockClear();
        direction.set(1);
        flushSync();
        expect(clears).toHaveBeenCalled();
        expect(draws).not.toHaveBeenCalled();

        mapper.set((url) => `/assets/${url}`);
        data.set(catalog);
        flushSync();
        image("/assets/body.png").finish();
        expect(draws).toHaveBeenLastCalledWith(image("/assets/body.png"), 0, 32, 32, 32, 0, 0, 64, 64);
    });

    it("detaches callbacks on unmount and loads again on remount", async () => {
        show();
        const first = image("body.png");
        const lateLoad = first.onload;
        const mountedComponent = component;
        component = undefined;
        if (mountedComponent) await unmount(mountedComponent);
        expect(first.onload).toBeNull();
        clears.mockClear();
        lateLoad?.(new Event("load"));
        expect(clears).not.toHaveBeenCalled();
        show();
        expect(FakeImage.instances.filter((item) => item.src === "body.png")).toHaveLength(2);
        FakeImage.instances
            .filter((item) => item.src === "body.png")
            .at(-1)
            ?.finish();
        expect(draws).toHaveBeenCalled();
    });
});
