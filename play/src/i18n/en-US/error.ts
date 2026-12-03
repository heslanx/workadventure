import type { BaseTranslation } from "../i18n-types";

const error: BaseTranslation = {
    accessLink: {
        title: "Access link incorrect",
        subTitle: "Could not find map. Please check your access link.",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRejected: {
        title: "Connection rejected",
        subTitle: "You cannot join the World. Try again later {error}.",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRetry: {
        unableConnect: "Connection to server lost. You won't be able to speak to others.",
        retrying: "Retrying automatically. This message goes away once the server answers.",
    },
    errorDialog: {
        title: "Error 😱",
        hasReportIssuesUrl: "If you want more information, you may contact administrator or report an issue at:",
        noReportIssuesUrl: "If you want more information, you may contact the administrator of the world.",
        messageFAQ: "You may also check our:",
        reload: "Reload",
        close: "Close",
        summaryClosable:
            "Something went wrong and what you asked did not finish. Close this notice and try again. If it keeps happening, reload the page.",
        summaryBlocking: "Something went wrong and this page cannot go on. Reload the page to continue.",
    },
    errorScreen: {
        genericTitle: "We could not open this world.",
        genericNextStep: "Reload the page to try again. If this keeps happening, contact your administrator.",
        networkTitle: "We could not reach the server.",
        networkNextStep: "Check your internet connection, then reload the page.",
        reload: "Reload the page",
        showDetails: "Show details",
        code: "Error code {code}",
        updateTitle: "A new version is available.",
        updateNextStep: "Part of this page could not load because it was updated. Reload the page to continue.",
        copyDetails: "Copy details",
        detailsCopied: "Details copied",
        copyFailed: "Could not copy. Select the text and copy it yourself.",
    },
};

export default error;
