<script lang="ts">
    import type { Snippet } from "svelte";

    interface Props {
        variant?: "danger" | "success" | "warning" | "neutral" | "primary" | "info";
        title?: string;
        icon?: Snippet;
        action?: Snippet;
        id?: string;
        role?: "alert" | "status" | "note";
        dataTestId?: string;
        class?: string;
        children?: Snippet;
    }

    let {
        variant = "danger",
        title,
        icon,
        action,
        id,
        role,
        dataTestId,
        class: className = "",
        children,
    }: Props = $props();

    // Explicit Tailwind palette classes so CSS extraction emits every token; /35 borders keep contrast subtle.
    const VARIANT_CLASSES = {
        danger: "bg-danger-1200/85 border-danger/35 text-danger-200",
        success: "bg-contrast-900/90 border-success/35 text-success",
        warning: "bg-warning-1200/85 border-warning/35 text-warning-200",
        neutral: "bg-(--k-elevated) border-(--k-border) text-(--k-fg-2)",
        primary: "bg-(--k-accent) border-(--k-accent) text-(--k-on-accent)",
        info: "bg-(--k-elevated) border-(--k-accent)/35 text-(--k-fg)",
    } as const;

    const TITLE_CLASSES = {
        danger: "text-(--k-danger-text)",
        success: "text-(--k-success-text)",
        warning: "text-warning-300",
        neutral: "text-(--k-fg)",
        primary: "text-(--k-on-accent)",
        info: "text-(--k-accent)",
    } as const;
</script>

<div
    {id}
    {role}
    data-testid={dataTestId}
    data-variant={variant}
    class={[
        "grid items-start gap-x-2.5 gap-y-2 border border-solid rounded-(--k-radius-menu) px-3 py-2 text-sm leading-snug",
        icon && action
            ? "grid-cols-[auto_minmax(0,1fr)] sm:grid-cols-[auto_minmax(0,1fr)_auto]"
            : icon
              ? "grid-cols-[auto_minmax(0,1fr)]"
              : action
                ? "grid-cols-[minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_auto]"
                : "grid-cols-[minmax(0,1fr)]",
        VARIANT_CLASSES[variant],
        className,
    ]}
>
    {#if icon}
        <div class="shrink-0 flex items-center mt-0.5 {TITLE_CLASSES[variant]}" aria-hidden="true">
            {@render icon()}
        </div>
    {/if}
    <div class="min-w-0 space-y-0.5">
        {#if title}
            <div class="font-semibold leading-snug {TITLE_CLASSES[variant]}">{title}</div>
        {/if}
        {#if children}
            <div class="leading-relaxed">
                {@render children()}
            </div>
        {/if}
    </div>
    {#if action}
        <div
            class={[
                "flex flex-wrap items-center gap-1.5 sm:row-start-1 sm:self-center",
                icon ? "col-start-2 sm:col-start-3" : "col-start-1 sm:col-start-2",
            ]}
        >
            {@render action()}
        </div>
    {/if}
</div>
