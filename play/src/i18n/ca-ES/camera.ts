import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const camera: DeepPartial<Translation["camera"]> = {
    editCam: "Editar càmera",
    editSpeaker: "Editar sortida d'àudio",
    active: "Actiu",
    disabled: "Desactivat",
    notRecommended: "No recomanat",
    enable: {
        title: "Encendre la càmera i el micròfon",
        join: "Enter the office",
        start: "Benvigut a la nostra pàgina de configuració de dispositius d'àudio i vídeo! Trobeu aquí les eines per millorar la vostra experiència en línia. Ajusteu la configuració segons les vostres preferències per resoldre qualsevol problema potencial. Assegureu-vos que el vostre maquinari estigui connectat correctament i actualitzat. Exploreu i proveu diferents configuracions per trobar la que millor us funciona.",
    },
    help: {
        title: "Es necessita accéss a la càmera/micròfon",
        cameraTitle: "Es necessita accés a la càmera",
        microphoneTitle: "Es necessita accés al micròfon",
        cameraPermissionDenied: "Permís de càmera denegat",
        microphonePermissionDenied: "Permís de micròfon denegat",
        cameraMicrophonePermissionDenied: "Permisos de càmera i micròfon denegats",
        content: "Ha de permetre accés a la càmera i el micròfon al navegador.",
        cameraContent: "Ha de permetre accés a la càmera al navegador.",
        microphoneContent: "Ha de permetre accés al micròfon al navegador.",
        firefoxContent:
            'Si us plau, feu clic a la caixa "Recordar aquesta decisió", si no voleu que Firefox sigui demanant autorització.',
        allow: "Permetre la webcam",
        allowMicrophone: "Permetre el micròfon",
        allowCameraMicrophone: "Permetre la webcam i el micròfon",
        continue: "Continuar sense càmera",
        continueWithoutMicrophone: "Continuar sense micròfon",
        continueCameraMicrophone: "Continuar sense webcam ni micròfon",
        blockedCamera: "El navegador ha bloquejat la càmera en aquest lloc. Els altres no et poden veure.",
        blockedMicrophone: "El navegador ha bloquejat el micròfon en aquest lloc. Els altres no et poden sentir.",
        systemBlockedCamera:
            "El teu ordinador no deixa que el navegador faci servir la càmera. Els altres no et poden veure.",
        systemBlockedMicrophone:
            "El teu ordinador no deixa que el navegador faci servir el micròfon. Els altres no et poden sentir.",
        insecureContext:
            "Aquesta pàgina s'ha obert sense connexió segura (sense HTTPS), i el navegador no permet la càmera ni el micròfon.",
        wontAskAgain:
            "El navegador no torna a preguntar després d'un bloqueig. Permet l'accés a la configuració del lloc.",
        steps: {
            chrome: "Fes clic a la icona de l'esquerra de l'adreça (cadenat o controls del lloc). A Càmera i Micròfon, tria Permet. Després, torna a carregar la pàgina.",
            edge: "Fes clic al cadenat de l'esquerra de l'adreça i obre els permisos del lloc. A Càmera i Micròfon, tria Permet. Després, torna a carregar la pàgina.",
            firefox:
                "Fes clic a la icona de càmera de l'esquerra de l'adreça i treu el bloqueig de Càmera i Micròfon (la X al costat de cadascun). Després, torna a carregar la pàgina i tria Permet quan Firefox ho pregunti.",
            safari: "Al menú Safari, obre Configuració d'aquest lloc web (a l'iPhone, toca aA i després Configuració del lloc web). A Càmera i Micròfon, tria Permet. Després, torna a carregar la pàgina.",
            other: "Obre la configuració del lloc al navegador (normalment la icona de l'esquerra de l'adreça), permet la càmera i el micròfon i torna a carregar la pàgina.",
            system: "Obre la configuració de privadesa de l'ordinador, permet que el navegador faci servir la càmera i el micròfon i torna a carregar la pàgina.",
            https: "Obre l'oficina des de l'adreça que comença per https.",
        },
        screen: {
            firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
            chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
        },
        tooltip: {
            permissionDeniedTitle: "Accés a la càmera bloquejat",
            permissionDeniedDesc:
                "El navegador ha denegat l’accés a la càmera per a aquest lloc. Permeteu-lo des de la barra d’adreces (cadenat o icona de càmera) o a la configuració del lloc. La il·lustració correspon al vostre navegador.",
            noDeviceTitle: "Cap càmera utilitzable",
            noDeviceDesc:
                "El navegador no detecta cap càmera utilitzable. Proveu un altre navegador, comproveu que la càmera estigui connectada, reviseu la configuració de l’ordinador (privadesa, dispositius) o reinicieu l’ordinador si el dispositiu hauria de funcionar.",
            deviceInUseTitle: "Càmera en ús",
            deviceInUseDesc:
                "Una altra aplicació està fent servir la càmera. Tanqueu aquella aplicació i torneu-ho a provar.",
            permissionMedia: {
                firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
                chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
                safari: "/resources/help-setting-camera-permission/en-US-firefox.png",
                android: "/resources/help-setting-camera-permission/en-US-firefox.png",
                default: "/resources/help-setting-camera-permission/en-US-firefox.png",
            },
        },
        microphoneTooltip: {
            permissionDeniedTitle: "Accés al micròfon bloquejat",
            permissionDeniedDesc:
                "El navegador ha denegat l’accés al micròfon per a aquest lloc. Permeteu-lo des de la barra d’adreces (cadenat o icona de micròfon) o a la configuració del lloc. La il·lustració correspon al vostre navegador.",
            noDeviceTitle: "Cap micròfon utilitzable",
            noDeviceDesc:
                "El navegador no detecta cap micròfon utilitzable. Proveu un altre navegador, comproveu el micròfon, reviseu la configuració de l’ordinador (privadesa, dispositius) o reinicieu l’ordinador si el dispositiu hauria de funcionar.",
            deviceInUseTitle: "Micròfon en ús",
            deviceInUseDesc:
                "Una altra aplicació està fent servir el micròfon. Tanqueu aquella aplicació i torneu-ho a provar.",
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
        title: "Error de connexió amb el servidor de retransmissió de vídeo",
        titlePending: "Connexió amb el servidor de retransmissió de vídeo pendent",
        error: "El servidor TURN no és accessible",
        content:
            "El servidor de retransmissió de vídeo no es pot arribar. Pot ser que no pugueu comunicar-vos amb altres usuaris.",
        solutionVpn:
            "Si us esteu <strong>connectant mitjançant una VPN</strong>, desconnecteu-vos de la VPN i actualitzeu la pàgina web.",
        solutionVpnNotAskAgain: "Entès. No em tornis a avisar 🫡",
        solutionHotspot:
            "Si esteu en una xarxa restringida (xarxa d'empresa...), proveu de canviar de xarxa. Per exemple, creeu un <strong>punt d'accés Wifi</strong> amb el vostre telèfon i connecteu-vos mitjançant el telèfon.",
        solutionNetworkAdmin: "Si sou un <strong>administrador de xarxa</strong>, reviseu la ",
        preparingYouNetworkGuide: 'guia "Preparant la vostra xarxa"',
        refresh: "Actualitzar",
        continue: "Continuar",
        newDeviceDetected: "Nou dispositiu detectat {device} 🎉 Canviar? [ESPAI] Ignorar [ESC]",
    },
    my: {
        silentZone: "Zona silenciosa",
        silentZoneDesc:
            "Esteu en una zona silenciosa. Ningú no us pot parlar aquí, i el vostre micròfon i la vostra càmera estan desactivats.",
        nameTag: "Vós",
        loading: "Carregant la vostra càmera...",
        cameraOff: "Camera is off",
        cameraWaiting: "Waiting for camera permission…",
        cameraBlocked: "Camera access blocked",
        cameraMissing: "No camera available",
        cameraFailed: "Camera unavailable",
    },
    disable: "Apagueu la càmera",
    menu: {
        moreAction: "Més accions",
        closeMenu: "Tancar el menú",
        senPrivateMessage: "Enviar un missatge privat (pròximament)",
        giveFloor: "Donar la paraula",
        revokeFloor: "Retirar la paraula",
        muteAudioUser: "Silenciar audio",
        askToMuteAudioUser: "Demanar de silenciar l'àudio",
        muteAudioEveryBody: "Silenciar audio per a tothom",
        muteVideoUser: "Silenciar vídeo",
        askToMuteVideoUser: "Demanar de silenciar el vídeo",
        muteVideoEveryBody: "Silenciar vídeo per a tothom",
        blockOrReportUser: "Bloquejar o informar d'usuari",
        mutedAudioNotice: "El micròfon de {name} està silenciat. Només aquesta persona el pot tornar a activar.",
        askedMuteAudioNotice: "S'ha demanat a {name} que silenciï el micròfon.",
        mutedVideoNotice: "La càmera de {name} està apagada. Només aquesta persona la pot tornar a encendre.",
        askedMuteVideoNotice: "S'ha demanat a {name} que apagui la càmera.",
        alreadyMuted: "Ja silenciat",
        videoAlreadyOff: "Vídeo ja apagat",
    },
    startError: {
        camera: "La teva càmera no s'ha iniciat. Els altres no et poden veure. Tanca altres aplicacions que la facin servir i torna-ho a provar.",
        microphone:
            "El teu micròfon no s'ha iniciat. Els altres no et poden sentir. Tanca altres aplicacions que el facin servir i torna-ho a provar.",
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
