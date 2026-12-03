import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const woka: DeepPartial<Translation["woka"]> = {
    customWoka: {
        title: "Personalice su WOKA",
        navigation: {
            finish: "Acabar",
            backToDefaultWoka: "Volver al WOKA por defecto",
        },
        randomize: "Aleatorio",
        noPartSelected: "Su WOKA aún no tiene ninguna parte elegida. Elija las opciones y pulse Acabar.",
        saveError: "No pudimos guardar su WOKA. Vuelva a intentarlo.",
        parts: {
            body: "Cuerpo",
            eyes: "Ojos",
            hair: "Pelo",
            clothes: "Ropa",
            hat: "Sombrero",
            accessory: "Accesorio",
        },
    },
    selectWoka: {
        title: "Seleccionar su WOKA",
        continue: "Continuar",
        customize: "Personalizar su WOKA",
        randomize: "Seleccionar aleatoriamente",
    },
    menu: {
        businessCard: "Tarjeta de visita",
    },
    loadError: "No pudimos cargar los WOKA. Compruebe su conexión y vuelva a intentarlo.",
    retry: "Volver a intentar",
};

export default woka;
