import { Command } from "commander";
import { hiddenAliasHelp } from "../../legacy-names.js";
import { commandGroup } from "../groups.js";
import { resolveFileParam } from "../utils/deployment.js";
import { resolveBodyParam, resolveLooseParam, resolveXmlBodyParam } from "../../utils.js";
import { sdkForProject } from "../../sdks.js";
import { appendQuery, formField, fromXml, part, pathValue, serverBase, simpleValue, toXml, type QueryPair } from "../../client.js";
import type { RequestParams } from "../../types.js";
import {
  actionRunner,
  commandDescriptions,
  cliConfig,
  parse,
  parseBool,
  parseInteger,
  parseNumber,
} from "../../parser.js";
import {
  confirmDestructive,
  promptForMissing,
  type PromptSpec,
  registerPromptSpecs,
} from "../../interactive.js";

export const quotesRanges = commandGroup("quotes-ranges")
  .description(
    commandDescriptions["quotesRanges"] ??
      `The counters quote numbers are drawn from.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const listSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200). A larger value is clamped rather than refused.", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0). Page with `page.total` and `page.hasMore`.", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. The column has to be one this entity has.", type: "string", required: false },
  { key: "active", option: "--active <active>", name: "active", description: "Only the ranges that are switched on (`true`) or off (`false`). Omitted lists both.", type: "boolean", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
quotesRanges
  .command(`list`)
  .description(`The counters quote numbers are drawn from. A market points at one by its \`code\`; the app seeds \`quote\` with the prefix \`ANG-\`. Every range is listed, switched off or not, unless \`active\` asks for one kind.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200). A larger value is clamped rather than refused.`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0). Page with \`page.total\` and \`page.hasMore\`.`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. The column has to be one this entity has.`)
  .option(
    `--active [value]`,
    `Only the ranges that are switched on (\`true\`) or off (\`false\`). Omitted lists both.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, active, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/number-ranges";
        const _query: QueryPair[] = [];
        if (limit !== undefined) {
          appendQuery(_query, "limit", limit, "form", true, false);
        }
        if (offset !== undefined) {
          appendQuery(_query, "offset", offset, "form", true, false);
        }
        if (order !== undefined) {
          appendQuery(_query, "order", order, "form", true, false);
        }
        if (active !== undefined) {
          appendQuery(_query, "active", active, "form", true, false);
        }
        const _payload: RequestParams = {};
        for (const _filter of filter as string[]) {
          const _eq = _filter.indexOf("=");
          if (_eq <= 0) {
            throw new Error(`--filter expects column=value, got "${_filter}"`);
          }
          _query.push([_filter.slice(0, _eq), _filter.slice(_eq + 1)]);
        }
        const _headers: Record<string, string> = {
          "accept": "application/json",
        };
        const _response = await _client.call(
          `get`,
          _apiPath,
          _headers,
          _payload,
          "json",
          _query,
        );
        parse(_response as Record<string, unknown>);
      },
    ),
  );
registerPromptSpecs(quotesRanges.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", description: "What a market points at to draw from this range. Unique per tenant; `quote` is the one this app seeds.", type: "string", required: true },
  { key: "active", option: "--active <active>", name: "active", description: "Whether quote numbers may be drawn from this range. True by default. A quote that would draw from an inactive range is refused with 422 `number_range_inactive` — never recreated or drawn from another range. Numbers already issued stay, and seeding never switches a range back on.", type: "boolean", required: false },
  { key: "counter", option: "--counter <counter>", name: "counter", description: "The last number drawn. The next draw adds `step` and stores the result, so a number is never handed out twice.", type: "integer", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "When the row was written, stamped by the database.", type: "string", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "The name per locale, keyed by locale code, e.g. `{\"de\": \"Angebotsnummern\", \"en\": \"Quote numbers\"}`. Falls back to `title` for a locale that is missing. A standard range created before names existed is given them by the next seed or draw; a name already there is never overwritten.", type: "object", required: false },
  { key: "nextNumber", option: "--next-number <next-number>", name: "next_number", description: "The number the next draw will issue, formatted with this range's prefix, digits and suffix. Written by the app on every write and every draw; what the Cockpit shows as the preview. Not writable.", type: "string", required: false },
  { key: "padding", option: "--padding <padding>", name: "padding", description: "How many digits the counter is padded to. 6 gives `000001`.", type: "integer", required: false },
  { key: "positionStep", option: "--position-step <position-step>", name: "position_step", description: "How far apart position numbers sit on a new quote — 10 leaves room to insert a line later without renumbering.", type: "integer", required: false },
  { key: "prefix", option: "--prefix <prefix>", name: "prefix", description: "Put in front of the counter — `ANG-` produces `ANG-000001`.", type: "string", required: false },
  { key: "step", option: "--step <step>", name: "step", description: "How far the counter moves per draw. 1 is consecutive; a larger step leaves gaps on purpose.", type: "integer", required: false },
  { key: "suffix", option: "--suffix <suffix>", name: "suffix", description: "Put after the counter. Empty on the standard range.", type: "string", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "The range's name, what a list and a breadcrumb show: the fallback for every locale `labels` does not carry. The standard `quote` range is named `Quote numbers`; a range of the merchant's own has none until they give it one, and a screen shows the code instead.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "When the row last changed, stamped by the app on every write.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
quotesRanges
  .command(`create`)
  .description(`Adds a counter, so one market can number its quotes differently from another. The code is unique per tenant.`)
  .option(`--code <code>`, `What a market points at to draw from this range. Unique per tenant; \`quote\` is the one this app seeds.`)
  .option(
    `--active [value]`,
    `Whether quote numbers may be drawn from this range. True by default. A quote that would draw from an inactive range is refused with 422 \`number_range_inactive\` — never recreated or drawn from another range. Numbers already issued stay, and seeding never switches a range back on.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--counter <counter>`, `The last number drawn. The next draw adds \`step\` and stores the result, so a number is never handed out twice.`, parseInteger)
  .option(`--created-at <created-at>`, `When the row was written, stamped by the database.`)
  .option(`--labels <labels>`, `The name per locale, keyed by locale code, e.g. \`{"de": "Angebotsnummern", "en": "Quote numbers"}\`. Falls back to \`title\` for a locale that is missing. A standard range created before names existed is given them by the next seed or draw; a name already there is never overwritten.`)
  .option(`--next-number <next-number>`, `The number the next draw will issue, formatted with this range's prefix, digits and suffix. Written by the app on every write and every draw; what the Cockpit shows as the preview. Not writable.`)
  .option(`--padding <padding>`, `How many digits the counter is padded to. 6 gives \`000001\`.`, parseInteger)
  .option(`--position-step <position-step>`, `How far apart position numbers sit on a new quote — 10 leaves room to insert a line later without renumbering.`, parseInteger)
  .option(`--prefix <prefix>`, `Put in front of the counter — \`ANG-\` produces \`ANG-000001\`.`)
  .option(`--step <step>`, `How far the counter moves per draw. 1 is consecutive; a larger step leaves gaps on purpose.`, parseInteger)
  .option(`--suffix <suffix>`, `Put after the counter. Empty on the standard range.`)
  .option(`--title <title>`, `The range's name, what a list and a breadcrumb show: the fallback for every locale \`labels\` does not carry. The standard \`quote\` range is named \`Quote numbers\`; a range of the merchant's own has none until they give it one, and a screen shows the code instead.`)
  .option(`--updated-at <updated-at>`, `When the row last changed, stamped by the app on every write.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, active, counter, createdAt, labels, nextNumber, padding, positionStep, prefix, step, suffix, title, updatedAt, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/number-ranges";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (active !== undefined) {
          _payload["active"] = active;
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (counter !== undefined) {
          _payload["counter"] = counter;
        }
        if (createdAt !== undefined) {
          _payload["created_at"] = createdAt;
        }
        if (labels !== undefined) {
          _payload["labels"] = resolveBodyParam(labels);
        }
        if (nextNumber !== undefined) {
          _payload["next_number"] = nextNumber;
        }
        if (padding !== undefined) {
          _payload["padding"] = padding;
        }
        if (positionStep !== undefined) {
          _payload["position_step"] = positionStep;
        }
        if (prefix !== undefined) {
          _payload["prefix"] = prefix;
        }
        if (step !== undefined) {
          _payload["step"] = step;
        }
        if (suffix !== undefined) {
          _payload["suffix"] = suffix;
        }
        if (title !== undefined) {
          _payload["title"] = title;
        }
        if (updatedAt !== undefined) {
          _payload["updated_at"] = updatedAt;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
        }
        const _response = await _client.call(
          `post`,
          _apiPath,
          _headers,
          _payload,
          "json",
          _query,
        );
        parse(_response as Record<string, unknown>);
      },
    ),
  );
registerPromptSpecs(quotesRanges.commands.at(-1)!, createSpecs, { method: "post" });
const defaultsSpecs: PromptSpec[] = [
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
quotesRanges
  .command(`defaults`)
  .description(`Creates the \`quote\` range if it is missing. Idempotent, and what an integration calls first — the install event does not reliably fire on a marketplace install. A range that exists is left as it is, so one a merchant switched off stays off.`)
  .option(`--body <body>`, `Request body`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        // The global --data is the documented body flag: let it satisfy the
        // required --body before promptForMissing() asks for it.
        if (cliConfig.data !== undefined) {
          (_options as Record<string, unknown>)["body"] ??= cliConfig.data;
        }
        const { body, idempotencyKey } = await promptForMissing(
          _options,
          defaultsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/number-ranges\/defaults";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (body !== undefined || cliConfig.data !== undefined) {
          Object.assign(_payload, resolveBodyParam(body ?? cliConfig.data));
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
        }
        const _response = await _client.call(
          `post`,
          _apiPath,
          _headers,
          _payload,
          "json",
          _query,
        );
        parse(_response as Record<string, unknown>);
      },
    ),
  );
registerPromptSpecs(quotesRanges.commands.at(-1)!, defaultsSpecs, { method: "post" });
const deleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The number range.", type: "string", required: true, resource: { listPath: "/quotes/number-ranges", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
quotesRanges
  .command(`delete`)
  .description(`Removes a counter that has drawn no number yet. One that has is refused with 409 \`range_in_use\`: a range that is gone comes back on the next draw at 0, and every number it then drew would already exist. Switch such a range off (\`active: false\`) instead.`)
  .option(`--id <id>`, `The number range.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          deleteSpecs,
          _command,
        );
        await confirmDestructive(`quotes-ranges delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/number-ranges\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
        }
        const _response = await _client.call(
          `delete`,
          _apiPath,
          _headers,
          _payload,
          "json",
          _query,
        );
        parse(_response as Record<string, unknown>);
      },
    ),
  );
registerPromptSpecs(quotesRanges.commands.at(-1)!, deleteSpecs, { method: "delete", destructive: true });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The number range.", type: "string", required: true, resource: { listPath: "/quotes/number-ranges", hasLimit: true } },
];
quotesRanges
  .command(`get`)
  .description(`Reads one counter, including where it currently stands.`)
  .option(`--id <id>`, `The number range.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/number-ranges\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "application/json",
        };
        const _response = await _client.call(
          `get`,
          _apiPath,
          _headers,
          _payload,
          "json",
          _query,
        );
        parse(_response as Record<string, unknown>);
      },
    ),
  );
registerPromptSpecs(quotesRanges.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The number range.", type: "string", required: true, resource: { listPath: "/quotes/number-ranges", hasLimit: true } },
  { key: "active", option: "--active <active>", name: "active", description: "Whether quote numbers may be drawn from this range. True by default. A quote that would draw from an inactive range is refused with 422 `number_range_inactive` — never recreated or drawn from another range. Numbers already issued stay, and seeding never switches a range back on.", type: "boolean", required: false },
  { key: "code", option: "--code <code>", name: "code", description: "What a market points at to draw from this range. Unique per tenant; `quote` is the one this app seeds.", type: "string", required: false },
  { key: "counter", option: "--counter <counter>", name: "counter", description: "The last number drawn. The next draw adds `step` and stores the result, so a number is never handed out twice.", type: "integer", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "When the row was written, stamped by the database.", type: "string", required: false },
  { key: "idBody", option: "--id-body <id-body>", name: "id_body", description: "The row's own id, generated by the database. A caller never sends one — it reads one back and puts it in the path of every later call.", type: "string", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "The name per locale, keyed by locale code, e.g. `{\"de\": \"Angebotsnummern\", \"en\": \"Quote numbers\"}`. Falls back to `title` for a locale that is missing. A standard range created before names existed is given them by the next seed or draw; a name already there is never overwritten.", type: "object", required: false },
  { key: "nextNumber", option: "--next-number <next-number>", name: "next_number", description: "The number the next draw will issue, formatted with this range's prefix, digits and suffix. Written by the app on every write and every draw; what the Cockpit shows as the preview. Not writable.", type: "string", required: false },
  { key: "padding", option: "--padding <padding>", name: "padding", description: "How many digits the counter is padded to. 6 gives `000001`.", type: "integer", required: false },
  { key: "positionStep", option: "--position-step <position-step>", name: "position_step", description: "How far apart position numbers sit on a new quote — 10 leaves room to insert a line later without renumbering.", type: "integer", required: false },
  { key: "prefix", option: "--prefix <prefix>", name: "prefix", description: "Put in front of the counter — `ANG-` produces `ANG-000001`.", type: "string", required: false },
  { key: "step", option: "--step <step>", name: "step", description: "How far the counter moves per draw. 1 is consecutive; a larger step leaves gaps on purpose.", type: "integer", required: false },
  { key: "suffix", option: "--suffix <suffix>", name: "suffix", description: "Put after the counter. Empty on the standard range.", type: "string", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "The range's name, what a list and a breadcrumb show: the fallback for every locale `labels` does not carry. The standard `quote` range is named `Quote numbers`; a range of the merchant's own has none until they give it one, and a screen shows the code instead.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "When the row last changed, stamped by the app on every write.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
quotesRanges
  .command(`update`)
  .description(`Changes a counter — its prefix, its padding, or the counter itself. A range that has drawn a number keeps its \`code\` (409 \`range_in_use\`). The counter only moves forward: a lower one would hand out numbers quotes already carry, so it is refused with 422 \`counter_rewind\`. A counter sent back as it stands is no change.`)
  .option(`--id <id>`, `The number range.`)
  .option(
    `--active [value]`,
    `Whether quote numbers may be drawn from this range. True by default. A quote that would draw from an inactive range is refused with 422 \`number_range_inactive\` — never recreated or drawn from another range. Numbers already issued stay, and seeding never switches a range back on.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--code <code>`, `What a market points at to draw from this range. Unique per tenant; \`quote\` is the one this app seeds.`)
  .option(`--counter <counter>`, `The last number drawn. The next draw adds \`step\` and stores the result, so a number is never handed out twice.`, parseInteger)
  .option(`--created-at <created-at>`, `When the row was written, stamped by the database.`)
  .option(`--id-body <id-body>`, `The row's own id, generated by the database. A caller never sends one — it reads one back and puts it in the path of every later call.`)
  .option(`--labels <labels>`, `The name per locale, keyed by locale code, e.g. \`{"de": "Angebotsnummern", "en": "Quote numbers"}\`. Falls back to \`title\` for a locale that is missing. A standard range created before names existed is given them by the next seed or draw; a name already there is never overwritten.`)
  .option(`--next-number <next-number>`, `The number the next draw will issue, formatted with this range's prefix, digits and suffix. Written by the app on every write and every draw; what the Cockpit shows as the preview. Not writable.`)
  .option(`--padding <padding>`, `How many digits the counter is padded to. 6 gives \`000001\`.`, parseInteger)
  .option(`--position-step <position-step>`, `How far apart position numbers sit on a new quote — 10 leaves room to insert a line later without renumbering.`, parseInteger)
  .option(`--prefix <prefix>`, `Put in front of the counter — \`ANG-\` produces \`ANG-000001\`.`)
  .option(`--step <step>`, `How far the counter moves per draw. 1 is consecutive; a larger step leaves gaps on purpose.`, parseInteger)
  .option(`--suffix <suffix>`, `Put after the counter. Empty on the standard range.`)
  .option(`--title <title>`, `The range's name, what a list and a breadcrumb show: the fallback for every locale \`labels\` does not carry. The standard \`quote\` range is named \`Quote numbers\`; a range of the merchant's own has none until they give it one, and a screen shows the code instead.`)
  .option(`--updated-at <updated-at>`, `When the row last changed, stamped by the app on every write.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, code, counter, createdAt, idBody, labels, nextNumber, padding, positionStep, prefix, step, suffix, title, updatedAt, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/number-ranges\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (active !== undefined) {
          _payload["active"] = active;
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (counter !== undefined) {
          _payload["counter"] = counter;
        }
        if (createdAt !== undefined) {
          _payload["created_at"] = createdAt;
        }
        if (idBody !== undefined) {
          _payload["id"] = idBody;
        }
        if (labels !== undefined) {
          _payload["labels"] = resolveBodyParam(labels);
        }
        if (nextNumber !== undefined) {
          _payload["next_number"] = nextNumber;
        }
        if (padding !== undefined) {
          _payload["padding"] = padding;
        }
        if (positionStep !== undefined) {
          _payload["position_step"] = positionStep;
        }
        if (prefix !== undefined) {
          _payload["prefix"] = prefix;
        }
        if (step !== undefined) {
          _payload["step"] = step;
        }
        if (suffix !== undefined) {
          _payload["suffix"] = suffix;
        }
        if (title !== undefined) {
          _payload["title"] = title;
        }
        if (updatedAt !== undefined) {
          _payload["updated_at"] = updatedAt;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
        }
        const _response = await _client.call(
          `put`,
          _apiPath,
          _headers,
          _payload,
          "json",
          _query,
        );
        parse(_response as Record<string, unknown>);
      },
    ),
  );
registerPromptSpecs(quotesRanges.commands.at(-1)!, updateSpecs, { method: "put" });
