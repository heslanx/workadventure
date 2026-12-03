import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const camera: DeepPartial<Translation["camera"]> = {
    editCam: "Modifier la caméra",
    editSpeaker: "Modifier la sortie audio",
    active: "Actif",
    disabled: "Désactivé",
    notRecommended: "Non recommandé",
    enable: {
        title: "Allumez votre caméra et votre microphone",
        join: "Enter the office",
        start: "Bienvenue sur notre page de configuration des périphériques audio et vidéo ! Trouvez ici les outils pour optimiser votre expérience en ligne. Ajustez les paramètres selon vos préférences pour résoudre les problèmes éventuels. Assurez-vous que votre matériel est bien connecté et à jour. Explorez et testez différentes configurations pour trouver celle qui convient le mieux.",
    },
    help: {
        title: "Accès à la caméra / au microphone nécessaire",
        cameraTitle: "Accès à la caméra nécessaire",
        microphoneTitle: "Accès au microphone nécessaire",
        cameraPermissionDenied: "Permission caméra refusée",
        microphonePermissionDenied: "Permission microphone refusée",
        cameraMicrophonePermissionDenied: "Permissions caméra et microphone refusées",
        content: "Vous devez autoriser l'accès à la caméra et au microphone dans votre navigateur.",
        cameraContent: "Vous devez autoriser l'accès à la caméra dans votre navigateur.",
        microphoneContent: "Vous devez autoriser l'accès au microphone dans votre navigateur.",
        firefoxContent:
            'Veuillez cocher la case "Se souvenir de cette décision" si vous ne voulez pas que Firefox vous demande sans cesse l\'autorisation.',
        allow: "Autoriser la webcam",
        allowMicrophone: "Autoriser le microphone",
        allowCameraMicrophone: "Autoriser la webcam et le microphone",
        continue: "Continuer sans webcam",
        continueWithoutMicrophone: "Continuer sans microphone",
        continueCameraMicrophone: "Continuer sans webcam et microphone",
        blockedCamera: "Le navigateur a bloqué la caméra sur ce site. Les autres ne peuvent pas vous voir.",
        blockedMicrophone: "Le navigateur a bloqué le micro sur ce site. Les autres ne peuvent pas vous entendre.",
        systemBlockedCamera:
            "Votre ordinateur n'autorise pas le navigateur à utiliser la caméra. Les autres ne peuvent pas vous voir.",
        systemBlockedMicrophone:
            "Votre ordinateur n'autorise pas le navigateur à utiliser le micro. Les autres ne peuvent pas vous entendre.",
        insecureContext:
            "Cette page s'est ouverte sans connexion sécurisée (sans HTTPS), et le navigateur n'autorise ni la caméra ni le micro.",
        wontAskAgain: "Le navigateur ne redemande pas après un blocage. Autorisez l'accès dans les paramètres du site.",
        steps: {
            chrome: "Cliquez sur l'icône à gauche de l'adresse (cadenas ou commandes du site). Pour Caméra et Micro, choisissez Autoriser. Puis rechargez la page.",
            edge: "Cliquez sur le cadenas à gauche de l'adresse et ouvrez les autorisations du site. Pour Caméra et Micro, choisissez Autoriser. Puis rechargez la page.",
            firefox:
                "Cliquez sur l'icône de caméra à gauche de l'adresse et retirez le blocage de Caméra et Micro (le X à côté de chacun). Puis rechargez la page et choisissez Autoriser quand Firefox demande.",
            safari: "Dans le menu Safari, ouvrez Réglages pour ce site web (sur iPhone, touchez aA puis Réglages du site web). Pour Caméra et Micro, choisissez Autoriser. Puis rechargez la page.",
            other: "Ouvrez les paramètres du site dans le navigateur (en général l'icône à gauche de l'adresse), autorisez la caméra et le micro, puis rechargez la page.",
            system: "Ouvrez les réglages de confidentialité de l'ordinateur, autorisez le navigateur à utiliser la caméra et le micro, puis rechargez la page.",
            https: "Ouvrez le bureau depuis l'adresse qui commence par https.",
        },
        screen: {
            firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
            chrome: "/resources/help-setting-camera-permission/fr-FR-chrome.png",
        },
        tooltip: {
            permissionDeniedTitle: "Accès caméra refusé",
            permissionDeniedDesc:
                "Le navigateur a refusé la caméra pour ce site. Autorisez-la via la barre d’adresse (cadenas ou icône caméra) ou les paramètres du site. L’illustration correspond à votre navigateur.",
            noDeviceTitle: "Aucune caméra utilisable",
            noDeviceDesc:
                "Le navigateur ne détecte aucune caméra utilisable. Essayez un autre navigateur, vérifiez qu’une caméra est branchée, vérifiez les configurations de l’ordinateur (confidentialité, périphériques), ou redémarrez l’ordinateur si le matériel devrait fonctionner.",
            deviceInUseTitle: "Caméra déjà utilisée",
            deviceInUseDesc: "Une autre application utilise votre caméra. Fermez cette application, puis réessayez.",
            permissionMedia: {
                firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
                chrome: "/resources/help-setting-camera-permission/fr-FR-chrome.png",
                safari: "/resources/help-setting-camera-permission/en-US-firefox.png",
                android: "/resources/help-setting-camera-permission/fr-FR-chrome.png",
                default: "/resources/help-setting-camera-permission/en-US-firefox.png",
            },
        },
        microphoneTooltip: {
            permissionDeniedTitle: "Accès microphone refusé",
            permissionDeniedDesc:
                "Le navigateur a refusé le microphone pour ce site. Autorisez-le via la barre d’adresse (cadenas ou icône micro) ou les paramètres du site. L’illustration correspond à votre navigateur.",
            noDeviceTitle: "Aucun microphone utilisable",
            noDeviceDesc:
                "Le navigateur ne détecte aucun microphone utilisable. Essayez un autre navigateur, vérifiez qu’un micro est branché, vérifiez les configurations de l’ordinateur (confidentialité, périphériques), ou redémarrez l’ordinateur si le matériel devrait fonctionner.",
            deviceInUseTitle: "Microphone déjà utilisé",
            deviceInUseDesc:
                "Une autre application utilise votre microphone. Fermez cette application, puis réessayez.",
            permissionMedia: {
                firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
                chrome: "/resources/help-setting-camera-permission/fr-FR-chrome.png",
                safari: "/resources/help-setting-camera-permission/en-US-firefox.png",
                android: "/resources/help-setting-camera-permission/fr-FR-chrome.png",
                default: "/resources/help-setting-camera-permission/en-US-firefox.png",
            },
        },
    },
    webrtc: {
        title: "Erreur de connexion avec le serveur vidéo relais",
        titlePending: "En attente de connexion avec le serveur vidéo relais",
        error: "Impossible d'accéder au serveur TURN",
        content:
            "Impossible de se connecter au serveur vidéo relais. La connexion audio/vidéo avec d'autres utilisateurs pourrait ne pas fonctionner.",
        solutionVpn:
            "Si vous êtes connecté avec <strong>un VPN</strong>, vous devez vous déconnecter du VPN et rafraîchir votre page pour profiter de la meilleure expérience possible.",
        solutionVpnNotAskAgain: "Compris, ne plus afficher cette page 🫡",
        solutionHotspot:
            "Si vous êtes sur un réseau sécurisé (réseau d'entreprise...), essayez de changer de réseau. Par exemple, en créant un <strong>hotspot Wi-Fi</strong> avec votre smartphone.",
        solutionNetworkAdmin: "Si vous êtes <strong>administrateur réseau</strong>, consultez le ",
        preparingYouNetworkGuide: '"guide de préparation du réseau"',
        refresh: "Rafraîchir",
        continue: "Continuer",
        newDeviceDetected: "Nouveau périphérique détecté {device} 🎉 Changer ? [ESPACE] Ignorer [ÉCHAP]",
    },
    my: {
        silentZone: "Zone silencieuse",
        silentZoneDesc:
            "Vous êtes dans une zone silencieuse, les autres utilisateurs ne peuvent pas vous parler, votre micro et caméra sont désactivés. Bonne pause !",
        nameTag: "Vous",
        loading: "Chargement de votre webcam...",
        cameraOff: "Camera is off",
        cameraWaiting: "Waiting for camera permission…",
        cameraBlocked: "Camera access blocked",
        cameraMissing: "No camera available",
        cameraFailed: "Camera unavailable",
    },
    disable: "Couper la caméra",
    menu: {
        moreAction: "Plus d'actions",
        closeMenu: "Fermer le menu",
        senPrivateMessage: "Envoyer un message privé (bientôt disponible)",
        giveFloor: "Donner la parole",
        revokeFloor: "Reprendre la parole",
        muteAudioUser: "Couper le son",
        askToMuteAudioUser: "Demander à couper le son",
        muteAudioEveryBody: "Couper le son pour tout le monde",
        muteVideoUser: "Couper la vidéo",
        askToMuteVideoUser: "Demander à couper la vidéo",
        muteVideoEveryBody: "Couper la vidéo pour tout le monde",
        blockOrReportUser: "Modération",
        mutedAudioNotice: "Le micro de {name} est coupé. Seule cette personne peut le réactiver.",
        askedMuteAudioNotice: "{name} a été invité à couper son micro.",
        mutedVideoNotice: "La caméra de {name} est désactivée. Seule cette personne peut la réactiver.",
        askedMuteVideoNotice: "{name} a été invité à désactiver sa caméra.",
        alreadyMuted: "Déjà coupé",
        videoAlreadyOff: "Vidéo déjà désactivée",
    },
    startError: {
        camera: "Votre caméra n'a pas démarré. Les autres ne peuvent pas vous voir. Fermez les autres applications qui l'utilisent et réessayez.",
        microphone:
            "Votre micro n'a pas démarré. Les autres ne peuvent pas vous entendre. Fermez les autres applications qui l'utilisent et réessayez.",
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
