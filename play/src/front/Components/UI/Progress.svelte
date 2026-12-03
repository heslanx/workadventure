<script lang="ts">
    interface Props {
        value?: number;
        max?: number;
        label?: string;
        showValue?: boolean;
        variant?: "accent" | "success" | "danger";
        size?: "sm" | "md";
        dataTestId?: string;
        class?: string;
    }

    let {
        value,
        max = 100,
        label,
        showValue = false,
        variant = "accent",
        size = "sm",
        dataTestId,
        class: className = "",
    }: Props = $props();

    let safeMax = $derived(max > 0 ? max : 100);
    let indeterminate = $derived(value === undefined || !Number.isFinite(value));
    let clampedValue = $derived(indeterminate ? 0 : Math.min(safeMax, Math.max(0, value ?? 0)));
    let ratio = $derived(indeterminate ? 0 : clampedValue / safeMax);
    let percent = $derived(Math.round(ratio * 100));
</script>

<div class="flex flex-col gap-1.5 w-full {className}" data-testid={dataTestId}>
    {#if label || (showValue && !indeterminate)}
        <div class="flex items-center justify-between gap-2 text-xs font-semibold text-(--k-fg-2)">
            {#if label}
                <span>{label}</span>
            {/if}
            {#if showValue && !indeterminate}
                <span class="tabular-nums text-(--k-fg-muted)">{percent}%</span>
            {/if}
        </div>
    {/if}
    <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={indeterminate ? undefined : clampedValue}
        data-size={size}
        class="k-progress-track"
    >
        <div
            class="k-progress-fill"
            data-variant={variant}
            data-state={indeterminate ? "indeterminate" : "determinate"}
            style:--k-progress={indeterminate ? undefined : ratio}
        ></div>
    </div>
</div>
