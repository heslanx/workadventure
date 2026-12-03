import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const statusModal: DeepPartial<Translation["statusModal"]> = {
    accept: "수락",
    close: "닫기",
    confirm: "확인",
    goBackToOnlineStatusLabel: "온라인 상태로 돌아가시겠습니까?",
    allowNotification: "알림을 허용하시겠습니까?",
    allowNotificationExplanation: "누군가 대화를 원할 때 데스크톱 알림을 받습니다.",
    audioPlaybackBlocked: "브라우저가 오디오 재생을 차단했습니다.",
    audioPlaybackInterrupted: "브라우저 또는 운영 체제에 의해 오디오 재생이 중단되었습니다.",
    turnSoundOn: "소리 켜기",
    stayInCurrentStatus: "현재 상태 유지",
    stillInStatus: "상태가 {hours}시간째 {status}입니다.",
    askAgainIn: "유지하시면 {hours}시간 뒤에 다시 물어봅니다.",
    restoredStatus: "상태가 마지막에 두신 그대로 {status}입니다.",
    restoredMediaOff: "카메라와 마이크가 꺼져 있습니다.",
    restoredQuiet: "알림과 소리가 일시 중지되었습니다.",
};

export default statusModal;
