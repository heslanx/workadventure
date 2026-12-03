import type { BaseTranslation } from "../i18n-types";

const woka: BaseTranslation = {
    customWoka: {
        title: "Build your WOKA",
        navigation: {
            finish: "Finish",
            backToDefaultWoka: "Back to default WOKA",
        },
        randomize: "Randomize",
        noPartSelected: "Your avatar has no part selected yet. Pick the options, then press Finish.",
        saveError: "We could not save your avatar. Try again.",
        parts: {
            body: "Body",
            eyes: "Eyes",
            hair: "Hair",
            clothes: "Clothes",
            hat: "Hat",
            accessory: "Accessory",
        },
    },
    selectWoka: {
        title: "Choose your avatar",
        continue: "Continue",
        customize: "Customize avatar",
        randomize: "Select Randomly",
    },
    menu: {
        businessCard: "Business Card",
    },
    loadError: "We could not load the avatars. Check your connection, then try again.",
    retry: "Try again",
};

export default woka;
