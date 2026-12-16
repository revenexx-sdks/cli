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
  promptForMissing,
  type PromptSpec,
  registerPromptSpecs,
} from "../../interactive.js";

export const quotesPricing = commandGroup("quotes-pricing")
  .description(
    commandDescriptions["quotesPricing"] ??
      `What the merchant does: put prices and a deadline on a request. The designated override point for a tenant whose prices come out of an ERP.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const expireSpecs: PromptSpec[] = [
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
quotesPricing
  .command(`expire`)
  .description(`Moves every quote past its validity to expired. Runs on a schedule and on demand, and is idempotent — a quote already expired is not touched twice. Switching the sweep off does NOT soften the deadline: acceptance past \`valid_until\` is refused either way.`)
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
          expireSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/expire";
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
registerPromptSpecs(quotesPricing.commands.at(-1)!, expireSpecs, { method: "post" });
const syncFollowUpsSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "How many quotes of each kind this call settles at most. Default 25.", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
quotesPricing
  .command(`sync-follow-ups`)
  .description(`The follow-up backfill. Closes the open task of every decided or expired quote that still names one, and logs a task on the contact for every open quote whose follow-up customers does not know yet — one set before 1.2.0, or one whose task customers could not take at the time. An open task of the quote for that day is reused. Bounded (\`limit\`, default 25, at most 100 quotes of each kind per call) and idempotent: a settled quote is not selected again, so repeated calls work through the rest. It also closes the task an open quote still holds as a pending close — a follow-up cleared while customers could not close its task. One quote whose task keeps failing holds up no other; a customers app that does not answer, or a run past its time budget (8 s), stops it (\`stopped\`). The hourly expiry sweep runs it too.`)
  .option(`--limit <limit>`, `How many quotes of each kind this call settles at most. Default 25.`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, idempotencyKey } = await promptForMissing(
          _options,
          syncFollowUpsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/follow-ups\/sync";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (limit !== undefined) {
          _payload["limit"] = limit;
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
registerPromptSpecs(quotesPricing.commands.at(-1)!, syncFollowUpsSpecs, { method: "post" });
const removeItemSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The position.", type: "string", required: true },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
quotesPricing
  .command(`remove-item`)
  .description(`Removes one position while its quote is \`requested\` or \`in_review\`, and re-totals the quote. The last position stays: a quote with nothing on it is declined or rejected instead. A SALES USER needs \`revenexx.quotes.manage\` (403 \`permission_missing\` without it) and reaches only the quotes of the organizations in the data scope the gateway states for that key; any other quote is a 404, and a quote they open names a customer in that scope. They act as the seller, and the trail records them as \`rep:<code>\`.`)
  .option(`--id <id>`, `The position.`)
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
        const { id, body, idempotencyKey } = await promptForMissing(
          _options,
          removeItemSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/items\/{id}\/remove".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(quotesPricing.commands.at(-1)!, removeItemSpecs, { method: "post" });
const followUpSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The quote.", type: "string", required: true },
  { key: "assignee", option: "--assignee <assignee>", name: "assignee", description: "Who does the follow-up — a name or a sales-rep code. Carried onto the task in customers.", type: "string", required: false },
  { key: "followUpAt", option: "--follow-up-at <follow-up-at>", name: "follow_up_at", description: "The day, YYYY-MM-DD. `null` clears it.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
quotesPricing
  .command(`follow-up`)
  .description(`Sets or clears \`follow_up_at\` on an open quote and writes it to the internal trail. The buyer is not told; nothing happens on the day by itself. Where the quote names a contact, the follow-up is also a task with that due date on the contact in customers (\`follow_up_event_id\`), so the desk works one list of follow-ups and marks each done there. A task of this quote still open for the same day (and the same assignee, when one is named) is reused, so a retry logs nothing new; every other open task of the quote is closed, and a close that fails is named in the trail (\`close_failed_event_ids\`). Moving the day without an assignee keeps the one the task had. A new task is logged first: when customers refuses or cannot be reached, the quote is left as it was. A contact customers no longer knows keeps the day on the quote alone. Accepting the whole quote, declining, rejecting or expiring it closes the task. A SALES USER needs \`revenexx.quotes.manage\` (403 \`permission_missing\` without it) and reaches only the quotes of the organizations in the data scope the gateway states for that key; any other quote is a 404, and a quote they open names a customer in that scope. They act as the seller, and the trail records them as \`rep:<code>\`.`)
  .option(`--id <id>`, `The quote.`)
  .option(`--assignee <assignee>`, `Who does the follow-up — a name or a sales-rep code. Carried onto the task in customers.`)
  .option(`--follow-up-at <follow-up-at>`, `The day, YYYY-MM-DD. \`null\` clears it.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, assignee, followUpAt, idempotencyKey } = await promptForMissing(
          _options,
          followUpSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/quotes\/{id}\/follow-up".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (assignee !== undefined) {
          _payload["assignee"] = assignee;
        }
        if (followUpAt !== undefined) {
          _payload["follow_up_at"] = followUpAt;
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
registerPromptSpecs(quotesPricing.commands.at(-1)!, followUpSpecs, { method: "post" });
const addItemSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The quote.", type: "string", required: true },
  { key: "configuration", option: "--configuration <configuration>", name: "configuration", description: "What was configured on this line, in the configurator's vocabulary.", type: "object", required: false },
  { key: "discountPercent", option: "--discount-percent <discount-percent>", name: "discount_percent", description: "A discount on the list price instead of a quoted price.", type: "number", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The key this position has in the system that owns it. Left out on anything this shop raised itself.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every other system that knows this position, keyed by system name.", type: "object", required: false },
  { key: "leadTimeDays", option: "--lead-time-days <lead-time-days>", name: "lead_time_days", description: "Quoted delivery time in days.", type: "integer", required: false },
  { key: "listPrice", option: "--list-price <list-price>", name: "list_price", description: "The catalogue price per unit. Leave it out for a position that has none — that is what \"price on request\" is.", type: "number", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form data carried with the line.", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "What the position is called. Falls back to the SKU.", type: "string", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Sort order. Left out, positions are numbered in steps of ten.", type: "integer", required: false },
  { key: "priceReason", option: "--price-reason <price-reason>", name: "price_reason", description: "Why the price is what it is.", type: "string", required: false, enum: ["volume","competition","relationship","clearance","cost_change","other"] },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "The catalogue product, when the line names one.", type: "string", required: false },
  { key: "quantity", option: "--quantity <quantity>", name: "quantity", description: "How many units. 1 when left out.", type: "number", required: false },
  { key: "quotedPrice", option: "--quoted-price <quoted-price>", name: "quoted_price", description: "A negotiated price, when the caller already knows one. Normally set later, by pricing.", type: "number", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", description: "The article number. Free text.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said, kept as it said it: `{\"system\": …, \"etag\": …, \"raw\": {…}}`. The `etag` is what a write-back has to hand back in `If-Match`.", type: "object", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this position was last confirmed against its source.", type: "string", required: false },
  { key: "taxRate", option: "--tax-rate <tax-rate>", name: "tax_rate", description: "The rate in percent.", type: "number", required: false },
  { key: "unit", option: "--unit <unit>", name: "unit", description: "The unit the quantity is counted in.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
quotesPricing
  .command(`add-item`)
  .description(`Adds one position while the quote is \`requested\` or \`in_review\`. The line is the shape a quote's lines always take — the caller names the article (\`name\`, else \`sku\`, is required); this app does not read the catalogue. It goes in after the last position and the quote re-totals. A sent quote takes no new position: it changes by pricing it again, which leaves a revision. A SALES USER needs \`revenexx.quotes.manage\` (403 \`permission_missing\` without it) and reaches only the quotes of the organizations in the data scope the gateway states for that key; any other quote is a 404, and a quote they open names a customer in that scope. They act as the seller, and the trail records them as \`rep:<code>\`.`)
  .option(`--id <id>`, `The quote.`)
  .option(`--configuration <configuration>`, `What was configured on this line, in the configurator's vocabulary.`)
  .option(`--discount-percent <discount-percent>`, `A discount on the list price instead of a quoted price.`, parseNumber)
  .option(`--external-id <external-id>`, `The key this position has in the system that owns it. Left out on anything this shop raised itself.`)
  .option(`--external-refs <external-refs>`, `Every other system that knows this position, keyed by system name.`)
  .option(`--lead-time-days <lead-time-days>`, `Quoted delivery time in days.`, parseInteger)
  .option(`--list-price <list-price>`, `The catalogue price per unit. Leave it out for a position that has none — that is what "price on request" is.`, parseNumber)
  .option(`--metadata <metadata>`, `Free-form data carried with the line.`)
  .option(`--name <name>`, `What the position is called. Falls back to the SKU.`)
  .option(`--position <position>`, `Sort order. Left out, positions are numbered in steps of ten.`, parseInteger)
  .option(`--price-reason <price-reason>`, `Why the price is what it is.`)
  .option(`--product-id <product-id>`, `The catalogue product, when the line names one.`)
  .option(`--quantity <quantity>`, `How many units. 1 when left out.`, parseNumber)
  .option(`--quoted-price <quoted-price>`, `A negotiated price, when the caller already knows one. Normally set later, by pricing.`, parseNumber)
  .option(`--sku <sku>`, `The article number. Free text.`)
  .option(`--source-data <source-data>`, `What the source said, kept as it said it: \`{"system": …, "etag": …, "raw": {…}}\`. The \`etag\` is what a write-back has to hand back in \`If-Match\`.`)
  .option(`--source-synced-at <source-synced-at>`, `When this position was last confirmed against its source.`)
  .option(`--tax-rate <tax-rate>`, `The rate in percent.`, parseNumber)
  .option(`--unit <unit>`, `The unit the quantity is counted in.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, configuration, discountPercent, externalId, externalRefs, leadTimeDays, listPrice, metadata, name, position, priceReason, productId, quantity, quotedPrice, sku, sourceData, sourceSyncedAt, taxRate, unit, idempotencyKey } = await promptForMissing(
          _options,
          addItemSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/quotes\/{id}\/items".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (configuration !== undefined) {
          _payload["configuration"] = resolveBodyParam(configuration);
        }
        if (discountPercent !== undefined) {
          _payload["discount_percent"] = discountPercent;
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (leadTimeDays !== undefined) {
          _payload["lead_time_days"] = leadTimeDays;
        }
        if (listPrice !== undefined) {
          _payload["list_price"] = listPrice;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (priceReason !== undefined) {
          _payload["price_reason"] = priceReason;
        }
        if (productId !== undefined) {
          _payload["product_id"] = productId;
        }
        if (quantity !== undefined) {
          _payload["quantity"] = quantity;
        }
        if (quotedPrice !== undefined) {
          _payload["quoted_price"] = quotedPrice;
        }
        if (sku !== undefined) {
          _payload["sku"] = sku;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (taxRate !== undefined) {
          _payload["tax_rate"] = taxRate;
        }
        if (unit !== undefined) {
          _payload["unit"] = unit;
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
registerPromptSpecs(quotesPricing.commands.at(-1)!, addItemSpecs, { method: "post" });
const itemSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The quote.", type: "string", required: true },
  { key: "itemId", option: "--item-id <item-id>", name: "item_id", description: "The position.", type: "string", required: true },
  { key: "discountPercent", option: "--discount-percent <discount-percent>", name: "discount_percent", description: "The discount on the list price, in percent. Sets the negotiated price to the list price less this share; ignored when `quoted_price` is sent too. `null` clears both.", type: "number", required: false },
  { key: "effectiveDiscountPercent", option: "--effective-discount-percent <effective-discount-percent>", name: "effective_discount_percent", description: "The same as `discount_percent`, under the name of the discount the position counts at; ignored when `discount_percent` is sent too.", type: "number", required: false },
  { key: "leadTimeDays", option: "--lead-time-days <lead-time-days>", name: "lead_time_days", description: "Quoted delivery time in days.", type: "integer", required: false },
  { key: "priceReason", option: "--price-reason <price-reason>", name: "price_reason", description: "Why that price.", type: "string", required: false, enum: ["volume","competition","relationship","clearance","cost_change","other"] },
  { key: "quantity", option: "--quantity <quantity>", name: "quantity", description: "How many units the position is for.", type: "number", required: false },
  { key: "quotedPrice", option: "--quoted-price <quoted-price>", name: "quoted_price", description: "The negotiated price per unit, net. `null` falls back to the list price.", type: "number", required: false },
  { key: "unitPrice", option: "--unit-price <unit-price>", name: "unit_price", description: "The same as `quoted_price`, under the name of the price the position counts at; ignored when `quoted_price` is sent too.", type: "number", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
quotesPricing
  .command(`item`)
  .description(`The desk calculating line by line. Sets the quantity, the negotiated price (or the discount on the list price, which moves it), its reason and the lead time of one position, re-totals the line and the quote, and tells nobody: no event, no trail entry, no status change. Allowed while the quote is \`requested\` or \`in_review\`; the buyer learns of it when the quote is sent through \`POST /quotes/quotes/{id}/price\`. A sent quote keeps the figures the buyer holds: it is priced again through that route, which leaves a revision. A key left out keeps what it has; \`null\` clears it, and a position without a negotiated price counts at its list price. A SALES USER needs \`revenexx.quotes.price\` (403 \`permission_missing\` without it) and reaches only the quotes of the organizations in the data scope the gateway states for that key; any other quote is a 404.`)
  .option(`--id <id>`, `The quote.`)
  .option(`--item-id <item-id>`, `The position.`)
  .option(`--discount-percent <discount-percent>`, `The discount on the list price, in percent. Sets the negotiated price to the list price less this share; ignored when \`quoted_price\` is sent too. \`null\` clears both.`, parseNumber)
  .option(`--effective-discount-percent <effective-discount-percent>`, `The same as \`discount_percent\`, under the name of the discount the position counts at; ignored when \`discount_percent\` is sent too.`, parseNumber)
  .option(`--lead-time-days <lead-time-days>`, `Quoted delivery time in days.`, parseInteger)
  .option(`--price-reason <price-reason>`, `Why that price.`)
  .option(`--quantity <quantity>`, `How many units the position is for.`, parseNumber)
  .option(`--quoted-price <quoted-price>`, `The negotiated price per unit, net. \`null\` falls back to the list price.`, parseNumber)
  .option(`--unit-price <unit-price>`, `The same as \`quoted_price\`, under the name of the price the position counts at; ignored when \`quoted_price\` is sent too.`, parseNumber)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, itemId, discountPercent, effectiveDiscountPercent, leadTimeDays, priceReason, quantity, quotedPrice, unitPrice, idempotencyKey } = await promptForMissing(
          _options,
          itemSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/quotes\/{id}\/items\/{item_id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false))).replace("{item_id}", encodeURIComponent(simpleValue(itemId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (discountPercent !== undefined) {
          _payload["discount_percent"] = discountPercent;
        }
        if (effectiveDiscountPercent !== undefined) {
          _payload["effective_discount_percent"] = effectiveDiscountPercent;
        }
        if (leadTimeDays !== undefined) {
          _payload["lead_time_days"] = leadTimeDays;
        }
        if (priceReason !== undefined) {
          _payload["price_reason"] = priceReason;
        }
        if (quantity !== undefined) {
          _payload["quantity"] = quantity;
        }
        if (quotedPrice !== undefined) {
          _payload["quoted_price"] = quotedPrice;
        }
        if (unitPrice !== undefined) {
          _payload["unit_price"] = unitPrice;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
        }
        const _response = await _client.call(
          `patch`,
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
registerPromptSpecs(quotesPricing.commands.at(-1)!, itemSpecs, { method: "patch" });
const priceSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The quote.", type: "string", required: true },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The key this quote has in the system that owns it. Left out on anything this shop raised itself.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every other system that knows this quote, keyed by system name.", type: "object", required: false },
  { key: "items", option: "--items <items>", name: "items", description: "The positions to price. A position left out keeps what it has.", type: "object", required: false },
  { key: "sellerNote", option: "--seller-note <seller-note>", name: "seller_note", description: "What the customer reads with the quote.", type: "string", required: false },
  { key: "senderCountry", option: "--sender-country <sender-country>", name: "sender_country", description: "The country the goods are sent from, ISO 3166-1 alpha-2 (DE). It decides what the address lines frozen on this send print in capitals: a destination's capitalised fields when the quote goes abroad, none at home. Omit it and the request's market counts when its code is a country's code (de, at); otherwise nothing but the country line is in capitals. Used to print, never stored. Anything that is not a country's code is a 400.", type: "string", required: false },
  { key: "shippingAmount", option: "--shipping-amount <shipping-amount>", name: "shipping_amount", description: "Carriage quoted alongside the goods, net. It enters `grand_total` and the first order out of the quote.", type: "number", required: false },
  { key: "shippingTaxRate", option: "--shipping-tax-rate <shipping-tax-rate>", name: "shipping_tax_rate", description: "The rate carriage is taxed at, in percent (0–100).", type: "number", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said, kept as it said it: `{\"system\": …, \"etag\": …, \"raw\": {…}}`. The `etag` is what a write-back has to hand back in `If-Match`.", type: "object", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this quote was last confirmed against its source.", type: "string", required: false },
  { key: "validUntil", option: "--valid-until <valid-until>", name: "valid_until", description: "When the offer stops standing. Left out, the configured default validity is used.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
quotesPricing
  .command(`price`)
  .description(`The merchant's side of the desk, and THE designated override point of this app: a tenant whose prices come out of an ERP replaces this one capability at the gateway and keeps everything else. Sets a negotiated price per position, a validity, and the note the customer reads. Re-pricing a quote the buyer has already seen writes a new revision by default, so every round of a negotiation stays readable. A SALES USER needs \`revenexx.quotes.price\` (403 \`permission_missing\` without it) and reaches only the quotes of the organizations in the data scope the gateway states for that key; any other quote is a 404. Sending binds the discount limits: no position may be discounted above the tenant's central limit (setting \`max_discount_percent\`, 422 \`discount_above_limit\`), whoever sends it. A sales user is held to their own limit from their roles (\`discount_percent\`, never above the central one; the central one when they have none); above it they need \`revenexx.quotes.release\`, or a release granted for exactly the positions they send (\`POST /quotes/quotes/{id}/release-request\`), else 403 \`discount_release_required\` with the open release in \`details.release\`. A refused round writes nothing. Sending closes the quote's open releases: the one it went out under is \`used\`, any other \`lapsed\`.`)
  .option(`--id <id>`, `The quote.`)
  .option(`--external-id <external-id>`, `The key this quote has in the system that owns it. Left out on anything this shop raised itself.`)
  .option(`--external-refs <external-refs>`, `Every other system that knows this quote, keyed by system name.`)
  .option(`--items <items>`, `The positions to price. A position left out keeps what it has.`)
  .option(`--seller-note <seller-note>`, `What the customer reads with the quote.`)
  .option(`--sender-country <sender-country>`, `The country the goods are sent from, ISO 3166-1 alpha-2 (DE). It decides what the address lines frozen on this send print in capitals: a destination's capitalised fields when the quote goes abroad, none at home. Omit it and the request's market counts when its code is a country's code (de, at); otherwise nothing but the country line is in capitals. Used to print, never stored. Anything that is not a country's code is a 400.`)
  .option(`--shipping-amount <shipping-amount>`, `Carriage quoted alongside the goods, net. It enters \`grand_total\` and the first order out of the quote.`, parseNumber)
  .option(`--shipping-tax-rate <shipping-tax-rate>`, `The rate carriage is taxed at, in percent (0–100).`, parseNumber)
  .option(`--source-data <source-data>`, `What the source said, kept as it said it: \`{"system": …, "etag": …, "raw": {…}}\`. The \`etag\` is what a write-back has to hand back in \`If-Match\`.`)
  .option(`--source-synced-at <source-synced-at>`, `When this quote was last confirmed against its source.`)
  .option(`--valid-until <valid-until>`, `When the offer stops standing. Left out, the configured default validity is used.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, externalId, externalRefs, items, sellerNote, senderCountry, shippingAmount, shippingTaxRate, sourceData, sourceSyncedAt, validUntil, idempotencyKey } = await promptForMissing(
          _options,
          priceSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/quotes\/{id}\/price".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (items !== undefined) {
          _payload["items"] = resolveBodyParam(items);
        }
        if (sellerNote !== undefined) {
          _payload["seller_note"] = sellerNote;
        }
        if (senderCountry !== undefined) {
          _payload["sender_country"] = senderCountry;
        }
        if (shippingAmount !== undefined) {
          _payload["shipping_amount"] = shippingAmount;
        }
        if (shippingTaxRate !== undefined) {
          _payload["shipping_tax_rate"] = shippingTaxRate;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (validUntil !== undefined) {
          _payload["valid_until"] = validUntil;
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
registerPromptSpecs(quotesPricing.commands.at(-1)!, priceSpecs, { method: "post" });
const reviewSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The quote.", type: "string", required: true },
  { key: "ownerId", option: "--owner-id <owner-id>", name: "owner_id", description: "Who takes it. The caller when left out.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
quotesPricing
  .command(`review`)
  .description(`Claims a request: it moves out of the unattended queue and gets an owner, which is what a sales worklist filters by. A SALES USER needs \`revenexx.quotes.price\` (403 \`permission_missing\` without it) and reaches only the quotes of the organizations in the data scope the gateway states for that key; any other quote is a 404.`)
  .option(`--id <id>`, `The quote.`)
  .option(`--owner-id <owner-id>`, `Who takes it. The caller when left out.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, ownerId, idempotencyKey } = await promptForMissing(
          _options,
          reviewSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/quotes\/{id}\/review".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (ownerId !== undefined) {
          _payload["owner_id"] = ownerId;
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
registerPromptSpecs(quotesPricing.commands.at(-1)!, reviewSpecs, { method: "post" });
const remindSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The quote.", type: "string", required: true },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
quotesPricing
  .command(`remind`)
  .description(`Announces \`quote.expiring\` now, with \`manual: true\`, instead of waiting for the sweep — so whatever mails the expiry warning mails this too — and writes it to the trail the buyer reads. Only for a quote the buyer holds (\`quoted\`, \`partially_accepted\`). A SALES USER needs \`revenexx.quotes.manage\` (403 \`permission_missing\` without it) and reaches only the quotes of the organizations in the data scope the gateway states for that key; any other quote is a 404, and a quote they open names a customer in that scope. They act as the seller, and the trail records them as \`rep:<code>\`.`)
  .option(`--id <id>`, `The quote.`)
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
        const { id, body, idempotencyKey } = await promptForMissing(
          _options,
          remindSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/quotes\/{id}\/send-reminder".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(quotesPricing.commands.at(-1)!, remindSpecs, { method: "post" });
