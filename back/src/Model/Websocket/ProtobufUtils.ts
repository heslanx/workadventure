import type { ItemEventMessage, PointMessage, PositionMessage } from "@workadventure/messages";
import { PositionMessage_Direction } from "@workadventure/messages";
import type { ItemEventMessageInterface } from "../../Model/Websocket/ItemEventMessage";
import type { PositionInterface } from "../../Model/PositionInterface";
import type { PointInterface } from "./PointInterface";

export class ProtobufUtils {
    public static toPositionMessage(point: PointInterface): PositionMessage {
        let direction: PositionMessage_Direction;
        switch (point.direction) {
            case "up":
                direction = PositionMessage_Direction.UP;
                break;
            case "down":
                direction = PositionMessage_Direction.DOWN;
                break;
            case "left":
                direction = PositionMessage_Direction.LEFT;
                break;
            case "right":
                direction = PositionMessage_Direction.RIGHT;
                break;
            default:
                throw new Error("unexpected direction");
        }

        return {
            ...point,
            direction,
        };
    }

    public static toPointInterface(position: PositionMessage): PointInterface {
        let direction: string;
        switch (position.direction) {
            case PositionMessage_Direction.UP:
                direction = "up";
                break;
            case PositionMessage_Direction.DOWN:
                direction = "down";
                break;
            case PositionMessage_Direction.LEFT:
                direction = "left";
                break;
            case PositionMessage_Direction.RIGHT:
                direction = "right";
                break;
            default:
                throw new Error("Unexpected direction");
        }

        // sending to all clients in room except sender
        return {
            ...position,
            direction,
        };
    }

    public static toPointMessage(point: PositionInterface): PointMessage {
        return {
            x: Math.floor(point.x),
            y: Math.floor(point.y),
        };
    }

    private static parseJsonField(raw: string, fieldName: string, itemId: number): unknown {
        try {
            return JSON.parse(raw);
        } catch (err: unknown) {
            console.warn(`Invalid JSON in ItemEventMessage.${fieldName} for itemId ${itemId}:`, err);
            return undefined;
        }
    }

    public static toItemEvent(itemEventMessage: ItemEventMessage): ItemEventMessageInterface {
        return {
            itemId: itemEventMessage.itemId,
            event: itemEventMessage.event,
            parameters: ProtobufUtils.parseJsonField(
                itemEventMessage.parametersJson,
                "parametersJson",
                itemEventMessage.itemId,
            ),
            state: ProtobufUtils.parseJsonField(itemEventMessage.stateJson, "stateJson", itemEventMessage.itemId),
        };
    }

    public static toItemEventProtobuf(itemEvent: ItemEventMessageInterface): ItemEventMessage {
        return {
            itemId: itemEvent.itemId,
            event: itemEvent.event,
            parametersJson: JSON.stringify(itemEvent.parameters),
            stateJson: JSON.stringify(itemEvent.state),
        };
    }
}
