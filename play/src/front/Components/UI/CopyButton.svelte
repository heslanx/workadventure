<script lang="ts">
    import { onDestroy } from "svelte";
    import { LL } from "../../../i18n/i18n-svelte";
    import { copyToClipboard, type CopyResult } from "../../Utils/copyToClipboard";
    import { IconCheck, IconCopy } from "@wa-icons";

    interface Props {
        text: string | (() => string);
        label?: string;
        copiedLabel?: string;
        failedLabel?: string;
        ariaLabel?: string;
        fallbackElement?: HTMLElement | null;
        iconOnly?: boolean;
        showStatus?: boolean;
        variant?: "primary" | "secondary" | "ghost" | "danger";
        size?: "sm" | "md" | "lg";
        dataTestId?: string;
        statusTestId?: string;
        class?: string;
        oncopy?: (result: CopyResult) => void;
    }

    let {
        text,
        label = $LL.konclui.copyAction.copy(),
        copiedLabel = $LL.konclui.copyAction.copied(),
        failedLabel = $LL.konclui.copyAction.failed(),
        ariaLabel,
        fallbackElement = null,
        iconOnly = false,
        showStatus = false,
        variant = "secondary",
        size = "md",
        dataTestId,
        statusTestId,
        class: className = "",
        oncopy,
    }: Props = $props();

    let copyState = $state<"idle" | "copied" | "failed">("idle");
    let resetTimer: ReturnType<typeof setTimeout> | undefined;

    let minHeightClass = $derived(size === "sm" ? "min-h-9" : size === "lg" ? "min-h-12" : "min-h-11");

    let statusMessage = $derived(copyState === "copied" ? copiedLabel : copyState === "failed" ? failedLabel : "");

    let buttonAriaLabel = $derived(
        iconOnly ? (ariaLabel ?? (copyState === "copied" ? copiedLabel : label)) : ariaLabel,
    );

    function scheduleReset(): void {
        resetTimer = setTimeout(() => {
            copyState = "idle";
        }, 2000);
    }

    async function handleClick(): Promise<void> {
        clearTimeout(resetTimer);
        const value = typeof text === "function" ? text() : text;
        const result = await copyToClipboard(value, { fallbackElement });
        if (result.ok) {
            copyState = "copied";
            scheduleReset();
        } else {
            copyState = "failed";
        }
        oncopy?.(result);
    }

    onDestroy(() => clearTimeout(resetTimer));
</script>

<span class="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
    <button
        type="button"
        class="k-button k-press {minHeightClass} {className}"
        data-variant={variant}
        data-size={size}
        data-copied={copyState === "copied" ? "true" : undefined}
        data-testid={dataTestId}
        aria-label={buttonAriaLabel}
        title={iconOnly ? buttonAriaLabel : undefined}
        onclick={handleClick}
    >
        {#if copyState === "copied"}
            <IconCheck class="size-4 k-icon-pop" aria-hidden="true" />
        {:else}
            <IconCopy class="size-4" aria-hidden="true" />
        {/if}
        {#if !iconOnly}
            <span>{!showStatus && copyState === "copied" ? copiedLabel : label}</span>
        {/if}
    </button>
    <span
        class={showStatus ? "text-xs text-(--k-fg-2)" : "sr-only"}
        role="status"
        aria-live="polite"
        data-testid={statusTestId}
    >
        {statusMessage}
    </span>
</span>
