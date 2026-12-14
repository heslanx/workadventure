// Writes the analytics catalog (AnalyticsEventCatalog.ts) as the JSON the Rust server embeds: per event name, the
// source it is signed with, the JSON Schema of its properties (and of the open properties of a timed event), which
// the server checks a front's report against as the pusher does with the zod schemas, and, for timed events, how the
// interval is opened and emitted.
import { zodToJsonSchema } from "zod-to-json-schema";
import { ANALYTICS_EVENTS } from "../../libs/messages/src/JsonMessages/AnalyticsEventCatalog";

// passthrough, as the pusher's envelope parses them: properties the catalog does not name are kept.
const schema = (properties: { passthrough(): Parameters<typeof zodToJsonSchema>[0] }) =>
    zodToJsonSchema(properties.passthrough(), { $refStrategy: "none" });

const out: Record<string, unknown> = {};
for (const [name, d] of Object.entries(ANALYTICS_EVENTS) as [string, Record<string, any>][]) {
    out[name] = {
        source: d.source,
        properties: schema(d.properties),
        ...("openProperties" in d
            ? {
                  openProperties: schema(d.openProperties),
                  openableBy: d.openableBy,
                  opensWith: d.opensWith ?? null,
                  minDurationMs: d.minDurationMs,
                  intervalFields: d.intervalFields,
              }
            : {}),
    };
}
// Descriptions are for the admin's documentation; the server only needs the shapes.
const shapes = (key: string, value: unknown) => (key === "description" || key === "$schema" ? undefined : value);
process.stdout.write(JSON.stringify(out, shapes, 1) + "\n");
