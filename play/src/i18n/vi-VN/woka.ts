import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const woka: DeepPartial<Translation["woka"]> = {
    customWoka: {
        title: "Tạo WOKA của bạn",
        navigation: {
            finish: "Hoàn tất",
            backToDefaultWoka: "Quay về WOKA mặc định",
        },
        randomize: "Ngẫu nhiên",
        noPartSelected: "WOKA của bạn chưa có phần nào được chọn. Hãy chọn các tùy chọn rồi nhấn Hoàn tất.",
        saveError: "Không lưu được WOKA của bạn. Hãy thử lại.",
        parts: {
            body: "Cơ thể",
            eyes: "Mắt",
            hair: "Tóc",
            clothes: "Quần áo",
            hat: "Mũ",
            accessory: "Phụ kiện",
        },
    },
    selectWoka: {
        title: "Chọn WOKA của bạn",
        continue: "Tiếp tục",
        customize: "Tạo WOKA của bạn",
        randomize: "Chọn ngẫu nhiên",
    },
    menu: {
        businessCard: "Danh thiếp",
    },
    loadError: "Không tải được WOKA. Hãy kiểm tra kết nối rồi thử lại.",
    retry: "Thử lại",
};

export default woka;
