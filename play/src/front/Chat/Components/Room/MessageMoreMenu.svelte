<script lang="ts">
    import { onDestroy } from "svelte";
    import LL from "../../../../i18n/i18n-svelte";
    import MenuSurface from "../../../Components/UI/MenuSurface.svelte";
    import { IconArrowDown, IconCheck, IconCopy, IconMessageCircle2, IconPencil, IconTrash } from "@wa-icons";

    interface Props {
        downloadUrl?: string;
        downloadName?: string;
        onOpenThread?: () => void;
        onCopy?: () => Promise<void>;
        onEdit?: () => void;
        onDelete?: () => void;
        onClose: () => void;
        keyboardNavigation?: boolean;
    }

    let {
        downloadUrl,
        downloadName,
        onOpenThread,
        onCopy,
        onEdit,
        onDelete,
        onClose,
        keyboardNavigation = false,
    }: Props = $props();

    let copyState: "idle" | "copied" | "failed" = $state("idle");
    let closeTimeout: ReturnType<typeof setTimeout> | undefined;

    // Say it worked before going away; when the browser refuses the clipboard, say so and stay open.
    function copy() {
        onCopy?.()
            .then(() => {
                copyState = "copied";
                closeTimeout = setTimeout(onClose, 600);
            })
            .catch((error: unknown) => {
                console.error("Could not copy the message", error);
                copyState = "failed";
            });
    }

    onDestroy(() => clearTimeout(closeTimeout));

    function run(action: (() => void) | undefined) {
        onClose();
        action?.();
    }
</script>

<MenuSurface
    animate={false}
    autoFocus={keyboardNavigation}
    ariaLabel={$LL.chat.messageActions.label()}
    dataTestId="messageMoreMenu"
    onclose={onClose}
    class="min-w-44"
>
    {#if onOpenThread}
        <button
            type="button"
            role="menuitem"
            class="k-menu-row"
            data-testid="openThreadButton"
            onclick={() => run(onOpenThread)}
        >
            <span class="k-menu-lead"><IconMessageCircle2 aria-hidden="true" /></span>
            <span class="k-menu-label">{$LL.chat.thread.openThreadButtonTitle()}</span>
        </button>
    {/if}
    {#if onCopy}
        <button type="button" role="menuitem" class="k-menu-row" data-testid="copyMessageButton" onclick={copy}>
            <span class="k-menu-lead">
                {#if copyState === "copied"}
                    <IconCheck aria-hidden="true" class="k-icon-pop" />
                {:else}
                    <IconCopy aria-hidden="true" />
                {/if}
            </span>
            <span class="k-menu-label">
                {copyState === "copied"
                    ? $LL.chat.copied()
                    : copyState === "failed"
                      ? $LL.chat.copyFailed()
                      : $LL.chat.copy()}
            </span>
        </button>
    {/if}
    {#if onEdit}
        <button
            type="button"
            role="menuitem"
            class="k-menu-row"
            data-testid="editMessageButton"
            onclick={() => run(onEdit)}
        >
            <span class="k-menu-lead"><IconPencil aria-hidden="true" /></span>
            <span class="k-menu-label">{$LL.chat.messageActions.edit()}</span>
        </button>
    {/if}
    {#if downloadUrl}
        <a
            role="menuitem"
            class="k-menu-row no-underline"
            href={downloadUrl}
            download={downloadName}
            target="_blank"
            onclick={() => onClose()}
        >
            <span class="k-menu-lead"><IconArrowDown aria-hidden="true" /></span>
            <span class="k-menu-label first-letter:uppercase">{$LL.chat.file.download()}</span>
        </a>
    {/if}
    {#if onDelete}
        <hr class="k-divider" />
        <button
            type="button"
            role="menuitem"
            class="k-menu-row !text-(--k-danger-text)"
            data-testid="removeMessageButton"
            onclick={() => run(onDelete)}
        >
            <span class="k-menu-lead"><IconTrash aria-hidden="true" /></span>
            <span class="k-menu-label">{$LL.chat.delete()}</span>
        </button>
    {/if}
</MenuSurface>
