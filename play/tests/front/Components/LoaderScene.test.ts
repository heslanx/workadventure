// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import LoaderScene from "../../../src/front/Components/Loader/LoaderScene.svelte";
import { loaderProgressStore } from "../../../src/front/Stores/LoaderStore";

const { room } = vi.hoisted(() => ({
    room: {
        loadingLogo: undefined as string | undefined,
        backgroundSceneImage: undefined as string | undefined,
        backgroundColor: undefined as string | undefined,
        primaryColor: undefined as string | undefined,
    },
}));
vi.mock("../../../src/front/Phaser/Game/GameManager", () => ({ gameManager: { currentStartedRoom: room } }));
vi.mock("../../../src/i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    return { default: readable({ a11y: { compRoomLogo: () => "Logo", compLoading: () => "Loading" } }) };
});

describe("loading screen branding", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;

    afterEach(async () => {
        const mountedComponent = component;
        component = undefined;
        if (mountedComponent) await unmount(mountedComponent, { outro: false });
        target.replaceChildren();
        loaderProgressStore.set(0);
        room.loadingLogo = undefined;
        room.backgroundSceneImage = undefined;
        room.backgroundColor = undefined;
        room.primaryColor = undefined;
    });

    const dimLayer = () => target.querySelector<HTMLElement>(".opacity-70");
    const progressBar = () => target.querySelector<HTMLElement>("[role='progressbar']");
    const progressFill = () => target.querySelector<HTMLElement>("[role='progressbar'] > div");

    it("shows the Konclui logo on an opaque page for a room without branding", () => {
        component = mount(LoaderScene, { target, intro: false });

        expect(target.querySelector("img[alt='Logo']")?.getAttribute("src")).toContain("konclui-logo.svg");
        expect(target.querySelector("[style*='background-image']")).toBeNull();
        // Without a background image nothing else covers the scene: the root itself must be opaque.
        expect(target.firstElementChild?.classList.contains("bg-contrast-1100")).toBe(true);
        // The dim layer takes the page colour, so it adds no tint of its own, and carries the default radial glow class.
        expect(dimLayer()?.getAttribute("style")).toContain("var(--contrast-1100)");
        expect(dimLayer()?.classList.contains("loader-backdrop")).toBe(true);
    });

    it("displays the room logo, background image and background colour", () => {
        room.loadingLogo = "https://cdn.example.com/room-loader.svg";
        room.backgroundSceneImage = "https://cdn.example.com/room-background.webp";
        room.backgroundColor = "rgb(18, 52, 86)";
        component = mount(LoaderScene, { target, intro: false });

        expect(target.querySelector("img[alt='Logo']")?.getAttribute("src")).toBe(room.loadingLogo);
        expect(target.querySelector("[style*='background-image']")?.getAttribute("style")).toContain(
            room.backgroundSceneImage,
        );
        expect(dimLayer()?.style.backgroundColor).toBe("rgb(18, 52, 86)");
        expect(dimLayer()?.classList.contains("loader-backdrop")).toBe(false);
    });

    it("paints the progress bar with the theme accent, whatever primary colour the room sets", () => {
        room.primaryColor = "rgb(255, 0, 0)";
        component = mount(LoaderScene, { target, intro: false });

        expect(progressFill()?.classList.contains("bg-secondary")).toBe(true);
        expect(progressFill()?.style.backgroundColor).toBe("");
    });

    it("renders clamped progress percentage, scaleX transform, and status caption", () => {
        loaderProgressStore.set(0.42);
        component = mount(LoaderScene, { target, intro: false });

        expect(progressBar()?.getAttribute("aria-valuenow")).toBe("42");
        expect(progressFill()?.getAttribute("style")).toContain("scaleX(0.42)");
        expect(target.textContent).toContain("Loading…");
        expect(target.textContent).toContain("42%");

        loaderProgressStore.set(-0.2);
        flushSync();
        expect(progressBar()?.getAttribute("aria-valuenow")).toBe("0");
        expect(progressFill()?.getAttribute("style")).toContain("scaleX(0)");
        expect(target.textContent).toContain("0%");

        loaderProgressStore.set(1.4);
        flushSync();
        expect(progressBar()?.getAttribute("aria-valuenow")).toBe("100");
        expect(progressFill()?.getAttribute("style")).toContain("scaleX(1)");
        expect(target.textContent).toContain("100%");
    });
});
