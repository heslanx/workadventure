<script module lang="ts">
    // Create interface for the property
    export interface ApplicationProperty {
        name: string;
        img: string;
        title: string;
        description: string;
        link: string;
        placeholder: string;
        regexUrl: string | undefined;
        targetEmbedableUrl: string | undefined;
    }
</script>

<script lang="ts">
    import { onDestroy, onMount } from "svelte";
    import { readable } from "svelte/store";
    import { v4 as uuid } from "uuid";
    import type { EmojiClickEvent } from "emoji-picker-element/shared";
    import { defaultNativeIntegrationAppName } from "@workadventure/shared-utils";
    import { getChatInteraction } from "../../ChatInteractionContext";
    import {
        hasChatRoomPollCreation,
        hasProximityChatSidePanel,
        type ChatConversation,
    } from "../../Connection/ChatConnection";

    import { roomSidePanelStore } from "../../Stores/RoomSidePanelStore";
    import { chatInputFocusStore } from "../../../Stores/ChatStore";
    import { warningMessageStore } from "../../../Stores/ErrorStore";
    import { PROXIMITY_FILE_TRANSFER_MAX_USERS } from "../../../Enum/EnvironmentVariable";
    import LL from "../../../../i18n/i18n-svelte";
    import { ProximityChatRoom } from "../../Connection/Proximity/ProximityChatRoom";
    import {
        PROXIMITY_FILE_TRANSFER_MAX_FILE_SIZE,
        PROXIMITY_FILE_TRANSFER_MAX_FILES,
        validateProximityFiles,
    } from "../../Connection/Proximity/ProximityFileTransferService";
    import { gameManager } from "../../../Phaser/Game/GameManager";
    import { localUserStore } from "../../../Connection/LocalUserStore";
    import { draftMessageService } from "../../Services/DraftMessageService";
    import { analyticsClient } from "../../../Administration/AnalyticsClient";
    import { showFloatingUi } from "../../../Utils/svelte-floatingui-show";
    import Alert from "../../../Components/UI/Alert.svelte";
    import Button from "../../../Components/UI/Button.svelte";
    import { formatFileSize } from "../../../Utils/FileSize";
    import PollCreateDialog from "../PollCreateDialog.svelte";
    import LazyEmote from "../../../Components/EmoteMenu/LazyEmote.svelte";
    import youtubeSvg from "../../../Components/images/applications/icon_youtube.svg";
    import klaxoonSvg from "../../../Components/images/applications/icon_klaxoon.svg";
    import googleDriveSvg from "../../../Components/images/applications/icon_google_drive.svg";
    import googleDocsSvg from "../../../Components/images/applications/icon_google_docs.svg";
    import googleSheetsSvg from "../../../Components/images/applications/icon_google_sheets.svg";
    import googleSlidesSvg from "../../../Components/images/applications/icon_google_slides.svg";
    import eraserSvg from "../../../Components/images/applications/icon_eraser.svg";
    import excalidrawSvg from "../../../Components/images/applications/icon_excalidraw.svg";
    import cardsPng from "../../../Components/images/applications/icon_cards.svg";
    import tldrawJpeg from "../../../Components/images/applications/icon_tldraw.jpeg";
    import { decodeHtmlEntities } from "../../decodeHtmlEntities";
    import { shouldDisableMessageInput } from "./MessageInputBarDisabling";
    import { sendBlockReason } from "./sendBlockReason";
    import { restoreFailedMessage } from "./restoreFailedMessage";
    import { messageInputText } from "./messageInputText";
    import ApplicationFormWrapper from "./Application/ApplicationFormWrapper.svelte";
    import MessageFileInput from "./Message/MessageFileInput.svelte";
    import MessageInput from "./MessageInput.svelte";
    import ComposerActions, { type ComposerAction } from "./ComposerActions.svelte";
    import MentionSuggestions from "./MentionSuggestions.svelte";
    import { IconAlertTriangle, IconLoader, IconMoodSmile, IconPaperclip, IconSend, IconX } from "@wa-icons";
    import { modals } from "@wa-modals";

    const chatInteraction = getChatInteraction();
    const { reply: selectedChatMessageToReply } = chatInteraction;

    interface Props {
        room: ChatConversation;
        disabled: boolean;
    }

    let { room: roomProp, disabled = false }: Props = $props();

    // Room is keyed in the parent component, so it will be re-created when the room changes.
    const room = (() => roomProp)();

    let disposed = false;
    let message = $state("");
    let messageInput: HTMLDivElement | undefined = $state();
    let mentionSuggestions: MentionSuggestions | undefined = $state();
    let messageBarRef: HTMLDivElement;
    let stopTypingTimeOutID: undefined | ReturnType<typeof setTimeout>;
    // When "typing" was last sent, 0 when the others think we are not typing.
    let lastStartTypingAt = 0;
    // Typing requests go out one after the other: a late "start" must not land after the "stop" that follows it.
    let typingRequests: Promise<unknown> = Promise.resolve();
    let files: { id: string; file: File }[] = $state([]);
    let sendingFiles = $state(false);
    // A message the server did not take: its text is back in the box, and the member is told, with a retry.
    let sendFailed = $state(false);
    let filesPreview: {
        id: string;
        size: number;
        name: string;
        type: string;
        url: string | undefined;
    }[] = $state([]);
    const TYPINT_TIMEOUT = 10000;
    // Receivers drop a typing user who sent nothing for a while (12 s in the proximity chat): refresh well before.
    const TYPING_REFRESH_INTERVAL = 5000;
    const inactiveProximityState = readable(false);

    let fileAttachmentComponentOpened = $state(false);
    let fileAttachementEnabled = $state(false);
    let applicationProperty: ApplicationProperty | undefined = $state(undefined);
    let applicationPropertyInProcessing = $state(false);
    // `room` is snapshotted into a non-reactive const above (the parent keys this component), so all the
    // values below derived purely from `room` are computed once and never recompute. They are plain consts,
    // not `$derived`. The stores they hold (e.g. canSendMessages) are still auto-subscribed with `$` at use sites.
    const isProximityChatRoom = room instanceof ProximityChatRoom;
    const proximityChatDisabled = room instanceof ProximityChatRoom ? room.isChatDisabled : inactiveProximityState;
    const proximityRoomJoined = room instanceof ProximityChatRoom ? room.isJoined : inactiveProximityState;
    const proximityFilesAllowed = room instanceof ProximityChatRoom ? room.canSendFiles : readable(true);
    const cannotCreatePoll = readable(false);
    const canSendMessages = room.canSendMessages ?? readable(true);

    function getPollCreationCapability(currentRoom: ChatConversation) {
        return hasChatRoomPollCreation(currentRoom) ? currentRoom.pollCreation : undefined;
    }

    function canOpenQuestionsPanel(currentRoom: ChatConversation): boolean {
        return hasProximityChatSidePanel(currentRoom);
    }

    const pollCreation = getPollCreationCapability(room);
    const canCreatePoll = pollCreation?.canCreate ?? cannotCreatePoll;
    let messageInputDisabled = $derived(
        shouldDisableMessageInput({
            disabled,
            isProximityChatRoom,
            isProximityChatDisabled: $proximityChatDisabled,
            isProximityRoomJoined: $proximityRoomJoined,
        }) || !$canSendMessages,
    );
    // Proximity files travel peer to peer, so there is nobody to send them to before the space is joined,
    // and too many recipients to upload to in a crowded one.
    let tooManyUsersForFiles = $derived(!$proximityFilesAllowed);
    // Proximity files have fixed caps: say so as soon as a file lands in the preview, not on send.
    let fileValidation = $derived(
        isProximityChatRoom
            ? validateProximityFiles(files.map(({ file }) => file))
            : { tooManyFiles: false, tooLargeFiles: [] },
    );
    let tooLargeFileIds = $derived(
        new Set(files.filter(({ file }) => fileValidation.tooLargeFiles.includes(file)).map(({ id }) => id)),
    );
    let fileErrors: { title: string; hint?: string }[] = $derived([
        // The chat can grow past the limit after the files were picked. Without files, text still goes through.
        ...(tooManyUsersForFiles && files.length > 0
            ? [{ title: $LL.chat.fileAttachment.tooManyUsers({ max: PROXIMITY_FILE_TRANSFER_MAX_USERS }) }]
            : []),
        ...(fileValidation.tooLargeFiles.length > 0
            ? [
                  {
                      title: $LL.chat.file.tooBig({ count: fileValidation.tooLargeFiles.length }),
                      hint: $LL.chat.file.tooBigHint({
                          count: fileValidation.tooLargeFiles.length,
                          max: formatFileSize(PROXIMITY_FILE_TRANSFER_MAX_FILE_SIZE),
                      }),
                  },
              ]
            : []),
        ...(fileValidation.tooManyFiles
            ? [
                  {
                      title: $LL.chat.file.tooMany(),
                      hint: $LL.chat.file.tooManyHint({ max: PROXIMITY_FILE_TRANSFER_MAX_FILES }),
                  },
              ]
            : []),
    ]);
    let canAttachFiles = $derived(
        fileAttachementEnabled &&
            $canSendMessages &&
            (!isProximityChatRoom || $proximityRoomJoined) &&
            !tooManyUsersForFiles,
    );
    const canOpenQuestions = canOpenQuestionsPanel(room);
    let hasSendableContent = $derived.by(
        () =>
            message.trim().length !== 0 ||
            files.length !== 0 ||
            (applicationProperty !== undefined && applicationProperty.link.length !== 0),
    );
    // Why the composer cannot take a message now: the box shows it as its placeholder, the buttons point at it.
    let inputDisabledText = $derived(
        isProximityChatRoom && !$proximityRoomJoined
            ? $LL.chat.getCloserToWrite()
            : !$canSendMessages
              ? $LL.chat.cannotSendHere()
              : isProximityChatRoom && $proximityChatDisabled
                ? $LL.chat.chatTurnedOffInArea()
                : $LL.chat.cannotSendNow(),
    );
    let sendBlock = $derived(
        sendBlockReason({
            isMessageInputDisabled: messageInputDisabled,
            sendingFiles,
            applicationPropertyInProcessing,
            hasFileErrors: fileErrors.length > 0,
        }),
    );
    // The file problems already have their own alert above the box: it is the reason there.
    let sendBlockText = $derived(
        sendBlock === "input-disabled"
            ? inputDisabledText
            : sendBlock === "uploading"
              ? $LL.chat.sendWaitUploading()
              : sendBlock === "link-check"
                ? $LL.chat.sendWaitLinkCheck()
                : undefined,
    );
    let replyMessageId: string | null = null;
    const draftId = `${chatInteraction.compact ? "companion-" : ""}${room.id}-${localUserStore.getChatId() ?? "0"}`;

    const applicationManager = gameManager.getCurrentGameScene().applicationManager;

    const selectedChatChatMessageToReplyUnsubscriber = selectedChatMessageToReply.subscribe((chatMessage) => {
        if (chatMessage !== null) {
            messageInput?.focus();
            replyMessageId = chatMessage.id;
        }
    });

    function sendMessageOrEscapeLine(keyDownEvent: KeyboardEvent) {
        // While members are suggested after an "@", the arrows, Enter, Tab and Escape pick one.
        if (mentionSuggestions?.handleKeydown(keyDownEvent)) {
            return;
        }
        if (!$canSendMessages) {
            return;
        }

        const isEmptyMessage = message.replace(/<br>/g, "").trim() == "" || message == undefined;

        if (keyDownEvent.key === "Enter" && keyDownEvent.shiftKey) {
            return;
        }
        if (keyDownEvent.key === "Enter" && !keyDownEvent.shiftKey) {
            keyDownEvent.preventDefault();
        }

        if (keyDownEvent.key === "Enter" && !isEmptyMessage) {
            // message contains HTML tags. Actually, the only tags we allow are for the new line, ie. <br> tags.
            // We can turn those back into carriage returns.
            const messageToSend = message.replace(/<br>/g, "\n");
            sendMessage(messageToSend).catch((error) => console.error(error));
        }
    }

    async function sendMessage(messageToSend: string) {
        // The files are only removed from the preview once uploaded: a second Enter or click during the
        // upload would send them again.
        if (!$canSendMessages || sendBlock !== undefined) {
            return;
        }
        sendFailed = false;
        stopTyping();
        if (applicationProperty && applicationProperty.link.length !== 0) {
            sendText(applicationProperty.link);
        }
        // close application part
        applicationProperty = undefined;

        // send files
        if (files && files.length > 0) {
            const idsToSend = files.map((f) => f.id);
            sendingFiles = true;
            // One file at a time: those that fail stay in the preview, named in the warning, so nothing is lost.
            const sentFiles = files.filter((file) => idsToSend.includes(file.id));
            const results = await Promise.allSettled(
                sentFiles.map((file) => {
                    const single = new DataTransfer();
                    single.items.add(file.file);
                    return room.sendFiles(single.files);
                }),
            );
            const sentIds = sentFiles.filter((_, index) => results[index].status === "fulfilled").map((f) => f.id);
            const failedNames = sentFiles
                .filter((_, index) => results[index].status === "rejected")
                .map((file) => file.file.name);
            files = files.filter((f) => !sentIds.includes(f.id));
            filesPreview = filesPreview.filter((p) => !sentIds.includes(p.id));
            if (failedNames.length > 0) {
                results.forEach((result) => {
                    if (result.status === "rejected") console.error(result.reason);
                });
                warningMessageStore.addWarningMessage(
                    $LL.chat.failedToSendNamedAttachments({ names: failedNames.join(", ") }),
                    { closable: true },
                );
            }
            sendingFiles = false;
        }

        // send message
        const text = messageInputText(messageToSend);
        if (text !== undefined) {
            sendText(text);
            analyticsClient.trackAdminEvent("chat.message_sent", {
                chatContext: room instanceof ProximityChatRoom ? "proximity" : "room",
            });
            if (messageInput) {
                messageInput.innerText = "";
            }
            message = "";
        }
    }

    // The box is cleared at once, so the message does not wait for the server. When the server refuses it, the text
    // comes back in front of what was typed since (never a lost draft) and the member can retry from the alert.
    function sendText(text: string) {
        Promise.resolve(room.sendMessage(text)).catch((error) => recoverFailedSend(text, error));
    }

    function recoverFailedSend(text: string, error: unknown) {
        console.error(error);
        if (disposed) {
            // The conversation was left meanwhile: the text goes back into its draft, and the toast says so.
            draftMessageService
                .loadDraft(draftId)
                .then((draft) =>
                    draftMessageService.saveDraft({
                        id: draftId,
                        roomId: room.id,
                        userId: localUserStore.getChatId(),
                        message: restoreFailedMessage(text, draft?.message ?? ""),
                        replyingToMessageId: draft?.replyingToMessageId ?? null,
                    }),
                )
                .catch((draftError) => console.error(draftError));
            warningMessageStore.addWarningMessage($LL.chat.sendFailed(), { closable: true });
            return;
        }
        message = restoreFailedMessage(text, message);
        sendFailed = true;
    }

    function retrySend() {
        sendMessage(message).catch((error) => console.error(error));
    }

    function unselectChatMessageToReply() {
        selectedChatMessageToReply.set(null);
        replyMessageId = null;
    }

    function onInputHandler() {
        // We remove the <br> tags and the whitespace to check if the message is empty
        const messageToSend = message.replace(/<br>/g, "").trim();
        if (messageToSend == "" || messageToSend == undefined) {
            stopTyping();
        } else {
            startTyping();
        }
    }

    function sendTyping(typing: boolean) {
        typingRequests = typingRequests
            .then(() => (typing ? room.startTyping() : room.stopTyping()))
            .catch((error) => console.error(error));
    }

    function startTyping() {
        if (stopTypingTimeOutID) clearTimeout(stopTypingTimeOutID);
        stopTypingTimeOutID = setTimeout(stopTyping, TYPINT_TIMEOUT);
        if (Date.now() - lastStartTypingAt < TYPING_REFRESH_INTERVAL) return;
        lastStartTypingAt = Date.now();
        sendTyping(true);
    }

    function stopTyping() {
        if (stopTypingTimeOutID) clearTimeout(stopTypingTimeOutID);
        stopTypingTimeOutID = undefined;
        if (lastStartTypingAt === 0) return;
        lastStartTypingAt = 0;
        sendTyping(false);
    }

    onMount(async () => {
        fileAttachementEnabled = gameManager.getCurrentGameScene().room.isChatUploadEnabled;
        const draft = await draftMessageService.loadDraft(draftId);
        if (disposed) return;
        if (draft) {
            message = draft.message ?? "";
            if (draft.replyingToMessageId) {
                const loadReplyMessage = await room.getMessageById?.(draft.replyingToMessageId);
                if (!disposed) selectedChatMessageToReply.set(loadReplyMessage ?? null);
            }
        }
    });

    onDestroy(() => {
        disposed = true;
        draftMessageService.saveDraft({
            id: draftId,
            roomId: room.id,
            userId: localUserStore.getChatId(),
            message,
            replyingToMessageId: replyMessageId ?? null,
        });
        if (setTimeOutProperty) clearTimeout(setTimeOutProperty);
        stopTyping();
        closeEmojiPicker?.();
        closeEmojiPicker = undefined;
        selectedChatChatMessageToReplyUnsubscriber();
        if (chatInteraction.compact) chatInputFocusStore.set(false);
    });

    let closeEmojiPicker: (() => void) | undefined = undefined;

    function openCloseEmojiPicker() {
        if (messageInputDisabled && !closeEmojiPicker) return;
        if (closeEmojiPicker) {
            closeEmojiPicker();
            closeEmojiPicker = undefined;
        } else {
            closeEmojiPicker = showFloatingUi(
                messageBarRef,
                LazyEmote,
                {
                    onEmojiClick: (event: EmojiClickEvent) => {
                        message += event.detail.unicode ?? "";
                    },
                    onClose: () => {
                        closeEmojiPicker?.();
                        closeEmojiPicker = undefined;
                    },
                },
                {
                    placement: "top-end",
                },
                12,
                true,
            );
        }
    }

    export function handleFiles(filesToAdd: FileList) {
        if (tooManyUsersForFiles) {
            warningMessageStore.addWarningMessage(
                $LL.chat.fileAttachment.tooManyUsers({ max: PROXIMITY_FILE_TRANSFER_MAX_USERS }),
                { closable: true },
            );
            return;
        }
        if (!canAttachFiles) {
            return;
        }
        const newFiles = [...filesToAdd].map((file) => ({ id: uuid(), file }));
        files = [...files, ...newFiles];
        addToPreviews(newFiles);
    }

    function addToPreviews(files: { id: string; file: File }[]) {
        filesPreview = [
            ...filesPreview,
            ...files.map(({ id, file }) => ({
                id,
                name: file.name,
                type: file.type,
                size: file.size,
                url: undefined,
            })),
        ];

        for (const { id, file } of files) {
            if (!file.type.includes("image")) {
                continue;
            }
            const reader = new FileReader();
            reader.onloadend = () => {
                const url = typeof reader.result === "string" ? reader.result : undefined;
                filesPreview = filesPreview.map((p) => (p.id === id ? { ...p, url } : p));
            };
            reader.readAsDataURL(file);
        }
    }

    function deleteFile(id: string) {
        files = files.filter((file) => file.id !== id);
        filesPreview = filesPreview.filter((filePreview) => filePreview.id !== id);
    }

    function focusin(event: FocusEvent) {
        event.stopImmediatePropagation();
        event.preventDefault();
        chatInputFocusStore.set(true);
    }
    function focusout(event: FocusEvent) {
        event.stopImmediatePropagation();
        event.preventDefault();
        chatInputFocusStore.set(false);
        stopTyping();
    }

    function openFileAttachmentComponent() {
        if (messageInputDisabled) return;
        fileAttachmentComponentOpened = true;
        applicationProperty = undefined;
    }
    function closeFileAttachmentComponent() {
        fileAttachmentComponentOpened = false;
        applicationProperty = undefined;
    }

    function openPollCreationModal() {
        if (!pollCreation || !$canCreatePoll) {
            return;
        }

        applicationProperty = undefined;
        fileAttachmentComponentOpened = false;
        modals.open(PollCreateDialog, { pollCreation });
    }

    function openQuestionsPanel() {
        if (!canOpenQuestions) {
            return;
        }

        applicationProperty = undefined;
        fileAttachmentComponentOpened = false;
        roomSidePanelStore.setActiveSection("questions");
    }

    // This function open form to send a link to the user
    let setTimeOutProperty: ReturnType<typeof setTimeout>;
    function openLinkForm(appName: string) {
        applicationProperty = undefined;
        fileAttachmentComponentOpened = false;
        // Use setTimeout to force the component to be updated
        if (setTimeOutProperty) clearTimeout(setTimeOutProperty);
        setTimeOutProperty = setTimeout(() => {
            applicationProperty = getPropertyFromType(appName);
        }, 0);
    }

    function getPropertyFromType(subtype: string) {
        let placeholder: string;
        let title: string;
        let description: string;
        let img: string;
        let name: string;
        let regexUrl: string | undefined;
        let targetEmbedableUrl: string | undefined;
        switch (subtype) {
            case "youtube": {
                name = defaultNativeIntegrationAppName.YOUTUBE;
                placeholder = "https://www.youtube.com/watch?v=Y9ubBWf5w20";
                title = $LL.chat.form.application.youtube.title();
                description = $LL.chat.form.application.youtube.description();
                img = youtubeSvg;
                break;
            }
            case "klaxoon": {
                name = defaultNativeIntegrationAppName.KLAXOON;
                placeholder = "https://app.klaxoon.com/";
                title = $LL.chat.form.application.klaxoon.title();
                description = $LL.chat.form.application.klaxoon.description();
                img = klaxoonSvg;
                break;
            }
            case "googleDrive": {
                name = defaultNativeIntegrationAppName.GOOGLE_DRIVE;
                placeholder = "https://drive.google.com/file/d/1DjNjZVbVeQO9EvgONLzCtl6wG-kxSr9Z/preview";
                title = $LL.chat.form.application.googleDrive.title();
                description = $LL.chat.form.application.googleDrive.description();
                img = googleDriveSvg;
                break;
            }
            case "googleDocs": {
                name = defaultNativeIntegrationAppName.GOOGLE_DOCS;
                placeholder = "https://docs.google.com/document/d/1iFHmKL4HJ6WzvQI-6FlyeuCy1gzX8bWQ83dNlcTzigk/edit";
                title = $LL.chat.form.application.googleDocs.title();
                description = $LL.chat.form.application.googleDocs.description();
                img = googleDocsSvg;
                break;
            }
            case "googleSheets": {
                name = defaultNativeIntegrationAppName.GOOGLE_SHEETS;
                placeholder =
                    "https://docs.google.com/spreadsheets/d/1SBIn3IBG30eeq944OhT4VI_tSg-b1CbB0TV0ejK70RA/edit";
                title = $LL.chat.form.application.googleSheets.title();
                description = $LL.chat.form.application.googleSheets.description();
                img = googleSheetsSvg;
                break;
            }
            case "googleSlides": {
                name = defaultNativeIntegrationAppName.GOOGLE_SLIDES;
                placeholder =
                    "https://docs.google.com/presentation/d/1fU4fOnRiDIvOoVXbksrF2Eb0L8BYavs7YSsBmR_We3g/edit";
                title = $LL.chat.form.application.googleSlides.title();
                description = $LL.chat.form.application.googleSlides.description();
                img = googleSlidesSvg;
                break;
            }
            case "eraser": {
                name = defaultNativeIntegrationAppName.ERASER;
                placeholder = "https://app.eraser.io/workspace/ExSd8Z4wPsaqMMgTN4VU";
                title = $LL.chat.form.application.eraser.title();
                description = $LL.chat.form.application.eraser.description();
                img = eraserSvg;
                break;
            }
            case "excalidraw": {
                name = defaultNativeIntegrationAppName.EXCALIDRAW;
                placeholder = "https://excalidraw.workadventu.re/";
                title = $LL.chat.form.application.excalidraw.title();
                description = $LL.chat.form.application.excalidraw.description();
                img = excalidrawSvg;
                break;
            }
            case "cards": {
                name = defaultNativeIntegrationAppName.CARDS;
                placeholder = "https://member.workadventu.re?tenant=<your cards tenant>&learning=<Your cards learning>";
                title = $LL.chat.form.application.cards.title();
                description = $LL.chat.form.application.cards.description();
                img = cardsPng;
                break;
            }
            case "tldraw": {
                name = defaultNativeIntegrationAppName.TLDRAW;
                placeholder = "https://tldraw.com/";
                title = $LL.chat.form.application.tldraw.title();
                description = $LL.chat.form.application.tldraw.description();
                img = tldrawJpeg;
                break;
            }
            default: {
                const app = applicationManager.applications.find((app) => app.name === subtype);
                if (app == undefined) throw new Error(`Application ${subtype} not found`);

                name = app.name;
                placeholder = app.description ?? "";
                title = app.name;
                description = app.description ?? "";
                img = app.image ?? "";
                regexUrl = app.regexUrl;
                targetEmbedableUrl = app.targetUrl;
                break;
            }
        }
        return {
            name,
            placeholder,
            title,
            description,
            img,
            link: "",
            regexUrl,
            targetEmbedableUrl,
        };
    }

    function onUpdatApplicationProperty(nextApplicationProperty: ApplicationProperty) {
        applicationProperty = nextApplicationProperty;
    }

    function onProcessingApplicationProperty() {
        applicationPropertyInProcessing = true;
    }

    function onProcessedApplicationProperty() {
        applicationPropertyInProcessing = false;
    }

    let quotedMessageContent = $derived($selectedChatMessageToReply?.content);

    let composerActions = $derived.by(() => {
        const actions: ComposerAction[] = [];
        if (canAttachFiles) {
            actions.push({
                id: "fileAttachmentButton",
                label: isProximityChatRoom ? $LL.chat.fileAttachment.proximityTitle() : $LL.chat.fileAttachment.title(),
                description: isProximityChatRoom ? $LL.chat.fileAttachment.proximityDescription() : undefined,
                icon: "file",
                run: openFileAttachmentComponent,
            });
        }
        if (pollCreation && $canCreatePoll) {
            actions.push({
                id: "createPollButton",
                label: $LL.chat.poll.create.title(),
                icon: "poll",
                run: openPollCreationModal,
            });
        }
        if (canOpenQuestions) {
            actions.push({
                id: "openQuestionsPanelButton",
                label: $LL.chat.question.title(),
                icon: "questions",
                run: openQuestionsPanel,
            });
        }
        const apps = [
            {
                key: "youtube",
                enabled: applicationManager.youtubeToolActivated,
                label: $LL.chat.form.application.youtube.title(),
                image: youtubeSvg,
            },
            {
                key: "klaxoon",
                enabled: applicationManager.klaxoonToolActivated,
                label: $LL.chat.form.application.klaxoon.title(),
                image: klaxoonSvg,
            },
            {
                key: "googleSheets",
                enabled: applicationManager.googleSheetsToolActivated,
                label: $LL.chat.form.application.googleSheets.title(),
                image: googleSheetsSvg,
            },
            {
                key: "googleDocs",
                enabled: applicationManager.googleDocsToolActivated,
                label: $LL.chat.form.application.googleDocs.title(),
                image: googleDocsSvg,
            },
            {
                key: "googleSlides",
                enabled: applicationManager.googleSlidesToolActivated,
                label: $LL.chat.form.application.googleSlides.title(),
                image: googleSlidesSvg,
            },
            {
                key: "googleDrive",
                enabled: applicationManager.googleDriveToolActivated,
                label: $LL.chat.form.application.googleDrive.title(),
                image: googleDriveSvg,
            },
            {
                key: "eraser",
                enabled: applicationManager.eraserToolActivated,
                label: $LL.chat.form.application.eraser.title(),
                image: eraserSvg,
            },
            {
                key: "excalidraw",
                enabled: applicationManager.excalidrawToolActivated,
                label: $LL.chat.form.application.excalidraw.title(),
                image: excalidrawSvg,
            },
            {
                key: "cards",
                enabled: applicationManager.cardsToolActivated,
                label: $LL.chat.form.application.cards.title(),
                image: cardsPng,
            },
            {
                key: "tldraw",
                enabled: applicationManager.tldrawToolActivated,
                label: $LL.chat.form.application.tldraw.title(),
                image: tldrawJpeg,
            },
        ];
        for (const app of apps) {
            if (app.enabled)
                actions.push({
                    id: `${app.key}ApplicationButton`,
                    label: app.label,
                    image: app.image,
                    run: () => openLinkForm(app.key),
                });
        }
        for (const app of applicationManager.applications) {
            actions.push({
                id: `${app.name}ApplicationButton`,
                label: app.name,
                image: app.image,
                run: () => openLinkForm(app.name),
            });
        }
        return actions;
    });
</script>

<!-- Closing or leaving the tab while typing: the others would otherwise wait for the timeout. -->
<svelte:window onpagehide={stopTyping} />

{#if files.length > 0}
    <div class="w-full min-w-0 p-1">
        <div class="rounded-lg bg-(--k-elevated)">
            <div
                class="flex flex-row flex-nowrap gap-2 w-full min-w-[200px] overflow-x-auto k-scroll-x no-scroll-bar p-2"
            >
                {#each filesPreview as preview (preview.id)}
                    <div
                        class="relative shrink-0 content-center {preview.type.includes('image')
                            ? 'w-20'
                            : 'w-28'} h-20 rounded-md backdrop-opacity-10 p-0.5 {tooLargeFileIds.has(preview.id)
                            ? 'bg-danger'
                            : 'bg-white'}"
                        data-testid="filePreview"
                    >
                        <button
                            class="hit-area-lg k-focus-ring border-2 border-white border-solid absolute flex items-center justify-center rounded-full bg-secondary hover:bg-secondary-800 p-0.5 -start-2 -top-2"
                            aria-label={$LL.a11y.chatRemoveFile({ name: preview.name })}
                            onclick={() => deleteFile(preview.id)}
                        >
                            <IconX aria-hidden="true" font-size="12" />
                        </button>
                        {#if preview.type.includes("image") && preview.url !== undefined}
                            <img
                                draggable="false"
                                class="w-full h-full object-cover rounded"
                                src={preview.url}
                                alt={preview.name}
                            />
                        {:else}
                            <div
                                title={preview.name}
                                class="flex flex-col items-start overflow-hidden text-ellipsis justify-between p-0.5 bg-contrast/90 h-full w-full text-xs rounded"
                            >
                                <span class="line-clamp-2 indent-3 text-xs">
                                    {preview.name}
                                </span>
                                <div class="flex items-center gap-1 rounded-sm bg-white/10 p-0.5 text-xxs m-0.5">
                                    {#if preview.type.includes("image") && preview.url === undefined}
                                        <IconLoader aria-hidden="true" class="animate-spin shrink-0" font-size={12} />
                                    {/if}
                                    <span>{formatFileSize(preview.size)}</span>
                                </div>
                            </div>
                        {/if}
                    </div>
                {/each}
            </div>
            {#each fileErrors as fileError, index (fileError.title)}
                <div class="mx-2 mb-2">
                    <Alert
                        id={index === 0 ? "composer-file-error" : undefined}
                        variant="danger"
                        role="alert"
                        dataTestId="fileError"
                        title={fileError.title}
                        class="w-full"
                    >
                        {#snippet icon()}
                            <IconAlertTriangle font-size={16} />
                        {/snippet}
                        {#if fileError.hint}
                            <span class="text-white/85">{fileError.hint}</span>
                        {/if}
                    </Alert>
                </div>
            {/each}
        </div>
    </div>
{/if}
{#if applicationProperty}
    <div
        class="flex w-full flex-none items-center border border-solid border-b-0 border-x-0 border-t-1 border-white/10 bg-contrast/50"
    >
        <ApplicationFormWrapper
            property={applicationProperty}
            update={onUpdatApplicationProperty}
            processing={onProcessingApplicationProperty}
            processed={onProcessedApplicationProperty}
        />
    </div>
{/if}
{#if fileAttachmentComponentOpened}
    <MessageFileInput
        filesSelected={(files) => {
            handleFiles(files);
            closeFileAttachmentComponent();
        }}
        fileUploaded={() => closeFileAttachmentComponent()}
    />
{/if}
{#if sendFailed}
    <div class="w-full min-w-0 px-2 pb-2" role="alert" data-testid="sendFailedAlert">
        <Alert variant="danger" class="w-full">
            {#snippet icon()}
                <IconAlertTriangle font-size={16} />
            {/snippet}
            <span>{$LL.chat.sendFailed()}</span>
            {#snippet action()}
                <Button
                    variant="danger"
                    appearance="border"
                    size="xs"
                    dataTestId="retrySendMessage"
                    onclick={retrySend}
                >
                    {$LL.chat.retrySending()}
                </Button>
            {/snippet}
        </Alert>
    </div>
{/if}
{#if hasSendableContent && sendBlockText !== undefined}
    <!-- The send button below stays focusable: this line says why it cannot send yet, in words, not on hover. -->
    <p
        id="composer-send-reason"
        class="m-0 w-full px-3 pb-1 text-xs text-(--k-fg-2)"
        role="status"
        data-testid="sendBlockReason"
    >
        {sendBlockText}
    </p>
{/if}
<div
    class="message-composer flex w-full min-w-0 flex-none items-end gap-1 bg-contrast/50 relative p-2"
    bind:this={messageBarRef}
>
    {#if $selectedChatMessageToReply !== null}
        <div class="flex p-2 items-start absolute top-0 -translate-y-full w-full">
            <div
                class="flex flex-row gap-2 items-center justify-between bg-(--k-elevated) border border-solid border-(--k-border) rounded-lg w-full"
            >
                <div class="flex flex-col p-2 rounded-lg w-full">
                    <span class="flex flex-row justify-between">
                        <span class="text-sm text-(--k-fg-muted)">
                            {$LL.chat.replyTo()}
                        </span>
                        <button
                            class="hit-area-lg k-focus-ring p-2 m-0 rounded-(--k-radius-inner) text-(--k-fg-muted) hover:text-(--k-fg) hover:bg-(--k-hover)"
                            aria-label={$LL.a11y.chatCancelReply()}
                            onclick={unselectChatMessageToReply}
                        >
                            <!--<IconCircleX />-->
                            <IconX aria-hidden="true" font-size={18} />
                        </button>
                    </span>
                    <div class="flex row w-full border-l border-l-(--k-border) ml-1 border-solid border-0">
                        <p
                            class="text-xs text-(--k-fg-muted) rounded-md p-2 m-0 truncate w-full text-ellipsis"
                            style:overflow-wrap="anywhere"
                        >
                            {decodeHtmlEntities($quotedMessageContent?.body ?? "")}
                        </p>
                    </div>
                </div>
            </div>
        </div>
    {/if}
    {#if room.mentionCandidates}
        <MentionSuggestions
            bind:this={mentionSuggestions}
            candidates={room.mentionCandidates}
            {messageInput}
            onInsert={() => (message = messageInput?.innerHTML ?? "")}
        />
    {/if}
    <MessageInput
        onkeydown={sendMessageOrEscapeLine}
        oninput={onInputHandler}
        pasteFiles={handleFiles}
        {focusin}
        {focusout}
        bind:message
        bind:messageInput
        disabled={messageInputDisabled}
        inputClass="message-input composer-message flex-1 min-w-0 !m-0 px-3 py-2.5 min-h-11 max-h-36 overflow-auto rounded-md block text-sm text-(--k-fg) resize-none"
        dataText={$LL.chat.enter()}
        disabledText={inputDisabledText}
        dataTestid="messageInput"
    />
    {#if messageInputDisabled}
        <span id="composer-input-reason" class="sr-only">{inputDisabledText}</span>
    {/if}
    {#if chatInteraction.compact}
        {#if fileAttachementEnabled && !fileAttachmentComponentOpened}
            <button
                type="button"
                class="k-focus-ring k-focus-inset k-press p-0 m-0 h-11 w-11 flex items-center justify-center shrink-0 hover:bg-(--k-hover) rounded-md aria-disabled:opacity-30 aria-disabled:cursor-not-allowed aria-disabled:hover:bg-transparent"
                aria-disabled={messageInputDisabled}
                aria-describedby={messageInputDisabled ? "composer-input-reason" : undefined}
                aria-label={$LL.chat.fileAttachment.title()}
                onclick={openFileAttachmentComponent}
            >
                <IconPaperclip aria-hidden="true" font-size={18} />
            </button>
        {/if}
    {:else}
        <ComposerActions
            actions={composerActions}
            label={$LL.a11y.chatApplications()}
            disabled={messageInputDisabled}
            describedBy="composer-input-reason"
            onopen={() => (applicationProperty = undefined)}
        />
    {/if}
    <button
        class="k-focus-ring k-focus-inset k-press p-0 m-0 h-11 w-11 flex items-center justify-center hover:bg-(--k-hover) rounded-md shrink-0 aria-disabled:opacity-30 aria-disabled:cursor-not-allowed aria-disabled:hover:bg-transparent"
        aria-disabled={messageInputDisabled}
        aria-describedby={messageInputDisabled ? "composer-input-reason" : undefined}
        aria-label={$LL.a11y.chatEmojiPicker()}
        onclick={openCloseEmojiPicker}
    >
        <IconMoodSmile aria-hidden="true" font-size={18} />
    </button>
    {#if hasSendableContent}
        <button
            data-testid="sendMessageButton"
            class="k-focus-ring k-focus-inset k-press aria-disabled:opacity-30 aria-disabled:!cursor-not-allowed aria-disabled:text-(--k-fg) p-0 m-0 h-11 w-11 shrink-0 flex items-center justify-center bg-(--k-accent) text-(--k-on-accent) hover:bg-(--k-accent-hover) rounded-md"
            aria-disabled={sendBlock !== undefined}
            aria-describedby={sendBlock === "files"
                ? "composer-file-error"
                : sendBlockText !== undefined
                  ? "composer-send-reason"
                  : undefined}
            aria-label={$LL.chat.userList.sendMessage()}
            onclick={() => sendMessage(message).catch((error) => console.error(error))}
        >
            <IconSend aria-hidden="true" />
        </button>
    {/if}
</div>

<style>
    :global(.composer-message) {
        background: transparent !important;
        border: 0 !important;
        box-shadow: none !important;
        outline: none;
    }
    :global(.composer-message:focus-visible) {
        outline: var(--k-focus);
        outline-offset: calc(var(--k-focus-offset) * -1);
    }

    .message-composer {
        border: 0;
        border-top: 1px solid var(--k-border-subtle);
    }

    .no-scroll-bar {
        max-width: calc(100% + 15px);
    }
    .no-scroll-bar::-webkit-scrollbar {
        display: none;
    }
    .no-scroll-bar {
        -ms-overflow-style: none;
        scrollbar-width: none;
    }
</style>
