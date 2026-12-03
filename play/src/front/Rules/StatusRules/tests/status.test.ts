// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvailabilityStatus } from "@workadventure/messages";
import type { TimedRules } from "../statusRules";
import { BasicStatusStrategy } from "../StatusStrategy/BasicStatusStrategy";
import { BackInAMomentStatusStrategy } from "../StatusStrategy/BackInAMomentStatusStrategy";
import { StatusStrategyFactory } from "../StatusFactory/StatusStrategyFactory";
import type { StatusStrategyFactoryInterface } from "../StatusChanger";
import { StatusChanger } from "../StatusChanger";
import type { StatusStrategyInterface } from "../StatusStrategyInterface";
import { BusyStatusStrategy } from "../StatusStrategy/BusyStatusStrategy";
import { popupStore } from "../../../Stores/PopupStore";
import { localUserStore } from "../../../Connection/LocalUserStore";
import { helpNotificationSettingsVisibleStore } from "../../../Stores/HelpSettingsStore";
import { askToChangeStatus, closeChangeStatusConfirmationModal } from "../statusChangerFunctions";

// The real strategies reach popups and MediaStore, whose module graph cycles back through
// MediaManager -> ScreenSharingStore and dies on import. Stub the leaves so the factory
// itself stays under test.
vi.mock("../statusChangerFunctions", () => ({
    askToChangeStatus: vi.fn(),
    askIfUserWantToJoinBubbleOf: vi.fn(),
    resetAllStatusStoreExcept: vi.fn(),
    passStatusToOnline: vi.fn(),
    closeChangeStatusConfirmationModal: vi.fn(),
    closeBubbleConfirmationModal: vi.fn(),
    hideBubbleConfirmationModal: vi.fn(),
}));
vi.mock("../../../Stores/PopupStore", () => ({
    popupStore: { addPopup: vi.fn(), removePopup: vi.fn() },
}));
// The help that says how to unblock notifications builds on the camera help and the media stores.
vi.mock("../../../Stores/HelpSettingsStore", () => ({
    helpNotificationSettingsVisibleStore: { set: vi.fn() },
}));
const { stampPermissionRequest } = vi.hoisted(() => ({ stampPermissionRequest: vi.fn() }));
vi.mock("../../../Connection/LocalUserStore", () => ({
    localUserStore: {
        getLastNotificationPermissionRequest: vi.fn(),
        setLastNotificationPermissionRequest: stampPermissionRequest,
    },
}));

describe("Status Rules", () => {
    describe("StatusChanger", () => {
        it("should create an instance of statusStrategy with online Status by default", () => {
            //Arrange
            const mockCreateStrategy = vi.fn().mockReturnValueOnce(new BasicStatusStrategy(AvailabilityStatus.BUSY));

            const mockStatusStrategyFactory: StatusStrategyFactoryInterface = {
                createStrategy: mockCreateStrategy,
            };

            const statusStrategy: StatusChanger = new StatusChanger(mockStatusStrategyFactory);
            //Act
            const actualStatus = statusStrategy.getActualStatus();
            //Assert
            expect(actualStatus).toBe(AvailabilityStatus.ONLINE);
        });
        it("should set the status", () => {
            //Arrange
            const actualStatus = AvailabilityStatus.ONLINE;
            const actualStrategy = new BasicStatusStrategy(actualStatus, [], []);
            const newStatus = AvailabilityStatus.BBB;

            const mockCreateStrategy = vi.fn().mockReturnValueOnce(new BasicStatusStrategy(newStatus));

            const mockStatusStrategyFactory: StatusStrategyFactoryInterface = {
                createStrategy: mockCreateStrategy,
            };

            const statusStrategy: StatusChanger = new StatusChanger(mockStatusStrategyFactory, actualStrategy);
            expect(statusStrategy.getActualStatus()).toBe(actualStatus);

            //Act
            statusStrategy.changeStatusTo(newStatus);

            const result = statusStrategy.getActualStatus();

            //Assert
            expect(result).toBe(newStatus);
        });
        // The derived availabilityStatusStore routinely preempts a requested status with an
        // automatic one (BUSY -> SILENT on entering a silent zone, and back out again). Those
        // used to throw. Nothing may reject a status here: the store has already emitted it.
        it("should accept a transition between an automatic and a requested status", () => {
            const statusStrategy = new StatusChanger(
                StatusStrategyFactory,
                new BasicStatusStrategy(AvailabilityStatus.BUSY),
            );

            statusStrategy.changeStatusTo(AvailabilityStatus.SILENT);
            expect(statusStrategy.getActualStatus()).toBe(AvailabilityStatus.SILENT);

            statusStrategy.changeStatusTo(AvailabilityStatus.BUSY);
            expect(statusStrategy.getActualStatus()).toBe(AvailabilityStatus.BUSY);
        });
        it("should accept the status the browser imposes when sound is blocked while away", () => {
            const statusStrategy = new StatusChanger(
                StatusStrategyFactory,
                new BasicStatusStrategy(AvailabilityStatus.AWAY),
            );

            //Act
            statusStrategy.changeStatusTo(AvailabilityStatus.SOUND_BLOCKED);

            //Assert
            expect(statusStrategy.getActualStatus()).toBe(AvailabilityStatus.SOUND_BLOCKED);
        });
        it("should apply rules of new status and delete rules of old status when you change status", () => {
            //Arrange
            const applyAllRulesOld = vi.fn();
            const cleanTimedRulesOld = vi.fn();

            const mockOldBasicStatusStrategy: StatusStrategyInterface = {
                applyAllRules: applyAllRulesOld,
                applyBasicRules: vi.fn(),
                applyTimedRules: vi.fn(),
                getActualStatus: vi.fn(),
                cleanTimedRules: cleanTimedRulesOld,
                applyInteractionRules: vi.fn(),
                setUserNameInteraction: vi.fn(),
                allowNotificationSound: vi.fn(),
            };

            const newStatus = AvailabilityStatus.BBB;
            const applyAllRulesNew = vi.fn();
            const mockNewBasicStatusStrategy = {
                applyAllRules: applyAllRulesNew,
                applyBasicRules: vi.fn(),
                applyTimedRules: vi.fn(),
                getActualStatus: vi.fn().mockReturnValueOnce(AvailabilityStatus.BBB),
                cleanTimedRules: vi.fn(),
                applyInteractionRules: vi.fn(),
                setUserNameInteraction: vi.fn(),
                allowNotificationSound: vi.fn(),
            };

            const mockCreateStrategy = vi.fn().mockReturnValueOnce(mockNewBasicStatusStrategy);

            const mockStatusStrategyFactory: StatusStrategyFactoryInterface = {
                createStrategy: mockCreateStrategy,
            };

            const statusStrategy: StatusChanger = new StatusChanger(
                mockStatusStrategyFactory,
                mockOldBasicStatusStrategy,
            );

            expect(applyAllRulesOld).toHaveBeenCalledOnce();
            expect(cleanTimedRulesOld).not.toHaveBeenCalled();
            expect(applyAllRulesNew).not.toHaveBeenCalled();
            //Act
            statusStrategy.changeStatusTo(newStatus);
            expect(cleanTimedRulesOld).toHaveBeenCalledOnce();
            const result: AvailabilityStatus = statusStrategy.getActualStatus();

            //Assert
            expect(result).toBe(newStatus);
            expect(applyAllRulesNew).toHaveBeenCalledOnce();
        });
    });
    // SOUND_BLOCKED and BACK_IN_A_MOMENT both mean "cannot take part right now", but only
    // BACK_IN_A_MOMENT is a deliberate choice. Handing the imposed one the requested one's
    // strategy is what made a blocked <audio> element eventually prompt "still back in a
    // moment?" at users who never asked for the status.
    describe("SOUND_BLOCKED is not a requested BACK_IN_A_MOMENT", () => {
        beforeEach(() => {
            vi.useFakeTimers();
        });

        it("should not give it the BACK_IN_A_MOMENT strategy", () => {
            const strategy = StatusStrategyFactory.createStrategy(AvailabilityStatus.SOUND_BLOCKED);

            expect(strategy).not.toBeInstanceOf(BackInAMomentStatusStrategy);
        });

        it("should not arm the timed rule that asks the user to change status", () => {
            const backInAMoment = StatusStrategyFactory.createStrategy(AvailabilityStatus.BACK_IN_A_MOMENT);
            backInAMoment.applyAllRules();
            expect(vi.getTimerCount()).toBe(1);

            vi.clearAllTimers();

            const soundBlocked = StatusStrategyFactory.createStrategy(AvailabilityStatus.SOUND_BLOCKED);
            soundBlocked.applyAllRules();
            expect(vi.getTimerCount()).toBe(0);
        });

        it("should still mute notification sounds, which could not play anyway", () => {
            const strategy = StatusStrategyFactory.createStrategy(AvailabilityStatus.SOUND_BLOCKED);

            expect(strategy.allowNotificationSound()).toBe(false);
        });
    });
    // Busy asks to allow desktop notifications, to warn about who wants to talk. It used to ask
    // whenever localStorage had no trace of a previous question, even with notifications granted.
    // The request itself belongs to the modal's button (a click of the member, as the browser requires): the strategy
    // never makes it. Once the browser denied, it will not ask again, so no "allow" button is offered: the help that
    // says how to unblock opens instead.
    describe("Busy asks to allow notifications", () => {
        const requestPermission = vi.fn();

        const busyIsPicked = (permission: NotificationPermission | "unsupported", lastRequest: string | null) => {
            if (permission === "unsupported") {
                vi.stubGlobal("Notification", undefined);
                Reflect.deleteProperty(globalThis, "Notification");
            } else {
                vi.stubGlobal("Notification", { permission, requestPermission });
            }
            vi.spyOn(localUserStore, "getLastNotificationPermissionRequest").mockReturnValue(lastRequest);
            vi.mocked(popupStore.addPopup).mockClear();
            vi.mocked(helpNotificationSettingsVisibleStore.set).mockClear();
            stampPermissionRequest.mockClear();
            requestPermission.mockClear();

            new BusyStatusStrategy().applyBasicRules();

            return {
                modal: vi.mocked(popupStore.addPopup).mock.calls.length > 0,
                help: vi.mocked(helpNotificationSettingsVisibleStore.set).mock.calls.some(([visible]) => visible),
            };
        };
        const threeWeeksAgo = () => new Date(Date.now() - 21 * 24 * 60 * 60 * 1000).toString();

        afterEach(() => {
            vi.unstubAllGlobals();
            vi.restoreAllMocks();
        });

        it("should not ask when notifications are already granted", () => {
            expect(busyIsPicked("granted", null)).toEqual({ modal: false, help: false });
        });

        it("should ask while the browser has not decided, with the modal whose button makes the request", () => {
            expect(busyIsPicked("default", new Date().toString())).toEqual({ modal: true, help: false });
            expect(requestPermission).not.toHaveBeenCalled();
        });

        it("should explain how to unblock, not offer an allow button, once notifications are denied", () => {
            expect(busyIsPicked("denied", null)).toEqual({ modal: false, help: true });
            expect(stampPermissionRequest).toHaveBeenCalledOnce();
            expect(requestPermission).not.toHaveBeenCalled();
        });

        it("should explain again only every two weeks once notifications are denied", () => {
            expect(busyIsPicked("denied", new Date().toString())).toEqual({ modal: false, help: false });
            expect(busyIsPicked("denied", threeWeeksAgo())).toEqual({ modal: false, help: true });
        });

        it("should ask nothing, and not throw, where the browser has no Notification API", () => {
            expect(busyIsPicked("unsupported", null)).toEqual({ modal: false, help: false });
            expect(stampPermissionRequest).not.toHaveBeenCalled();
        });
    });
    // After a wait in a status the member picked, the product asks whether they want to go back online. The wait is
    // the rule that triggered the question, and the question says which status it is about.
    describe("the question after a wait in a requested status", () => {
        beforeEach(() => {
            vi.useFakeTimers();
            vi.mocked(askToChangeStatus).mockClear();
        });
        afterEach(() => {
            vi.clearAllTimers();
        });

        it.each([
            [AvailabilityStatus.BUSY, 1],
            [AvailabilityStatus.BACK_IN_A_MOMENT, 1],
            [AvailabilityStatus.DO_NOT_DISTURB, 4],
        ] as const)("asks about status %s after %s hours, and not a second before", (status, hours) => {
            const strategy = StatusStrategyFactory.createStrategy(status);
            strategy.applyTimedRules();

            vi.advanceTimersByTime(hours * 60 * 60 * 1000 - 1);
            expect(askToChangeStatus).not.toHaveBeenCalled();

            vi.advanceTimersByTime(1);
            expect(askToChangeStatus).toHaveBeenCalledExactlyOnceWith(status);
        });

        it("does not ask once the status has changed", () => {
            const strategy = StatusStrategyFactory.createStrategy(AvailabilityStatus.BUSY);
            strategy.applyTimedRules();

            strategy.cleanTimedRules();
            vi.advanceTimersByTime(2 * 60 * 60 * 1000);

            expect(askToChangeStatus).not.toHaveBeenCalled();
        });

        it("takes down a question about the status that ended, so answering it cannot undo the new status", () => {
            const changer = new StatusChanger(StatusStrategyFactory, new BusyStatusStrategy());
            vi.mocked(closeChangeStatusConfirmationModal).mockClear();

            changer.changeStatusTo(AvailabilityStatus.DO_NOT_DISTURB);

            expect(closeChangeStatusConfirmationModal).toHaveBeenCalledOnce();
        });
    });
    describe("StatusStrategy", () => {
        it("should apply all basic rules pass in the constructor when you call applyBasicRules", () => {
            const rule1 = vi.fn();
            const rule2 = vi.fn();

            const rules: Array<() => void> = [rule1, rule2];

            const basicStatusStrategy = new BasicStatusStrategy(AvailabilityStatus.ONLINE, rules);

            // basicStatusStrategy.addRule(rules);

            basicStatusStrategy.applyBasicRules();

            expect(rule1).toHaveBeenCalledOnce();
            expect(rule2).toHaveBeenCalledOnce();
        });
        describe("test Timed Rules", () => {
            beforeEach(() => {
                // tell vitest we use mocked time
                vi.useFakeTimers();
            });
            it("should apply all timed rules pass in the constructor when you call applyTimedRules ", () => {
                const maxTime = 10000;
                const minTime = 1000;

                const rule1: TimedRules = {
                    applyIn: minTime,
                    rule: vi.fn(),
                };
                const rule2: TimedRules = {
                    applyIn: maxTime,
                    rule: vi.fn(),
                };

                const timedRules: Array<TimedRules> = [rule1, rule2];

                const basicStatusStrategy = new BasicStatusStrategy(AvailabilityStatus.ONLINE, [], timedRules);

                basicStatusStrategy.applyTimedRules();
                vi.advanceTimersToNextTimer();

                expect(rule1.rule).toHaveBeenCalledOnce();
                expect(rule2.rule).not.toHaveBeenCalledOnce();

                vi.advanceTimersToNextTimer();

                expect(rule1.rule).toHaveBeenCalledOnce();
                expect(rule2.rule).toHaveBeenCalledOnce();
            });
            it("should not apply rule when you call cleanTimedRules", () => {
                const time = 10000;

                const rule1: TimedRules = {
                    applyIn: time,
                    rule: vi.fn(),
                };

                const timedRules: Array<TimedRules> = [rule1];

                const basicStatusStrategy = new BasicStatusStrategy(AvailabilityStatus.ONLINE, [], timedRules);

                basicStatusStrategy.applyTimedRules();
                vi.advanceTimersByTime(time / 2);
                basicStatusStrategy.cleanTimedRules();
                vi.advanceTimersToNextTimer();

                expect(rule1.rule).not.toHaveBeenCalled();
            });
            it("should  apply all type of rule when you call applyAllRules", () => {
                const time = 10000;

                const rule = vi.fn();
                const timedRule: TimedRules = {
                    applyIn: time,
                    rule: vi.fn(),
                };

                const basicStatusStrategy = new BasicStatusStrategy(AvailabilityStatus.ONLINE, [rule], [timedRule]);

                basicStatusStrategy.applyAllRules();

                expect(rule).toHaveBeenCalled();
                expect(timedRule.rule).not.toHaveBeenCalled();

                vi.advanceTimersToNextTimer();

                expect(timedRule.rule).toHaveBeenCalled();
            });
        });
    });
});
