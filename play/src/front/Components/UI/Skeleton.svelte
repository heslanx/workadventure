<script lang="ts">
    interface Props {
        variant?: "rect" | "text" | "circle";
        width?: string;
        height?: string;
        lines?: number;
        label?: string;
        dataTestId?: string;
        class?: string;
    }

    let { variant = "rect", width, height, lines = 1, label, dataTestId, class: className = "" }: Props = $props();

    let count = $derived(Math.max(1, Math.floor(lines)));
</script>

{#if count > 1}
    <div
        role={label ? "status" : undefined}
        aria-hidden={label ? undefined : "true"}
        data-testid={dataTestId}
        class="flex flex-col gap-2 {className}"
    >
        {#if label}
            <span class="sr-only">{label}</span>
        {/if}
        {#each Array.from({ length: count }, (_, index) => index) as index (index)}
            <span
                class="k-skeleton {index === count - 1 && !width ? 'w-3/4' : 'w-full'}"
                data-variant={variant}
                style:width={index === count - 1 && !width ? undefined : width}
                style:height
                aria-hidden="true"
            ></span>
        {/each}
    </div>
{:else if label}
    <div role="status" data-testid={dataTestId} class="inline-flex items-center {className}">
        <span class="sr-only">{label}</span>
        <span class="k-skeleton w-full h-full" data-variant={variant} style:width style:height aria-hidden="true"
        ></span>
    </div>
{:else}
    <span
        data-testid={dataTestId}
        data-variant={variant}
        class="k-skeleton {className}"
        style:width
        style:height
        aria-hidden="true"
    ></span>
{/if}
