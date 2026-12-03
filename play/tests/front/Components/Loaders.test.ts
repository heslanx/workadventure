// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount, unmount } from "svelte";
import PureLoader from "../../../src/front/Components/PureLoader.svelte";
import ChatStatusLoader from "../../../src/front/Chat/Components/Loader.svelte";
import ChatLoader from "../../../src/front/Chat/Components/ChatLoader.svelte";

vi.mock("../../../src/i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    const store = readable({
        mapEditor: {
            settings: {
                loading: () => "Loading settings",
            },
        },
    });
    return { default: store, LL: store };
});

const frontRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../../src/front");

describe("loading indicators", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;

    afterEach(async () => {
        const mountedComponent = component;
        component = undefined;
        if (mountedComponent) await unmount(mountedComponent, { outro: false });
        target.replaceChildren();
    });

    it("renders PureLoader with explicit rem sizing, Konclui tokens, and normalized ellipsis", () => {
        component = mount(PureLoader, {
            target,
            intro: false,
            props: {
                size: 12,
                color: "lighter-purple",
                loadingText: "Connecting...",
                customClass: "h-full",
            },
        });

        const status = target.querySelector<HTMLElement>("[role='status']");
        const svg = target.querySelector("svg");
        const label = target.querySelector("p");

        expect(status?.getAttribute("aria-busy")).toBe("true");
        expect(status?.classList.contains("h-full")).toBe(true);
        expect(svg?.style.width).toBe("3rem");
        expect(svg?.style.height).toBe("3rem");
        expect(svg?.getAttribute("class")).not.toContain("h-12");
        expect(svg?.getAttribute("class")).not.toContain("text-lighter-purple");
        expect(svg?.getAttribute("class")).not.toContain("text-brand-blue");
        expect(svg?.getAttribute("class")).toContain("text-(--k-accent)");
        expect(label?.textContent).toBe("Connecting…");
    });

    it("renders Chat/Components/Loader with Konclui tokens instead of legacy hex strokes", () => {
        component = mount(ChatStatusLoader, {
            target,
            intro: false,
            props: {
                text: "Waiting for speaker",
                height: "h-full",
                className: "m-4",
            },
        });

        const status = target.querySelector<HTMLElement>("[role='status']");
        const svg = target.querySelector("svg");
        const label = target.querySelector("p");
        const source = readFileSync(resolve(frontRoot, "Chat/Components/Loader.svelte"), "utf8");

        expect(status?.getAttribute("aria-busy")).toBe("true");
        expect(status?.classList.contains("m-4")).toBe(true);
        expect(svg?.querySelector("path")?.getAttribute("stroke")).toBe("var(--k-accent)");
        expect(svg?.querySelector("circle")?.getAttribute("stroke")).toBe("var(--k-border-strong)");
        expect(label?.textContent).toBe("Waiting for speaker");
        expect(label?.getAttribute("class")).toContain("motion-reduce:animate-none");
        expect(source).not.toContain("#4156f6");
        expect(source).not.toContain("#ffffff");
    });

    it("renders ChatLoader with an accessible status region and live spinner motion", () => {
        component = mount(ChatLoader, {
            target,
            intro: false,
            props: {
                label: "Connecting to chat",
            },
        });

        const status = target.querySelector<HTMLElement>("[role='status']");
        const svg = target.querySelector("svg");
        const label = target.querySelector("p");

        expect(status?.getAttribute("aria-busy")).toBe("true");
        expect(label?.textContent?.trim()).toBe("Connecting to chat");
        expect(svg?.getAttribute("class")).toContain("animate-[spin_2s_linear_infinite]");
        expect(svg?.getAttribute("class")).not.toContain("motion-reduce:animate-none");
    });
});
