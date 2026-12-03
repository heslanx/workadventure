import type { BaseTranslation } from "../i18n-types";

const camera: BaseTranslation = {
    editCam: "Edit camera",
    startError: {
        camera: "Your camera did not start. Others cannot see you. Close other apps using it and try again.",
        microphone: "Your microphone did not start. Others cannot hear you. Close other apps using it and try again.",
    },
    editSpeaker: "Edit audio output",
    active: "Active",
    disabled: "Disabled",
    notRecommended: "Not recommended",
    enable: {
        title: "Turn on your camera and microphone",
        join: "Enter the office",
        start: "Check your camera and microphone before you enter.",
    },
    help: {
        title: "Camera / Microphone access needed",
        cameraTitle: "Camera access needed",
        microphoneTitle: "Microphone access needed",
        cameraPermissionDenied: "Camera permission denied",
        microphonePermissionDenied: "Microphone permission denied",
        cameraMicrophonePermissionDenied: "Camera and microphone permissions denied",
        content: "You must allow camera and microphone access in your browser.",
        cameraContent: "You must allow camera access in your browser.",
        microphoneContent: "You must allow microphone access in your browser.",
        firefoxContent:
            'Please click the "Remember this decision" checkbox, if you don\'t want Firefox to keep asking you the authorization.',
        allow: "Allow camera",
        allowMicrophone: "Allow microphone",
        allowCameraMicrophone: "Allow camera and microphone",
        continue: "Continue without camera",
        continueWithoutMicrophone: "Continue without microphone",
        continueCameraMicrophone: "Continue without camera and microphone",
        blockedCamera: "Your browser blocked the camera on this site. Others cannot see you.",
        blockedMicrophone: "Your browser blocked the microphone on this site. Others cannot hear you.",
        systemBlockedCamera: "Your computer does not let the browser use the camera. Others cannot see you.",
        systemBlockedMicrophone: "Your computer does not let the browser use the microphone. Others cannot hear you.",
        insecureContext:
            "This page opened without a secure connection (no HTTPS), so the browser does not allow the camera or microphone on it.",
        wontAskAgain: "The browser does not ask again after a block. Allow access in the site settings.",
        steps: {
            chrome: "Click the icon at the left of the address (lock or site controls). Next to Camera and Microphone, choose Allow. Then reload the page.",
            edge: "Click the lock at the left of the address and open the site permissions. Next to Camera and Microphone, choose Allow. Then reload the page.",
            firefox:
                "Click the camera icon at the left of the address and remove the block on Camera and Microphone (the X next to each). Then reload the page and choose Allow when Firefox asks.",
            safari: "In the Safari menu, open Settings for This Website (on iPhone, tap aA, then Website Settings). Next to Camera and Microphone, choose Allow. Then reload the page.",
            other: "Open the site settings in your browser (usually the icon at the left of the address), allow the camera and microphone, and reload the page.",
            system: "Open the privacy settings of your computer, allow the browser to use the camera and microphone, and reload the page.",
            https: "Open the office from the address that starts with https.",
        },
        screen: {
            firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
            chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
        },
        tooltip: {
            permissionDeniedTitle: "Camera access blocked",
            permissionDeniedDesc:
                "Your browser denied camera access for this site. Allow it from the address bar (lock or camera icon) or in site settings. The illustration below matches your browser.",
            noDeviceTitle: "No usable camera",
            noDeviceDesc:
                "Your browser does not see any camera you can use. Try another browser, check that a camera is connected, check your computer's settings (privacy, devices), or restart your computer if the device should work.",
            deviceInUseTitle: "Camera in use",
            deviceInUseDesc:
                "Your camera is being used by another application. Close that application, then try again.",
            permissionMedia: {
                firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
                chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
                safari: "/resources/help-setting-camera-permission/en-US-firefox.png",
                android: "/resources/help-setting-camera-permission/en-US-firefox.png",
                default: "/resources/help-setting-camera-permission/en-US-firefox.png",
            },
        },
        microphoneTooltip: {
            permissionDeniedTitle: "Microphone access blocked",
            permissionDeniedDesc:
                "Your browser denied microphone access for this site. Allow it from the address bar (lock or microphone icon) or in site settings. The illustration below matches your browser.",
            noDeviceTitle: "No usable microphone",
            noDeviceDesc:
                "Your browser does not see any microphone you can use. Try another browser, check that a microphone is connected, check your computer's settings (privacy, devices), or restart your computer if the device should work.",
            deviceInUseTitle: "Microphone in use",
            deviceInUseDesc:
                "Your microphone is being used by another application. Close that application, then try again.",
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
        title: "Video connection problem",
        titlePending: "Video relay server connection pending",
        error: "Video cannot reach some people. They may not see or hear you. Check your network or VPN and reload.",
        content: "We could not reach the video server. Try one of the options below.",
        solutionVpn:
            "If you are <strong>connecting via a VPN</strong>, please disconnect from you VPN and refresh the web page.",
        solutionVpnNotAskAgain: "Understood. Don't warn me again 🫡",
        solutionHotspot:
            "If you are on a restricted network (company network...), try switching network. For instance, create a <strong>Wifi hotspot</strong> with your phone and connect via your phone.",
        solutionNetworkAdmin: "If you are a <strong>network administrator</strong>, review the ",
        preparingYouNetworkGuide: '"Preparing your network" guide',
        refresh: "Refresh",
        continue: "Continue",
        newDeviceDetected: "New device detected {device} 🎉 Switch? [SPACE] Ignore [ESCAPE]",
    },
    my: {
        silentZone: "Silent zone",
        silentZoneDesc:
            "You are in a silent zone. Nobody can talk to you here, and your microphone and camera are off.",
        nameTag: "You",
        loading: "Loading your camera...",
        cameraOff: "Camera is off",
        cameraWaiting: "Waiting for camera permission…",
        cameraBlocked: "Camera access blocked",
        cameraMissing: "No camera available",
        cameraFailed: "Camera unavailable",
    },
    disable: "Turn off your camera",
    menu: {
        mutedAudioNotice: "{name}'s microphone is muted. Only they can turn it back on.",
        askedMuteAudioNotice: "{name} was asked to mute their microphone.",
        mutedVideoNotice: "{name}'s camera is off. Only they can turn it back on.",
        askedMuteVideoNotice: "{name} was asked to turn off their camera.",
        moreAction: "More actions",
        closeMenu: "Close menu",
        senPrivateMessage: "Send a private message (coming soon)",
        giveFloor: "Give the floor",
        revokeFloor: "Take back the floor",
        muteAudioUser: "Mute audio",
        askToMuteAudioUser: "Ask to mute audio",
        muteAudioEveryBody: "Mute audio for everybody",
        muteVideoUser: "Turn off video",
        askToMuteVideoUser: "Ask to turn off video",
        muteVideoEveryBody: "Turn off video for everybody",
        alreadyMuted: "Already muted",
        videoAlreadyOff: "Video already off",
        blockOrReportUser: "Moderation",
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
