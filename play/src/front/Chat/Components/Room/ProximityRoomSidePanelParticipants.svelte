<script lang="ts">
    import LL from "../../../../i18n/i18n-svelte";
    import { gameManager } from "../../../Phaser/Game/GameManager";
    import EmptyState from "../../../Components/UI/EmptyState.svelte";
    import type {
        ProximityChatSidePanelParticipant,
        ProximityChatSidePanelRoom,
    } from "../../Connection/ChatConnection";
    import { openProximityParticipantWokaMenu } from "../../Connection/Proximity/ProximityParticipantWokaMenu";
    import Avatar from "../Avatar.svelte";

    interface Props {
        room: ProximityChatSidePanelRoom;
    }

    let { room }: Props = $props();

    function getParticipantName(participant: ProximityChatSidePanelParticipant): string {
        return participant.name ?? "?";
    }

    let participantsStore = $derived(room.currentMeetingParticipantsStore);
    let participants = $derived(
        [...$participantsStore].sort((participantA, participantB) =>
            getParticipantName(participantA).localeCompare(getParticipantName(participantB)),
        ),
    );

    function openParticipantWokaMenu(participant: ProximityChatSidePanelParticipant): void {
        if (!participant.uuid) {
            return;
        }

        openProximityParticipantWokaMenu(participant, gameManager.getCurrentGameScene());
    }
</script>

<div class="flex h-full min-h-0 flex-col bg-(--k-card)" data-testid="proximityRoomSidePanelParticipants">
    <div class="border border-solid border-x-0 border-t-0 border-(--k-border-subtle) px-3 py-5">
        <div class="flex items-center justify-between gap-3">
            <div class="text-sm font-bold tracking-widest uppercase text-(--k-fg-2)">
                {$LL.chat.roomPanel.sections.participants()}
            </div>
            <div class="rounded-full bg-(--k-elevated) px-2 py-0.5 text-xs text-(--k-fg-muted)">
                {participants.length}
            </div>
        </div>
    </div>

    <div class="flex-1 overflow-y-auto k-scroll-y overscroll-contain px-3 py-3">
        {#if participants.length === 0}
            <EmptyState
                size="sm"
                dataTestId="proximityRoomSidePanelParticipantsEmpty"
                description={$LL.chat.roomPanel.proximityParticipantsEmpty()}
            />
        {:else}
            <div class="flex flex-col gap-2">
                {#each participants as participant (participant.spaceUserId)}
                    <button
                        type="button"
                        class="k-focus-ring k-press flex min-h-11 w-full items-center gap-3 rounded-(--k-radius-inner) border border-solid border-(--k-border) bg-(--k-elevated) px-3 py-2 text-left transition-colors hover:border-(--k-border-strong) hover:bg-(--k-hover) aria-disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:hover:border-(--k-border) aria-disabled:hover:bg-(--k-elevated)"
                        data-testid="proximityRoomSidePanelParticipantRow"
                        aria-disabled={!participant.uuid || undefined}
                        onclick={() => openParticipantWokaMenu(participant)}
                    >
                        <Avatar
                            compact
                            pictureStore={participant.pictureStore}
                            fallbackName={getParticipantName(participant)}
                        />

                        <div class="min-w-0 flex-1">
                            <div class="truncate text-sm font-semibold text-(--k-fg)">
                                {getParticipantName(participant)}
                            </div>
                            {#if participant.roomName}
                                <div class="truncate text-xs text-(--k-fg-muted)">
                                    {participant.roomName}
                                </div>
                            {/if}
                        </div>
                    </button>
                {/each}
            </div>
        {/if}
    </div>
</div>
