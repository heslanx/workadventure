<script lang="ts">
    interface Props {
        text?: string;
        height?: string;
        className?: string;
    }

    let { text = "", height = "h-dvh", className = "" }: Props = $props();
</script>

<div role="status" aria-busy="true" class="grid place-items-center {height} loader {className}">
    <div class="flex items-center flex-col gap-3">
        <svg
            class="loader-spinner animate-[spin_1s_linear_infinite]"
            width="44"
            height="44"
            viewBox="0 0 24 24"
            aria-hidden="true"
        >
            <circle cx="12" cy="12" r="9" fill="none" stroke="var(--k-border-strong)" stroke-width="2" />
            <path
                fill="none"
                stroke="var(--k-accent)"
                stroke-width="2"
                stroke-linecap="round"
                d="M12 3a9 9 0 0 1 9 9"
            />
        </svg>
        {#if text}
            <p class="m-0 text-sm font-medium text-(--k-fg-2) animate-pulse motion-reduce:animate-none">{text}</p>
        {/if}
    </div>
</div>

<style>
    .loader {
        font-family: var(--font-main, Urbanist, system-ui, sans-serif);
    }

    @media (prefers-reduced-motion: reduce) {
        .loader-spinner {
            animation-duration: 2s;
        }
    }
</style>
