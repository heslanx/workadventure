<script lang="ts" module>
    type AnnouncementDraft = { delta: string; broadcastToWorld: boolean; place: string };
    let announcementDraft: AnnouncementDraft | undefined;
</script>

<script lang="ts">
    import { onDestroy } from "svelte";
    import { LL } from "../../../i18n/i18n-svelte";
    import { focusTrap } from "../../Utils/focusTrap";
    import { surface } from "../../Utils/surfaceTransition";
    import { showModalGlobalComminucationVisibilityStore } from "../../Stores/ModalStore";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import { analyticsClient } from "../../Administration/AnalyticsClient";
    import { toastStore } from "../../Stores/ToastStoreSingleton";
    import { currentPlayerWokaStore } from "../../Stores/CurrentPlayerWokaStore";
    import TextToast from "../Toasts/TextToast.svelte";
    import TextGlobalMessage, { type TextGlobalMessageHandle } from "../Menu/TextGlobalMessage.svelte";
    import ButtonClose from "../Input/ButtonClose.svelte";
    import Select from "../Input/Select.svelte";
    import Button from "../UI/Button.svelte";
    import AnnouncementCard from "./AnnouncementCard.svelte";
    import { IconAlertTriangle, IconMapPin, IconMessageShare, IconSend } from "@wa-icons";

    const scene = gameManager.getCurrentGameScene();
    const senderName = gameManager.getPlayerName() ?? "";

    // The named areas of this map, the places an announcement can lead to.
    const places = [...(scene.getGameMapFrontWrapper().getAreas()?.values() ?? [])]
        .map((area) => area.name)
        .filter((name) => name.trim() !== "")
        .filter((name, index, names) => names.indexOf(name) === index)
        .sort((a, b) => a.localeCompare(b));

    // Restored from an earlier opening that closed without sending (Esc, close button, another menu).
    const draft = announcementDraft;

    let handleSendText: TextGlobalMessageHandle | undefined = $state();
    let broadcastToWorld = $state(draft?.broadcastToWorld ?? false);
    let place = $state(draft?.place ?? "");
    let delta = $state(draft?.delta ?? "");
    let confirmingWorld = $state(false);
    let sendFailed = $state(false);
    let sent = false;

    // The modal unmounts on every close path: keep what was typed until it is sent.
    onDestroy(() => {
        announcementDraft = !sent && delta ? { delta, broadcastToWorld, place } : undefined;
    });

    let joinUrl = $derived(
        place ? `${window.location.origin}${window.location.pathname}#moveTo=${encodeURIComponent(place)}` : "",
    );
    let previewDate = new Date();

    const uid = $props.id();
    const titleId = `announcement-title-${uid}`;

    function close() {
        showModalGlobalComminucationVisibilityStore.set(false);
    }

    function onKeyDown(e: KeyboardEvent) {
        if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            close();
        }
    }

    function setAudience(world: boolean) {
        broadcastToWorld = world;
        confirmingWorld = false;
    }

    function send() {
        if (!delta) return;
        // Beyond the room, one more click: the announcement reaches every room of the world.
        if (broadcastToWorld && !confirmingWorld) {
            confirmingWorld = true;
            return;
        }
        // Success only once the message reached an open connection; otherwise the text stays here.
        if (!handleSendText?.sendTextMessage(broadcastToWorld, joinUrl)) {
            sendFailed = true;
            confirmingWorld = false;
            return;
        }
        sent = true;
        sendFailed = false;
        analyticsClient.trackAdminEvent("global_message.text_sent");
        toastStore.addToast(TextToast, {
            message: broadcastToWorld
                ? $LL.megaphone.announcement.sentToWorld()
                : $LL.megaphone.announcement.sentToRoom(),
            theme: "success",
        });
        close();
    }
</script>

<svelte:window onkeydown={onKeyDown} />

<div
    class="k-scrim pointer-events-auto z-[308]"
    role="presentation"
    onpointerdown={(event) => {
        if (event.target === event.currentTarget) {
            close();
        }
    }}
>
    <div class="k-scrim-dim" aria-hidden="true" transition:surface={{ x: 0, y: 0, scale: 1 }}></div>
    <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabindex="-1"
        use:focusTrap
        transition:surface
        class="pointer-events-auto k-chrome k-dialog max-w-[46rem] k-scroll-y overscroll-contain text-(--k-fg)"
        data-testid="announcement-composer"
    >
        <header
            class="flex flex-row items-center justify-between border-b border-solid border-(--k-border-subtle) p-4 pb-3"
        >
            <h2 id={titleId} class="text-base md:text-xl m-0 flex items-center gap-2 text-(--k-fg)">
                <IconMessageShare font-size="22" aria-hidden="true" />
                {$LL.megaphone.announcement.title()}
            </h2>
            <ButtonClose onclick={close} />
        </header>

        <div class="flex flex-col gap-4 p-4">
            <!-- The audience first: it is the heaviest choice. -->
            <section>
                <h3 class="text-sm uppercase text-(--k-fg-muted) mb-2">{$LL.megaphone.announcement.audience()}</h3>
                <div class="flex flex-wrap gap-2" role="radiogroup">
                    <button
                        type="button"
                        role="radio"
                        aria-checked={!broadcastToWorld}
                        class="k-focus-ring btn btn-sm min-h-11 {broadcastToWorld
                            ? 'btn-ghost btn-light'
                            : 'btn-light'}"
                        onclick={() => setAudience(false)}
                    >
                        {$LL.megaphone.announcement.thisRoom()}
                    </button>
                    <button
                        type="button"
                        role="radio"
                        aria-checked={broadcastToWorld}
                        class="k-focus-ring btn btn-sm min-h-11 {broadcastToWorld
                            ? 'btn-light'
                            : 'btn-ghost btn-light'}"
                        onclick={() => setAudience(true)}
                    >
                        {$LL.megaphone.announcement.wholeWorld()}
                    </button>
                </div>
            </section>

            <section class="h-48">
                <TextGlobalMessage
                    bind:handleSending={handleSendText}
                    initialContent={draft?.delta}
                    onchange={(value) => {
                        delta = value;
                        sendFailed = false;
                    }}
                />
            </section>

            <section>
                <h3 class="text-sm uppercase text-(--k-fg-muted) mb-2 flex items-center gap-1">
                    <IconMapPin font-size="16" aria-hidden="true" />
                    {$LL.megaphone.announcement.place()}
                </h3>
                <Select bind:value={place} dataTestId="announcement-place">
                    <option value="">{$LL.megaphone.announcement.noPlace()}</option>
                    {#each places as name (name)}
                        <option value={name}>{name}</option>
                    {/each}
                </Select>
                {#if places.length === 0}
                    <p class="text-xs text-(--k-fg-muted) mt-1 mb-0">{$LL.megaphone.announcement.noPlaceOnMap()}</p>
                {/if}
            </section>

            {#if delta}
                <section>
                    <h3 class="text-sm uppercase text-(--k-fg-muted) mb-2">{$LL.megaphone.announcement.preview()}</h3>
                    <AnnouncementCard
                        text={delta}
                        {senderName}
                        senderTextures={[]}
                        wokaSrc={$currentPlayerWokaStore ?? ""}
                        {broadcastToWorld}
                        {joinUrl}
                        receivedAt={previewDate}
                        preview
                    />
                </section>
            {/if}

            <footer class="flex flex-wrap items-center justify-end gap-2">
                {#if sendFailed}
                    <p
                        class="m-0 me-auto text-sm flex items-center gap-1 text-danger-400"
                        role="alert"
                        data-testid="announcement-send-failed"
                    >
                        <IconAlertTriangle font-size="16" class="shrink-0" aria-hidden="true" />
                        {$LL.megaphone.announcement.sendFailed()}
                    </p>
                {/if}
                {#if confirmingWorld}
                    <p class="m-0 me-auto text-sm flex items-center gap-1 text-warning-400">
                        <IconAlertTriangle font-size="16" aria-hidden="true" />
                        {$LL.megaphone.announcement.confirmWorld()}
                    </p>
                    <Button variant="light" appearance="border" onclick={() => (confirmingWorld = false)}>
                        {$LL.megaphone.announcement.cancel()}
                    </Button>
                {/if}
                <Button
                    variant="secondary"
                    disabled={!delta}
                    disabledReason={$LL.megaphone.announcement.emptyMessage()}
                    onclick={send}
                    dataTestId="announcement-send"
                >
                    {#snippet icon()}<IconSend class="h-4 w-4" aria-hidden="true" />{/snippet}
                    {confirmingWorld
                        ? $LL.megaphone.announcement.confirmSend()
                        : broadcastToWorld
                          ? $LL.megaphone.announcement.sendToWorld()
                          : $LL.megaphone.announcement.sendToRoom()}
                </Button>
            </footer>
        </div>
    </div>
</div>
