import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const camera: DeepPartial<Translation["camera"]> = {
    editCam: "Kameru wobźěłaś",
    editSpeaker: "Audiowyjadowanje wobźěłaś",
    active: "Aktiwny",
    disabled: "Deaktiwěrowany",
    notRecommended: "Nje dopórucony",
    enable: {
        title: "Zašaltuj kameru a mikrofon.",
        join: "Enter the office",
        start: "Witajśo na našej boku za konfiguraciju awdio- a widejogratow! Namakajśo how rědy, aby pólěpšyli swóju online-dožywjenje. Pśiměŕśo nastajenja swójim pśednosam, aby rozwězali eventuelne problemy. Zawěsććo, až waša hardware korektnje zwězana a aktualizěrowana jo. Wuslěźćo a testujśo wšake konfiguracije, aby namakali, což nejlěpje za was funkcioněrujo.",
    },
    help: {
        title: "Pśistup ku kamerje a mikrofonoju jo trjebny",
        cameraTitle: "Pśistup ku kamerje jo trjebny",
        microphoneTitle: "Pśistup ku mikrofonoju jo trjebny",
        cameraPermissionDenied: "Zwólenje kamery jo wótpokazane",
        microphonePermissionDenied: "Zwólenje mikrofona jo wótpokazane",
        cameraMicrophonePermissionDenied: "Zwólenje kamery a mikrofona jo wótpokazane",
        content: "Pśistup ku kamerje a mikrofonoju musy se zwóliś we browseru.",
        cameraContent: "Pśistup ku kamerje musy se zwóliś we browseru.",
        microphoneContent: "Pśistup ku mikrofonoju musy se zwóliś we browseru.",
        firefoxContent:
            'Klikni na bublin "Te nastajenja zachowaś", aby njemusali kuždy raz wótnowotki to zwólenje we Firefoxu aktiwěrowaś',
        allow: "Webcam zwóliś",
        allowMicrophone: "Mikrofon zwóliś",
        allowCameraMicrophone: "Webcam a mikrofon zwóliś",
        continue: "Dalej mimo kamery",
        continueWithoutMicrophone: "Dalej mimo mikrofona",
        continueCameraMicrophone: "Dalej mimo webcamy a mikrofona",
        blockedCamera: "Browser jo kameru za toś ten bok blokěrował. Druge śi njewiźe.",
        blockedMicrophone: "Browser jo mikrofon za toś ten bok blokěrował. Druge śi njesłyše.",
        systemBlockedCamera: "Twój kompjuter browseroju njezwólujo, kameru wužywaś. Druge śi njewiźe.",
        systemBlockedMicrophone: "Twój kompjuter browseroju njezwólujo, mikrofon wužywaś. Druge śi njesłyše.",
        insecureContext:
            "Toś ten bok jo se bźez wěsteje zwiska (bźez HTTPS) wócynił, togodla browser kameru ani mikrofon njezwólujo.",
        wontAskAgain: "Browser se pó blokěrowanju znowego njepšašujo. Zwóliśo pśistup w nastajenjach sedła.",
        steps: {
            chrome: "Klikniśo na symbol nalěwo wót adresy (šlosk abo nastajenja sedła). Wubjeŕśo pla kamery a mikrofona Zwóliś. Zacytajśo pón bok znowego.",
            edge: "Klikniśo na šlosk nalěwo wót adresy a wócyńśo pšawa sedła. Wubjeŕśo pla kamery a mikrofona Zwóliś. Zacytajśo pón bok znowego.",
            firefox:
                "Klikniśo na symbol kamery nalěwo wót adresy a změńśo kameru a mikrofon z Blokěrowaś na Zwóliś. Zacytajśo pón bok znowego a wubjeŕśo Zwóliś, gaž se Firefox pšašujo.",
            safari: "Wócyńśo w meniju Safari nastajenja za toś to websedło (na iPhone pótusniśo aA a pón nastajenja websedła). Wubjeŕśo pla kamery a mikrofona Zwóliś. Zacytajśo pón bok znowego.",
            other: "Wócyńśo nastajenja sedła w browseru (zwětšego symbol nalěwo wót adresy), zwóliśo kameru a mikrofon a zacytajśo bok znowego.",
            system: "Wócyńśo nastajenja datowego škita na swójom kompjutrje, zwóliśo browseroju kameru a mikrofon wužywaś a zacytajśo bok znowego.",
            https: "Wócyńśo běrow z adresy, kótaraž zachopujo z https.",
        },
        screen: {
            firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
            chrome: "/resources/help-setting-camera-permission/de-DE-chrome.png",
        },
        tooltip: {
            permissionDeniedTitle: "Kamerowy pśistup jo se blokěrował",
            permissionDeniedDesc:
                "Waš browser jo pśistup kamerje za toś ten bok wótpokazał. Zwóliśo jen pśez adresowe pólo (šlosk abo symbol kamery) abo w nastajenjach sedła. Wobraz wótpowědujo wašomu browseroju.",
            noDeviceTitle: "Žedna wužywajobna kamera",
            noDeviceDesc:
                "Browser namakujo žednu kameru, kótaruž móžośo wužywaś. Wopytajśo drugi browser, pśekontrolěrujśo zwisk kamery, pśekontrolěrujśo konfiguraciju kompjutra (datowy škit, graty) abo startujśo kompjuter znowego, jolic hardware by měł funkcioněrowaś.",
            deviceInUseTitle: "Kamera se wužywa",
            deviceInUseDesc: "Wašu kameru wužywa druga aplikacija. Zacyńśo tu aplikaciju a wopytajśo to pón znowego.",
            permissionMedia: {
                firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
                chrome: "/resources/help-setting-camera-permission/de-DE-chrome.png",
                safari: "/resources/help-setting-camera-permission/en-US-firefox.png",
                android: "/resources/help-setting-camera-permission/de-DE-chrome.png",
                default: "/resources/help-setting-camera-permission/en-US-firefox.png",
            },
        },
        microphoneTooltip: {
            permissionDeniedTitle: "Mikrofonowy pśistup jo se blokěrował",
            permissionDeniedDesc:
                "Waš browser jo pśistup mikrofonoju za toś ten bok wótpokazał. Zwóliśo jen pśez adresowe pólo (šlosk abo symbol mikrofona) abo w nastajenjach sedła. Wobraz wótpowědujo wašomu browseroju.",
            noDeviceTitle: "Žeden wužywajobny mikrofon",
            noDeviceDesc:
                "Browser namakujo žeden mikrofon, kótaryž móžośo wužywaś. Wopytajśo drugi browser, pśekontrolěrujśo mikrofon, pśekontrolěrujśo konfiguraciju kompjutra (datowy škit, graty) abo startujśo kompjuter znowego, jolic hardware by měł funkcioněrowaś.",
            deviceInUseTitle: "Mikrofon se wužywa",
            deviceInUseDesc: "Waš mikrofon wužywa druga aplikacija. Zacyńśo tu aplikaciju a wopytajśo to pón znowego.",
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
        title: "Zmylk pśi zwězanju ze serwerom widejo-relej",
        titlePending: "Zwězanje ze serwerom widejo-relej w běgu",
        error: "Serwer TURN njedocpěju",
        content: "Serwer widejo-relej njedocpěju. Móžośo se z drugimi wužiwarjami njekomunikěrowaś.",
        solutionVpn: "Jolic se pśez VPN zwězujośo, pśetorhniśo pšosym zwisk ze swójim VPN a aktualizěrujśo web-boku.",
        solutionVpnNotAskAgain: "Rozměł. Mě zasej njewarnowaś 🫡",
        solutionHotspot:
            "Jolic sćo w wobmjezowanej syći (pśedewześowa syć...), spytajśo syć změniś. Napśikład, wutwóriśo z wašym telefonom WLAN-hotspot a zwězajśo se pśez telefon.",
        solutionNetworkAdmin: "Jolic sćo administrator syće, pśeglědajśo ",
        preparingYouNetworkGuide: 'nawod "Preparing your network"',
        refresh: "Aktualizěrowaś",
        continue: "Dalej",
        newDeviceDetected: "Nowy grat namakany {device} 🎉 Změniś? [SPACE] ignorować [ESC]",
    },
    my: {
        silentZone: "Śichy wobceŕk",
        silentZoneDesc:
            "Sćo w śichym wobcerku. How njamóžo nichten z wami powědaś, a waš mikrofon a waša kamera stej deaktiwěrowanej.",
        nameTag: "Wy",
        loading: "Waša kamera se zacytujo...",
        cameraOff: "Camera is off",
        cameraWaiting: "Waiting for camera permission…",
        cameraBlocked: "Camera access blocked",
        cameraMissing: "No camera available",
        cameraFailed: "Camera unavailable",
    },
    disable: "Kameru deaktiwěrowaś",
    menu: {
        moreAction: "Dalše akcije",
        closeMenu: "Meny zacyniś",
        senPrivateMessage: "Pśewatne powěsće posłaś (Pśichadźe)",
        giveFloor: "Słowo daś",
        revokeFloor: "Słowo wótewześ",
        muteAudioUser: "Audio stummschalten",
        askToMuteAudioUser: "Pšosyś, aby audio stummschalten",
        muteAudioEveryBody: "Audio za wšěch stummschalten",
        muteVideoUser: "Video stummschalten",
        askToMuteVideoUser: "Pšosyś, aby video stummschalten",
        muteVideoEveryBody: "Video za wšěch stummschalten",
        blockOrReportUser: "Wužiwarja blokěrowaś abo pśihłasowaś",
        mutedAudioNotice: "Mikrofon wósoby {name} jo wótšaltowany. Jano toś ta wósoba móžo jen zasej zašaltowaś.",
        askedMuteAudioNotice: "{name} jo był/a pšošony/-a, mikrofon wótšaltowaś.",
        mutedVideoNotice: "Kamera wósoby {name} jo wótšaltowana. Jano toś ta wósoba móžo ju zasej zašaltowaś.",
        askedMuteVideoNotice: "{name} jo był/a pšošony/-a, kameru wótšaltowaś.",
        alreadyMuted: "Južo wótšaltowany",
        videoAlreadyOff: "Wideo jo južo wótšaltowane",
    },
    startError: {
        camera: "Twója kamera njejo startowała. Druge śi njewiźe. Zacyń druge nałoženja, kótarež ju wužywaju, a wopytaj hyšći raz.",
        microphone:
            "Twój mikrofon njejo startował. Druge śi njesłyše. Zacyń druge nałoženja, kótarež jen wužywaju, a wopytaj hyšći raz.",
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
