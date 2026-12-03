<script lang="ts">
    import { LL } from "../../i18n/i18n-svelte";

    interface Props {
        size?: number;
        color?: string;
        loadingText?: string;
        customClass?: string;
    }

    let { size = 6, color = "", loadingText = $LL.mapEditor.settings.loading(), customClass = "" }: Props = $props();

    const dimension = $derived(`${Math.max(1, size) * 0.25}rem`);
    const explicitColor = $derived(/^(?:#|rgb\(|hsl\(|oklch\(|var\()/i.test(color.trim()) ? color.trim() : undefined);
    const formattedText = $derived(loadingText ? `${loadingText.replace(/(?:\.{3}|…)\s*$/, "")}…` : "");
</script>

<div role="status" aria-busy="true" class="pure-loader flex flex-col items-center justify-center gap-3 {customClass}">
    <svg
        class="pure-loader-spinner text-(--k-accent) animate-[spin_0.9s_linear_infinite]"
        style:width={dimension}
        style:height={dimension}
        style:color={explicitColor}
        viewBox="0 0 24 24"
        aria-hidden="true"
    >
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.25" stroke-opacity="0.2" />
        <path fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" d="M12 3a9 9 0 0 1 9 9" />
    </svg>
    {#if formattedText}
        <p class="m-0 text-sm font-medium text-(--k-fg-2)" style:color={explicitColor}>{formattedText}</p>
    {/if}
</div>

<style>
    @media (prefers-reduced-motion: reduce) {
        .pure-loader-spinner {
            animation-duration: 2s;
        }
    }
</style>
