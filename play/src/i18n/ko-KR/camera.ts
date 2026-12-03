import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const camera: DeepPartial<Translation["camera"]> = {
    editCam: "카메라 설정",
    editSpeaker: "오디오 출력 설정",
    active: "활성화됨",
    disabled: "비활성화됨",
    notRecommended: "권장하지 않음",
    enable: {
        title: "카메라와 마이크를 켜세요",
        join: "Enter the office",
        start: "오디오 및 비디오 장치 설정 페이지에 오신 것을 환영합니다! 여기에서 온라인 경험을 향상시킬 수 있는 도구를 찾을 수 있습니다. 선호에 맞게 설정을 조정해 잠재적인 문제를 해결하세요. 하드웨어가 올바르게 연결되어 있고 최신 상태인지 확인한 뒤, 나에게 가장 잘 맞는 구성을 찾을 때까지 여러 설정을 탐색하고 테스트해 보세요.",
    },
    help: {
        title: "카메라 / 마이크 접근 권한이 필요합니다",
        cameraTitle: "카메라 접근 권한이 필요합니다",
        microphoneTitle: "마이크 접근 권한이 필요합니다",
        cameraPermissionDenied: "카메라 권한이 거부되었습니다",
        microphonePermissionDenied: "마이크 권한이 거부되었습니다",
        cameraMicrophonePermissionDenied: "카메라와 마이크 권한이 거부되었습니다",
        content: "브라우저에서 카메라와 마이크 사용을 허용해야 합니다.",
        cameraContent: "브라우저에서 카메라 사용을 허용해야 합니다.",
        microphoneContent: "브라우저에서 마이크 사용을 허용해야 합니다.",
        firefoxContent: 'Firefox가 계속해서 권한을 묻지 않도록 하려면 "이 결정을 기억" 체크박스를 클릭하세요.',
        allow: "웹캠 허용",
        allowMicrophone: "마이크 허용",
        allowCameraMicrophone: "웹캠 및 마이크 허용",
        continue: "웹캠 없이 계속하기",
        continueWithoutMicrophone: "마이크 없이 계속하기",
        continueCameraMicrophone: "웹캠과 마이크 없이 계속하기",
        blockedCamera: "브라우저가 이 사이트에서 카메라를 차단했습니다. 다른 사람이 나를 볼 수 없습니다.",
        blockedMicrophone: "브라우저가 이 사이트에서 마이크를 차단했습니다. 다른 사람이 내 목소리를 들을 수 없습니다.",
        systemBlockedCamera: "컴퓨터가 브라우저의 카메라 사용을 허용하지 않습니다. 다른 사람이 나를 볼 수 없습니다.",
        systemBlockedMicrophone:
            "컴퓨터가 브라우저의 마이크 사용을 허용하지 않습니다. 다른 사람이 내 목소리를 들을 수 없습니다.",
        insecureContext:
            "이 페이지는 보안 연결 없이(HTTPS 없이) 열렸기 때문에 브라우저가 카메라와 마이크를 허용하지 않습니다.",
        wontAskAgain: "브라우저는 차단한 뒤에는 다시 묻지 않습니다. 사이트 설정에서 접근을 허용하세요.",
        steps: {
            chrome: "주소 왼쪽의 아이콘(자물쇠 또는 사이트 컨트롤)을 클릭하세요. 카메라와 마이크에서 허용을 선택하세요. 그다음 페이지를 새로고침하세요.",
            edge: "주소 왼쪽의 자물쇠를 클릭하고 사이트 권한을 여세요. 카메라와 마이크에서 허용을 선택하세요. 그다음 페이지를 새로고침하세요.",
            firefox:
                "주소 왼쪽의 카메라 아이콘을 클릭하고 카메라와 마이크의 차단을 해제하세요(각 항목 옆의 X). 그다음 페이지를 새로고침하고 Firefox가 물으면 허용을 선택하세요.",
            safari: "Safari 메뉴에서 이 웹사이트에 대한 설정을 여세요(iPhone에서는 aA를 누른 다음 웹사이트 설정). 카메라와 마이크에서 허용을 선택하세요. 그다음 페이지를 새로고침하세요.",
            other: "브라우저의 사이트 설정을 열고(보통 주소 왼쪽의 아이콘) 카메라와 마이크를 허용한 다음 페이지를 새로고침하세요.",
            system: "컴퓨터의 개인정보 보호 설정을 열고 브라우저가 카메라와 마이크를 사용하도록 허용한 다음 페이지를 새로고침하세요.",
            https: "https로 시작하는 주소에서 오피스를 여세요.",
        },
        screen: {
            firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
            chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
        },
        tooltip: {
            permissionDeniedTitle: "카메라 액세스 차단됨",
            permissionDeniedDesc:
                "브라우저가 이 사이트의 카메라 액세스를 거부했습니다. 주소 표시줄(자물쇠 또는 카메라 아이콘)이나 사이트 설정에서 허용하세요. 아래 그림은 사용 중인 브라우저에 맞습니다.",
            noDeviceTitle: "사용 가능한 카메라 없음",
            noDeviceDesc:
                "브라우저가 사용할 수 있는 카메라를 찾지 못했습니다. 다른 브라우저를 시도하거나 카메라 연결을 확인하거나, 컴퓨터 설정(개인 정보 보호, 장치)을 확인하거나, 장치가 정상이라면 컴퓨터를 다시 시작해 보세요.",
            deviceInUseTitle: "카메라 사용 중",
            deviceInUseDesc:
                "다른 애플리케이션이 카메라를 사용하고 있습니다. 해당 애플리케이션을 닫은 후 다시 시도해 보세요.",
            permissionMedia: {
                firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
                chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
                safari: "/resources/help-setting-camera-permission/en-US-firefox.png",
                android: "/resources/help-setting-camera-permission/en-US-firefox.png",
                default: "/resources/help-setting-camera-permission/en-US-firefox.png",
            },
        },
        microphoneTooltip: {
            permissionDeniedTitle: "마이크 액세스 차단됨",
            permissionDeniedDesc:
                "브라우저가 이 사이트의 마이크 액세스를 거부했습니다. 주소 표시줄(자물쇠 또는 마이크 아이콘)이나 사이트 설정에서 허용하세요. 아래 그림은 사용 중인 브라우저에 맞습니다.",
            noDeviceTitle: "사용 가능한 마이크 없음",
            noDeviceDesc:
                "브라우저가 사용할 수 있는 마이크를 찾지 못했습니다. 다른 브라우저를 시도하거나 마이크 연결을 확인하거나, 컴퓨터 설정(개인 정보 보호, 장치)을 확인하거나, 장치가 정상이라면 컴퓨터를 다시 시작해 보세요.",
            deviceInUseTitle: "마이크 사용 중",
            deviceInUseDesc:
                "다른 애플리케이션이 마이크를 사용하고 있습니다. 해당 애플리케이션을 닫은 후 다시 시도해 보세요.",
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
        title: "비디오 릴레이 서버 연결 오류",
        titlePending: "비디오 릴레이 서버에 연결 중",
        error: "TURN 서버에 연결할 수 없습니다",
        content: "비디오 릴레이 서버에 연결할 수 없습니다. 다른 사용자와 통신하지 못할 수 있습니다.",
        solutionVpn: "<strong>VPN을 통해 접속 중</strong>이라면 VPN 연결을 끊은 뒤 페이지를 새로고침해 보세요.",
        solutionVpnNotAskAgain: "알겠습니다. 다시는 경고하지 마세요 💡",
        solutionHotspot:
            "제한된 네트워크(회사 네트워크 등)를 사용 중이라면 네트워크를 변경해 보세요. 예를 들어 휴대전화로 <strong>WiFi 핫스팟</strong>을 만든 뒤 그 핫스팟에 연결해 보세요.",
        solutionNetworkAdmin: "<strong>네트워크 관리자</strong>라면 다음 문서를 참고하세요: ",
        preparingYouNetworkGuide: '"네트워크 준비" 가이드',
        refresh: "새로고침",
        continue: "계속하기",
        newDeviceDetected: "새 장치를 발견했습니다: {device} 🎉 전환할까요? [SPACE] 무시 [ESC]",
    },
    my: {
        silentZone: "조용한 구역",
        silentZoneDesc:
            "현재 조용한 구역에 있습니다. 여기서는 아무도 당신과 대화할 수 없으며, 마이크와 카메라가 꺼져 있습니다.",
        nameTag: "나",
        loading: "카메라를 불러오는 중입니다...",
        cameraOff: "Camera is off",
        cameraWaiting: "Waiting for camera permission…",
        cameraBlocked: "Camera access blocked",
        cameraMissing: "No camera available",
        cameraFailed: "Camera unavailable",
    },
    disable: "카메라 끄기",
    menu: {
        moreAction: "추가 작업",
        closeMenu: "메뉴 닫기",
        senPrivateMessage: "비공개 메시지 보내기(곧 제공 예정)",
        giveFloor: "발언권 주기",
        revokeFloor: "발언권 회수",
        muteAudioUser: "해당 사용자 오디오 음소거",
        askToMuteAudioUser: "오디오 음소거 요청",
        muteAudioEveryBody: "모든 사용자 오디오 음소거",
        muteVideoUser: "해당 사용자 비디오 끄기",
        askToMuteVideoUser: "비디오 끄기 요청",
        muteVideoEveryBody: "모든 사용자 비디오 끄기",
        blockOrReportUser: "관리 / 신고",
        mutedAudioNotice: "{name}님의 마이크가 음소거되었습니다. 본인만 다시 켤 수 있습니다.",
        askedMuteAudioNotice: "{name}님에게 마이크 음소거를 요청했습니다.",
        mutedVideoNotice: "{name}님의 카메라가 꺼져 있습니다. 본인만 다시 켤 수 있습니다.",
        askedMuteVideoNotice: "{name}님에게 카메라를 꺼 달라고 요청했습니다.",
        alreadyMuted: "이미 음소거됨",
        videoAlreadyOff: "비디오가 이미 꺼져 있음",
    },
    startError: {
        camera: "카메라가 시작되지 않았습니다. 다른 사람이 나를 볼 수 없습니다. 카메라를 사용 중인 다른 앱을 닫고 다시 시도하세요.",
        microphone:
            "마이크가 시작되지 않았습니다. 다른 사람이 내 목소리를 들을 수 없습니다. 마이크를 사용 중인 다른 앱을 닫고 다시 시도하세요.",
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
