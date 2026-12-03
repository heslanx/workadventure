<script lang="ts">
    import type { Snippet } from "svelte";
    import { onMount } from "svelte";
    import { fade, isReducedMotion } from "../../Utils/reducedMotion";
    import { LL } from "../../../i18n/i18n-svelte";
    import { isMac } from "../../WebRtc/DeviceUtils";
    import tooltipArrow from "../images/arrow-top.svg";
    import { placeTooltip, TOOLTIP_GAP_PX, TOOLTIP_MIN_BELOW_OFFSET_PX, type TooltipSide } from "./tooltipPlacement";

    interface Props {
        helpMedia?: string | null;
        hasImage?: boolean;
        hasDesc?: boolean;
        title?: string;
        desc?: string;
        delayBeforeAppear?: number;
        shortcuts?: string[];
        /** So the control can point at it with `aria-describedby`. */
        id?: string;
        children?: Snippet;
    }

    let {
        helpMedia = null,
        hasImage = true,
        hasDesc = true,
        title = "",
        desc = "",
        delayBeforeAppear = 500,
        shortcuts = [],
        id = undefined,
        children,
    }: Props = $props();

    let tooltip: HTMLDivElement | undefined = $state();
    let side: TooltipSide = $state("bottom");
    let shiftX = $state(0);
    let dismissed = $state(false);

    let showsDescription = $derived(hasDesc && desc.trim() !== "");
    // A tooltip with nothing to say is not drawn: no filler, no empty box.
    let hasContent = $derived(
        title.trim() !== "" || showsDescription || Boolean(helpMedia) || shortcuts.length > 0 || children !== undefined,
    );

    // Placed against the control it is a child of: below it, unless that leaves the screen (the dock stands on the
    // bottom edge), then above it. Read from the layout size, which the entrance does not move.
    onMount(() => {
        const element = tooltip;
        const anchor = element?.offsetParent ?? element?.parentElement;
        if (!element || !anchor) return;
        const view = element.ownerDocument.defaultView ?? window;
        const rect = anchor.getBoundingClientRect();
        const placement = placeTooltip({
            anchor: { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
            size: { width: element.offsetWidth, height: element.offsetHeight },
            viewport: { width: view.innerWidth, height: view.innerHeight },
            rtl: view.getComputedStyle(element).direction === "rtl",
        });
        side = placement.side;
        shiftX = placement.shiftX;
    });

    // A tooltip that covers something can always be put away (WCAG 1.4.13).
    function onKeydown(event: KeyboardEvent): void {
        if (event.key === "Escape") dismissed = true;
    }
</script>

<svelte:window onkeydown={onKeydown} />

{#if hasContent && !dismissed}
    <link rel="preload" as="image" href={tooltipArrow} />
    <!--
      pointer-events-none: this is a hint, and it is positioned over whatever sits next to the control (a
      shared-screen tile, another button). Capturing clicks it never uses means the element underneath silently stops
      responding while the tooltip is up. Its content is purely informational (media, title, shortcuts, description,
      and a caller snippet that only ever holds text and icons), so it has nothing to lose by letting clicks through.
    -->
    <div
        bind:this={tooltip}
        {id}
        role="tooltip"
        data-side={side}
        class="sm:block pointer-events-none absolute p-1.5 max-w-[calc(100vw-1rem)] {hasImage && showsDescription
            ? 'w-64'
            : 'min-w-[128px] text-center'} z-[500] text-white rounded-lg -start-2 before:content-[''] before:absolute before:w-full before:h-full before:z-1 before:start-0 before:top-0 before:rounded-lg before:bg-contrast/80"
        style:top={side === "bottom"
            ? `max(calc(100% + ${TOOLTIP_GAP_PX}px), ${TOOLTIP_MIN_BELOW_OFFSET_PX}px)`
            : undefined}
        style:bottom={side === "top" ? `calc(100% + ${TOOLTIP_GAP_PX}px)` : undefined}
        style:translate={shiftX === 0 ? undefined : `${shiftX}px 0`}
        in:fade={{ delay: delayBeforeAppear, duration: 150 }}
    >
        <!-- The arrow takes the tooltip's own fill: the image is only its shape. It points at the control. -->
        <span
            aria-hidden="true"
            class="absolute start-9 m-auto w-2 h-1 bg-(--k-chrome,#1b2a41) {side === 'top'
                ? '-bottom-1 rotate-180'
                : '-top-1'}"
            style:translate={shiftX === 0 ? undefined : `${-shiftX}px 0`}
            style:mask="url({tooltipArrow}) center / contain no-repeat"
            style:-webkit-mask="url({tooltipArrow}) center / contain no-repeat"
        ></span>
        <div class="relative z-10 pb-3 overflow-hidden flex flex-col gap-2">
            {#if helpMedia}
                {#if helpMedia.endsWith(".mp4")}
                    <video autoplay={!isReducedMotion()} muted loop class="w-full rounded-md">
                        <source src={helpMedia} type="video/mp4" />
                        {$LL.actionbar.help.videoNotSupported()}
                    </video>
                {:else}
                    <img alt="" src={helpMedia} class="w-full rounded-md" loading="lazy" draggable="false" />
                {/if}
            {/if}
            <div class="flex flex-col gap-2 items-start px-1 pt-1">
                <div class="flex flex-row items-start justify-between w-full">
                    <div class="text-lg bold leading-none">
                        {title}
                    </div>
                    {#if shortcuts.length > 0}
                        <div class="ps-4 text-xs opacity-80 pb-1 flex flex-row items-center gap-1">
                            {#each shortcuts as shortcut, index (index)}
                                <div
                                    class="text-sm min-h-[1.625rem] leading-none font-bold p-1.5 rounded border border-solid border-white/50 flex items-center justify-center w-fit shadow-white/50 shadow-[0_2px_0px_rgba(0,0,0,0.50)] mb-[2px] {shortcut.length <
                                    2
                                        ? ' aspect-square'
                                        : ''}"
                                >
                                    {isMac() ? shortcut.replace(/\bctrl\b/gi, "cmd") : shortcut}
                                </div>
                                {#if index < shortcuts.length - 1}
                                    <span class="text-sm font-bold"> + </span>
                                {/if}
                            {/each}
                        </div>
                    {/if}
                </div>
                {#if showsDescription}
                    <div class="text-xs opacity-80">
                        {desc}
                    </div>
                {/if}
            </div>
        </div>
        {@render children?.()}
    </div>
{/if}
