import type { Translation } from "../i18n-types";
import type { DeepPartial } from "../DeepPartial";

const camera: DeepPartial<Translation["camera"]> = {
    editCam: "Camera bewerken",
    editSpeaker: "Audio-uitvoer bewerken",
    active: "Actief",
    disabled: "Uitgeschakeld",
    notRecommended: "Niet aanbevolen",
    enable: {
        title: "Zet je camera en microfoon aan",
        join: "Enter the office",
        start: "Welkom op onze pagina voor het configureren van audio- en videog apparaten! Vind hier de tools om je online ervaring te verbeteren. Pas de instellingen aan naar je voorkeuren om eventuele problemen op te lossen. Zorg ervoor dat je hardware correct is aangesloten en up-to-date is. Verken en test verschillende configuraties om te vinden wat het beste voor jou werkt.",
    },
    help: {
        title: "Camera / Microfoon toegang nodig",
        cameraTitle: "Cameratoegang nodig",
        microphoneTitle: "Microfoontoegang nodig",
        cameraPermissionDenied: "Cameratoestemming geweigerd",
        microphonePermissionDenied: "Microfoontoestemming geweigerd",
        cameraMicrophonePermissionDenied: "Camera- en microfoontoestemming geweigerd",
        content: "Je moet toegang tot de camera en microfoon toestaan in je browser.",
        cameraContent: "Je moet toegang tot de camera toestaan in je browser.",
        microphoneContent: "Je moet toegang tot de microfoon toestaan in je browser.",
        firefoxContent:
            'Vink het vakje "Deze beslissing onthouden" aan als je niet wilt dat Firefox je steeds om toestemming vraagt.',
        allow: "Webcam toestaan",
        allowMicrophone: "Microfoon toestaan",
        allowCameraMicrophone: "Webcam en microfoon toestaan",
        continue: "Doorgaan zonder webcam",
        continueWithoutMicrophone: "Doorgaan zonder microfoon",
        continueCameraMicrophone: "Doorgaan zonder webcam en microfoon",
        blockedCamera: "De browser heeft de camera voor deze site geblokkeerd. Anderen kunnen je niet zien.",
        blockedMicrophone: "De browser heeft de microfoon voor deze site geblokkeerd. Anderen kunnen je niet horen.",
        systemBlockedCamera: "Je computer laat de browser de camera niet gebruiken. Anderen kunnen je niet zien.",
        systemBlockedMicrophone:
            "Je computer laat de browser de microfoon niet gebruiken. Anderen kunnen je niet horen.",
        insecureContext:
            "Deze pagina is geopend zonder beveiligde verbinding (zonder HTTPS), dus de browser staat camera en microfoon er niet toe.",
        wontAskAgain: "De browser vraagt na een blokkade niet opnieuw. Sta de toegang toe in de site-instellingen.",
        steps: {
            chrome: "Klik op het pictogram links van het adres (slot of sitebediening). Kies bij Camera en Microfoon voor Toestaan. Laad daarna de pagina opnieuw.",
            edge: "Klik op het slot links van het adres en open de sitemachtigingen. Kies bij Camera en Microfoon voor Toestaan. Laad daarna de pagina opnieuw.",
            firefox:
                "Klik op het camerapictogram links van het adres en haal de blokkade van Camera en Microfoon weg (het kruisje naast elk). Laad daarna de pagina opnieuw en kies Toestaan als Firefox het vraagt.",
            safari: "Open in het menu Safari de instellingen voor deze website (tik op een iPhone op aA en dan op Websiteinstellingen). Kies bij Camera en Microfoon voor Sta toe. Laad daarna de pagina opnieuw.",
            other: "Open de site-instellingen in je browser (meestal het pictogram links van het adres), sta camera en microfoon toe en laad de pagina opnieuw.",
            system: "Open de privacy-instellingen van je computer, sta de browser toe camera en microfoon te gebruiken en laad de pagina opnieuw.",
            https: "Open het kantoor via het adres dat met https begint.",
        },
        screen: {
            firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
            chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
        },
        tooltip: {
            permissionDeniedTitle: "Cameratoegang geblokkeerd",
            permissionDeniedDesc:
                "Je browser heeft cameratoegang voor deze site geweigerd. Sta het toe via de adresbalk (slot- of camera-icoon) of in de site-instellingen. De afbeelding hieronder hoort bij je browser.",
            noDeviceTitle: "Geen bruikbare camera",
            noDeviceDesc:
                "Je browser ziet geen camera die je kunt gebruiken. Probeer een andere browser, controleer of een camera is aangesloten, controleer de configuratie van de computer (privacy, apparaten) of start de computer opnieuw op als het apparaat zou moeten werken.",
            deviceInUseTitle: "Camera in gebruik",
            deviceInUseDesc:
                "Een andere applicatie gebruikt je camera. Sluit die applicatie en probeer het daarna opnieuw.",
            permissionMedia: {
                firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
                chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
                safari: "/resources/help-setting-camera-permission/en-US-firefox.png",
                android: "/resources/help-setting-camera-permission/en-US-firefox.png",
                default: "/resources/help-setting-camera-permission/en-US-firefox.png",
            },
        },
        microphoneTooltip: {
            permissionDeniedTitle: "Microfoontoegang geblokkeerd",
            permissionDeniedDesc:
                "Je browser heeft microfoontoegang voor deze site geweigerd. Sta het toe via de adresbalk (slot- of microfoon-icoon) of in de site-instellingen. De afbeelding hieronder hoort bij je browser.",
            noDeviceTitle: "Geen bruikbare microfoon",
            noDeviceDesc:
                "Je browser ziet geen microfoon die je kunt gebruiken. Probeer een andere browser, controleer of een microfoon is aangesloten, controleer de configuratie van de computer (privacy, apparaten) of start de computer opnieuw op als het apparaat zou moeten werken.",
            deviceInUseTitle: "Microfoon in gebruik",
            deviceInUseDesc:
                "Een andere applicatie gebruikt je microfoon. Sluit die applicatie en probeer het daarna opnieuw.",
            permissionMedia: {
                firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
                chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
                safari: "/resources/help-setting-camera-permission/en-US-firefox.png",
                android: "/resources/help-setting-camera-permission/en-US-firefox.png",
                default: "/resources/help-setting-camera-permission/en-US-firefox.png",
            },
        },
    },
    webrtc: {
        title: "Verbindingsfout met video relay server",
        titlePending: "Verbinding met video relay server in behandeling",
        error: "TURN-server is niet bereikbaar",
        content:
            "De video relay server kan niet worden bereikt. Je kunt mogelijk niet met andere gebruikers communiceren.",
        solutionVpn:
            "Als je <strong>via een VPN verbinding maakt</strong>, verbreek dan de verbinding met je VPN en vernieuw de webpagina.",
        solutionVpnNotAskAgain: "Begrepen. Waarschuw me niet opnieuw 🫡",
        solutionHotspot:
            "Als je je op een beperkt netwerk bevindt (bedrijfsnetwerk...), probeer dan van netwerk te wisselen. Maak bijvoorbeeld een <strong>Wifi-hotspot</strong> met je telefoon en maak verbinding via je telefoon.",
        solutionNetworkAdmin: "Als je een <strong>netwerkbeheerder</strong> bent, bekijk dan de ",
        preparingYouNetworkGuide: '"Je netwerk voorbereiden" gids',
        refresh: "Vernieuwen",
        continue: "Doorgaan",
        newDeviceDetected: "Nieuw apparaat gedetecteerd {device} 🎉 Wisselen? [SPATIE] Negeren [ESC]",
    },
    my: {
        silentZone: "Stille zone",
        silentZoneDesc:
            "Je bevindt je in een stille zone. Niemand kan hier met je praten, en je microfoon en camera staan uit.",
        nameTag: "Jij",
        loading: "Je camera wordt geladen...",
        cameraOff: "Camera is off",
        cameraWaiting: "Waiting for camera permission…",
        cameraBlocked: "Camera access blocked",
        cameraMissing: "No camera available",
        cameraFailed: "Camera unavailable",
    },
    disable: "Zet je camera uit",
    menu: {
        moreAction: "Meer acties",
        closeMenu: "Sluit menu",
        senPrivateMessage: "Stuur een privébericht (binnenkort beschikbaar)",
        giveFloor: "Het woord geven",
        revokeFloor: "Het woord ontnemen",
        muteAudioUser: "Audio dempen",
        askToMuteAudioUser: "Vragen om audio te dempen",
        muteAudioEveryBody: "Audio dempen voor iedereen",
        muteVideoUser: "Video dempen",
        askToMuteVideoUser: "Vragen om video te dempen",
        muteVideoEveryBody: "Video dempen voor iedereen",
        blockOrReportUser: "Gebruiker blokkeren of rapporteren",
        mutedAudioNotice: "De microfoon van {name} is gedempt. Alleen die persoon kan hem weer inschakelen.",
        askedMuteAudioNotice: "{name} is gevraagd de microfoon te dempen.",
        mutedVideoNotice: "De camera van {name} staat uit. Alleen die persoon kan hem weer inschakelen.",
        askedMuteVideoNotice: "{name} is gevraagd de camera uit te zetten.",
        alreadyMuted: "Al gedempt",
        videoAlreadyOff: "Video staat al uit",
    },
    startError: {
        camera: "Je camera is niet gestart. Anderen kunnen je niet zien. Sluit andere apps die hem gebruiken en probeer het opnieuw.",
        microphone:
            "Je microfoon is niet gestart. Anderen kunnen je niet horen. Sluit andere apps die hem gebruiken en probeer het opnieuw.",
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
