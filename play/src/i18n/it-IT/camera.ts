import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const camera: DeepPartial<Translation["camera"]> = {
    editCam: "Modifica fotocamera",
    editSpeaker: "Modifica uscita audio",
    active: "Attivo",
    disabled: "Disabilitato",
    notRecommended: "Non raccomandato",
    enable: {
        title: "Accendi la tua fotocamera e il microfono",
        join: "Enter the office",
        start: "Benvenuto nella nostra pagina di configurazione dei dispositivi audio e video! Trova qui gli strumenti per migliorare la tua esperienza online. Regola le impostazioni in base alle tue preferenze per risolvere eventuali problemi. Assicurati che il tuo hardware sia correttamente collegato e aggiornato. Esplora e testa diverse configurazioni per trovare quella che funziona meglio per te.",
    },
    help: {
        title: "Accesso a fotocamera / microfono necessario",
        cameraTitle: "Accesso alla fotocamera necessario",
        microphoneTitle: "Accesso al microfono necessario",
        cameraPermissionDenied: "Permesso fotocamera negato",
        microphonePermissionDenied: "Permesso microfono negato",
        cameraMicrophonePermissionDenied: "Permessi fotocamera e microfono negati",
        content: "Devi consentire l'accesso alla fotocamera e al microfono nel tuo browser.",
        cameraContent: "Devi consentire l'accesso alla fotocamera nel tuo browser.",
        microphoneContent: "Devi consentire l'accesso al microfono nel tuo browser.",
        firefoxContent:
            'Si prega di cliccare sulla casella "Ricorda questa decisione", se non vuoi che Firefox continui a chiederti l\'autorizzazione.',
        allow: "Consenti webcam",
        allowMicrophone: "Consenti microfono",
        allowCameraMicrophone: "Consenti webcam e microfono",
        continue: "Continua senza webcam",
        continueWithoutMicrophone: "Continua senza microfono",
        continueCameraMicrophone: "Continua senza webcam e microfono",
        blockedCamera: "Il browser ha bloccato la fotocamera su questo sito. Gli altri non possono vederti.",
        blockedMicrophone: "Il browser ha bloccato il microfono su questo sito. Gli altri non possono sentirti.",
        systemBlockedCamera:
            "Il tuo computer non permette al browser di usare la fotocamera. Gli altri non possono vederti.",
        systemBlockedMicrophone:
            "Il tuo computer non permette al browser di usare il microfono. Gli altri non possono sentirti.",
        insecureContext:
            "Questa pagina si è aperta senza connessione sicura (senza HTTPS), e il browser non consente fotocamera né microfono.",
        wontAskAgain: "Il browser non chiede di nuovo dopo un blocco. Consenti l'accesso nelle impostazioni del sito.",
        steps: {
            chrome: "Fai clic sull'icona a sinistra dell'indirizzo (lucchetto o controlli del sito). In Fotocamera e Microfono, scegli Consenti. Poi ricarica la pagina.",
            edge: "Fai clic sul lucchetto a sinistra dell'indirizzo e apri le autorizzazioni del sito. In Fotocamera e Microfono, scegli Consenti. Poi ricarica la pagina.",
            firefox:
                "Fai clic sull'icona della fotocamera a sinistra dell'indirizzo e rimuovi il blocco di Fotocamera e Microfono (la X accanto a ciascuno). Poi ricarica la pagina e scegli Consenti quando Firefox lo chiede.",
            safari: "Nel menu Safari, apri Impostazioni per questo sito web (su iPhone, tocca aA e poi Impostazioni sito web). In Fotocamera e Microfono, scegli Consenti. Poi ricarica la pagina.",
            other: "Apri le impostazioni del sito nel browser (di solito l'icona a sinistra dell'indirizzo), consenti fotocamera e microfono e ricarica la pagina.",
            system: "Apri le impostazioni della privacy del computer, consenti al browser di usare fotocamera e microfono e ricarica la pagina.",
            https: "Apri l'ufficio dall'indirizzo che inizia con https.",
        },
        screen: {
            firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
            chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
        },
        tooltip: {
            permissionDeniedTitle: "Accesso alla fotocamera bloccato",
            permissionDeniedDesc:
                "Il browser ha negato l’accesso alla fotocamera per questo sito. Consentilo dalla barra degli indirizzi (lucchetto o icona della fotocamera) o dalle impostazioni del sito. L’illustrazione corrisponde al tuo browser.",
            noDeviceTitle: "Nessuna fotocamera utilizzabile",
            noDeviceDesc:
                "Il browser non rileva alcuna fotocamera utilizzabile. Prova un altro browser, verifica che la fotocamera sia collegata, controlla le impostazioni del computer (privacy, dispositivi) o riavvia il computer se il dispositivo dovrebbe funzionare.",
            deviceInUseTitle: "Fotocamera in uso",
            deviceInUseDesc: "Un’altra applicazione sta usando la fotocamera. Chiudi quell’applicazione, poi riprova.",
            permissionMedia: {
                firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
                chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
                safari: "/resources/help-setting-camera-permission/en-US-firefox.png",
                android: "/resources/help-setting-camera-permission/en-US-firefox.png",
                default: "/resources/help-setting-camera-permission/en-US-firefox.png",
            },
        },
        microphoneTooltip: {
            permissionDeniedTitle: "Accesso al microfono bloccato",
            permissionDeniedDesc:
                "Il browser ha negato l’accesso al microfono per questo sito. Consentilo dalla barra degli indirizzi (lucchetto o icona del microfono) o dalle impostazioni del sito. L’illustrazione corrisponde al tuo browser.",
            noDeviceTitle: "Nessun microfono utilizzabile",
            noDeviceDesc:
                "Il browser non rileva alcun microfono utilizzabile. Prova un altro browser, verifica il microfono, controlla le impostazioni del computer (privacy, dispositivi) o riavvia il computer se il dispositivo dovrebbe funzionare.",
            deviceInUseTitle: "Microfono in uso",
            deviceInUseDesc: "Un’altra applicazione sta usando il microfono. Chiudi quell’applicazione, poi riprova.",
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
        title: "Errore di connessione al server di inoltro video",
        titlePending: "Connessione al server di inoltro video in sospeso",
        error: "Il server TURN non è raggiungibile",
        content:
            "Il server di inoltro video non può essere raggiunto. Potresti non essere in grado di comunicare con altri utenti.",
        solutionVpn:
            "Se stai <strong>connettendoti tramite una VPN</strong>, disconnettiti dalla VPN e ricarica la pagina web.",
        solutionVpnNotAskAgain: "Capito. Non avvisarmi più 🫡",
        solutionHotspot:
            "Se sei su una rete limitata (rete aziendale...), prova a cambiare rete. Ad esempio, crea un <strong>hotspot Wifi</strong> con il tuo telefono e connettiti tramite il telefono.",
        solutionNetworkAdmin: "Se sei un <strong>amministratore di rete</strong>, rivedi la ",
        preparingYouNetworkGuide: 'guida "Preparare la tua rete"',
        refresh: "Ricarica",
        continue: "Continua",
        newDeviceDetected: "Nuovo dispositivo rilevato {device} 🎉 Cambiare? [SPAZIO] Ignora [ESC]",
    },
    my: {
        silentZone: "Zona silenziosa",
        silentZoneDesc:
            "Ti trovi in una zona silenziosa. Qui nessuno può parlarti, e il tuo microfono e la tua fotocamera sono disattivati.",
        nameTag: "Tu",
        loading: "Caricamento della tua fotocamera...",
        cameraOff: "Camera is off",
        cameraWaiting: "Waiting for camera permission…",
        cameraBlocked: "Camera access blocked",
        cameraMissing: "No camera available",
        cameraFailed: "Camera unavailable",
    },
    disable: "Spegni la tua fotocamera",
    menu: {
        moreAction: "Altre azioni",
        closeMenu: "Chiudi menu",
        senPrivateMessage: "Invia un messaggio privato (prossimamente)",
        giveFloor: "Dare la parola",
        revokeFloor: "Togliere la parola",
        muteAudioUser: "Disattiva audio",
        askToMuteAudioUser: "Chiedi di disattivare l'audio",
        muteAudioEveryBody: "Disattiva audio per tutti",
        muteVideoUser: "Disattiva video",
        askToMuteVideoUser: "Chiedi di disattivare il video",
        muteVideoEveryBody: "Disattiva video per tutti",
        blockOrReportUser: "Blocca o segnala utente",
        mutedAudioNotice: "Il microfono di {name} è disattivato. Solo questa persona può riattivarlo.",
        askedMuteAudioNotice: "È stato chiesto a {name} di disattivare il microfono.",
        mutedVideoNotice: "La fotocamera di {name} è spenta. Solo questa persona può riaccenderla.",
        askedMuteVideoNotice: "È stato chiesto a {name} di spegnere la fotocamera.",
        alreadyMuted: "Già disattivato",
        videoAlreadyOff: "Video già spento",
    },
    startError: {
        camera: "La tua fotocamera non si è avviata. Gli altri non possono vederti. Chiudi le altre app che la usano e riprova.",
        microphone:
            "Il tuo microfono non si è avviato. Gli altri non possono sentirti. Chiudi le altre app che lo usano e riprova.",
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
