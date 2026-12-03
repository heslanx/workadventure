import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const woka: DeepPartial<Translation["woka"]> = {
    customWoka: {
        title: "自定义你的WOKA",
        navigation: {
            finish: "完成",
            backToDefaultWoka: "返回默认WOKA",
        },
        randomize: "随机选择",
        noPartSelected: "你的WOKA还没有选择任何部分。请选择选项，然后点击完成。",
        saveError: "无法保存你的WOKA。请重试。",
        parts: {
            body: "身体",
            eyes: "眼睛",
            hair: "头发",
            clothes: "服装",
            hat: "帽子",
            accessory: "配饰",
        },
    },
    selectWoka: {
        title: "选择你的WOKA",
        continue: "继续",
        customize: "自定义你的 WOKA",
        randomize: "随机选择",
    },
    menu: {
        businessCard: "名片",
    },
    loadError: "无法加载WOKA。请检查网络连接，然后重试。",
    retry: "重试",
};

export default woka;
