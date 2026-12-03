<script lang="ts">
    import { onMount, onDestroy } from "svelte";
    import tooltipArrow from "../images/arrow-top.svg";

    interface Props {
        text: string;
        rightPosition?: boolean | string;
        leftPosition?: boolean | string;
    }

    let { text, rightPosition = false, leftPosition = false }: Props = $props();

    let tooltipElement: HTMLDivElement | undefined = $state();
    let visible = $state(false);
    const tooltipId = $props.id();

    let toolTipPosition = $derived(
        leftPosition === true || leftPosition === "true"
            ? "left-tooltip"
            : rightPosition === true || rightPosition === "true"
              ? "right-tooltip"
              : "top-tooltip",
    );

    let originClass = $derived(
        leftPosition === true || leftPosition === "true"
            ? "origin-right"
            : rightPosition === true || rightPosition === "true"
              ? "origin-left"
              : "origin-top",
    );

    function hide() {
        visible = false;
    }

    function show() {
        visible = true;
    }

    function onWindowKeydown(event: KeyboardEvent) {
        if (event.key === "Escape" && visible) {
            hide();
        }
    }

    let parent: HTMLElement | null = null;

    onMount(() => {
        parent = tooltipElement?.parentElement ?? null;
        if (!parent) return;
        parent.addEventListener("mouseenter", show);
        parent.addEventListener("mouseleave", hide);
        parent.addEventListener("focusin", show);
        parent.addEventListener("focusout", hide);
        if (!parent.getAttribute("aria-describedby")) {
            parent.setAttribute("aria-describedby", tooltipId);
        }
    });

    onDestroy(() => {
        if (!parent) return;
        parent.removeEventListener("mouseenter", show);
        parent.removeEventListener("mouseleave", hide);
        parent.removeEventListener("focusin", show);
        parent.removeEventListener("focusout", hide);
        if (parent.getAttribute("aria-describedby") === tooltipId) {
            parent.removeAttribute("aria-describedby");
        }
    });
</script>

<svelte:window onkeydown={onWindowKeydown} />

<div bind:this={tooltipElement}>
    <div
        id={tooltipId}
        role="tooltip"
        aria-hidden={!visible}
        class="util-tooltip fixed top-[70px] text-sm rounded w-40 px-4 py-2 text-(--k-fg) start-1/2 -translate-x-1/2 text-center pointer-events-none z-(--k-z-tooltip) before:content-[''] before:absolute before:w-full before:h-full before:z-1 before:start-0 before:top-0 before:rounded before:bg-contrast/80 after:content-[''] after:absolute after:z-0 after:w-full after:bg-transparent after:h-full after:-top-4 after:-start-0 {originClass} {toolTipPosition} {visible
            ? 'opacity-100 scale-100 visible'
            : 'opacity-0 scale-95 invisible'}"
    >
        <img
            loading="eager"
            src={tooltipArrow}
            class="content-[''] absolute -top-1 start-0 end-0 m-auto w-2 h-1"
            alt=""
            style="visibility: hidden;"
            draggable="false"
        />
        <span class="relative z-10">
            {text}
        </span>
    </div>
</div>

<style>
    .util-tooltip {
        transition:
            opacity var(--k-dur-tooltip, 125ms) var(--k-ease-out, cubic-bezier(0.32, 0.72, 0, 1)),
            transform var(--k-dur-tooltip, 125ms) var(--k-ease-out, cubic-bezier(0.32, 0.72, 0, 1));
    }

    @media (prefers-reduced-motion: reduce) {
        .util-tooltip {
            transition: none;
        }
    }
</style>
