<script lang="ts">
    import type { ChatUser } from "../../Connection/ChatConnection";
    import LL from "../../../../i18n/i18n-svelte";
    import User from "./User.svelte";

    interface Props {
        userList: Array<ChatUser>;
        isMatrixChatEnabled: boolean;
    }

    const INITIAL_BATCH_SIZE = 40;
    const BATCH_STEP = 40;

    let { userList = [], isMatrixChatEnabled = true }: Props = $props();
    let visibleCount = $state(INITIAL_BATCH_SIZE);

    let displayedUsers = $derived(userList.slice(0, visibleCount));
    let remainingCount = $derived(Math.max(0, userList.length - displayedUsers.length));
</script>

{#each displayedUsers as user (user.spaceUserId ?? user.chatId)}
    <User {user} {isMatrixChatEnabled} />
{/each}
{#if remainingCount > 0}
    <button
        type="button"
        class="k-focus-ring k-press min-h-11 mx-2 mb-2 flex items-center justify-center rounded-(--k-radius-inner) text-sm text-(--k-fg-muted) hover:bg-(--k-hover) hover:text-(--k-fg) transition-colors"
        onclick={() => (visibleCount += BATCH_STEP)}
    >
        {$LL.chat.showMore({ number: remainingCount })}
    </button>
{/if}
