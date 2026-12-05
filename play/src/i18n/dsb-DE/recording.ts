import type { Translation } from "../i18n-types";
import type { DeepPartial } from "../DeepPartial";

const recording: DeepPartial<Translation["recording"]> = {
    refresh: "Aktualizěrowaś",
    title: "Waša lisćina nagraśow",
    noRecordings: "Žedne nagraśa namakane",
    errorFetchingRecordings: "Zmólka jo nastała pśi wótwołowanju nagraśow",
    expireIn: "Spadnjo za {days} źeń{s}",
    expiresOn: "Spadnjo {date}",
    download: "Ześěgnuś",
    close: "Zacyniś",
    recordingList: "Nagraśa",
    viewList: "Lisćinowy naglěd",
    viewCards: "Kartowy naglěd",
    back: "Slědk",
    actions: "Akcije",
    noRecordingsHint: "Nagraśa, kótarež startujośo, se how pokazuju, gaž su dokóńcone.",
    play: "Nagraśe wót {date} wótgraś",
    contextMenu: {
        openInNewTab: "W nowem rejtariku wócyniś",
        delete: "Lašowaś",
    },
    deleteConfirm: {
        confirmTitle: "Delete this recording?",
        confirmDescription: "This recording will be permanently deleted and cannot be recovered.",
        confirmAction: "Delete recording",
        cancelAction: "Cancel",
    },
    notification: {
        deleteNotification: "Nagraśe wuspěšnje wulašowane",
        deleteFailedNotification: "Wulašowanje nagraśa njejo se raźiło",
        startFailedNotification: "Startovanje nagraśa njejo se raźiło",
        stopFailedNotification: "Zastajenje nagraśa njejo se raźiło",
        recordingStarted: "{name} jo nagraśe zachopił.",
        downloadFailedNotification: "Ześěgnjenje nagraśa njejo se raźiło",
        recordingComplete: "Nagraśe dokóncone",
        recordingIsInProgress: "Nagraśe běžy",
        unexpectedlyStoppedNotification: "Nagraśe jo se njewócakowanje zastajiło",
        recordingSaved: "Wašo nagraśe jo se wuspěšnje składowało.",
        howToAccess: "Aby pśistup k wašym nagraśam:",
        viewRecordings: "Nagraśa pokazaś",
    },
    actionbar: {
        title: {
            start: "Nagraśe zachopiś",
            stop: "Nagraśe zastajiś",
            inProgress: "Nagraśe běžy",
        },
        desc: {
            needLogin: "Musyśo pśizjawjony byś, aby nagrał.",
            advert: "Wšykne wobźělniki dostanu powěźeńku, až zachopijośo nagraśe.",
            yourRecordInProgress: "Nagraśe běžy, klikniśo, aby jo zastajił.",
            inProgress: "Nagraśe běžy",
        },
        spacePicker: {
            megaphone: "Megafon nagraś",
            discussion: "Diskusiju nagraś",
            recordedByOther: "How jo jano jadno nagraśe naraz móžne. Móžoš swójo startowaś, gaž se toś to skóńcy.",
        },
    },
};

export default recording;
