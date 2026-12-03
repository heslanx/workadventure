<script lang="ts">
    import { onMount } from "svelte";
    import { errorStore, hasClosableMessagesInErrorStore } from "../../Stores/ErrorStore";
    import { LL } from "../../../i18n/i18n-svelte";
    import { connectionManager } from "../../Connection/ConnectionManager";
    import { REPORT_ISSUES_URL } from "../../Enum/EnvironmentVariable";
    import { focusTrap } from "../../Utils/focusTrap";
    import ErrorDetails from "./ErrorDetails.svelte";
    import { primaryRecoveryButton, quietRecoveryButton } from "./recoveryButtons";

    const uid = $props.id();
    const titleId = `${uid}-title`;
    const summaryId = `${uid}-summary`;

    function close(): void {
        errorStore.clearClosableMessages();
    }

    function refresh(): void {
        window.location.reload();
    }

    // Where to report a problem: the world's own page, then the one this deployment is configured with. There is no
    // help page of our own to point to, so with neither the dialog says to ask the world's administrator, and links
    // nowhere. (It used to send everyone to the FAQ of the upstream project.)
    function httpUrl(value: string | undefined): string | undefined {
        if (!value) return undefined;
        try {
            const url = new URL(value, window.location.href);
            return url.protocol === "http:" || url.protocol === "https:" ? url.href : undefined;
        } catch (error) {
            console.warn("The report issues URL is not a valid URL", value, error);
            return undefined;
        }
    }
    let reportUrl = $derived(httpUrl(connectionManager.currentRoom?.reportIssuesUrl) ?? httpUrl(REPORT_ISSUES_URL));

    // A sentence in our words first, the message as it was thrown below, for support.
    let summary = $derived(
        $hasClosableMessagesInErrorStore
            ? $LL.error.errorDialog.summaryClosable()
            : $LL.error.errorDialog.summaryBlocking(),
    );
    let rawMessages = $derived(
        $errorStore
            .map((error) => String(error.message ?? "").trim())
            .filter(Boolean)
            .join("\n\n"),
    );

    // Focus: the dialog covers the screen, so it takes it. A message that can be closed has a harmless first button;
    // one that cannot is not offered a key press that reloads the page.
    let dialogElement: HTMLElement | undefined = $state();
    let closeButton: HTMLButtonElement | undefined = $state();
    onMount(() => {
        (closeButton ?? dialogElement)?.focus({ preventScroll: true });
    });

    function onKeyDown(event: KeyboardEvent): void {
        if (event.key === "Escape" && $hasClosableMessagesInErrorStore) {
            event.preventDefault();
            event.stopPropagation();
            close();
        }
    }
</script>

<div
    class="k-chrome k-scroll-y overscroll-contain pointer-events-auto absolute inset-x-0 top-[15%] z-[230] mx-auto flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[28rem] flex-col gap-4 rounded-(--k-radius-surface) p-5 text-(--k-fg) outline-none"
    role="alertdialog"
    aria-modal="true"
    aria-labelledby={titleId}
    aria-describedby={summaryId}
    tabindex="-1"
    data-testid="error-dialog"
    bind:this={dialogElement}
    use:focusTrap
    onkeydown={onKeyDown}
>
    <h2 id={titleId} class="m-0 text-xl leading-tight font-bold tracking-[-0.01em] text-(--k-fg)">
        {$LL.error.errorDialog.title()}
    </h2>
    <p id={summaryId} class="m-0 text-sm leading-relaxed text-(--k-fg-2)">{summary}</p>

    {#if rawMessages}
        <ErrorDetails text={rawMessages} />
    {/if}

    {#if reportUrl}
        <p class="m-0 text-sm leading-relaxed text-(--k-fg-2)">
            {$LL.error.errorDialog.hasReportIssuesUrl()}
            <a
                href={reportUrl}
                target="_blank"
                rel="noopener noreferrer"
                class="k-focus-ring text-(--k-fg) underline break-all"
                data-testid="error-dialog-report"
            >
                {reportUrl}
            </a>
        </p>
    {:else}
        <p class="m-0 text-sm leading-relaxed text-(--k-fg-2)">{$LL.error.errorDialog.noReportIssuesUrl()}</p>
    {/if}

    <!-- Always a way out: a message that cannot be closed still has the reload. -->
    <div class="flex w-full flex-col items-stretch justify-center gap-2 sm:flex-row">
        {#if $hasClosableMessagesInErrorStore}
            <button
                type="button"
                class={primaryRecoveryButton}
                data-testid="error-dialog-close"
                bind:this={closeButton}
                onclick={close}
            >
                {$LL.error.errorDialog.close()}
            </button>
            <button type="button" class={quietRecoveryButton} data-testid="error-dialog-reload" onclick={refresh}>
                {$LL.error.errorDialog.reload()}
            </button>
        {:else}
            <button type="button" class={primaryRecoveryButton} data-testid="error-dialog-reload" onclick={refresh}>
                {$LL.error.errorDialog.reload()}
            </button>
        {/if}
    </div>
</div>
