<script lang="ts">
    import type { HTMLButtonAttributes } from "svelte/elements";
    import { IconCheck } from "@wa-icons";

    /**
     * A status row of the office menu: the dot, the name, and under it one line saying what the status changes besides
     * the dot (`MenuRow`'s one line has no room for it). It is the row the profile menu's status list draws
     * (`AvailabilityStatusList.svelte`), in the same standard (`.k-menu-row`). The caller decides the role and the
     * state (`role`, `aria-checked`, `aria-disabled`, `tabindex`) and passes them through.
     */
    interface Props extends Omit<HTMLButtonAttributes, "children" | "class" | "type"> {
        label: string;
        /** The line under the label; none for a status that changes nothing but the dot. */
        hint?: string;
        dotColor: string;
        /** Draws the check at the end of the row. */
        marked?: boolean;
    }

    let { label, hint, dotColor, marked = false, ...rest }: Props = $props();
</script>

<button type="button" class="k-menu-row k-press" {...rest}>
    <span class="k-menu-lead" aria-hidden="true">
        <i class="block size-2.5 rounded-full" style="background-color: {dotColor}"></i>
    </span>
    <span class="flex min-w-0 flex-1 flex-col">
        <span class="k-menu-label">{label}</span>
        {#if hint !== undefined}
            <span class="text-xs font-normal leading-4 text-wrap text-(--k-fg-muted)" data-testid="status-hint">
                {hint}
            </span>
        {/if}
    </span>
    {#if marked}
        <IconCheck class="k-menu-mark" width="18" height="18" aria-hidden="true" />
    {/if}
</button>
