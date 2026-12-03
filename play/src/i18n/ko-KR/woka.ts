import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const woka: DeepPartial<Translation["woka"]> = {
    customWoka: {
        title: "WOKA 만들기",
        navigation: {
            finish: "완료",
            backToDefaultWoka: "기본 WOKA로 돌아가기",
        },
        randomize: "무작위 생성",
        noPartSelected: "WOKA의 파츠가 아직 선택되지 않았습니다. 옵션을 고른 뒤 완료를 누르세요.",
        saveError: "WOKA를 저장하지 못했습니다. 다시 시도하세요.",
        parts: {
            body: "몸",
            eyes: "눈",
            hair: "머리카락",
            clothes: "옷",
            hat: "모자",
            accessory: "액세서리",
        },
    },
    selectWoka: {
        title: "WOKA를 선택하세요",
        continue: "계속하기",
        customize: "WOKA 만들기",
        randomize: "무작위 선택",
    },
    menu: {
        businessCard: "명함",
    },
    loadError: "WOKA를 불러오지 못했습니다. 연결을 확인한 뒤 다시 시도하세요.",
    retry: "다시 시도",
};

export default woka;
