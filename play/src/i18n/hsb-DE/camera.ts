import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const camera: DeepPartial<Translation["camera"]> = {
    editCam: "Kameru wobdźěłać",
    editSpeaker: "Audiowyjadowanje wobdźěłać",
    active: "Aktiwny",
    disabled: "Deaktiwěrowany",
    notRecommended: "Njeporučeny",
    enable: {
        title: "Prošu zaswěć swoju kameru a swój mikrofon.",
        join: "Enter the office",
        start: "Witajće na našej stronie za konfiguraciju awdio- a widejogratow! Namakajće tu nastroje, zo byšće swoju online-dožiwjenje polěpšili. Přiměrće nastajenja swojim preferencam, zo byšće eventuelne problemy rozrisali. Zawěsćće, zo waša hardware korektnje zwjazana a aktualizowana je. Wuslědźće a testujće wšelake konfiguracije, zo byšće namakali, što najlěpje za was funguje.",
    },
    help: {
        title: "přistup ke kamerje/mikrofonje trěbny",
        cameraTitle: "Přistup ke kamerje trěbny",
        microphoneTitle: "Přistup k mikrofonej trěbny",
        cameraPermissionDenied: "Dowolnosć za kameru zapowědźena",
        microphonePermissionDenied: "Dowolnosć za mikrofon zapowědźena",
        cameraMicrophonePermissionDenied: "Dowolnosć za kameru a mikrofon zapowědźena",
        content: "Přistup na kameru a mikrofon dyrbi so w browseru dopušćić dać.",
        cameraContent: "Přistup na kameru dyrbi so w browseru dopušćić dać.",
        microphoneContent: "Přistup na mikrofon dyrbi so w browseru dopušćić dać.",
        firefoxContent:
            'Prošu zaklik na "Diese Entscheidungen speichern" šaltowanskej přestrjeni, zo by so wospjetnym naprašowanjam za dowolnosću w Firefox zadźěwało.',
        allow: "Webcam dowolić",
        allowMicrophone: "Mikrofon dowolić",
        allowCameraMicrophone: "Webcam a mikrofon dowolić",
        continue: "bjez kamery pokročować",
        continueWithoutMicrophone: "Bjez mikrofona pokročować",
        continueCameraMicrophone: "Bjez webcamy a mikrofona pokročować",
        blockedCamera: "Wobhladowak je kameru za tutu stronu zablokował. Druzy će njewidźa.",
        blockedMicrophone: "Wobhladowak je mikrofon za tutu stronu zablokował. Druzy će njesłyša.",
        systemBlockedCamera: "Twój kompjuter wobhladowakej njedopušća, kameru wužiwać. Druzy će njewidźa.",
        systemBlockedMicrophone: "Twój kompjuter wobhladowakej njedopušća, mikrofon wužiwać. Druzy će njesłyša.",
        insecureContext:
            "Tuta strona je so bjez wěsteho zwjazanja (bjez HTTPS) wotewrěła, tohodla wobhladowak kameru ani mikrofon njedopušća.",
        wontAskAgain: "Wobhladowak so po zablokowanju znowa njewuprašuje. Dopušćće přistup w nastajenjach sydła.",
        steps: {
            chrome: "Klikńće na symbol nalěwo wot adresy (šlosk abo nastajenja sydła). Wubjerće pola kamery a mikrofona Dopušćić. Natočće potom stronu znowa.",
            edge: "Klikńće na šlosk nalěwo wot adresy a wotewrěće prawa sydła. Wubjerće pola kamery a mikrofona Dopušćić. Natočće potom stronu znowa.",
            firefox:
                "Klikńće na symbol kamery nalěwo wot adresy a změńće kameru a mikrofon z Blokować na Dopušćić. Natočće potom stronu znowa a wubjerće Dopušćić, hdyž so Firefox wuprašuje.",
            safari: "Wotewrěće w meniju Safari nastajenja za tute websydło (na iPhone potłóčće aA a potom nastajenja websydła). Wubjerće pola kamery a mikrofona Dopušćić. Natočće potom stronu znowa.",
            other: "Wotewrěće nastajenja sydła w wobhladowaku (zwjetša symbol nalěwo wot adresy), dopušćće kameru a mikrofon a natočće stronu znowa.",
            system: "Wotewrěće nastajenja datoweho škita na swojim kompjuterje, dopušćće wobhladowakej kameru a mikrofon wužiwać a natočće stronu znowa.",
            https: "Wotewrěće běro z adresy, kotraž započina so z https.",
        },
        screen: {
            firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
            chrome: "/resources/help-setting-camera-permission/de-DE-chrome.png",
        },
        tooltip: {
            permissionDeniedTitle: "Kamerowy přistup je so zablokował",
            permissionDeniedDesc:
                "Waš wobhladowak je přistup ke kamerje za tutu stronu wotpokazał. Dopušćće jón přez adresowe polo (šlosk abo symbol kamery) abo w nastajenjach sydła. Wobraz wotpowěduje wašemu wobhladowakej.",
            noDeviceTitle: "Žana wužiwajomna kamera",
            noDeviceDesc:
                "Wobhladowak namaka žanu kameru, kotruž móžeće wužiwać. Spytajće druhi wobhladowak, překontrolujće zwjazanje kamery, přepruwujće konfiguraciju kompjutra (datowy škit, graty) abo startujće kompjuter znowa, jeli hardware měł fungować.",
            deviceInUseTitle: "Kamera so wužiwa",
            deviceInUseDesc: "Wašu kameru wužiwa druha aplikacija. Začińće tu aplikaciju a spytajće to potom znowa.",
            permissionMedia: {
                firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
                chrome: "/resources/help-setting-camera-permission/de-DE-chrome.png",
                safari: "/resources/help-setting-camera-permission/en-US-firefox.png",
                android: "/resources/help-setting-camera-permission/de-DE-chrome.png",
                default: "/resources/help-setting-camera-permission/en-US-firefox.png",
            },
        },
        microphoneTooltip: {
            permissionDeniedTitle: "Mikrofonowy přistup je so zablokował",
            permissionDeniedDesc:
                "Waš wobhladowak je přistup ke mikrofonej za tutu stronu wotpokazał. Dopušćće jón přez adresowe polo (šlosk abo symbol mikrofona) abo w nastajenjach sydła. Wobraz wotpowěduje wašemu wobhladowakej.",
            noDeviceTitle: "Žadyn wužiwajomny mikrofon",
            noDeviceDesc:
                "Wobhladowak namaka žadyn mikrofon, kotryž móžeće wužiwać. Spytajće druhi wobhladowak, překontrolujće mikrofon, přepruwujće konfiguraciju kompjutra (datowy škit, graty) abo startujće kompjuter znowa, jeli hardware měł fungować.",
            deviceInUseTitle: "Mikrofon so wužiwa",
            deviceInUseDesc: "Waš mikrofon wužiwa druha aplikacija. Začińće tu aplikaciju a spytajće to potom znowa.",
            permissionMedia: {
                firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
                chrome: "/resources/help-setting-camera-permission/de-DE-chrome.png",
                safari: "/resources/help-setting-camera-permission/en-US-firefox.png",
                android: "/resources/help-setting-camera-permission/de-DE-chrome.png",
                default: "/resources/help-setting-camera-permission/en-US-firefox.png",
            },
        },
    },
    webrtc: {
        title: "serwer widejo-relej njewotmołwja – zmylk",
        titlePending: "zwjaza so ze serwerom widejo-relej",
        error: "serwer TURN njedocpěju",
        content: "Zwisk k serwerej widejo-relej njeje móžny. Tuž druhich wužiwarjow ewtl. njedocpěješ.",
        solutionVpn: "Zwjazaš-li so přez VPN, přetorhń dotalny zwisk ze swojim VPN a aktualizuj web-stronu.",
        solutionVpnNotAskAgain: "Rozumjeno. Mje zaso njewarnować 🫡",
        solutionHotspot:
            "Sy-li w někajkej wobmjezowanej/internej syći, spytaj to w druhej syći. Wutwor na př. ze swojim telefonom WLAN-hotspot a zwjazaj so přez njón.",
        solutionNetworkAdmin: "Sy-li administrator syće, pruwuj ",
        preparingYouNetworkGuide: 'nawod "Preparing your network"',
        refresh: "aktualizuj",
        continue: "dale",
        newDeviceDetected: "Nowy grat namakany {device} 🎉 Změnić? [SPACE] ignorować [ESC]",
    },
    my: {
        silentZone: "ćichi wobłuk",
        silentZoneDesc:
            "Sće w ćichim wobłuku. Tu njemóže nichtó z wami rěčeć, a waš mikrofon a waša kamera staj deaktiwěrowanej.",
        nameTag: "Wy",
        loading: "Waša kamera so začituje...",
        cameraOff: "Camera is off",
        cameraWaiting: "Waiting for camera permission…",
        cameraBlocked: "Camera access blocked",
        cameraMissing: "No camera available",
        cameraFailed: "Camera unavailable",
    },
    disable: "hasńće swoju kameru",
    menu: {
        moreAction: "dalše akcije",
        closeMenu: "meny začinić",
        senPrivateMessage: "pśewatne powěsće posłaś (pśichadźe)",
        giveFloor: "Słowo dać",
        revokeFloor: "Słowo wotewzać",
        muteAudioUser: "audio stummschalten",
        askToMuteAudioUser: "prosyć, zo by audio stummschalten",
        muteAudioEveryBody: "audio za wšěch stummschalten",
        muteVideoUser: "video stummschalten",
        askToMuteVideoUser: "prosyć, zo by video stummschalten",
        muteVideoEveryBody: "video za wšěch stummschalten",
        blockOrReportUser: "wužiwarja blokować abo pśihłasować",
        mutedAudioNotice: "Mikrofon wosoby {name} je wupinjeny. Jenož tuta wosoba móže jón zaso zapinać.",
        askedMuteAudioNotice: "{name} bu prošeny/-a, mikrofon wupinać.",
        mutedVideoNotice: "Kamera wosoby {name} je wupinjena. Jenož tuta wosoba móže ju zaso zapinać.",
        askedMuteVideoNotice: "{name} bu prošeny/-a, kameru wupinać.",
        alreadyMuted: "Hižo wupinjeny",
        videoAlreadyOff: "Widejo je hižo wupinjene",
    },
    startError: {
        camera: "Twoja kamera njeje startowała. Druzy će njewidźa. Začiń druhe aplikacije, kotrež ju wužiwaja, a spytaj hišće raz.",
        microphone:
            "Twój mikrofon njeje startował. Druzy će njesłyša. Začiń druhe aplikacije, kotrež jón wužiwaja, a spytaj hišće raz.",
    },
    state: {
        retry: "Try again",
        camera: {
            chosenOff: "You turned your camera off. Pick a camera to turn it on.",
            waiting: "Your browser is asking to use the camera. Choose Allow in its window.",
            blockedByBrowser:
                "Your browser blocked the camera for this site. Allow it in the site settings and try again.",
            blockedBySystem:
                "Your system blocked the camera for the browser. Allow it in the system privacy settings and try again.",
            missing: "No camera found. Connect one and try again.",
            busy: "Another app is using the camera. Close that app and try again.",
            insecure: "Your browser only allows the camera on secure pages. Open the address with https.",
            failed: "The camera did not start. Others cannot see you. Try again.",
        },
        microphone: {
            chosenOff: "You turned your microphone off. Pick a microphone to turn it on.",
            waiting: "Your browser is asking to use the microphone. Choose Allow in its window.",
            blockedByBrowser:
                "Your browser blocked the microphone for this site. Allow it in the site settings and try again.",
            blockedBySystem:
                "Your system blocked the microphone for the browser. Allow it in the system privacy settings and try again.",
            missing: "No microphone found. Connect one and try again.",
            busy: "Another app is using the microphone. Close that app and try again.",
            insecure: "Your browser only allows the microphone on secure pages. Open the address with https.",
            failed: "The microphone did not start. Others cannot hear you. Try again.",
        },
    },
};

export default camera;
