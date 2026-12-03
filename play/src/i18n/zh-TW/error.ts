import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const error: DeepPartial<Translation["error"]> = {
    accessLink: {
        title: "存取連結錯誤",
        subTitle: "找不到地圖。請檢查你的存取連結。",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRejected: {
        title: "連線被拒絕",
        subTitle: "你無法加入該世界。請稍後重試 {error}。",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRetry: {
        unableConnect: "與伺服器的連線已中斷。你將無法與其他人交談。",
        retrying: "正在自動重試。伺服器回應後,此訊息將會消失。",
    },
    errorDialog: {
        title: "錯誤 😱",
        hasReportIssuesUrl: "如果你想了解更多資訊，可以聯絡管理員或於以下網址回報問題：",
        noReportIssuesUrl: "如果你想了解更多資訊，可以聯絡世界管理員。",
        messageFAQ: "你也可以查看我們的：",
        reload: "重新載入",
        close: "關閉",
        summaryClosable: "發生問題，你的操作沒有完成。請關閉此提示後重試。如果問題持續，請重新載入頁面。",
        summaryBlocking: "發生問題，此頁面無法繼續。請重新載入頁面後繼續。",
    },
    errorScreen: {
        genericTitle: "我們無法開啟此世界。",
        genericNextStep: "請重新載入頁面再試一次。如果問題持續發生,請聯絡你的管理員。",
        networkTitle: "我們無法連線到伺服器。",
        networkNextStep: "請檢查你的網路連線,然後重新載入頁面。",
        reload: "重新載入頁面",
        showDetails: "顯示詳細資料",
        code: "錯誤代碼 {code}",
        updateTitle: "有新版本可用。",
        updateNextStep: "頁面已更新，其中一部分無法載入。請重新載入頁面後繼續。",
        copyDetails: "複製詳細資料",
        detailsCopied: "已複製詳細資料",
        copyFailed: "無法複製。請選取文字後自行複製。",
    },
};

export default error;
