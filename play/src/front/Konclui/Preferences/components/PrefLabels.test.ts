// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount, type Component } from "svelte";
import PrefSelect from "./PrefSelect.svelte";
import PrefSlider from "./PrefSlider.svelte";
import PrefToggle from "./PrefToggle.svelte";

// The title and the note of a switch, a list and a slider: a label that reaches the control, and a note that is
// read when it changes (a change that failed is not only red).

describe("the label and the note of a preference control", () => {
    const target = document.createElement("div");
    let mounted: ReturnType<typeof mount> | undefined;

    afterEach(async () => {
        const shown = mounted;
        mounted = undefined;
        if (shown) await unmount(shown);
        target.replaceChildren();
    });

    function show<Props extends Record<string, unknown>>(component: Component<Props>, props: Props): void {
        document.body.append(target);
        mounted = mount(component, { target, props });
        flushSync();
    }

    const label = () => target.querySelector<HTMLLabelElement>("label.k-pref-text");
    const title = () => target.querySelector<HTMLElement>("b");
    const note = () => target.querySelector<HTMLElement>("small");

    describe("a switch", () => {
        const control = () => target.querySelector<HTMLButtonElement>('[role="switch"]');

        it.each(["b", "small"])("changes when its title or its note is pressed (%s)", (part) => {
            const onchange = vi.fn();
            show(PrefToggle, { title: "Noise reduction", hint: "Cuts the room out", checked: false, onchange });

            target.querySelector<HTMLElement>(part)?.click();

            expect(label()?.control).toBe(control());
            expect(onchange).toHaveBeenCalledExactlyOnceWith(true);
        });

        it("is named by its title alone and described by its note", () => {
            show(PrefToggle, { title: "Noise reduction", hint: "Cuts the room out", checked: true, onchange: vi.fn() });

            expect(control()?.getAttribute("aria-labelledby")).toBe(title()?.id);
            expect(control()?.getAttribute("aria-describedby")).toBe(note()?.id);
        });

        it("does nothing from its label either while it cannot act, and says why", () => {
            const onchange = vi.fn();
            show(PrefToggle, { title: "Full screen", checked: false, onchange, unavailable: "Not in this browser" });

            title()?.click();

            expect(onchange).not.toHaveBeenCalled();
            expect(control()?.getAttribute("aria-disabled")).toBe("true");
            expect(control()?.hasAttribute("disabled")).toBe(false);
            expect(note()?.textContent).toBe("Not in this browser");
        });

        it("has a change that failed read out, not only shown in red", () => {
            show(PrefToggle, {
                title: "Full screen",
                hint: "Hides the browser",
                checked: false,
                onchange: vi.fn(),
                error: "The browser refused",
            });

            expect(note()?.textContent).toBe("The browser refused");
            expect(note()?.classList.contains("k-pref-error")).toBe(true);
            expect(note()?.getAttribute("aria-live")).toBe("polite");
            expect(note()?.getAttribute("aria-atomic")).toBe("true");
        });

        it("renders no note, and refers to none, without a hint", () => {
            show(PrefToggle, { title: "Full screen", checked: false, onchange: vi.fn() });

            expect(note()).toBeNull();
            expect(control()?.hasAttribute("aria-describedby")).toBe(false);
        });
    });

    it("a list is reached from its title and its note, which is read when it changes", () => {
        show(PrefSelect, {
            title: "Camera",
            hint: "The one others see",
            value: "a",
            options: [{ value: "a", label: "A" }],
            onchange: vi.fn(),
        });

        const select = target.querySelector("select");
        expect(label()?.control).toBe(select);
        expect(label()?.contains(note())).toBe(true);
        expect(select?.getAttribute("aria-labelledby")).toBe(title()?.id);
        expect(select?.getAttribute("aria-describedby")).toBe(note()?.id);
        expect(note()?.getAttribute("aria-live")).toBe("polite");
    });

    it("a slider is reached from its title and its note", () => {
        show(PrefSlider, { title: "Volume", hint: "Of the people near you", value: 0.5, onchange: vi.fn() });

        const slider = target.querySelector('input[type="range"]');
        expect(label()?.control).toBe(slider);
        expect(label()?.contains(note())).toBe(true);
        expect(slider?.getAttribute("aria-labelledby")).toBe(title()?.id);
        expect(slider?.getAttribute("aria-describedby")).toBe(note()?.id);
    });
});
