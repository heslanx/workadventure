import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const statusModal: DeepPartial<Translation["statusModal"]> = {
    accept: "Aceptar",
    close: "Cerrar",
    confirm: "Confirmar",
    goBackToOnlineStatusLabel: "¿Quieres volver a estar en línea?",
    allowNotification: "¿Permitir notificaciones?",
    allowNotificationExplanation: "Recibe una notificación de escritorio cuando alguien quiera hablar contigo.",
    audioPlaybackBlocked: "Tu navegador ha bloqueado la reproducción de audio.",
    audioPlaybackInterrupted: "La reproducción de audio fue interrumpida por tu navegador o sistema operativo.",
    turnSoundOn: "Activar sonido",
    stayInCurrentStatus: "Quedarme como estoy",
    stillInStatus: "Tu estado es {status} desde hace {hours} h.",
    askAgainIn: "Si lo mantienes, te volveremos a preguntar en {hours} h.",
    restoredStatus: "Tu estado sigue siendo {status}, como lo dejaste.",
    restoredMediaOff: "Tu cámara y tu micrófono están apagados.",
    restoredQuiet: "Las notificaciones y los sonidos están en pausa.",
};

export default statusModal;
