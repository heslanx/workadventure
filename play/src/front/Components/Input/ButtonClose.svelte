<script lang="ts">
    import { LL } from "../../../i18n/i18n-svelte";
    import { IconX } from "@wa-icons";

    interface Props {
        dataTestId?: string;
        id?: string;
        bgColor?: string;
        hoverColor?: string;
        textColor?: string;
        size?: "xs" | "sm" | "md" | "lg";
        extraButtonClasses?: string;
        onclick?: (event: MouseEvent) => void;
    }

    let {
        dataTestId = undefined,
        id = undefined,
        bgColor = "bg-white/20",
        hoverColor = "bg-white/30",
        textColor = "text-white",
        size = "lg",
        extraButtonClasses = "",
        onclick,
    }: Props = $props();

    const HOVER_CLASSES: Record<string, string> = {
        "bg-white/10": "hover:bg-white/10",
        "bg-white/20": "hover:bg-white/20",
        "bg-white/30": "hover:bg-white/30",
        "bg-white/40": "hover:bg-white/40",
        "bg-(--k-hover)": "hover:bg-(--k-hover)",
    };

    let hoverClass = $derived(HOVER_CLASSES[hoverColor] ?? "hover:bg-(--k-hover)");

    let sizeClasses = $derived(
        size === "xs"
            ? "h-6 w-6 text-sm hit-area"
            : size === "sm"
              ? "h-8 w-8 text-base hit-area-lg"
              : size === "md"
                ? "h-10 w-10 text-lg hit-area-lg"
                : "h-12 w-12 text-2xl",
    );

    function handleClick(event: MouseEvent) {
        event.preventDefault();
        event.stopPropagation();
        onclick?.(event);
    }
</script>

<button
    type="button"
    {id}
    class="{sizeClasses} k-focus-ring k-press p-0 flex items-center justify-center rounded-(--k-radius-control) close-window transition-colors duration-(--k-dur-fast) aspect-square {textColor} {bgColor} {hoverClass} close-btn {extraButtonClasses}"
    data-testid={dataTestId}
    aria-label={$LL.actionbar.close()}
    onclick={handleClick}
>
    <IconX aria-hidden="true" />
</button>
