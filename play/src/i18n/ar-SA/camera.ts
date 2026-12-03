import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const camera: DeepPartial<Translation["camera"]> = {
    editCam: "تحرير الكاميرا",
    editSpeaker: "تحرير إخراج الصوت",
    active: "نشط",
    disabled: "معطل",
    notRecommended: "غير موصى به",
    enable: {
        title: "يرجى تشغيل الكاميرا والميكروفون.", // Please turn on your camera and microphone.
        join: "Enter the office",
        start: "لنبدأ!", // Let's start!
    },
    help: {
        title: "مطلوب الوصول إلى الكاميرا / الميكروفون", // Access to camera/microphone required
        cameraTitle: "مطلوب الوصول إلى الكاميرا",
        microphoneTitle: "مطلوب الوصول إلى الميكروفون",
        cameraPermissionDenied: "تم رفض إذن الكاميرا",
        microphonePermissionDenied: "تم رفض إذن الميكروفون",
        cameraMicrophonePermissionDenied: "تم رفض أذني الكاميرا والميكروفون",
        content: "يجب السماح بالوصول إلى الكاميرا والميكروفون في المتصفح.", // Access to camera and microphone must be allowed in the browser.
        cameraContent: "يجب السماح بالوصول إلى الكاميرا في المتصفح.",
        microphoneContent: "يجب السماح بالوصول إلى الميكروفون في المتصفح.",
        firefoxContent: 'يرجى النقر على زر "حفظ هذا القرار" لمنع طلبات الإذن المتكررة في Firefox.', // Please click the "Save this decision" button to prevent repeated permission requests in Firefox.
        continue: "المتابعة بدون كاميرا", // Continue without camera
        continueWithoutMicrophone: "المتابعة بدون ميكروفون",
        continueCameraMicrophone: "المتابعة بدون كاميرا وميكروفون",
        blockedCamera: "حظر المتصفح الكاميرا في هذا الموقع. لا يمكن للآخرين رؤيتك.",
        blockedMicrophone: "حظر المتصفح الميكروفون في هذا الموقع. لا يمكن للآخرين سماعك.",
        systemBlockedCamera: "لا يسمح جهازك للمتصفح باستخدام الكاميرا. لا يمكن للآخرين رؤيتك.",
        systemBlockedMicrophone: "لا يسمح جهازك للمتصفح باستخدام الميكروفون. لا يمكن للآخرين سماعك.",
        insecureContext:
            "فُتحت هذه الصفحة دون اتصال آمن (بدون HTTPS)، لذلك لا يسمح المتصفح بالكاميرا أو الميكروفون فيها.",
        wontAskAgain: "لا يسأل المتصفح مرة أخرى بعد الحظر. اسمح بالوصول من إعدادات الموقع.",
        steps: {
            chrome: "انقر على الأيقونة الموجودة يسار العنوان (القفل أو عناصر التحكم في الموقع). بجانب الكاميرا والميكروفون، اختر السماح. ثم أعد تحميل الصفحة.",
            edge: "انقر على القفل الموجود يسار العنوان وافتح أذونات الموقع. بجانب الكاميرا والميكروفون، اختر السماح. ثم أعد تحميل الصفحة.",
            firefox:
                "انقر على أيقونة الكاميرا الموجودة يسار العنوان وأزل الحظر عن الكاميرا والميكروفون (علامة X بجانب كل منهما). ثم أعد تحميل الصفحة واختر السماح عندما يسأل Firefox.",
            safari: "في قائمة Safari، افتح الإعدادات لهذا الموقع (على iPhone، اضغط aA ثم إعدادات الموقع). بجانب الكاميرا والميكروفون، اختر السماح. ثم أعد تحميل الصفحة.",
            other: "افتح إعدادات الموقع في المتصفح (غالبًا الأيقونة يسار العنوان)، واسمح بالكاميرا والميكروفون، ثم أعد تحميل الصفحة.",
            system: "افتح إعدادات الخصوصية في جهازك، واسمح للمتصفح باستخدام الكاميرا والميكروفون، ثم أعد تحميل الصفحة.",
            https: "افتح المكتب من العنوان الذي يبدأ بـ https.",
        },
        allow: "السماح بالكاميرا", // Allow camera
        allowMicrophone: "السماح بالميكروفون",
        allowCameraMicrophone: "السماح بالكاميرا والميكروفون",
        screen: {
            firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
            chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
        },
        tooltip: {
            permissionDeniedTitle: "تم حظر الوصول إلى الكاميرا",
            permissionDeniedDesc:
                "رفض المتصفح الوصول إلى الكاميرا لهذا الموقع. اسمح بها من شريط العناوين (أيقونة القفل أو الكاميرا) أو من إعدادات الموقع. الصورة أدناه تناسب متصفحك.",
            noDeviceTitle: "لا توجد كاميرا صالحة للاستخدام",
            noDeviceDesc:
                "المتصفح لا يكتشف أي كاميرا يمكن استخدامها. جرّب متصفحًا آخر، أو تحقق من توصيل الكاميرا، أو تحقق من إعدادات الجهاز (الخصوصية، الأجهزة)، أو أعد تشغيل الجهاز إذا كان يفترض أن يعمل.",
            deviceInUseTitle: "الكاميرا قيد الاستخدام",
            deviceInUseDesc: "تطبيق آخر يستخدم الكاميرا. أغلق ذلك التطبيق، ثم حاول مرة أخرى.",
            permissionMedia: {
                firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
                chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
                safari: "/resources/help-setting-camera-permission/en-US-firefox.png",
                android: "/resources/help-setting-camera-permission/en-US-firefox.png",
                default: "/resources/help-setting-camera-permission/en-US-firefox.png",
            },
        },
        microphoneTooltip: {
            permissionDeniedTitle: "تم حظر الوصول إلى الميكروفون",
            permissionDeniedDesc:
                "رفض المتصفح الوصول إلى الميكروفون لهذا الموقع. اسمح به من شريط العناوين (أيقونة القفل أو الميكروفون) أو من إعدادات الموقع. الصورة أدناه تناسب متصفحك.",
            noDeviceTitle: "لا يوجد ميكروفون صالح للاستخدام",
            noDeviceDesc:
                "المتصفح لا يكتشف أي ميكروفون يمكن استخدامه. جرّب متصفحًا آخر، أو تحقق من توصيل الميكروفون، أو تحقق من إعدادات الجهاز (الخصوصية، الأجهزة)، أو أعد تشغيل الجهاز إذا كان يفترض أن يعمل.",
            deviceInUseTitle: "الميكروفون قيد الاستخدام",
            deviceInUseDesc: "تطبيق آخر يستخدم الميكروفون. أغلق ذلك التطبيق، ثم حاول مرة أخرى.",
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
        title: "خادم ترحيل الفيديو لا يستجيب - خطأ", // The video relay server is not responding - Error
        titlePending: "الاتصال بخادم ترحيل الفيديو", // Connecting to the video relay server
        error: 'خادم "TURN" غير متاح', // "TURN" server not reachable
        content: "لم يتمكن من إنشاء اتصال بخادم ترحيل الفيديو. قد لا تتمكن من التواصل مع المستخدمين الآخرين.", // A connection to the video relay server could not be established. You may not be able to communicate with other users.
        solutionVpn: "إذا كنت تتصل عبر VPN، يرجى قطع الاتصال بـ VPN وتحديث الصفحة.", // If you are connecting via VPN, please disconnect from the VPN and refresh the page.
        solutionHotspot:
            "إذا كنت في شبكة مقيدة (شبكة الشركة...)، حاول تغيير الشبكة. على سبيل المثال، قم بإنشاء نقطة اتصال Wi-Fi باستخدام هاتفك واتصل عبر هاتفك.", // If you are in a restricted network (company network...), try changing the network. For example, create a Wi-Fi hotspot with your phone and connect via your phone.
        solutionNetworkAdmin: "إذا كنت مسؤول الشبكة، تحقق من", // If you are a network administrator, check the
        preparingYouNetworkGuide: 'دليل "إعداد شبكتك"', // "Preparing your network" guide
        refresh: "تحديث", // Refresh
        continue: "استمرار", // Continue
        solutionVpnNotAskAgain: "فهمت. لا تحذرني مرة أخرى 🫡",
        newDeviceDetected: "تم اكتشاف جهاز جديد {device} 🎉 التبديل؟ [SPACE] تجاهل [ESC]",
    },
    my: {
        silentZone: "منطقة صامتة", // Silent zone
        nameTag: "أنت", // You
        silentZoneDesc:
            "أنت في منطقة صامتة. لا يمكنك سوى رؤية وسماع الأشخاص الذين معك. لا يمكنك رؤية أو سماع الأشخاص الآخرين في الغرفة.",
        loading: "جارٍ تحميل الكاميرا...",
        cameraOff: "Camera is off",
        cameraWaiting: "Waiting for camera permission…",
        cameraBlocked: "Camera access blocked",
        cameraMissing: "No camera available",
        cameraFailed: "Camera unavailable", // Loading your camera...
    },
    disable: "إيقاف الكاميرا", // Disable camera
    menu: {
        moreAction: "خيارات إضافية", // More actions
        closeMenu: "إغلاق القائمة", // Close menu
        senPrivateMessage: "إرسال رسالة خاصة (قريبًا)", // Send private message (coming soon)
        giveFloor: "إعطاء الكلمة",
        revokeFloor: "سحب الكلمة", // Kick off user
        muteAudioUser: "كتم صوت المستخدم", // Mute user's audio
        askToMuteAudioUser: "طلب كتم الصوت", // Ask to mute audio
        muteAudioEveryBody: "كتم الصوت للجميع", // Mute audio for everybody
        muteVideoUser: "كتم فيديو المستخدم", // Mute user's video
        askToMuteVideoUser: "طلب كتم الفيديو", // Ask to mute video
        muteVideoEveryBody: "كتم الفيديو للجميع", // Mute video for everybody
        blockOrReportUser: "الإشراف", // Moderation
        mutedAudioNotice: "ميكروفون {name} مكتوم. هو وحده من يمكنه تشغيله مجددًا.",
        askedMuteAudioNotice: "طُلب من {name} كتم الميكروفون.",
        mutedVideoNotice: "كاميرا {name} متوقفة. هو وحده من يمكنه تشغيلها مجددًا.",
        askedMuteVideoNotice: "طُلب من {name} إيقاف الكاميرا.",
        alreadyMuted: "مكتوم بالفعل",
        videoAlreadyOff: "الفيديو متوقف بالفعل",
    },
    startError: {
        camera: "لم تبدأ الكاميرا. لا يمكن للآخرين رؤيتك. أغلق التطبيقات الأخرى التي تستخدمها وحاول مرة أخرى.",
        microphone: "لم يبدأ الميكروفون. لا يمكن للآخرين سماعك. أغلق التطبيقات الأخرى التي تستخدمه وحاول مرة أخرى.",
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
