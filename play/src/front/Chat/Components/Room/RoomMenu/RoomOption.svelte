<script lang="ts">
    import type { WorkAdventureComponent } from "../../../../../types/component";

    interface Props {
        IconComponent: WorkAdventureComponent;
        title: string;
        /** Optional second line, e.g. a small colored tag (see {@link tagText}). */
        tagText?: string;
        dataTestId?: string;
        variant?: "default" | "danger";
        bg?: string;
        disabled?: boolean;
        onclick?: () => void;
    }

    let {
        IconComponent,
        title,
        tagText = undefined,
        dataTestId = undefined,
        variant = "default",
        bg = "",
        disabled = false,
        onclick,
    }: Props = $props();

    let isDanger = $derived(variant === "danger" || bg.includes("danger"));
</script>

<button
    type="button"
    role="menuitem"
    tabindex="-1"
    class="k-menu-row {tagText ? '!items-start !py-2' : ''} {isDanger ? '!text-(--k-danger-text)' : ''}"
    data-testid={dataTestId}
    onclick={(event) => {
        event.stopPropagation();
        event.preventDefault();
        onclick?.();
    }}
    {disabled}
>
    <span class="k-menu-lead {tagText ? 'mt-0.5' : ''}">
        <IconComponent aria-hidden="true" />
    </span>
    {#if tagText}
        <span class="flex min-w-0 flex-1 flex-col gap-1">
            <span class="leading-snug">{title}</span>
            <span
                class="inline-flex w-fit rounded-sm bg-amber-500/25 px-1.5 py-0.5 text-xxs font-semibold uppercase tracking-wide text-amber-200"
            >
                {tagText}
            </span>
        </span>
    {:else}
        <span class="k-menu-label">{title}</span>
    {/if}
</button>
