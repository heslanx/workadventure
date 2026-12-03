import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const refreshPrompt: DeepPartial<Translation["refreshPrompt"]> = {
    refresh: "Tải lại",
    title: "Bản đồ đã thay đổi",
    description: "Hãy tải lại để xem phiên bản mới. Nội dung bạn chưa gửi sẽ mất.",
    countdown: "Tự động tải lại sau {seconds} giây.",
    reloadNow: "Tải lại ngay",
    notNow: "Để sau",
    pendingTitle: "Bản đồ có phiên bản mới",
    pendingDescription: "Hãy tải lại khi bạn làm xong việc đang làm.",
};

export default refreshPrompt;
