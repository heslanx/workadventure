// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, tick, unmount } from "svelte";
import { loadLocale } from "../../../../src/i18n/i18n-util.sync";
import { setLocale } from "../../../../src/i18n/i18n-svelte";

vi.mock("../../../../src/front/Utils/reducedMotion", () => ({
    fly: () => ({ duration: 0 }),
    isReducedMotion: () => true,
}));

import ActionBarButton from "../../../../src/front/Components/ActionBar/ActionBarButton.svelte";

describe("ActionBarButton keyboard tooltip visibility", () => {
    let component: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        document.body.replaceChildren();
    });

    it("reveals the help tooltip with shortcuts on focus and hides it on blur", async () => {
        component = mount(ActionBarButton, {
            target: document.body,
            props: {
                ariaLabel: "Open chat",
                tooltipTitle: "Chat",
                desc: "Talk with your team",
                tooltipShortcuts: ["c"],
                dataTestId: "chat-btn",
            },
        });
        await tick();

        const btn = document.querySelector<HTMLButtonElement>('[data-testid="chat-btn"]');
        expect(btn).not.toBeNull();
        expect(document.body.textContent).not.toContain("Talk with your team");

        btn?.dispatchEvent(new FocusEvent("focus"));
        await tick();
        expect(document.body.textContent).toContain("Talk with your team");
        expect(document.body.textContent).toContain("c");

        btn?.dispatchEvent(new FocusEvent("blur"));
        await tick();
        expect(document.body.textContent).not.toContain("Talk with your team");
    });
});
