<script lang="ts">
    import type { Snippet } from "svelte";

    interface Props {
        title?: string;
        description?: string;
        size?: "sm" | "md";
        role?: "status" | "alert";
        dataTestId?: string;
        class?: string;
        icon?: Snippet;
        action?: Snippet;
        children?: Snippet;
    }

    let {
        title,
        description,
        size = "md",
        role = "status",
        dataTestId,
        class: className = "",
        icon,
        action,
        children,
    }: Props = $props();
</script>

<div {role} data-testid={dataTestId} data-size={size} class="k-empty {className}">
    {#if icon}
        <div class="k-empty-icon" aria-hidden="true">
            {@render icon()}
        </div>
    {/if}
    {#if title}
        <p class="k-empty-title">{title}</p>
    {/if}
    {#if description}
        <p class="k-empty-description">{description}</p>
    {:else if children}
        <div class="k-empty-description">
            {@render children()}
        </div>
    {/if}
    {#if action}
        <div class="k-empty-actions">
            {@render action()}
        </div>
    {/if}
</div>
