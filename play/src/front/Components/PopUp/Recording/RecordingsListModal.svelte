<script lang="ts">
    import { onDestroy, onMount, tick } from "svelte";
    import type { NonUndefinedFields, Recording } from "@workadventure/messages";
    import type { GameScene } from "../../../Phaser/Game/GameScene";
    import { gameManager } from "../../../Phaser/Game/GameManager";
    import { showRecordingList } from "../../../Stores/RecordingStore";
    import ButtonClose from "../../Input/ButtonClose.svelte";
    import { LL } from "../../../../i18n/i18n-svelte";
    import { notificationPlayingStore } from "../../../Stores/NotificationStore";
    import { coWebsites } from "../../../Stores/CoWebsiteStore";
    import { VideoCoWebsite } from "../../../WebRtc/CoWebsite/VideoCoWebsite";
    import DownloadIcon from "../../Icons/DownloadIcon.svelte";
    import { localUserStore } from "../../../Connection/LocalUserStore";
    import { focusTrap } from "../../../Utils/focusTrap";
    import PopUpContainer from "../PopUpContainer.svelte";
    import Button from "../../UI/Button.svelte";
    import {
        IconAlertTriangle,
        IconRefresh,
        IconTrash,
        IconCamera,
        IconLayoutGrid,
        IconList,
        IconPlayFilled,
        IconDots,
        IconClock,
    } from "@wa-icons";

    type Rec = NonUndefinedFields<Recording>;
    type ViewMode = "list" | "card";

    /** Recordings are deleted from the bucket this long after they were made. */
    const RETENTION_MONTHS = 3;
    /** The expiry is only worth showing once it gets close. */
    const EXPIRY_WARNING_DAYS = 14;

    const connection: GameScene["connection"] = gameManager.getCurrentGameScene().connection;

    let viewMode: ViewMode = $state("card");
    let recordings: Rec[] = $state([]);
    /** True until the first answer: later refreshes keep the list on screen. */
    let isFirstLoad = $state(true);
    let isRefreshing = $state(false);
    let isError = $state(false);

    let hoveredRecordIndex = $state(-1);
    let thumbnailIndex = $state(0);
    let thumbnailInterval: number | null = null;
    /** Signed thumbnail URLs of the recording being hovered, empty while they load. */
    let hoveredThumbnails: string[] = $state([]);
    /** Thumbnails are fetched per recording, on hover: keep them for as long as the modal is open. */
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const thumbnailsRequests = new Map<string, Promise<string[]>>();

    function setViewMode(mode: ViewMode): void {
        viewMode = mode;
        actionsCardFilename = null;
        try {
            localUserStore.setRecordingsViewMode(mode);
        } catch {
            // ignore localStorage errors (e.g. private mode)
        }
    }

    /** Card mode: filename of the card showing the actions panel (download/delete), or null */
    let actionsCardFilename = $state<string | null>(null);

    /** Recording awaiting explicit delete confirmation, or null */
    let confirmDeleteRecord = $state<Rec | null>(null);
    let isDeleting = $state(false);
    let cancelDeleteButton = $state<HTMLButtonElement | undefined>(undefined);
    let lastDeleteTrigger: HTMLElement | null = null;

    function close(): void {
        if (isDeleting) return;
        confirmDeleteRecord = null;
        lastDeleteTrigger = null;
        actionsCardFilename = null;
        $showRecordingList = false;
    }

    function requestDelete(record: Rec, trigger: HTMLElement | null): void {
        lastDeleteTrigger = trigger;
        confirmDeleteRecord = record;
        tick()
            .then(() => {
                cancelDeleteButton?.focus();
            })
            .catch((error) => {
                console.error("Failed to focus cancel delete button:", error);
            });
    }

    function cancelDelete(): void {
        if (isDeleting) return;
        const trigger = lastDeleteTrigger;
        confirmDeleteRecord = null;
        lastDeleteTrigger = null;
        tick()
            .then(() => {
                trigger?.focus();
            })
            .catch((error) => {
                console.error("Failed to restore focus after cancelling delete:", error);
            });
    }

    function confirmDelete(): void {
        if (!confirmDeleteRecord || isDeleting) return;
        const targetRecord = confirmDeleteRecord;
        isDeleting = true;
        handleDelete(targetRecord)
            .catch((error) => {
                console.error("Failed to delete recording:", error);
            })
            .finally(() => {
                isDeleting = false;
                confirmDeleteRecord = null;
                lastDeleteTrigger = null;
            });
    }

    function onModalKeydown(event: KeyboardEvent): void {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        if (confirmDeleteRecord) {
            cancelDelete();
        } else {
            close();
        }
    }

    /** Extract recording date from record.timestamp or fallback to the filename pattern. */
    function resolveRecordingDate(record: Rec): Date | null {
        if (record.timestamp) {
            const parsed = new Date(record.timestamp);
            if (!isNaN(parsed.getTime())) return parsed;
        }
        const match = record.videoFile.filename.match(/recording-(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})/);
        if (!match) return null;
        const fromName = new Date(match[1]);
        return isNaN(fromName.getTime()) ? null : fromName;
    }

    function formatExpirationDate(record: Rec): string {
        const d = resolveRecordingDate(record);
        if (!d) return "";
        // eslint-disable-next-line svelte/prefer-svelte-reactivity
        const expiry = new Date(d);
        expiry.setMonth(expiry.getMonth() + RETENTION_MONTHS);
        return expiry.toLocaleDateString(undefined, {
            day: "numeric",
            month: "short",
            year: "numeric",
        });
    }

    async function downloadRecording(record: Rec): Promise<void> {
        const videoFile = record?.videoFile;
        if (!videoFile?.key || !connection) {
            notificationPlayingStore.playNotification($LL.recording.notification.downloadFailedNotification());
            return;
        }
        try {
            const downloadUrl = await connection.getSignedUrl(videoFile.key);
            if (!downloadUrl) throw new Error("Failed to generate signed URL");
            const link = document.createElement("a");
            link.href = downloadUrl;
            link.download = videoFile.filename;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.style.display = "none";
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        } catch {
            notificationPlayingStore.playNotification($LL.recording.notification.downloadFailedNotification());
        }
    }

    async function openVideoInCoWebsite(videoKey: string, filename: string): Promise<void> {
        if (!connection) {
            console.error("Connection is not available");
            return;
        }
        try {
            const signedUrl = await connection.getSignedUrl(videoKey);
            coWebsites.add(new VideoCoWebsite(new URL(signedUrl), filename, 50, true));
        } catch (error) {
            console.error("Failed to get signed URL for video:", error);
            notificationPlayingStore.playNotification($LL.recording.notification.downloadFailedNotification());
        }
    }

    async function handleDelete(record: Rec): Promise<void> {
        const filename = record?.videoFile?.filename;
        if (!filename || !connection) {
            notificationPlayingStore.playNotification($LL.recording.notification.deleteFailedNotification());
            return;
        }
        try {
            const { success } = await connection.deleteRecording(filename);
            if (!success) {
                notificationPlayingStore.playNotification($LL.recording.notification.deleteFailedNotification());
                return;
            }
            actionsCardFilename = actionsCardFilename === filename ? null : actionsCardFilename;
            recordings = recordings.filter((r) => r.videoFile?.filename !== filename);
            notificationPlayingStore.playNotification($LL.recording.notification.deleteNotification());
        } catch (error) {
            console.error("Failed to delete recording:", error);
            notificationPlayingStore.playNotification($LL.recording.notification.deleteFailedNotification());
        }
    }

    async function queryRecordings(): Promise<void> {
        if (!connection) return;
        isRefreshing = true;
        // The signed URLs these hold expire after an hour.
        thumbnailsRequests.clear();
        try {
            recordings = await connection.queryRecordings();
            isError = false;
        } catch (error) {
            console.error("Failed to query recordings:", error);
            isError = true;
        } finally {
            isRefreshing = false;
            isFirstLoad = false;
        }
    }

    /**
     * The list only carries one poster per recording, so the frames of the hover preview are fetched
     * for that recording only, the first time it is hovered.
     */
    function loadThumbnails(baseFilename: string): Promise<string[]> {
        let request = thumbnailsRequests.get(baseFilename);
        if (!request) {
            request = (connection?.queryRecordingThumbnails(baseFilename) ?? Promise.resolve([])).catch((error) => {
                console.error("Failed to query recording thumbnails:", error);
                // Let a later hover try again.
                thumbnailsRequests.delete(baseFilename);
                return [];
            });
            thumbnailsRequests.set(baseFilename, request);
        }
        return request;
    }

    async function startThumbnailCycle(recordIndex: number, record: Rec): Promise<void> {
        hoveredRecordIndex = recordIndex;
        thumbnailIndex = 0;
        hoveredThumbnails = [];

        const urls = await loadThumbnails(record.baseFilename);

        // The pointer may have left, or moved to another recording, while the thumbnails were loading.
        if (hoveredRecordIndex !== recordIndex || urls.length <= 1) return;

        hoveredThumbnails = urls;
        // Hovering the same recording twice while it loads resolves both calls: never leak the first interval.
        if (thumbnailInterval) {
            clearInterval(thumbnailInterval);
        }
        thumbnailInterval = window.setInterval(() => {
            thumbnailIndex = (thumbnailIndex + 1) % urls.length;
        }, 650);
    }

    function stopThumbnailCycle(): void {
        if (thumbnailInterval) {
            clearInterval(thumbnailInterval);
            thumbnailInterval = null;
        }
        hoveredRecordIndex = -1;
        thumbnailIndex = 0;
        hoveredThumbnails = [];
    }

    function thumbnailSrc(record: Rec, index: number): string | undefined {
        if (hoveredRecordIndex === index && hoveredThumbnails.length > 0) {
            return hoveredThumbnails[thumbnailIndex];
        }
        // Recordings whose thumbnails failed to generate have no poster.
        return record.posterUrl || undefined;
    }

    /** The timestamp is "YYYY-MM-DDTHH:MM:SS", taken from the file name by the pusher. */
    function recordingDate(record: Rec): Date | null {
        const date = new Date(record.timestamp);
        return isNaN(date.getTime()) ? null : date;
    }

    function formatRecordingDate(record: Rec): string {
        const date = recordingDate(record);
        if (!date) return record.videoFile.filename;
        return date.toLocaleString(undefined, {
            weekday: "short",
            day: "numeric",
            month: "short",
            year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    }

    function formatSize(bytes: number | undefined): string {
        if (typeof bytes !== "number" || bytes <= 0) return "";
        const inGigabytes = bytes >= 1e9;
        return new Intl.NumberFormat(undefined, {
            style: "unit",
            unit: inGigabytes ? "gigabyte" : "megabyte",
            unitDisplay: "short",
            maximumFractionDigits: inGigabytes ? 1 : 0,
        }).format(inGigabytes ? bytes / 1e9 : Math.max(1, Math.round(bytes / 1e6)));
    }

    /** Days left before the recording is deleted, or null when it is not close yet. */
    function daysBeforeExpiry(record: Rec): number | null {
        const date = recordingDate(record);
        if (!date) return null;
        // eslint-disable-next-line svelte/prefer-svelte-reactivity
        const expiry = new Date(date);
        expiry.setMonth(expiry.getMonth() + RETENTION_MONTHS);
        const days = Math.max(0, Math.ceil((expiry.getTime() - Date.now()) / 86_400_000));
        return days <= EXPIRY_WARNING_DAYS ? days : null;
    }

    // The modal can be closed while a thumbnail cycle is running.
    onDestroy(stopThumbnailCycle);

    onMount(async () => {
        try {
            const stored = localUserStore.getRecordingsViewMode();
            if (stored === "card" || stored === "list") {
                viewMode = stored;
            }
        } catch {
            // ignore
        }
        await queryRecordings();
    });
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
    class="absolute inset-0 z-30 flex items-center justify-center bg-(--k-scrim) p-2 sm:p-4"
    role="presentation"
    onkeydown={onModalKeydown}
>
    <div
        class="relative h-fit w-full max-w-[42rem] xl:max-w-[65rem]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="recording-list-title"
        tabindex="-1"
        use:focusTrap={{ cycle: confirmDeleteRecord === null }}
    >
        <PopUpContainer fullContent={true}>
            <div class="mb-4 flex items-center justify-between gap-3">
                <h2
                    id="recording-list-title"
                    class="flex-1 flex items-baseline gap-2.5 text-xl font-bold text-(--k-fg) m-0 text-left"
                >
                    <span>{$LL.recording.title()}</span>
                    {#if recordings.length > 0}
                        <span class="text-sm font-medium text-(--k-fg-muted)">{recordings.length}</span>
                    {/if}
                </h2>
                <div class="flex items-center gap-1 md:gap-6">
                    <div class="flex items-center gap-1 md:gap-2">
                        <button
                            type="button"
                            class="k-focus-ring inline-flex cursor-pointer items-center justify-center rounded-(--k-radius-control) border border-(--k-border) bg-(--k-elevated) p-2 h-11 w-11 text-(--k-fg) transition-colors hover:bg-(--k-hover)"
                            onclick={() => setViewMode(viewMode === "list" ? "card" : "list")}
                            title={viewMode === "list" ? $LL.recording.viewCards() : $LL.recording.viewList()}
                            aria-label={viewMode === "list" ? $LL.recording.viewCards() : $LL.recording.viewList()}
                        >
                            {#if viewMode === "list"}
                                <IconLayoutGrid class="h-5 w-5" aria-hidden="true" />
                            {:else}
                                <IconList class="h-5 w-5" aria-hidden="true" />
                            {/if}
                        </button>
                        <button
                            type="button"
                            class="k-focus-ring inline-flex cursor-pointer items-center justify-center rounded-(--k-radius-control) border border-(--k-border) bg-(--k-elevated) h-11 w-11 text-(--k-fg) transition-colors hover:bg-(--k-hover)"
                            disabled={isRefreshing}
                            onclick={() => queryRecordings()}
                            title={$LL.recording.refresh()}
                            aria-label={$LL.recording.refresh()}
                        >
                            <IconRefresh
                                class="h-[18px] w-[18px] {isRefreshing
                                    ? 'animate-spin motion-reduce:animate-none'
                                    : ''}"
                                aria-hidden="true"
                            />
                            <span class="sr-only">{$LL.recording.refresh()}</span>
                        </button>
                    </div>
                    <ButtonClose dataTestId="close-recording-modal" onclick={() => close()} />
                </div>
            </div>

            <div class="min-h-32">
                {#if isFirstLoad}
                    <div
                        class={viewMode === "list"
                            ? "flex flex-col gap-2 py-2"
                            : "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 py-2"}
                        role="status"
                        aria-label={$LL.a11y.compLoading()}
                    >
                        {#each [0, 1, 2] as item (item)}
                            {#if viewMode === "list"}
                                <div
                                    class="flex h-20 items-center gap-3 rounded-(--k-radius-inner) bg-(--k-elevated) p-2 animate-pulse motion-reduce:animate-none"
                                    aria-hidden="true"
                                >
                                    <div class="h-full w-32 shrink-0 rounded bg-(--k-hover)"></div>
                                    <div class="flex flex-1 flex-col gap-2">
                                        <div class="h-4 w-2/3 rounded bg-(--k-hover)"></div>
                                        <div class="h-3 w-1/2 rounded bg-(--k-hover)"></div>
                                    </div>
                                </div>
                            {:else}
                                <div
                                    class="flex flex-col overflow-hidden rounded-(--k-radius-inner) bg-(--k-elevated) animate-pulse motion-reduce:animate-none"
                                    aria-hidden="true"
                                >
                                    <div class="aspect-video w-full bg-(--k-hover)"></div>
                                    <div class="space-y-2 p-3">
                                        <div class="h-3.5 w-3/4 rounded bg-(--k-hover)"></div>
                                        <div class="h-3 w-1/2 rounded bg-(--k-hover)"></div>
                                    </div>
                                </div>
                            {/if}
                        {/each}
                    </div>
                {:else if isError && recordings.length === 0}
                    <div class="flex flex-col items-center justify-center gap-3 py-8 px-4 text-center" role="alert">
                        <div
                            class="flex h-10 w-10 items-center justify-center rounded-(--k-radius-inner) bg-(--k-danger)/20 text-(--k-danger-text)"
                            aria-hidden="true"
                        >
                            <IconAlertTriangle class="h-5 w-5" />
                        </div>
                        <p class="m-0 text-[0.9375rem] text-(--k-danger-text)">
                            {$LL.recording.errorFetchingRecordings()}
                        </p>
                        <Button variant="secondary" size="sm" onclick={() => queryRecordings()}>
                            {$LL.recording.refresh()}
                        </Button>
                    </div>
                {:else if recordings.length === 0}
                    <div class="flex flex-col items-center justify-center gap-3 py-8 px-4 text-center" role="status">
                        <div class="h-12 w-12 text-(--k-fg-muted) [&_svg]:h-full [&_svg]:w-full" aria-hidden="true">
                            <IconCamera />
                        </div>
                        <p class="m-0 text-[0.9375rem] text-(--k-fg-2)">{$LL.recording.noRecordings()}</p>
                        <p class="m-0 max-w-xs text-sm text-(--k-fg-muted)">{$LL.recording.noRecordingsHint()}</p>
                    </div>
                {:else if viewMode === "list"}
                    <ul
                        class="k-scroll-y flex max-h-[50vh] list-none flex-col justify-start gap-1 overflow-y-auto overscroll-contain p-0 pe-0.5 m-0 transition-opacity {isRefreshing
                            ? 'opacity-60'
                            : ''}"
                        role="list"
                    >
                        {#each recordings as record, index (record.videoFile.filename)}
                            {@const days = daysBeforeExpiry(record)}
                            {@const expiryDateStr = formatExpirationDate(record)}
                            {@const date = formatRecordingDate(record)}
                            <li class="flex min-h-20 items-stretch gap-2 my-1">
                                <div
                                    role="presentation"
                                    class="group flex min-w-0 flex-1 items-stretch gap-3 overflow-hidden rounded-(--k-radius-inner) border-none bg-(--k-elevated) p-0 m-0 text-left text-inherit transition-[background-color,transform] duration-150 ease-out motion-reduce:transition-none hover:-translate-y-px hover:bg-(--k-hover)"
                                    onmouseenter={() => startThumbnailCycle(index, record)}
                                    onmouseleave={stopThumbnailCycle}
                                >
                                    <button
                                        type="button"
                                        class="k-focus-ring k-focus-inset flex min-w-0 flex-1 cursor-pointer items-stretch gap-3 border-none bg-transparent p-0 m-0 text-left text-inherit"
                                        onclick={() =>
                                            openVideoInCoWebsite(record.videoFile.key, record.videoFile.filename)}
                                        aria-label={$LL.recording.play({ date })}
                                        data-testid="recording-item-{index}"
                                    >
                                        <span
                                            class="relative block w-32 sm:w-40 min-w-32 sm:min-w-40 shrink-0 self-center overflow-hidden rounded-(--k-radius-row) bg-(--k-page) aspect-video"
                                        >
                                            {#if thumbnailSrc(record, index)}
                                                <img
                                                    class="absolute inset-0 h-full w-full object-cover"
                                                    src={thumbnailSrc(record, index)}
                                                    alt=""
                                                />
                                            {/if}
                                            <span
                                                class="absolute inset-0 flex items-center justify-center bg-black/35 text-white opacity-0 transition-opacity motion-reduce:transition-none group-hover:opacity-100"
                                                aria-hidden="true"
                                            >
                                                <IconPlayFilled class="h-6 w-6" />
                                            </span>
                                        </span>
                                        <span class="flex min-w-0 flex-1 flex-col justify-center gap-1 py-3 pr-2 pl-0">
                                            <span class="text-[0.9375rem] font-semibold leading-tight text-(--k-fg)">
                                                {date}
                                            </span>
                                            <span
                                                class="flex flex-wrap items-center gap-x-2 text-xs text-(--k-fg-muted)"
                                            >
                                                {#if formatSize(record.videoFile.size)}
                                                    <span>{formatSize(record.videoFile.size)}</span>
                                                {/if}
                                                {#if days !== null}
                                                    <span
                                                        class="inline-flex items-center gap-1 font-medium text-[#FFB547]"
                                                    >
                                                        <IconClock class="h-3 w-3" aria-hidden="true" />
                                                        {$LL.recording.expireIn({ days, s: days !== 1 ? "s" : "" })}
                                                        {#if expiryDateStr}
                                                            · {$LL.recording.expiresOn({ date: expiryDateStr })}
                                                        {/if}
                                                    </span>
                                                {/if}
                                            </span>
                                        </span>
                                    </button>
                                    <div
                                        class="flex shrink-0 items-center gap-3 self-center rounded p-1 mr-2"
                                        role="group"
                                        aria-label={$LL.recording.actions()}
                                    >
                                        <button
                                            type="button"
                                            class="hit-area-lg k-focus-ring inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-(--k-radius-row) border-none bg-transparent p-0 text-(--k-fg-2) transition-colors hover:bg-white/15 hover:text-(--k-fg)"
                                            data-testid="recording-download-{index}"
                                            onclick={(event) => {
                                                event.preventDefault();
                                                event.stopPropagation();
                                                downloadRecording(record).catch((error) => {
                                                    console.error("Failed to download recording:", error);
                                                });
                                            }}
                                            title={$LL.recording.download()}
                                            aria-label={$LL.recording.download()}
                                        >
                                            <DownloadIcon height="h-4" width="w-4" />
                                        </button>
                                        <button
                                            type="button"
                                            class="hit-area-lg k-focus-ring inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-(--k-radius-row) border-none bg-transparent p-0 text-(--k-danger-text) transition-colors hover:bg-(--k-danger)/20"
                                            data-testid="recording-delete-{index}"
                                            onclick={(event) => {
                                                event.preventDefault();
                                                event.stopPropagation();
                                                requestDelete(record, event.currentTarget);
                                            }}
                                            title={$LL.recording.contextMenu.delete()}
                                            aria-label={$LL.recording.contextMenu.delete()}
                                        >
                                            <IconTrash class="h-4 w-4" aria-hidden="true" />
                                        </button>
                                    </div>
                                </div>
                            </li>
                        {/each}
                    </ul>
                {:else}
                    <div
                        class="k-scroll-y grid max-h-[50vh] grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 overflow-y-auto overscroll-contain pe-0.5 transition-opacity {isRefreshing
                            ? 'opacity-60'
                            : ''}"
                        role="list"
                    >
                        {#each recordings as record, index (record.videoFile.filename)}
                            {@const days = daysBeforeExpiry(record)}
                            {@const expiryDateStr = formatExpirationDate(record)}
                            {@const date = formatRecordingDate(record)}
                            {@const showActions = actionsCardFilename === record.videoFile.filename}
                            <div
                                class="group relative flex min-w-0 flex-col overflow-hidden rounded-(--k-radius-inner) bg-(--k-elevated) transition-colors duration-150 motion-reduce:transition-none hover:bg-(--k-hover)"
                                role="listitem"
                            >
                                {#if showActions}
                                    <div
                                        class="flex min-h-[8rem] flex-1 flex-col items-center justify-center gap-2 rounded-(--k-radius-inner) border border-(--k-border) bg-(--k-elevated) p-4"
                                    >
                                        <button
                                            type="button"
                                            class="k-focus-ring flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-(--k-radius-row) border-none bg-white/15 py-2.5 px-3 text-sm font-medium text-(--k-fg) transition-colors hover:bg-white/25"
                                            data-testid="recording-download-{index}"
                                            onclick={() =>
                                                downloadRecording(record).catch((error) => {
                                                    console.error("Failed to download recording:", error);
                                                })}
                                        >
                                            <DownloadIcon height="h-4" width="w-4" />
                                            {$LL.recording.download()}
                                        </button>
                                        <button
                                            type="button"
                                            class="k-focus-ring flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-(--k-radius-row) border-none bg-(--k-danger)/20 py-2.5 px-3 text-sm font-medium text-(--k-danger-text) transition-colors hover:bg-(--k-danger)/30"
                                            data-testid="recording-delete-{index}"
                                            onclick={(event) => requestDelete(record, event.currentTarget)}
                                        >
                                            <IconTrash class="h-4 w-4" aria-hidden="true" />
                                            {$LL.recording.contextMenu.delete()}
                                        </button>
                                        <button
                                            type="button"
                                            class="hit-area-lg k-focus-ring mt-1 min-h-9 px-3 rounded-(--k-radius-row) text-xs text-(--k-fg-2) underline-offset-2 hover:text-(--k-fg) hover:underline"
                                            onclick={() => (actionsCardFilename = null)}
                                        >
                                            {$LL.recording.back()}
                                        </button>
                                    </div>
                                {:else}
                                    <button
                                        type="button"
                                        class="k-focus-ring k-focus-inset flex min-w-0 flex-1 cursor-pointer flex-col overflow-hidden rounded-(--k-radius-inner) border-none bg-transparent p-0 m-0 text-left text-inherit"
                                        onmouseenter={() => startThumbnailCycle(index, record)}
                                        onmouseleave={stopThumbnailCycle}
                                        onclick={() =>
                                            openVideoInCoWebsite(record.videoFile.key, record.videoFile.filename)}
                                        aria-label={$LL.recording.play({ date })}
                                        data-testid="recording-item-{index}"
                                    >
                                        <span
                                            class="relative block w-full overflow-hidden rounded-t bg-(--k-page) aspect-video"
                                        >
                                            {#if thumbnailSrc(record, index)}
                                                <img
                                                    class="absolute inset-0 h-full w-full object-cover"
                                                    src={thumbnailSrc(record, index)}
                                                    alt=""
                                                />
                                            {/if}
                                            <span
                                                class="absolute inset-0 flex items-center justify-center bg-black/35 text-white opacity-0 transition-opacity motion-reduce:transition-none group-hover:opacity-100"
                                                aria-hidden="true"
                                            >
                                                <IconPlayFilled class="h-8 w-8" />
                                            </span>
                                        </span>
                                        <span class="flex min-w-0 flex-col gap-0.5 px-3 py-2">
                                            <span
                                                class="truncate text-[0.8125rem] font-semibold leading-tight text-(--k-fg)"
                                            >
                                                {date}
                                            </span>
                                            <span
                                                class="flex flex-wrap items-center gap-x-2 text-xs text-(--k-fg-muted)"
                                            >
                                                {#if formatSize(record.videoFile.size)}
                                                    <span>{formatSize(record.videoFile.size)}</span>
                                                {/if}
                                                {#if days !== null}
                                                    <span
                                                        class="inline-flex items-center gap-1 font-medium text-[#FFB547]"
                                                    >
                                                        <IconClock class="h-3 w-3" aria-hidden="true" />
                                                        {$LL.recording.expireIn({ days, s: days !== 1 ? "s" : "" })}
                                                        {#if expiryDateStr}
                                                            · {$LL.recording.expiresOn({ date: expiryDateStr })}
                                                        {/if}
                                                    </span>
                                                {/if}
                                            </span>
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        class="hit-area-lg k-focus-ring absolute top-2 right-2 z-10 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-(--k-radius-row) border border-(--k-border) bg-(--k-chrome) text-(--k-fg) transition-colors hover:bg-(--k-hover)"
                                        onclick={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            actionsCardFilename = record.videoFile.filename;
                                        }}
                                        title={$LL.recording.actions()}
                                        aria-label={$LL.recording.actions()}
                                    >
                                        <IconDots class="h-4 w-4" aria-hidden="true" />
                                    </button>
                                {/if}
                            </div>
                        {/each}
                    </div>
                {/if}
            </div>
        </PopUpContainer>
    </div>

    {#if confirmDeleteRecord}
        <div
            class="fixed inset-0 z-50 flex items-center justify-center bg-(--k-scrim) p-4"
            role="presentation"
            onclick={() => cancelDelete()}
        >
            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <div
                class="k-chrome w-full max-w-md rounded-(--k-radius-surface) p-6 text-(--k-fg)"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="recording-delete-title"
                aria-describedby="recording-delete-desc"
                tabindex="-1"
                use:focusTrap
                data-testid="recording-delete-dialog"
                onclick={(event) => event.stopPropagation()}
            >
                <div class="flex items-start gap-3">
                    <span
                        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-(--k-radius-inner) bg-(--k-danger)/20 text-(--k-danger-text)"
                        aria-hidden="true"
                    >
                        <IconAlertTriangle class="h-5 w-5" />
                    </span>
                    <div class="min-w-0 flex-1 space-y-1.5 text-start">
                        <h3 id="recording-delete-title" class="m-0 text-base font-bold text-(--k-fg)">
                            {$LL.recording.deleteConfirm.confirmTitle()}
                        </h3>
                        <p id="recording-delete-desc" class="m-0 text-sm leading-snug text-(--k-fg-2)">
                            {$LL.recording.deleteConfirm.confirmDescription()}
                        </p>
                        <p class="m-0 text-xs font-medium text-(--k-fg-muted)">
                            {formatRecordingDate(confirmDeleteRecord)}
                        </p>
                    </div>
                </div>
                <div class="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <button
                        bind:this={cancelDeleteButton}
                        type="button"
                        class="k-button k-press min-h-11 px-4"
                        data-testid="recording-delete-cancel"
                        disabled={isDeleting}
                        onclick={() => cancelDelete()}
                    >
                        {$LL.recording.deleteConfirm.cancelAction()}
                    </button>
                    <button
                        type="button"
                        class="k-button k-press min-h-11 px-4"
                        data-variant="danger"
                        data-testid="recording-delete-confirm"
                        disabled={isDeleting}
                        aria-busy={isDeleting || undefined}
                        onclick={() => confirmDelete()}
                    >
                        <IconTrash class="h-4 w-4" aria-hidden="true" />
                        <span>{$LL.recording.deleteConfirm.confirmAction()}</span>
                    </button>
                </div>
            </div>
        </div>
    {/if}
</div>
