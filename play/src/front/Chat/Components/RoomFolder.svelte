<script lang="ts">
    import { onMount } from "svelte";
    import type { Attachment } from "svelte/attachments";
    import { get } from "svelte/store";
    import type { RoomFolder, ChatRoomModeration } from "../Connection/ChatConnection";
    import LL from "../../../i18n/i18n-svelte";
    import { chatSearchBarValue } from "../Stores/ChatStore";
    import { localUserStore } from "../../Connection/LocalUserStore";
    import { matrixUnreadMessagesCountStore } from "../Stores/UnreadMessagesCountStore";
    import Alert from "../../Components/UI/Alert.svelte";
    import Button from "../../Components/UI/Button.svelte";
    import Collapsible from "../../Components/UI/Collapsible.svelte";
    import EmptyState from "../../Components/UI/EmptyState.svelte";
    import RoomSubFolder from "./RoomFolder.svelte";
    import Room from "./Room/Room.svelte";
    import CreateRoomOrFolderOption from "./Room/CreateRoomOrFolderOption.svelte";
    import ShowMore from "./ShowMore.svelte";
    import RoomInvitation from "./Room/RoomInvitation.svelte";
    import RoomSuggested from "./Room/RoomSuggested.svelte";
    import UnreadCount from "./UnreadCount.svelte";
    import { rowUnreadCount } from "./showMoreUnread";
    import { sortByLastMessage } from "./sortByLastMessage";
    import { IconExclamation, IconLoader } from "@wa-icons";

    const markRovingTrigger: Attachment<HTMLElement> = (node) => {
        const button = node.closest("button");
        if (!button) return;
        button.setAttribute("data-room-row-button", "");
        button.parentElement?.setAttribute("data-roving-row", "");
    };

    interface Props {
        rootFolder: boolean;
        folder: RoomFolder & ChatRoomModeration;
    }

    let { rootFolder, folder }: Props = $props();

    let {
        name,
        folders,
        invitations,
        rooms,
        id,
        suggestedRooms,
        joinableRooms,
        joinableRoomsLoading,
        hasChildRoomsError,
    } = $derived(folder);
    let isOpen: boolean = $state((() => localUserStore.hasFolderOpened(folder.id) ?? false)());
    let joinableRoomsOpen = $state(false);
    const isFoldersOpen: { [key: string]: boolean } = {};

    let roomsByLastMessage = $derived(sortByLastMessage($rooms));
    let filteredRoom = $derived(
        $roomsByLastMessage.filter(({ name }) =>
            get(name).toLocaleLowerCase().includes($chatSearchBarValue.toLocaleLowerCase()),
        ),
    );

    $folders?.forEach((folder) => {
        if (!(folder.id in isFoldersOpen)) {
            isFoldersOpen[folder.id] = false;
        }
    });

    let filteredJoinableRooms = $derived(
        $joinableRooms.filter((joinable) => !$suggestedRooms.some((suggested) => suggested.id === joinable.id)),
    );

    let hasSuggestedRooms = $derived($suggestedRooms.length > 0);

    // A shown folder has no summary: its rows carry their own counts.
    let collapsedUnreadSummary = $derived(isOpen ? undefined : readUnreadSummary($matrixUnreadMessagesCountStore));

    // Takes the Matrix total only so the summary is recomputed whenever an unread counter changes anywhere.
    function readUnreadSummary(_matrixUnreadTotal: number) {
        return folder.getUnreadSummary();
    }

    function handleToggleFolder(nextOpen: boolean) {
        isOpen = nextOpen;
        if (isOpen) {
            localUserStore.addFolderOpened(id);
            loadOpenedFolderContent();
        } else {
            localUserStore.removeFolderOpened(id);
        }
    }

    function loadOpenedFolderContent() {
        folder.ensureChildrenLoaded();
        loadJoinableRooms();
    }

    function loadJoinableRooms() {
        folder.ensureJoinableRoomsLoaded().catch((error) => {
            console.error("Failed to load joinable rooms", error);
        });
    }

    onMount(() => {
        if (isOpen) {
            loadOpenedFolderContent();
        }
    });
</script>

<div class={`${!rootFolder ? "mx-2 p-1 bg-(--k-well) rounded-xl mb-4" : ""}`} data-roving-group>
    <Collapsible
        open={isOpen}
        ontoggle={handleToggleFolder}
        class={rootFolder ? "border-0 border-t border-solid border-(--k-border-subtle)" : ""}
        triggerClass={rootFolder ? "px-3 rounded-none" : "px-3 rounded-lg"}
        bodyClass="flex flex-col"
    >
        {#snippet trigger()}
            <span
                {@attach markRovingTrigger}
                data-testid={`toggleFolder${$name}`}
                class="flex min-w-0 items-center gap-2 text-(--k-fg) text-sm font-bold tracking-widest uppercase grow text-start"
            >
                <span class="truncate" title={$name}>{$name}</span>
                {#if hasSuggestedRooms}
                    <span
                        class="shrink-0 inline-flex items-center rounded-full bg-secondary/50 px-2 py-0.5 text-xxs font-semibold uppercase tracking-wide text-(--k-fg) border border-secondary/60"
                        title={$LL.chat.suggestedRooms()}
                        aria-label={$LL.chat.suggestedRooms()}
                    >
                        {$suggestedRooms.length}
                    </span>
                {/if}
            </span>
        {/snippet}
        {#snippet headerExtra()}
            {#if collapsedUnreadSummary && collapsedUnreadSummary.count > 0}
                <UnreadCount
                    count={collapsedUnreadSummary.count}
                    variant={collapsedUnreadSummary.muted ? "muted" : "default"}
                    size="sm"
                />
            {/if}
            <div class="me-1">
                <CreateRoomOrFolderOption {folder} parentID={id} parentName={$name} />
            </div>
        {/snippet}

        <div class="flex flex-col">
            {#if $hasChildRoomsError}
                <div class="px-2 pb-2" role="alert" data-testid="joinableRoomsError">
                    <Alert variant="danger" class="w-full">
                        <div class="flex gap-2 items-center">
                            <IconExclamation aria-hidden="true" font-size="20" class="shrink-0" />
                            <span class="grow min-w-0 text-(--k-fg)">{$LL.chat.joinableRoomsError()}</span>
                            <Button
                                variant="danger"
                                size="sm"
                                class="shrink-0"
                                dataTestId="joinableRoomsRetry"
                                disabled={$joinableRoomsLoading}
                                onclick={loadJoinableRooms}
                            >
                                {$LL.chat.connectionErrorRetry()}
                            </Button>
                        </div>
                    </Alert>
                </div>
            {/if}
            {#if $joinableRoomsLoading || $suggestedRooms.length > 0 || filteredJoinableRooms.length > 0}
                <div class="mx-2 p-1 bg-secondary/30 rounded-xl mb-4 border border-solid border-secondary/80">
                    <Collapsible
                        bind:open={joinableRoomsOpen}
                        triggerClass="px-3 rounded-[7px]"
                        bodyClass="flex flex-col overflow-auto k-scroll-y overscroll-contain ps-3 pe-4 pb-3"
                    >
                        {#snippet trigger()}
                            <span
                                data-testid="openJoinableRooms"
                                class="text-(--k-fg) text-sm font-bold tracking-widest uppercase grow text-start"
                            >
                                {$LL.chat.joinableRooms()}
                            </span>
                        {/snippet}
                        {#if $joinableRoomsLoading}
                            <div
                                class="flex items-center justify-center p-2 text-(--k-fg-muted)"
                                role="status"
                                aria-busy="true"
                                aria-label={$LL.chat.loader()}
                            >
                                <IconLoader aria-hidden="true" class="animate-spin" />
                            </div>
                        {:else if $suggestedRooms.length > 0}
                            <div class="bg-(--k-elevated) rounded-md">
                                <span class="text-sm text-(--k-fg-2) p-2">
                                    {$LL.chat.suggestedRooms()} :
                                </span>
                                <ShowMore items={$suggestedRooms} maxNumber={8} idKey="id">
                                    {#snippet children({ item: room })}
                                        <RoomSuggested roomInformation={room} suggested />
                                    {/snippet}
                                </ShowMore>
                            </div>
                        {/if}
                        {#if filteredJoinableRooms.length > 0}
                            <ShowMore items={filteredJoinableRooms} maxNumber={8} idKey="id">
                                {#snippet children({ item: room })}
                                    <RoomSuggested roomInformation={room} />
                                {/snippet}
                            </ShowMore>
                        {/if}
                    </Collapsible>
                </div>
            {/if}
        </div>
        <div class="flex flex-col overflow-visible">
            {#if $invitations.length > 0}
                <div class="flex flex-col overflow-auto k-scroll-y overscroll-contain ps-3 pe-4 pb-3">
                    <ShowMore items={$invitations} maxNumber={8} idKey="id">
                        {#snippet children({ item: room })}
                            <RoomInvitation {room} />
                        {/snippet}
                    </ShowMore>
                </div>
            {/if}
            {#each Array.from($folders.values()) as folder (folder.id)}
                <RoomSubFolder {folder} rootFolder={false} />
            {/each}
            <ShowMore
                items={filteredRoom}
                maxNumber={8}
                idKey="id"
                showNothingToDisplayMessage={false}
                getUnreadCount={(room) => rowUnreadCount(room.hasUnreadMessages, room.unreadNotificationCount)}
            >
                {#snippet children({ item: room })}
                    <Room {room} />
                {/snippet}
            </ShowMore>
            {#if $rooms.length === 0 && $folders.length === 0 && $suggestedRooms.length === 0}
                <EmptyState size="sm" description={$LL.chat.folderEmpty()} />
            {/if}
        </div>
    </Collapsible>
</div>
