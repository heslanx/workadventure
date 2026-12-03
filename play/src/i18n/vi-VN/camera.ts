import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const camera: DeepPartial<Translation["camera"]> = {
    editCam: "Cài đặt camera",
    editSpeaker: "Cài đặt đầu ra âm thanh",
    active: "Đang hoạt động",
    disabled: "Đã tắt",
    notRecommended: "Không khuyến nghị",
    enable: {
        title: "Bật camera và micrô của bạn",
        join: "Enter the office",
        start: "Chào mừng bạn đến trang cấu hình thiết bị âm thanh và hình ảnh! Tại đây bạn sẽ tìm thấy các công cụ giúp cải thiện trải nghiệm trực tuyến. Hãy điều chỉnh cài đặt theo ý muốn để khắc phục các sự cố có thể gặp. Đảm bảo thiết bị của bạn được kết nối đúng cách và đã cập nhật. Hãy khám phá và thử các cấu hình khác nhau để tìm ra lựa chọn phù hợp nhất với bạn.",
    },
    help: {
        title: "Cần quyền truy cập camera / micrô",
        cameraTitle: "Cần quyền truy cập camera",
        microphoneTitle: "Cần quyền truy cập micrô",
        cameraPermissionDenied: "Quyền truy cập camera bị từ chối",
        microphonePermissionDenied: "Quyền truy cập micrô bị từ chối",
        cameraMicrophonePermissionDenied: "Quyền truy cập camera và micrô bị từ chối",
        content: "Bạn phải cho phép truy cập camera và micrô trong trình duyệt của mình.",
        cameraContent: "Bạn phải cho phép truy cập camera trong trình duyệt của mình.",
        microphoneContent: "Bạn phải cho phép truy cập micrô trong trình duyệt của mình.",
        firefoxContent:
            'Vui lòng đánh dấu ô "Ghi nhớ quyết định này" nếu bạn không muốn Firefox tiếp tục hỏi quyền truy cập.',
        allow: "Cho phép webcam",
        allowMicrophone: "Cho phép micrô",
        allowCameraMicrophone: "Cho phép webcam và micrô",
        continue: "Tiếp tục không cần webcam",
        continueWithoutMicrophone: "Tiếp tục không cần micrô",
        continueCameraMicrophone: "Tiếp tục không cần webcam và micrô",
        blockedCamera: "Trình duyệt đã chặn camera trên trang này. Người khác không thể nhìn thấy bạn.",
        blockedMicrophone: "Trình duyệt đã chặn micrô trên trang này. Người khác không thể nghe thấy bạn.",
        systemBlockedCamera: "Máy tính của bạn không cho trình duyệt dùng camera. Người khác không thể nhìn thấy bạn.",
        systemBlockedMicrophone:
            "Máy tính của bạn không cho trình duyệt dùng micrô. Người khác không thể nghe thấy bạn.",
        insecureContext:
            "Trang này mở không có kết nối an toàn (không có HTTPS), nên trình duyệt không cho dùng camera và micrô.",
        wontAskAgain: "Trình duyệt không hỏi lại sau khi bị chặn. Hãy cho phép truy cập trong cài đặt trang web.",
        steps: {
            chrome: "Nhấp vào biểu tượng bên trái địa chỉ (ổ khóa hoặc điều khiển trang web). Ở Camera và Micrô, chọn Cho phép. Sau đó tải lại trang.",
            edge: "Nhấp vào ổ khóa bên trái địa chỉ và mở quyền của trang web. Ở Camera và Micrô, chọn Cho phép. Sau đó tải lại trang.",
            firefox:
                "Nhấp vào biểu tượng camera bên trái địa chỉ và bỏ chặn Camera và Micrô (dấu X bên cạnh mỗi mục). Sau đó tải lại trang và chọn Cho phép khi Firefox hỏi.",
            safari: "Trong menu Safari, mở Cài đặt cho trang web này (trên iPhone, chạm aA rồi Cài đặt trang web). Ở Camera và Micrô, chọn Cho phép. Sau đó tải lại trang.",
            other: "Mở cài đặt trang web trong trình duyệt (thường là biểu tượng bên trái địa chỉ), cho phép camera và micrô rồi tải lại trang.",
            system: "Mở cài đặt quyền riêng tư của máy tính, cho phép trình duyệt dùng camera và micrô rồi tải lại trang.",
            https: "Mở văn phòng từ địa chỉ bắt đầu bằng https.",
        },
        screen: {
            firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
            chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
        },
        tooltip: {
            permissionDeniedTitle: "Truy cập camera bị chặn",
            permissionDeniedDesc:
                "Trình duyệt của bạn đã từ chối quyền truy cập camera cho trang này. Hãy cho phép từ thanh địa chỉ (biểu tượng ổ khóa hoặc camera) hoặc trong cài đặt trang web. Hình minh họa bên dưới tương ứng với trình duyệt của bạn.",
            noDeviceTitle: "Không có camera khả dụng",
            noDeviceDesc:
                "Trình duyệt của bạn không tìm thấy camera nào có thể dùng. Hãy thử trình duyệt khác, kiểm tra camera đã được kết nối chưa, kiểm tra cài đặt máy tính (quyền riêng tư, thiết bị), hoặc khởi động lại máy nếu thiết bị lẽ ra phải hoạt động.",
            deviceInUseTitle: "Camera đang được sử dụng",
            deviceInUseDesc: "Một ứng dụng khác đang sử dụng camera của bạn. Hãy đóng ứng dụng đó rồi thử lại.",
            permissionMedia: {
                firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
                chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
                safari: "/resources/help-setting-camera-permission/en-US-firefox.png",
                android: "/resources/help-setting-camera-permission/en-US-firefox.png",
                default: "/resources/help-setting-camera-permission/en-US-firefox.png",
            },
        },
        microphoneTooltip: {
            permissionDeniedTitle: "Truy cập micrô bị chặn",
            permissionDeniedDesc:
                "Trình duyệt của bạn đã từ chối quyền truy cập micrô cho trang này. Hãy cho phép từ thanh địa chỉ (biểu tượng ổ khóa hoặc micrô) hoặc trong cài đặt trang web. Hình minh họa bên dưới tương ứng với trình duyệt của bạn.",
            noDeviceTitle: "Không có micrô khả dụng",
            noDeviceDesc:
                "Trình duyệt của bạn không tìm thấy micrô nào có thể dùng. Hãy thử trình duyệt khác, kiểm tra micrô đã được kết nối chưa, kiểm tra cài đặt máy tính (quyền riêng tư, thiết bị), hoặc khởi động lại máy nếu thiết bị lẽ ra phải hoạt động.",
            deviceInUseTitle: "Micrô đang được sử dụng",
            deviceInUseDesc: "Một ứng dụng khác đang sử dụng micrô của bạn. Hãy đóng ứng dụng đó rồi thử lại.",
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
        title: "Lỗi kết nối máy chủ chuyển tiếp video",
        titlePending: "Đang chờ kết nối máy chủ chuyển tiếp video",
        error: "Không thể kết nối tới máy chủ TURN",
        content:
            "Không thể kết nối tới máy chủ chuyển tiếp video. Bạn có thể sẽ không liên lạc được với những người khác.",
        solutionVpn: "Nếu bạn <strong>đang kết nối qua VPN</strong>, vui lòng ngắt kết nối VPN và tải lại trang.",
        solutionVpnNotAskAgain: "Đã hiểu. Đừng cảnh báo tôi nữa 🫡",
        solutionHotspot:
            "Nếu bạn đang dùng mạng bị hạn chế (mạng công ty...), hãy thử đổi mạng khác. Ví dụ: tạo <strong>điểm phát Wi-Fi</strong> bằng điện thoại rồi kết nối qua điện thoại.",
        solutionNetworkAdmin: "Nếu bạn là <strong>quản trị viên mạng</strong>, hãy xem ",
        preparingYouNetworkGuide: 'hướng dẫn "Chuẩn bị mạng của bạn"',
        refresh: "Tải lại",
        continue: "Tiếp tục",
        newDeviceDetected: "Phát hiện thiết bị mới {device} 🎉 Chuyển sang? [PHÍM CÁCH] Bỏ qua [ESC]",
    },
    my: {
        silentZone: "Khu vực yên lặng",
        silentZoneDesc:
            "Bạn đang ở trong khu vực yên lặng. Không ai có thể nói chuyện với bạn ở đây, và micrô cùng camera của bạn đã bị tắt.",
        nameTag: "Bạn",
        loading: "Đang tải camera của bạn...",
        cameraOff: "Camera is off",
        cameraWaiting: "Waiting for camera permission…",
        cameraBlocked: "Camera access blocked",
        cameraMissing: "No camera available",
        cameraFailed: "Camera unavailable",
    },
    disable: "Tắt camera của bạn",
    menu: {
        moreAction: "Thao tác khác",
        closeMenu: "Đóng menu",
        senPrivateMessage: "Gửi tin nhắn riêng (sắp ra mắt)",
        giveFloor: "Trao quyền phát biểu",
        revokeFloor: "Thu hồi quyền phát biểu",
        muteAudioUser: "Tắt tiếng",
        askToMuteAudioUser: "Yêu cầu tắt tiếng",
        muteAudioEveryBody: "Tắt tiếng tất cả mọi người",
        muteVideoUser: "Tắt video",
        askToMuteVideoUser: "Yêu cầu tắt video",
        muteVideoEveryBody: "Tắt video của tất cả mọi người",
        blockOrReportUser: "Kiểm duyệt",
        mutedAudioNotice: "Micrô của {name} đang tắt tiếng. Chỉ người đó mới có thể bật lại.",
        askedMuteAudioNotice: "Đã yêu cầu {name} tắt tiếng micrô.",
        mutedVideoNotice: "Camera của {name} đang tắt. Chỉ người đó mới có thể bật lại.",
        askedMuteVideoNotice: "Đã yêu cầu {name} tắt camera.",
        alreadyMuted: "Đã tắt tiếng",
        videoAlreadyOff: "Video đã tắt",
    },
    startError: {
        camera: "Camera của bạn không khởi động được. Người khác không thể nhìn thấy bạn. Hãy đóng các ứng dụng khác đang dùng camera và thử lại.",
        microphone:
            "Micrô của bạn không khởi động được. Người khác không thể nghe thấy bạn. Hãy đóng các ứng dụng khác đang dùng micrô và thử lại.",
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
