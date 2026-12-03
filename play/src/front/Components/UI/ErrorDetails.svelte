<script lang="ts">
    import LL from "../../../i18n/i18n-svelte";
    import CopyButton from "./CopyButton.svelte";
    import { IconChevronDown } from "@wa-icons";

    interface Props {
        /** The technical text: an error code, the message the browser gave. Shown as it is, and copied as it is. */
        text: string;
    }

    let { text }: Props = $props();

    let open = $state(false);
    let textElement: HTMLElement | undefined = $state();
</script>

<!-- Collapsed by default: the sentence above says what to do, the details are for support. -->
<details class="w-full text-left" data-testid="error-details" ontoggle={(event) => (open = event.currentTarget.open)}>
    <summary
        class="k-focus-ring flex min-h-11 cursor-pointer list-none items-center justify-center gap-1 rounded-full text-sm text-(--k-fg-2) hover:text-(--k-fg) [&::-webkit-details-marker]:hidden"
    >
        <span class="k-turn inline-flex" class:is-open={open} aria-hidden="true">
            <IconChevronDown class="size-4" />
        </span>
        {$LL.error.errorScreen.showDetails()}
    </summary>
    <div class="mt-2 rounded-(--k-radius-menu) border border-solid border-(--k-border) bg-(--k-card) p-3">
        <pre
            class="errorDetails m-0 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap text-(--k-fg-2)"
            bind:this={textElement}>{text}</pre>
        <div class="mt-2">
            <CopyButton
                {text}
                label={$LL.error.errorScreen.copyDetails()}
                copiedLabel={$LL.error.errorScreen.detailsCopied()}
                failedLabel={$LL.error.errorScreen.copyFailed()}
                fallbackElement={textElement}
                showStatus
                dataTestId="error-details-copy"
                statusTestId="error-details-status"
                class="rounded-full!"
            />
        </div>
    </div>
</details>

<style>
    /* Prefixed too, or WebKit ignores the opt-in and `body` keeps this unselectable. */
    .errorDetails {
        -webkit-user-select: text;
        user-select: text;
    }
</style>
