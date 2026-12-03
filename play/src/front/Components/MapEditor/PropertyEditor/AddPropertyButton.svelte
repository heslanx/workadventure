<script lang="ts">
    import { fade } from "../../../Utils/reducedMotion";
    import type { WorkAdventureComponent } from "../../../../types/component";
    import { createFloatingUiActions } from "../../../Utils/svelte-floatingui";

    interface Props {
        headerText?: string;
        descriptionText?: string;
        img?: string | WorkAdventureComponent;
        style?: string;
        active?: boolean;
        disabled?: boolean;
        onclick?: (event: MouseEvent) => void;
        testId?: string;
    }

    let {
        headerText,
        descriptionText,
        img,
        style,
        active = false,
        disabled = false,
        onclick,
        testId,
    }: Props = $props();

    let isHovered = $state(false);

    const [floatingUiRef, floatingUiContent, arrowAction] = createFloatingUiActions(
        {
            placement: "bottom",
        },
        12,
    );

    let hoverTimeout: ReturnType<typeof setTimeout> | undefined;

    function onMouseEnter() {
        hoverTimeout = setTimeout(() => {
            isHovered = true;
        }, 400);
    }

    function onMouseLeave() {
        isHovered = false;
        if (hoverTimeout) {
            clearTimeout(hoverTimeout);
            hoverTimeout = undefined;
        }
    }
</script>

<button
    onmouseenter={onMouseEnter}
    onmouseleave={onMouseLeave}
    class={`add-property-button k-focus-ring tooltip min-h-11 min-w-11 p-3 flex justify-center items-center border border-solid rounded-lg relative flex-col m-[0.25rem_0.125rem] transition-colors ${
        active
            ? "bg-(--k-accent)/15 border-(--k-accent) text-(--k-accent)"
            : "border-(--k-border) text-(--k-fg-muted) hover:bg-(--k-hover) hover:text-(--k-fg)"
    }`}
    use:floatingUiRef
    data-testid={testId}
    aria-label={headerText}
    aria-pressed={active}
    {style}
    onclick={(event) => {
        if (disabled) return;
        onclick?.(event);
    }}
    {disabled}
>
    <div class="w-8 h-8 flex flex-wrap items-center justify-center" style={disabled ? `opacity: 0.5;` : ""}>
        {#if typeof img === "string"}
            <img draggable="false" class="max-w-[75%] max-h-[75%]" src={img} alt="" />
        {:else if img !== undefined}
            {@const Image = img}
            <Image class={active ? "text-(--k-accent)" : "text-(--k-fg)"} font-size="20" aria-hidden="true" />
        {/if}
    </div>
</button>

{#if isHovered}
    <div
        class="tooltiptext z-[310] p-2 absolute text-xs k-chrome rounded-md text-(--k-fg) max-w-full"
        use:floatingUiContent
        transition:fade={{ duration: 200 }}
    >
        <div use:arrowAction></div>
        <p class="text-sm m-0 font-semibold">{headerText}</p>
        {descriptionText}
    </div>
{/if}

<style>
    .tooltip {
        position: relative;
        display: inline-block;
    }

    .add-property-button {
        display: flex;
    }

    button:disabled {
        pointer-events: all;
        cursor: default;

        div {
            cursor: default;
        }

        img {
            opacity: 0.5;
            cursor: default;
        }
    }
</style>
