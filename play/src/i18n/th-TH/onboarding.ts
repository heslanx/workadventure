import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const onboarding: DeepPartial<Translation["onboarding"]> = {
    welcome: {
        title: "ยินดีต้อนรับสู่ {worldName}! 🚀",
        description:
            "เตรียมพร้อมสำรวจโลกเสมือนที่คุณสามารถเดินไปมา พูดคุยกับผู้อื่น และทำงานร่วมกันแบบเรียลไทม์ มาทัวร์สั้น ๆ เพื่อช่วยให้คุณเริ่มต้นกันเถอะ!",
        start: "ไปกันเลย!",
        skip: "ข้ามบทแนะนำ",
    },
    movement: {
        title: "การเคลื่อนที่",
        descriptionDesktop:
            "ใช้ปุ่มลูกศรบนคีย์บอร์ดหรือ WASD เพื่อเคลื่อนย้ายตัวละครของคุณไปรอบ ๆ แผนที่ หรือคลิกขวาเพื่อเคลื่อนที่ก็ได้ ลองขยับดูตอนนี้เลย!",
        descriptionTouch: "แตะบนแผนที่เพื่อเดินไปที่นั่น และลากเพื่อมองไปรอบ ๆ ลองขยับดูตอนนี้เลย!",
        next: "ถัดไป",
    },
    communication: {
        title: "บับเบิลสนทนา",
        description: "เมื่อคุณเข้าใกล้ผู้เล่นคนอื่น คุณจะเข้าสู่บับเบิลสนทนาโดยอัตโนมัติ คุณสามารถพูดคุยกับทุกคนที่อยู่ในบับเบิลเดียวกันได้!",
        video: "./static/Videos/Meet.mp4",
        next: "เข้าใจแล้ว!",
    },
    lockBubble: {
        title: "ล็อกการสนทนาของคุณ",
        description: "คลิกปุ่มล็อกเพื่อป้องกันไม่ให้ผู้อื่นเข้าร่วมบับเบิลสนทนาของคุณ เหมาะสำหรับการพูดคุยแบบส่วนตัว!",
        video: "./static/Videos/LockBubble.mp4",
        hint: "คลิกปุ่มล็อกที่ไฮไลต์ไว้เพื่อลองใช้งาน!",
        next: "ถัดไป",
    },
    screenSharing: {
        title: "แชร์หน้าจอของคุณ",
        description: "แชร์หน้าจอของคุณกับคนอื่น ๆ ในบับเบิลสนทนา เหมาะสำหรับการนำเสนอและการทำงานร่วมกัน!",
        video: "./static/images/screensharing.mp4",
        hint: "คลิกปุ่มแชร์หน้าจอที่ไฮไลต์ไว้เพื่อเริ่มแชร์!",
        next: "ถัดไป",
    },
    pictureInPicture: {
        title: "ภาพซ้อนภาพ (Picture in Picture)",
        description: "ใช้โหมดภาพซ้อนภาพเพื่อให้วิดีโอคอลยังมองเห็นได้ขณะที่คุณเดินสำรวจแผนที่ เหมาะสำหรับการทำหลายอย่างพร้อมกัน!",
        video: "./static/Videos/PictureInPicture.mp4",
        hint: "คลิกปุ่ม PiP ที่ไฮไลต์ไว้เพื่อเปิดใช้งาน!",
        next: "ถัดไป",
    },
    complete: {
        title: "พร้อมแล้ว! 🎉",
        description:
            "คุณได้เรียนรู้พื้นฐานของ {worldName} แล้ว! สำรวจ พบปะผู้คนใหม่ ๆ และสนุกได้เลย หากต้องการความช่วยเหลือ สามารถเปิดดูได้จากเมนูเสมอ",
        finish: "เริ่มสำรวจเลย!",
    },
    skipTour: "Skip the tour",
    position: "Tip {current} of {total}",
    or: "or",
    officeName: "office",
    people: {
        title: "See who is here",
        description: "Open People to see who is in the office and where. Search by name to find someone.",
        next: "Next",
    },
    talk: {
        title: "Get close to talk",
        description:
            "Walk up to someone and the conversation starts when you are close. In the People list, the Go to action takes you there faster.",
        next: "Next",
    },
    status: {
        title: "Say how you are",
        description:
            "In the office menu, choose Available, Busy, Away or Do not disturb. Your colleagues see your status next to your name.",
        next: "Next",
    },
    desk: {
        title: "Pick your desk",
        description:
            "Go to a free chair and press Space to claim the desk. Later, use Go to my desk to come back to it.",
        next: "Next",
    },
    notifications: {
        title: "Get notified",
        description:
            "In Settings, open Notifications and turn on browser notifications. You will know when someone talks to you, even when the office is not on screen.",
        next: "Next",
    },
};

export default onboarding;
