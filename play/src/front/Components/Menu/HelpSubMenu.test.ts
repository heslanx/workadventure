// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";
import type { Locales } from "../../../i18n/i18n-types";

const { onboarding, menu } = vi.hoisted(() => ({
    onboarding: { restart: vi.fn() },
    menu: { visible: vi.fn() },
}));
vi.mock("../../Stores/OnboardingStore", () => ({ onboardingStore: onboarding }));
vi.mock("../../Stores/MenuStore", async () => {
    const { writable } = await import("svelte/store");
    return {
        menuVisiblilityStore: { set: menu.visible },
        helpTextDisabledStore: writable(false),
    };
});

import HelpSubMenu from "./HelpSubMenu.svelte";

describe("HelpSubMenu", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;

    const show = (locale: Locales) => {
        loadLocale(locale);
        setLocale(locale);
        component = mount(HelpSubMenu, { target });
        flushSync();
    };

    beforeEach(() => {
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        target.remove();
        vi.clearAllMocks();
        loadLocale("en-US");
        setLocale("en-US");
    });

    it.each([
        ["en-US", "Restart tutorial"],
        ["pt-BR", "Rever o tutorial"],
        ["de-DE", "Tutorial neu starten"],
    ])("says in %s what the button does, from the translations", (locale, label) => {
        show(locale as Locales);

        expect(target.textContent).toContain(label);
    });

    it("keeps no English label in pt-BR, and restarts the tutorial when pressed", () => {
        show("pt-BR");

        expect(target.textContent).not.toContain("Restart tutorial");
        const button = Array.from(target.querySelectorAll("button")).find((candidate) =>
            candidate.textContent?.includes("Rever o tutorial"),
        );
        button?.click();

        expect(onboarding.restart).toHaveBeenCalledTimes(1);
        expect(menu.visible).toHaveBeenCalledWith(false);
    });
});
