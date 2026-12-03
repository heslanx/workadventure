import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const error: DeepPartial<Translation["error"]> = {
    accessLink: {
        title: "잘못된 접근 링크",
        subTitle: "지도를 찾을 수 없습니다. 접근 링크를 확인하세요.",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRejected: {
        title: "연결이 거부됨",
        subTitle: "월드에 참여할 수 없습니다. 나중에 다시 시도하세요 {error}.",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRetry: {
        unableConnect: "서버 연결이 끊어졌습니다. 다른 사람들과 말할 수 없습니다.",
        retrying: "자동으로 다시 시도하는 중입니다. 서버가 응답하면 이 메시지는 사라집니다.",
    },
    errorDialog: {
        title: "오류 😱",
        hasReportIssuesUrl: "자세한 정보가 필요하면 관리자에게 문의하거나 다음에서 문제를 보고하세요:",
        noReportIssuesUrl: "자세한 정보가 필요하면 월드 관리자에게 문의하세요.",
        messageFAQ: "다음도 확인할 수 있습니다:",
        reload: "새로 고침",
        close: "닫기",
        summaryClosable:
            "문제가 발생하여 요청한 작업이 완료되지 않았습니다. 이 알림을 닫고 다시 시도하세요. 계속되면 페이지를 새로고침하세요.",
        summaryBlocking: "문제가 발생하여 이 페이지를 계속할 수 없습니다. 페이지를 새로고침하여 계속하세요.",
    },
    errorScreen: {
        genericTitle: "이 월드를 열 수 없습니다.",
        genericNextStep: "페이지를 새로 고쳐 다시 시도하세요. 문제가 계속되면 관리자에게 문의하세요.",
        networkTitle: "서버에 연결할 수 없습니다.",
        networkNextStep: "인터넷 연결을 확인한 다음 페이지를 새로 고치세요.",
        reload: "페이지 새로 고침",
        showDetails: "세부 정보 보기",
        code: "오류 코드 {code}",
        updateTitle: "새 버전이 있습니다.",
        updateNextStep: "페이지가 업데이트되어 일부를 불러오지 못했습니다. 페이지를 새로고침하여 계속하세요.",
        copyDetails: "세부 정보 복사",
        detailsCopied: "세부 정보를 복사했습니다",
        copyFailed: "복사하지 못했습니다. 텍스트를 선택해 직접 복사하세요.",
    },
};

export default error;
