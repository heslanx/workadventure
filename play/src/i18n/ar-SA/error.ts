import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const error: DeepPartial<Translation["error"]> = {
    accessLink: {
        title: "رابط الوصول غير صالح", // Invalid access link
        subTitle: "لم يتم العثور على الخريطة. يرجى التحقق من رابط الوصول الخاص بك.", // Map could not be found. Please check your access link.
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRejected: {
        title: "تم رفض الاتصال", // Connection rejected
        subTitle: "لا يمكنك دخول هذا العالم. حاول مرة أخرى لاحقًا {error}.", // You cannot enter this world. Please try again later {error}.
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRetry: {
        unableConnect: "فُقد الاتصال بالخادم. لن تتمكن من التحدث مع الآخرين.", // Connection to server lost. You won't be able to speak to others.
        retrying: "تتم إعادة المحاولة تلقائيًا. ستختفي هذه الرسالة عندما يستجيب الخادم.",
    },
    errorDialog: {
        title: "خطأ 😱", // Error 😱
        hasReportIssuesUrl: "لمزيد من المعلومات، يرجى الاتصال بالمسؤولين أو الإبلاغ عن خطأ على:", // For more information, please contact the administrators or report an error at:
        noReportIssuesUrl: "لمزيد من المعلومات، يرجى الاتصال بمسؤولي هذا العالم.", // For more information, please contact the administrators of this world.
        messageFAQ: "يمكنك أيضًا قراءة الأسئلة الشائعة لدينا:", // You can also read our FAQ:
        reload: "إعادة تحميل", // Reload
        close: "إغلاق", // Close
        summaryClosable:
            "حدث خطأ ولم يكتمل ما طلبته. أغلق هذا الإشعار وحاول مرة أخرى. إذا تكرر ذلك، فأعد تحميل الصفحة.", // Something went wrong and what you asked did not finish. Close this notice and try again. If it keeps happening, reload the page.
        summaryBlocking: "حدث خطأ ولا يمكن لهذه الصفحة المتابعة. أعد تحميل الصفحة للمتابعة.", // Something went wrong and this page cannot go on. Reload the page to continue.
    },
    errorScreen: {
        genericTitle: "تعذر علينا فتح هذا العالم.",
        genericNextStep: "أعد تحميل الصفحة للمحاولة مرة أخرى. إذا تكرر ذلك، فتواصل مع المسؤول.",
        networkTitle: "تعذر علينا الوصول إلى الخادم.",
        networkNextStep: "تحقق من اتصالك بالإنترنت، ثم أعد تحميل الصفحة.",
        reload: "إعادة تحميل الصفحة",
        showDetails: "عرض التفاصيل",
        code: "رمز الخطأ {code}",
        updateTitle: "يتوفر إصدار جديد.",
        updateNextStep: "تعذر تحميل جزء من هذه الصفحة لأنها حُدّثت. أعد تحميل الصفحة للمتابعة.",
        copyDetails: "نسخ التفاصيل",
        detailsCopied: "تم نسخ التفاصيل",
        copyFailed: "تعذر النسخ. حدّد النص وانسخه بنفسك.",
    },
};

export default error;
