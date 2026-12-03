import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const camera: DeepPartial<Translation["camera"]> = {
    editCam: "Editar cámara",
    editSpeaker: "Editar salida de audio",
    active: "Activo",
    disabled: "Desactivado",
    notRecommended: "No recomendado",
    enable: {
        title: "Encender la cámara y el micrófono",
        join: "Enter the office",
        start: "¡Bienvenido a nuestra página de configuración de dispositivos de audio y video! Encuentra aquí las herramientas para mejorar tu experiencia en línea. Ajusta la configuración según tus preferencias para resolver cualquier problema potencial. Asegúrate de que tu hardware esté correctamente conectado y actualizado. Explora y prueba diferentes configuraciones para encontrar la que mejor se adapte a ti.",
    },
    help: {
        title: "Se necesita acceso a la cámara/micrófono",
        cameraTitle: "Se necesita acceso a la cámara",
        microphoneTitle: "Se necesita acceso al micrófono",
        cameraPermissionDenied: "Permiso de cámara denegado",
        microphonePermissionDenied: "Permiso de micrófono denegado",
        cameraMicrophonePermissionDenied: "Permisos de cámara y micrófono denegados",
        content: "Debe permitir acceso a la cámara y el micrófono en el navegador.",
        cameraContent: "Debe permitir acceso a la cámara en el navegador.",
        microphoneContent: "Debe permitir acceso al micrófono en el navegador.",
        firefoxContent:
            'Por favor, haga clic en la caja "Recordar esta decisión", si no quiere que Firefox siga pidiéndole autorización.',
        allow: "Permitir webcam",
        allowMicrophone: "Permitir micrófono",
        allowCameraMicrophone: "Permitir webcam y micrófono",
        continue: "Continuar sin cámara",
        continueWithoutMicrophone: "Continuar sin micrófono",
        continueCameraMicrophone: "Continuar sin webcam ni micrófono",
        blockedCamera: "El navegador ha bloqueado la cámara en este sitio. Los demás no pueden verte.",
        blockedMicrophone: "El navegador ha bloqueado el micrófono en este sitio. Los demás no pueden oírte.",
        systemBlockedCamera: "Tu equipo no deja que el navegador use la cámara. Los demás no pueden verte.",
        systemBlockedMicrophone: "Tu equipo no deja que el navegador use el micrófono. Los demás no pueden oírte.",
        insecureContext:
            "Esta página se abrió sin conexión segura (sin HTTPS), y el navegador no permite la cámara ni el micrófono en ella.",
        wontAskAgain:
            "El navegador no vuelve a preguntar después de un bloqueo. Permite el acceso en la configuración del sitio.",
        steps: {
            chrome: "Haz clic en el icono a la izquierda de la dirección (candado o controles del sitio). En Cámara y Micrófono, elige Permitir. Después, recarga la página.",
            edge: "Haz clic en el candado a la izquierda de la dirección y abre los permisos del sitio. En Cámara y Micrófono, elige Permitir. Después, recarga la página.",
            firefox:
                "Haz clic en el icono de cámara a la izquierda de la dirección y quita el bloqueo de Cámara y Micrófono (la X junto a cada uno). Después, recarga la página y elige Permitir cuando Firefox pregunte.",
            safari: "En el menú Safari, abre Configuración para este sitio web (en el iPhone, toca aA y luego Configuración del sitio web). En Cámara y Micrófono, elige Permitir. Después, recarga la página.",
            other: "Abre la configuración del sitio en el navegador (normalmente el icono a la izquierda de la dirección), permite la cámara y el micrófono y recarga la página.",
            system: "Abre la configuración de privacidad del equipo, permite que el navegador use la cámara y el micrófono y recarga la página.",
            https: "Abre la oficina desde la dirección que empieza por https.",
        },
        screen: {
            firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
            chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
        },
        tooltip: {
            permissionDeniedTitle: "Acceso a la cámara bloqueado",
            permissionDeniedDesc:
                "El navegador ha denegado el acceso a la cámara para este sitio. Permítelo desde la barra de direcciones (candado o icono de cámara) o en la configuración del sitio. La ilustración corresponde a tu navegador.",
            noDeviceTitle: "Ninguna cámara utilizable",
            noDeviceDesc:
                "El navegador no detecta ninguna cámara utilizable. Prueba otro navegador, comprueba que la cámara esté conectada, revisa la configuración del equipo (privacidad, dispositivos) o reinicia el equipo si el dispositivo debería funcionar.",
            deviceInUseTitle: "Cámara en uso",
            deviceInUseDesc: "Otra aplicación está usando la cámara. Cierra esa aplicación y vuelve a intentarlo.",
            permissionMedia: {
                firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
                chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
                safari: "/resources/help-setting-camera-permission/en-US-firefox.png",
                android: "/resources/help-setting-camera-permission/en-US-firefox.png",
                default: "/resources/help-setting-camera-permission/en-US-firefox.png",
            },
        },
        microphoneTooltip: {
            permissionDeniedTitle: "Acceso al micrófono bloqueado",
            permissionDeniedDesc:
                "El navegador ha denegado el acceso al micrófono para este sitio. Permítelo desde la barra de direcciones (candado o icono del micrófono) o en la configuración del sitio. La ilustración corresponde a tu navegador.",
            noDeviceTitle: "Ningún micrófono utilizable",
            noDeviceDesc:
                "El navegador no detecta ningún micrófono utilizable. Prueba otro navegador, comprueba el micrófono, revisa la configuración del equipo (privacidad, dispositivos) o reinicia el equipo si el dispositivo debería funcionar.",
            deviceInUseTitle: "Micrófono en uso",
            deviceInUseDesc: "Otra aplicación está usando el micrófono. Cierra esa aplicación y vuelve a intentarlo.",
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
        title: "Error de conexión del servidor de retransmisión de vídeo",
        titlePending: "Conexión del servidor de retransmisión de vídeo pendiente",
        error: "El servidor TURN no es accesible",
        content:
            "No se puede acceder al servidor de retransmisión de vídeo. Es posible que no puedas comunicarte con otros usuarios.",
        solutionVpn:
            "Si te estás <strong>conectando mediante una VPN</strong>, desconéctate de tu VPN y actualiza la página web.",
        solutionVpnNotAskAgain: "Entendido. No me vuelvas a avisar 🫡",
        solutionHotspot:
            "Si estás en una red restringida (red de empresa...), intenta cambiar de red. Por ejemplo, crea un <strong>punto de acceso Wifi</strong> con tu teléfono y conéctate mediante tu teléfono.",
        solutionNetworkAdmin: "Si eres un <strong>administrador de red</strong>, revisa la ",
        preparingYouNetworkGuide: 'guía "Preparar tu red"',
        refresh: "Actualizar",
        continue: "Continuar",
        newDeviceDetected: "Nuevo dispositivo detectado {device} 🎉 ¿Cambiar? [ESPACIO] Ignorar [ESC]",
    },
    my: {
        silentZone: "Zona silenciosa",
        silentZoneDesc:
            "Estás en una zona silenciosa. Nadie puede hablarte aquí, y tu micrófono y tu cámara están desactivados.",
        nameTag: "Tú",
        loading: "Cargando tu cámara...",
        cameraOff: "Camera is off",
        cameraWaiting: "Waiting for camera permission…",
        cameraBlocked: "Camera access blocked",
        cameraMissing: "No camera available",
        cameraFailed: "Camera unavailable",
    },
    disable: "Apaga tu cámara",
    menu: {
        moreAction: "Más acciones",
        closeMenu: "Cerrar el menú",
        senPrivateMessage: "Enviar un mensaje privado (próximamente)",
        giveFloor: "Dar la palabra",
        revokeFloor: "Retirar la palabra",
        muteAudioUser: "Silenciar audio",
        askToMuteAudioUser: "Pedir silenciar audio",
        muteAudioEveryBody: "Silenciar audio para todos",
        muteVideoUser: "Silenciar vídeo",
        askToMuteVideoUser: "Pedir silenciar vídeo",
        muteVideoEveryBody: "Silenciar vídeo para todos",
        blockOrReportUser: "Bloquear o informar de usuario",
        mutedAudioNotice: "El micrófono de {name} está silenciado. Solo esa persona puede volver a activarlo.",
        askedMuteAudioNotice: "Se pidió a {name} que silenciara su micrófono.",
        mutedVideoNotice: "La cámara de {name} está apagada. Solo esa persona puede volver a encenderla.",
        askedMuteVideoNotice: "Se pidió a {name} que apagara su cámara.",
        alreadyMuted: "Ya silenciado",
        videoAlreadyOff: "Vídeo ya apagado",
    },
    startError: {
        camera: "Tu cámara no se inició. Los demás no pueden verte. Cierra otras aplicaciones que la estén usando e inténtalo de nuevo.",
        microphone:
            "Tu micrófono no se inició. Los demás no pueden oírte. Cierra otras aplicaciones que lo estén usando e inténtalo de nuevo.",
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
