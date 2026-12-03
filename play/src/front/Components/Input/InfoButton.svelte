<script lang="ts">
    import type { Snippet } from "svelte";
    import { LL } from "../../../i18n/i18n-svelte";
    import { createFloatingUiActions } from "../../Utils/svelte-floatingui";

    interface Props {
        children?: Snippet;
    }

    let { children }: Props = $props();

    const [floatingUiRef, floatingUiContent, arrowAction] = createFloatingUiActions(
        {
            placement: "top",
            //strategy: 'fixed',
        },
        8,
    );

    let showTooltip = $state(false);
    const tooltipId = $props.id();

    function onWindowKeydown(event: KeyboardEvent): void {
        if (event.key === "Escape" && showTooltip) {
            showTooltip = false;
        }
    }
</script>

<svelte:window onkeydown={onWindowKeydown} />

<div>
    <!-- A real button, so the tooltip also opens with the keyboard (focus) and on touch (tap). -->
    <button
        type="button"
        use:floatingUiRef
        class="k-focus-ring block hit-area rounded-full"
        aria-label={$LL.a11y.uiMoreInfo()}
        aria-describedby={showTooltip ? tooltipId : undefined}
        aria-expanded={showTooltip}
        onmouseenter={() => (showTooltip = true)}
        onmouseleave={() => (showTooltip = false)}
        onfocus={() => (showTooltip = true)}
        onblur={() => (showTooltip = false)}
        onclick={() => (showTooltip = !showTooltip)}
        onkeydown={(event) => {
            if (event.key === "Escape") showTooltip = false;
        }}
    >
        <svg
            aria-hidden="true"
            class="icon icon-tabler icon-tabler-info-square-rounded-filled fill-contrast-200 stroke-contrast-200"
            fill="none"
            height="24"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="1.5"
            viewBox="0 0 24 24"
            width="24"
            xmlns="http://www.w3.org/2000/svg"
        >
            <path d="M0 0h24v24H0z" fill="none" stroke="none" />
            <path
                d="M12 2l.642 .005l.616 .017l.299 .013l.579 .034l.553 .046c4.687 .455 6.65 2.333 7.166 6.906l.03 .29l.046 .553l.041 .727l.006 .15l.017 .617l.005 .642l-.005 .642l-.017 .616l-.013 .299l-.034 .579l-.046 .553c-.455 4.687 -2.333 6.65 -6.906 7.166l-.29 .03l-.553 .046l-.727 .041l-.15 .006l-.617 .017l-.642 .005l-.642 -.005l-.616 -.017l-.299 -.013l-.579 -.034l-.553 -.046c-4.687 -.455 -6.65 -2.333 -7.166 -6.906l-.03 -.29l-.046 -.553l-.041 -.727l-.006 -.15l-.017 -.617l-.004 -.318v-.648l.004 -.318l.017 -.616l.013 -.299l.034 -.579l.046 -.553c.455 -4.687 2.333 -6.65 6.906 -7.166l.29 -.03l.553 -.046l.727 -.041l.15 -.006l.617 -.017c.21 -.003 .424 -.005 .642 -.005zm0 9h-1l-.117 .007a1 1 0 0 0 0 1.986l.117 .007v3l.007 .117a1 1 0 0 0 .876 .876l.117 .007h1l.117 -.007a1 1 0 0 0 .876 -.876l.007 -.117l-.007 -.117a1 1 0 0 0 -.764 -.857l-.112 -.02l-.117 -.006v-3l-.007 -.117a1 1 0 0 0 -.876 -.876l-.117 -.007zm.01 -3l-.127 .007a1 1 0 0 0 0 1.986l.117 .007l.127 -.007a1 1 0 0 0 0 -1.986l-.117 -.007z"
                stroke-width="0"
            />
        </svg>
    </button>

    <div
        id={tooltipId}
        role="tooltip"
        aria-hidden={!showTooltip}
        inert={!showTooltip}
        class="k-chrome info-tooltip {showTooltip
            ? 'opacity-100 scale-100'
            : 'opacity-0 scale-95 pointer-events-none'} absolute rounded-(--k-radius-inner) p-3 text-(--k-fg) text-sm z-(--k-z-tooltip) w-max max-w-[calc(100vw-2rem)] sm:max-w-80 origin-bottom"
        use:floatingUiContent
    >
        {@render children?.()}

        <!-- Arrow -->
        <div use:arrowAction></div>
    </div>
</div>

<style>
    .info-tooltip {
        transition:
            opacity var(--k-dur-tooltip, 125ms) var(--k-ease-out, cubic-bezier(0.32, 0.72, 0, 1)),
            transform var(--k-dur-tooltip, 125ms) var(--k-ease-out, cubic-bezier(0.32, 0.72, 0, 1));
    }

    @media (prefers-reduced-motion: reduce) {
        .info-tooltip {
            transition: none;
        }
    }
</style>
