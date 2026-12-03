import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const woka: DeepPartial<Translation["woka"]> = {
    customWoka: {
        title: "WOKA をカスタマイズします",
        navigation: {
            finish: "完了",
            backToDefaultWoka: "標準の WOKA に戻す",
        },
        randomize: "ランダム選択",
        noPartSelected: "WOKA のパーツがまだ選ばれていません。オプションを選んでから「完了」を押してください。",
        saveError: "WOKA を保存できませんでした。もう一度お試しください。",
        parts: {
            body: "体",
            eyes: "目",
            hair: "髪",
            clothes: "服",
            hat: "帽子",
            accessory: "アクセサリー",
        },
    },
    selectWoka: {
        title: "WOKA を選択してください",
        continue: "続ける",
        customize: "WOKA のカスタマイズ",
        randomize: "ランダムに選択する",
    },
    menu: {
        businessCard: "名刺",
    },
    loadError: "WOKA を読み込めませんでした。接続を確認して、もう一度お試しください。",
    retry: "もう一度試す",
};

export default woka;
