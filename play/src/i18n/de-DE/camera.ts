import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const camera: DeepPartial<Translation["camera"]> = {
    editCam: "Kamera bearbeiten",
    editSpeaker: "Audioausgabe bearbeiten",
    active: "Aktiv",
    disabled: "Deaktiviert",
    notRecommended: "Nicht empfohlen",
    enable: {
        title: "Bitte schalte deine Kamera und dein Mikrofon ein.",
        join: "Enter the office",
        start: "Willkommen auf unserer Seite zur Konfiguration von Audio- und Videogeräten! Finden Sie hier die Werkzeuge, um Ihr Online-Erlebnis zu verbessern. Passen Sie die Einstellungen nach Ihren Vorlieben an, um mögliche Probleme zu lösen. Stellen Sie sicher, dass Ihre Hardware ordnungsgemäß angeschlossen und auf dem neuesten Stand ist. Erkunden und testen Sie verschiedene Konfigurationen, um herauszufinden, was am besten für Sie funktioniert.",
    },
    help: {
        title: "Zugriff auf Kamera / Mikrofon erforderlich",
        cameraTitle: "Zugriff auf Kamera erforderlich",
        microphoneTitle: "Zugriff auf Mikrofon erforderlich",
        cameraPermissionDenied: "Kameraberechtigung verweigert",
        microphonePermissionDenied: "Mikrofonberechtigung verweigert",
        cameraMicrophonePermissionDenied: "Kamera- und Mikrofonberechtigung verweigert",
        content: "Der Zugriff auf Kamera und Mikrofon muss im Browser freigegeben werden.",
        cameraContent: "Der Zugriff auf die Kamera muss im Browser freigegeben werden.",
        microphoneContent: "Der Zugriff auf das Mikrofon muss im Browser freigegeben werden.",
        firefoxContent:
            'Bitte klicke auf die Schaltfläche "Diese Entscheidung speichern", um erneute Nachfragen nach der Freigabe in Firefox zu verhindern.',
        allow: "Webcam erlauben",
        allowMicrophone: "Mikrofon erlauben",
        allowCameraMicrophone: "Webcam und Mikrofon erlauben",
        continue: "Ohne Kamera fortfahren",
        continueWithoutMicrophone: "Ohne Mikrofon fortfahren",
        continueCameraMicrophone: "Ohne Webcam und Mikrofon fortfahren",
        blockedCamera: "Der Browser hat die Kamera für diese Seite blockiert. Andere können dich nicht sehen.",
        blockedMicrophone: "Der Browser hat das Mikrofon für diese Seite blockiert. Andere können dich nicht hören.",
        systemBlockedCamera:
            "Dein Computer erlaubt dem Browser nicht, die Kamera zu verwenden. Andere können dich nicht sehen.",
        systemBlockedMicrophone:
            "Dein Computer erlaubt dem Browser nicht, das Mikrofon zu verwenden. Andere können dich nicht hören.",
        insecureContext:
            "Diese Seite wurde ohne sichere Verbindung (ohne HTTPS) geöffnet, deshalb erlaubt der Browser dort weder Kamera noch Mikrofon.",
        wontAskAgain:
            "Nach einer Blockierung fragt der Browser nicht erneut. Erlaube den Zugriff in den Seiteneinstellungen.",
        steps: {
            chrome: "Klicke auf das Symbol links neben der Adresse (Schloss oder Website-Einstellungen). Wähle bei Kamera und Mikrofon Zulassen. Lade danach die Seite neu.",
            edge: "Klicke auf das Schloss links neben der Adresse und öffne die Berechtigungen der Website. Wähle bei Kamera und Mikrofon Zulassen. Lade danach die Seite neu.",
            firefox:
                "Klicke auf das Kamerasymbol links neben der Adresse und entferne die Blockierung von Kamera und Mikrofon (das X daneben). Lade danach die Seite neu und wähle Erlauben, wenn Firefox fragt.",
            safari: "Öffne im Menü Safari die Einstellungen für diese Website (auf dem iPhone tippe auf aA und dann auf Website-Einstellungen). Wähle bei Kamera und Mikrofon Erlauben. Lade danach die Seite neu.",
            other: "Öffne die Website-Einstellungen im Browser (meist das Symbol links neben der Adresse), erlaube Kamera und Mikrofon und lade die Seite neu.",
            system: "Öffne die Datenschutzeinstellungen deines Computers, erlaube dem Browser die Nutzung von Kamera und Mikrofon und lade die Seite neu.",
            https: "Öffne das Büro über die Adresse, die mit https beginnt.",
        },
        screen: {
            firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
            chrome: "/resources/help-setting-camera-permission/de-DE-chrome.png",
        },
        tooltip: {
            permissionDeniedTitle: "Kamerazugriff blockiert",
            permissionDeniedDesc:
                "Der Browser hat den Kamerazugriff für diese Seite verweigert. Erlauben Sie ihn über die Adressleiste (Schloss- oder Kamerasymbol) oder in den Seiteneinstellungen. Die Abbildung passt zu Ihrem Browser.",
            noDeviceTitle: "Keine verwendbare Kamera",
            noDeviceDesc:
                "Der Browser erkennt keine verwendbare Kamera. Versuchen Sie einen anderen Browser, prüfen Sie die Verbindung der Kamera, prüfen Sie die Konfiguration des Computers (Datenschutz, Geräte), oder starten Sie den Computer neu, wenn die Hardware in Ordnung sein sollte.",
            deviceInUseTitle: "Kamera wird verwendet",
            deviceInUseDesc:
                "Ihre Kamera wird von einer anderen Anwendung verwendet. Schließen Sie diese Anwendung und versuchen Sie es dann erneut.",
            permissionMedia: {
                firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
                chrome: "/resources/help-setting-camera-permission/de-DE-chrome.png",
                safari: "/resources/help-setting-camera-permission/en-US-firefox.png",
                android: "/resources/help-setting-camera-permission/de-DE-chrome.png",
                default: "/resources/help-setting-camera-permission/en-US-firefox.png",
            },
        },
        microphoneTooltip: {
            permissionDeniedTitle: "Mikrofonzugriff blockiert",
            permissionDeniedDesc:
                "Der Browser hat den Mikrofonzugriff für diese Seite verweigert. Erlauben Sie ihn über die Adressleiste (Schloss- oder Mikrofonsymbol) oder in den Seiteneinstellungen. Die Abbildung passt zu Ihrem Browser.",
            noDeviceTitle: "Kein verwendbares Mikrofon",
            noDeviceDesc:
                "Der Browser erkennt kein verwendbares Mikrofon. Versuchen Sie einen anderen Browser, prüfen Sie das Mikrofon, prüfen Sie die Konfiguration des Computers (Datenschutz, Geräte), oder starten Sie den Computer neu, wenn die Hardware in Ordnung sein sollte.",
            deviceInUseTitle: "Mikrofon wird verwendet",
            deviceInUseDesc:
                "Ihr Mikrofon wird von einer anderen Anwendung verwendet. Schließen Sie diese Anwendung und versuchen Sie es dann erneut.",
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
        title: "Der Video-Relay-Server antwortet nicht - Fehler",
        titlePending: "Verbinde mit dem Video-Relay-Server",
        error: '"TURN"-Server nicht erreichbar',
        content:
            "Eine Verbindung zum Video-Relay-Server konnte nicht hergestellt werden. Sie sind möglicherweise nicht in der Lage, mit anderen Benutzern zu kommunizieren.",
        solutionVpn:
            "Wenn Sie eine Verbindung über ein VPN herstellen, trennen Sie bitte die Verbindung zu Ihrem VPN und aktualisieren Sie die Webseite.",
        solutionHotspot:
            "Wenn Sie sich in einem eingeschränkten Netzwerk befinden (Firmennetzwerk...), versuchen Sie, das Netzwerk zu wechseln. Erstellen Sie zum Beispiel mit Ihrem Telefon einen WLAN-Hotspot und verbinden Sie sich über Ihr Telefon.",
        solutionNetworkAdmin: "Wenn Sie ein Netzwerkadministrator sind, überprüfen Sie die",
        preparingYouNetworkGuide: 'Anleitung "Preparing your network"',
        refresh: "Aktualisieren",
        continue: "Weiter",
        solutionVpnNotAskAgain: "Verstanden. Mich nicht erneut warnen 🫡",
        newDeviceDetected: "Neues Gerät erkannt {device} 🎉 Wechseln? [LEERTASTE] Ignorieren [ESC]",
    },
    my: {
        silentZone: "Stiller Bereich",
        silentZoneDesc:
            "Sie befinden sich in einer stillen Zone. Hier kann niemand mit Ihnen sprechen, und Ihr Mikrofon und Ihre Kamera sind ausgeschaltet.",
        nameTag: "Sie",
        loading: "Ihre Kamera wird geladen...",
        cameraOff: "Camera is off",
        cameraWaiting: "Waiting for camera permission…",
        cameraBlocked: "Camera access blocked",
        cameraMissing: "No camera available",
        cameraFailed: "Camera unavailable",
    },
    disable: "Kamera deaktivieren",
    menu: {
        moreAction: "Mehr Aktionen",
        closeMenu: "Menü schließen",
        senPrivateMessage: "Private Nachricht senden (kommt bald)",
        giveFloor: "Das Wort erteilen",
        revokeFloor: "Das Wort entziehen",
        muteAudioUser: "Audio stummschalten",
        askToMuteAudioUser: "Bitten, Audio stummzuschalten",
        muteAudioEveryBody: "Audio für alle stummschalten",
        muteVideoUser: "Video stummschalten",
        askToMuteVideoUser: "Bitten, Video stummzuschalten",
        muteVideoEveryBody: "Video für alle stummschalten",
        blockOrReportUser: "Benutzer blockieren oder melden",
        mutedAudioNotice: "Das Mikrofon von {name} ist stummgeschaltet. Nur diese Person kann es wieder einschalten.",
        askedMuteAudioNotice: "{name} wurde gebeten, das Mikrofon stummzuschalten.",
        mutedVideoNotice: "Die Kamera von {name} ist aus. Nur diese Person kann sie wieder einschalten.",
        askedMuteVideoNotice: "{name} wurde gebeten, die Kamera auszuschalten.",
        alreadyMuted: "Bereits stummgeschaltet",
        videoAlreadyOff: "Video bereits aus",
    },
    startError: {
        camera: "Deine Kamera ist nicht gestartet. Andere können dich nicht sehen. Schließe andere Apps, die sie verwenden, und versuche es erneut.",
        microphone:
            "Dein Mikrofon ist nicht gestartet. Andere können dich nicht hören. Schließe andere Apps, die es verwenden, und versuche es erneut.",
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
