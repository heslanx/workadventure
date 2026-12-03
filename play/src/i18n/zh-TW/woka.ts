import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const woka: DeepPartial<Translation["woka"]> = {
    customWoka: {
        title: "自訂你的 WOKA",
        navigation: {
            finish: "完成",
            backToDefaultWoka: "返回預設 WOKA",
        },
        randomize: "隨機選擇",
        noPartSelected: "你的 WOKA 尚未選擇任何部分。請選擇選項，然後按完成。",
        saveError: "無法儲存你的 WOKA。請再試一次。",
        parts: {
            body: "身體",
            eyes: "眼睛",
            hair: "頭髮",
            clothes: "服裝",
            hat: "帽子",
            accessory: "配件",
        },
    },
    selectWoka: {
        title: "選擇你的 WOKA",
        continue: "繼續",
        customize: "自訂你的 WOKA",
        randomize: "隨機選擇",
    },
    menu: {
        businessCard: "名片",
    },
    loadError: "無法載入 WOKA。請檢查網路連線，然後再試一次。",
    retry: "再試一次",
};

export default woka;
