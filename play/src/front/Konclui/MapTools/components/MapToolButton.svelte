<script lang="ts">
    import type { Snippet } from "svelte";
    import { surface } from "../../../Utils/surfaceTransition";

    // One control of the zoom column, drawn as upstream's own (`ExplorerMenu.svelte`): the shared 36 px control and the
    // label that comes in beside it, on hover, on keyboard focus and, where there is no hover, while a finger holds it
    // (half a second, as the rail's names do). The label moves only by `translate` and `opacity`, on the shell's timing:
    // a layout property would be measured again on every frame. A tool that cannot act at all is left out of the column
    // by its owner. One that cannot act right now gets a `reason`: it stays on the column and focusable, dimmed
    // (`aria-disabled`, never `disabled`), the label becomes the reason, and a press shows the reason where a screen
    // reader and a touch screen can see it, since neither hovers. The tool comes and goes on the surface transition: its
    // owner draws it in an {#if}, directly around this component, so the button is held, inert, for the exit.
    let {
        label,
        testid,
        onclick,
        reason,
        onblockedpress,
        children,
    }: {
        label: string;
        testid: string;
        onclick: (event: MouseEvent) => void;
        /** Why the tool does nothing now, or `undefined` while it can act. */
        reason?: string | undefined;
        /** Called when the tool is pressed while it has a reason, instead of `onclick`. */
        onblockedpress?: (() => void) | undefined;
        children: Snippet;
    } = $props();

    const reasonId = $props.id();
    let blocked = $derived(reason !== undefined);
    // Set by a press, a hover and the keyboard focus, as the dock's buttons do, and let go on blur and when the pointer
    // leaves. A tool that is free again forgets it, so the next time it is blocked the reason waits for a press.
    let requested = $state(false);
    let shown = $derived(blocked && requested);

    $effect(() => {
        if (!blocked) requested = false;
    });

    function press(event: MouseEvent): void {
        if (blocked) {
            requested = true;
            onblockedpress?.();
            return;
        }
        onclick(event);
    }
</script>

<button
    type="button"
    aria-label={label}
    aria-disabled={blocked ? "true" : undefined}
    aria-describedby={blocked ? reasonId : undefined}
    data-testid={testid}
    class="k-control k-press"
    transition:surface
    onclick={press}
    onfocus={() => (requested = blocked)}
    onblur={() => (requested = false)}
    onmouseleave={() => (requested = false)}
>
    {@render children()}
    <span class="label k-chrome" data-shown={shown} data-testid="{testid}-label">{reason ?? label}</span>
    {#if blocked}
        <!-- Read with the control (aria-describedby), also while the label is not shown. -->
        <span id={reasonId} class="sr-only" data-testid="{testid}-reason">{reason}</span>
    {/if}
</button>

<style>
    /* The label stands 8 px from the button's start edge, toward the map (44 px from its end edge), as it did when it
       slid in; it only fades and moves a few pixels now. It takes no pointer. */
    .label {
        position: absolute;
        top: 50%;
        right: 44px;
        padding: 4px 8px;
        border-radius: var(--k-radius-row);
        color: var(--k-fg);
        font-size: 14px;
        line-height: 1.4;
        white-space: nowrap;
        pointer-events: none;
        user-select: none;
        opacity: 0;
        translate: 8px -50%;
        transition:
            opacity var(--k-dur-fast) var(--k-ease-out-expo),
            translate var(--k-dur-fast) var(--k-ease-out-expo);
    }
    .label[data-shown="true"],
    .k-control:focus-visible .label {
        opacity: 1;
        translate: 0 -50%;
    }
    @media (hover: hover) {
        .k-control:hover .label {
            opacity: 1;
            translate: 0 -50%;
        }
    }
    /* No hover (a tablet or a phone): holding the tool names it. A tap, which is shorter, shows nothing while it is held. */
    @media (hover: none) {
        .k-control {
            -webkit-touch-callout: none;
            user-select: none;
        }
        .k-control:active .label {
            opacity: 1;
            translate: 0 -50%;
            transition-delay: 500ms;
        }
    }
    @media (prefers-reduced-motion: reduce) {
        .label {
            translate: 0 -50%;
            transition: none;
        }
    }
    /* Without the fade the hold still waits its half second: a tap must not flash the name. */
    @media (hover: none) and (prefers-reduced-motion: reduce) {
        .k-control:active .label {
            transition: opacity 0s linear 500ms;
        }
    }
</style>
