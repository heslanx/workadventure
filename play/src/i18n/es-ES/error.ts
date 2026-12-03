import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const error: DeepPartial<Translation["error"]> = {
    accessLink: {
        title: "Enlace de acceso incorrecto",
        subTitle: "No se encontró el mapa. Por favor, revise su enlace de acceso.",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRejected: {
        title: "Conexión rechazada",
        subTitle: "No puede unirse al Mundo. Inténtelo de nuevo más tarde {error}.",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRetry: {
        unableConnect: "Se perdió la conexión con el servidor. No podrás hablar con los demás.",
        retrying: "Reintentando automáticamente. Este mensaje desaparece en cuanto el servidor responda.",
    },
    errorDialog: {
        title: "Error 😱",
        hasReportIssuesUrl:
            "Si quiere más información, puede contactar con el administrador o informar de un problema a:",
        noReportIssuesUrl: "Si quiere más información, puede contactar con el administrador del mundo.",
        messageFAQ: "También puede consultar nuestra:",
        reload: "Recargar",
        close: "Cerrar",
        summaryClosable:
            "Algo salió mal y lo que pediste no se completó. Cierra este aviso e inténtalo de nuevo. Si sigue pasando, recarga la página.",
        summaryBlocking: "Algo salió mal y esta página no puede continuar. Recarga la página para seguir.",
    },
    errorScreen: {
        genericTitle: "No pudimos abrir este mundo.",
        genericNextStep:
            "Recarga la página para intentarlo de nuevo. Si sigue ocurriendo, contacta con tu administrador.",
        networkTitle: "No pudimos conectar con el servidor.",
        networkNextStep: "Comprueba tu conexión a Internet y luego recarga la página.",
        reload: "Recargar la página",
        showDetails: "Mostrar detalles",
        code: "Código de error {code}",
        updateTitle: "Hay una versión nueva.",
        updateNextStep:
            "Una parte de esta página no se pudo cargar porque se actualizó. Recarga la página para continuar.",
        copyDetails: "Copiar detalles",
        detailsCopied: "Detalles copiados",
        copyFailed: "No se pudo copiar. Selecciona el texto y cópialo tú mismo.",
    },
};

export default error;
