<script lang="ts" module>
    import { get, writable } from "svelte/store";

    // Kept outside the component so the search survives closing and reopening the room list.
    const roomListSearchStore = writable("");
</script>

<script lang="ts">
    import * as Sentry from "@sentry/svelte";
    import { asError } from "catch-unknown";
    import { onMount } from "svelte";
    import { SvelteMap } from "svelte/reactivity";
    import defaultMapImg from "../images/default-map.png";
    import { roomListVisibilityStore } from "../../Stores/ModalStore";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import { scriptUtils } from "../../Api/ScriptUtils";
    import { analyticsClient } from "../../Administration/AnalyticsClient";
    import LL from "../../../i18n/i18n-svelte";
    import PopUpContainer from "../PopUp/PopUpContainer.svelte";
    import Button from "../UI/Button.svelte";
    import Chip from "../UI/Chip.svelte";
    import EmptyState from "../UI/EmptyState.svelte";
    import Skeleton from "../UI/Skeleton.svelte";
    import InputSearch from "../Input/InputSearch.svelte";
    import { IconSearch, IconX } from "@wa-icons";

    interface RoomData {
        name: string;
        description?: string;
        thumbnail?: string;
        wamUrl: string | undefined;
        roomUrl: string;
        areasSearchable?: boolean;
        entitiesSearchable?: boolean;
    }

    let search = $state(get(roomListSearchStore));
    let fetchError = $state<Error | undefined>(undefined);
    const currentRoomUrl = gameManager.getCurrentGameScene().room.href;
    const roomList = new SvelteMap<string, RoomData>();
    const roomListFiltered = writable<Map<string, RoomData>>(new Map<string, RoomData>());
    const isFetching = writable<boolean>(false);
    const isMoving = writable<boolean>(false);
    const roomNameSelected = writable<string | undefined>(undefined);

    async function fetchMaps(): Promise<void> {
        try {
            isFetching.set(true);
            fetchError = undefined;
            const connection = gameManager.getCurrentGameScene().connection;
            if (!connection) {
                throw new Error("Cannot fetch the room list: no connection to the server");
            }
            const response = await connection.queryRoomsFromSameWorld();
            roomList.clear();
            for (const room of response) {
                //const url = new URL(room.url);
                const map: RoomData = { ...room } as RoomData;
                roomList.set(room.roomUrl, map);
            }
        } catch (e) {
            const error = asError(e);
            console.error("Failed to fetch the room list", error);
            Sentry.captureException(error);
            fetchError = error;
        } finally {
            isFetching.set(false);
            onUpdateSearch();
        }
    }

    function clearSearch() {
        search = "";
        onUpdateSearch();
    }

    onMount(async () => {
        // Get the room list from the server
        await fetchMaps();
    });

    function onUpdateSearch() {
        // Filter the room list based on the search value and update the roomListFiltered
        roomListSearchStore.set(search);
        // Built first, then set once: mutating the store's map would not notify its subscribers.
        // A local value handed to a store, not reactive state.
        // eslint-disable-next-line svelte/prefer-svelte-reactivity
        const filtered = new Map<string, RoomData>();
        for (const [roomUrl, roomData] of roomList) {
            if (roomData.name.toLowerCase().indexOf(search.toLowerCase()) != -1) {
                filtered.set(roomUrl, roomData);
            } else if (
                roomData.description != undefined &&
                roomData.description.toLowerCase().indexOf(search.toLowerCase()) != -1
            ) {
                filtered.set(roomUrl, roomData);
            }
        }
        roomListFiltered.set(filtered);
    }

    function close() {
        // Close the room list
        roomListVisibilityStore.set(false);
    }

    // Desktop app: the other worlds, recent rooms and links are on its Landing, in a new tab.
    function openLanding() {
        window.WAD?.openLanding?.();
        close();
    }

    function isCurrentRoom(roomUrl: string): boolean {
        return currentRoomUrl === new URL(roomUrl, window.location.href).toString();
    }

    function clickRoom(roomUrl: string, roomName: string) {
        isMoving.set(true);
        roomNameSelected.set(roomName);
        analyticsClient.trackAdminEvent("room_list.room_clicked", { roomId: roomUrl });
        // Use the room url to join the room
        scriptUtils.goToPage(roomUrl);
    }
</script>

<svelte:window onkeydown={(event) => event.key === "Escape" && close()} />

<div class="absolute top-0 bottom-0 w-full h-full flex items-center justify-center">
    <div class="w-11/12 lg:w-2/3 relative h-fit">
        <PopUpContainer extraClasses="w-full relative" fullContent={true} showButtons={!!window.WAD?.openLanding}>
            <div class="flex flex-col pointer-events-auto w-full text-start">
                {#if $isMoving}
                    <h1 class="text-center">
                        {$LL.mapEditor.listRoom.movingToRoom({ roomNameSelected: $roomNameSelected })}
                    </h1>
                {:else}
                    <div class="flex items-center gap-2 mb-4 px-2">
                        <div class="relative flex grow">
                            <!-- The list is opened to pick a room: typing filters it straight away. -->
                            <InputSearch
                                id="search"
                                type="text"
                                size="lg"
                                autofocus
                                aria-label={$LL.mapEditor.listRoom.searchLabel()}
                                placeholder={$LL.mapEditor.listRoom.searchPlaceholder()}
                                bind:value={search}
                                oninput={onUpdateSearch}
                                class="grow peer w-full"
                            />
                            <IconSearch
                                font-size="20"
                                aria-hidden="true"
                                class="absolute top-0 bottom-0 end-5 m-auto text-contrast-400 pointer-events-none"
                            />
                        </div>
                        <button
                            type="button"
                            class="k-focus-ring shrink-0 m-0 p-2 rounded flex items-center justify-center text-white hover:bg-white/10"
                            aria-label={$LL.mapEditor.listRoom.close()}
                            title={$LL.mapEditor.listRoom.close()}
                            data-testid="roomListClose"
                            onclick={close}
                        >
                            <IconX font-size="20" aria-hidden="true" />
                        </button>
                    </div>
                    {#if $isFetching}
                        <div
                            class="flex w-full gap-4 overflow-hidden px-6 py-2"
                            role="status"
                            aria-busy="true"
                            data-testid="map-list-skeleton"
                        >
                            <span class="sr-only">{$LL.mapEditor.listRoom.isFetching()}</span>
                            {#each [0, 1, 2] as index (index)}
                                <Skeleton variant="rect" width="100%" height="13rem" class="max-w-80 shrink-0" />
                            {/each}
                        </div>
                    {:else if fetchError}
                        <EmptyState
                            role="alert"
                            title={$LL.mapEditor.listRoom.fetchFailedTitle()}
                            description={$LL.mapEditor.listRoom.fetchFailedDetail()}
                            class="px-6"
                        >
                            {#snippet action()}
                                <Button variant="secondary" onclick={fetchMaps}>
                                    {$LL.mapEditor.listRoom.retryFetch()}
                                </Button>
                            {/snippet}
                        </EmptyState>
                    {:else if $roomListFiltered.size === 0 && search.trim() !== ""}
                        <EmptyState
                            role="status"
                            title={$LL.mapEditor.listRoom.noRoomMatch({ search: search.trim() })}
                            class="px-6"
                        >
                            {#snippet action()}
                                <Button variant="light" onclick={clearSearch}>
                                    {$LL.mapEditor.listRoom.clearSearch()}
                                </Button>
                            {/snippet}
                        </EmptyState>
                    {:else if $roomListFiltered.size === 0}
                        <EmptyState role="status" title={$LL.mapEditor.listRoom.noRoomAvailable()} />
                    {:else}
                        <div
                            class="grid gap-4 grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] max-h-[60vh] overflow-y-auto p-1"
                        >
                            {#each Array.from($roomListFiltered) as [roomUrl, roomData] (roomUrl)}
                                {@const isCurrent = isCurrentRoom(roomData.roomUrl)}
                                <button
                                    type="button"
                                    id={roomUrl}
                                    class="k-focus-ring group m-0 p-0 flex flex-col text-start bg-transparent border-none rounded-lg cursor-pointer"
                                    aria-current={isCurrent ? "true" : undefined}
                                    onclick={() => clickRoom(roomData.roomUrl, roomData.name)}
                                >
                                    <span
                                        class="relative block w-full aspect-video rounded-lg overflow-hidden bg-white {isCurrent
                                            ? 'ring-2 ring-secondary'
                                            : ''}"
                                    >
                                        <img
                                            draggable="false"
                                            src={roomData.thumbnail ?? defaultMapImg}
                                            alt=""
                                            class="w-full h-full object-cover group-hover:scale-105 motion-reduce:group-hover:scale-100 transition-transform motion-reduce:transition-none"
                                            onerror={(e) => {
                                                const img = e.currentTarget as HTMLImageElement;
                                                img.onerror = null;
                                                img.src = defaultMapImg;
                                            }}
                                        />
                                        {#if isCurrent}
                                            <span class="absolute top-2 end-2 flex">
                                                <Chip variant="secondary" class="text-(--k-on-accent)">
                                                    {$LL.mapEditor.listRoom.active()}
                                                </Chip>
                                            </span>
                                        {/if}
                                    </span>
                                    <span class="mt-2 px-1 text-sm font-bold text-white truncate w-full">
                                        {roomData.name}
                                    </span>
                                    {#if roomData.description}
                                        <span class="px-1 text-xs text-white/60 line-clamp-2">
                                            {roomData.description}
                                        </span>
                                    {/if}
                                    {#if roomData.areasSearchable || roomData.entitiesSearchable}
                                        <span class="px-1 text-xs text-white/60">
                                            {$LL.mapEditor.listRoom.items({
                                                countEntity: roomData.entitiesSearchable ?? 0,
                                                countArea: roomData.areasSearchable ?? 0,
                                            })}
                                        </span>
                                    {/if}
                                </button>
                            {/each}
                        </div>
                    {/if}
                {/if}
            </div>
            <!-- The cross closes the list; the bar only holds the desktop app's own entry point. -->
            {#snippet buttons()}
                <div class="flex flex-row justify-center w-full">
                    <Button size="lg" variant="light" class="w-1/2" onclick={openLanding}>
                        {$LL.actionbar.desktop.openRoom()}
                    </Button>
                </div>
            {/snippet}
        </PopUpContainer>
    </div>
</div>
