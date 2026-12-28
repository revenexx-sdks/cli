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

export const reviewsReviews = commandGroup("reviews-reviews")
  .description(
    commandDescriptions["reviewsReviews"] ??
      `Product reviews: stars, title and text, the product and order they belong to, whether the purchase is verified, and the moderation state. Only published reviews reach the shop.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const listSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'.", type: "string", required: false },
  { key: "trashed", option: "--trashed <trashed>", name: "trashed", description: "`exclude` (default) leaves the trash out, `only` is the trash itself, `include` lists both.", type: "string", required: false, enum: ["exclude","only","include"] },
  { key: "q", option: "--q <q>", name: "q", description: "Search the title and the text of the reviews: case-insensitive, as a substring, 2 to 200 characters. Without `order` the matches come newest first; a search pages up to offset 1000.", type: "string", required: false },
  { key: "id", option: "--id <id>", name: "id", description: "Keep only rows whose `id` equals this.", type: "string", required: false },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "Keep only rows whose `product_id` equals this.", type: "string", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", description: "Keep only rows whose `sku` equals this.", type: "string", required: false },
  { key: "productName", option: "--product-name <product-name>", name: "product_name", description: "Keep only rows whose `product_name` equals this.", type: "string", required: false },
  { key: "orderId", option: "--order-id <order-id>", name: "order_id", description: "Keep only rows whose `order_id` equals this.", type: "string", required: false },
  { key: "orderNumber", option: "--order-number <order-number>", name: "order_number", description: "Keep only rows whose `order_number` equals this.", type: "string", required: false },
  { key: "requestId", option: "--request-id <request-id>", name: "request_id", description: "Keep only rows whose `request_id` equals this.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "Keep only rows whose `contact_id` equals this.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "Keep only rows whose `organization_id` equals this.", type: "string", required: false },
  { key: "rating", option: "--rating <rating>", name: "rating", description: "Keep only rows whose `rating` equals this.", type: "string", required: false },
  { key: "locale", option: "--locale <locale>", name: "locale", description: "Keep only rows whose `locale` equals this.", type: "string", required: false },
  { key: "market", option: "--market <market>", name: "market", description: "Keep only rows whose `market` equals this.", type: "string", required: false },
  { key: "verifiedPurchase", option: "--verified-purchase <verified-purchase>", name: "verified_purchase", description: "Keep only rows whose `verified_purchase` equals this.", type: "string", required: false },
  { key: "source", option: "--source <source>", name: "source", description: "Keep only rows whose `source` equals this.", type: "string", required: false },
  { key: "state", option: "--state <state>", name: "state", description: "Keep only rows whose `state` equals this.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "Keep only rows whose `external_id` equals this.", type: "string", required: false },
  { key: "trashBatch", option: "--trash-batch <trash-batch>", name: "trash_batch", description: "Keep only rows whose `trash_batch` equals this.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
reviewsReviews
  .command(`list`)
  .description(`Every review of this tenant in every state, without the trash unless \`trashed\` asks for it. Filter \`?state=pending\` for the moderation queue, \`?product_id=\`, \`?contact_id=\` (what the audiences rule reads), \`?rating=\`, \`?verified_purchase=true\`; every filter is an exact match. Free text and personal data are not filters (author_first_name, author_last_name, title, body, merchant_reply, rejection_reason, moderated_by, replied_by, deleted_by, deleted_by_id, purge_blocked_reason; refused with 400 \`unknown_filter\`): search the text with \`?q=\`.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'.`)
  .option(`--trashed <trashed>`, `\`exclude\` (default) leaves the trash out, \`only\` is the trash itself, \`include\` lists both.`)
  .option(`--q <q>`, `Search the title and the text of the reviews: case-insensitive, as a substring, 2 to 200 characters. Without \`order\` the matches come newest first; a search pages up to offset 1000.`)
  .option(`--id <id>`, `Keep only rows whose \`id\` equals this.`)
  .option(`--product-id <product-id>`, `Keep only rows whose \`product_id\` equals this.`)
  .option(`--sku <sku>`, `Keep only rows whose \`sku\` equals this.`)
  .option(`--product-name <product-name>`, `Keep only rows whose \`product_name\` equals this.`)
  .option(`--order-id <order-id>`, `Keep only rows whose \`order_id\` equals this.`)
  .option(`--order-number <order-number>`, `Keep only rows whose \`order_number\` equals this.`)
  .option(`--request-id <request-id>`, `Keep only rows whose \`request_id\` equals this.`)
  .option(`--contact-id <contact-id>`, `Keep only rows whose \`contact_id\` equals this.`)
  .option(`--organization-id <organization-id>`, `Keep only rows whose \`organization_id\` equals this.`)
  .option(`--rating <rating>`, `Keep only rows whose \`rating\` equals this.`)
  .option(`--locale <locale>`, `Keep only rows whose \`locale\` equals this.`)
  .option(`--market <market>`, `Keep only rows whose \`market\` equals this.`)
  .option(`--verified-purchase <verified-purchase>`, `Keep only rows whose \`verified_purchase\` equals this.`)
  .option(`--source <source>`, `Keep only rows whose \`source\` equals this.`)
  .option(`--state <state>`, `Keep only rows whose \`state\` equals this.`)
  .option(`--external-id <external-id>`, `Keep only rows whose \`external_id\` equals this.`)
  .option(`--trash-batch <trash-batch>`, `Keep only rows whose \`trash_batch\` equals this.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, trashed, q, id, productId, sku, productName, orderId, orderNumber, requestId, contactId, organizationId, rating, locale, market, verifiedPurchase, source, state, externalId, trashBatch, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/reviews\/reviews";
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
        if (trashed !== undefined) {
          appendQuery(_query, "trashed", trashed, "form", true, false);
        }
        if (q !== undefined) {
          appendQuery(_query, "q", q, "form", true, false);
        }
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (productId !== undefined) {
          appendQuery(_query, "product_id", productId, "form", true, false);
        }
        if (sku !== undefined) {
          appendQuery(_query, "sku", sku, "form", true, false);
        }
        if (productName !== undefined) {
          appendQuery(_query, "product_name", productName, "form", true, false);
        }
        if (orderId !== undefined) {
          appendQuery(_query, "order_id", orderId, "form", true, false);
        }
        if (orderNumber !== undefined) {
          appendQuery(_query, "order_number", orderNumber, "form", true, false);
        }
        if (requestId !== undefined) {
          appendQuery(_query, "request_id", requestId, "form", true, false);
        }
        if (contactId !== undefined) {
          appendQuery(_query, "contact_id", contactId, "form", true, false);
        }
        if (organizationId !== undefined) {
          appendQuery(_query, "organization_id", organizationId, "form", true, false);
        }
        if (rating !== undefined) {
          appendQuery(_query, "rating", rating, "form", true, false);
        }
        if (locale !== undefined) {
          appendQuery(_query, "locale", locale, "form", true, false);
        }
        if (market !== undefined) {
          appendQuery(_query, "market", market, "form", true, false);
        }
        if (verifiedPurchase !== undefined) {
          appendQuery(_query, "verified_purchase", verifiedPurchase, "form", true, false);
        }
        if (source !== undefined) {
          appendQuery(_query, "source", source, "form", true, false);
        }
        if (state !== undefined) {
          appendQuery(_query, "state", state, "form", true, false);
        }
        if (externalId !== undefined) {
          appendQuery(_query, "external_id", externalId, "form", true, false);
        }
        if (trashBatch !== undefined) {
          appendQuery(_query, "trash_batch", trashBatch, "form", true, false);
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
registerPromptSpecs(reviewsReviews.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "productId", option: "--product-id <product-id>", name: "product_id", type: "string", required: true },
  { key: "rating", option: "--rating <rating>", name: "rating", description: "Stars, a whole number from 1 to 5. A form may send it as text (\"4\").", type: "object", required: true },
  { key: "authorFirstName", option: "--author-first-name <author-first-name>", name: "author_first_name", type: "string", required: false },
  { key: "authorLastName", option: "--author-last-name <author-last-name>", name: "author_last_name", type: "string", required: false },
  { key: "body", option: "--body <body>", name: "body", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The key of this record in the system that leads it — a marketing tool, an ERP, an ad platform. Unique per tenant when set; an import matches on it.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this record, keyed by system name. `external_id` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document.", type: "object", required: false },
  { key: "locale", option: "--locale <locale>", name: "locale", type: "string", required: false },
  { key: "market", option: "--market <market>", name: "market", type: "string", required: false },
  { key: "orderId", option: "--order-id <order-id>", name: "order_id", type: "string", required: false },
  { key: "productName", option: "--product-name <product-name>", name: "product_name", type: "string", required: false },
  { key: "publishedAt", option: "--published-at <published-at>", name: "published_at", type: "string", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", type: "string", required: false },
  { key: "source", option: "--source <source>", name: "source", description: "Empty is `admin`.", type: "string", required: false, enum: ["admin","import"] },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When a sync last wrote this record from its source system. Null for a record only ever kept here.", type: "string", required: false },
  { key: "state", option: "--state <state>", name: "state", description: "Empty is `pending`.", type: "string", required: false, enum: ["pending","published"] },
  { key: "title", option: "--title <title>", name: "title", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "The source system's own view of the record as the last sync saw it, kept for reconciliation. Nothing in this app reads it.", type: "object", required: false },
];
reviewsReviews
  .command(`create`)
  .description(`For reviews collected elsewhere. The purchase is verified only when \`order_id\` and \`contact_id\` name a completed order of that contact holding the product — never because a caller says so.`)
  .option(`--product-id <product-id>`, ``)
  .option(`--rating <rating>`, `Stars, a whole number from 1 to 5. A form may send it as text ("4").`)
  .option(`--author-first-name <author-first-name>`, ``)
  .option(`--author-last-name <author-last-name>`, ``)
  .option(`--body <body>`, ``)
  .option(`--contact-id <contact-id>`, ``)
  .option(`--external-id <external-id>`, `The key of this record in the system that leads it — a marketing tool, an ERP, an ad platform. Unique per tenant when set; an import matches on it.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this record, keyed by system name. \`external_id\` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document.`)
  .option(`--locale <locale>`, ``)
  .option(`--market <market>`, ``)
  .option(`--order-id <order-id>`, ``)
  .option(`--product-name <product-name>`, ``)
  .option(`--published-at <published-at>`, ``)
  .option(`--sku <sku>`, ``)
  .option(`--source <source>`, `Empty is \`admin\`.`)
  .option(`--source-synced-at <source-synced-at>`, `When a sync last wrote this record from its source system. Null for a record only ever kept here.`)
  .option(`--state <state>`, `Empty is \`pending\`.`)
  .option(`--title <title>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .option(`--source-data <source-data>`, `The source system's own view of the record as the last sync saw it, kept for reconciliation. Nothing in this app reads it.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { productId, rating, authorFirstName, authorLastName, body, contactId, externalId, externalRefs, locale, market, orderId, productName, publishedAt, sku, source, sourceSyncedAt, state, title, idempotencyKey, sourceData } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/reviews\/reviews";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (authorFirstName !== undefined) {
          _payload["author_first_name"] = authorFirstName;
        }
        if (authorLastName !== undefined) {
          _payload["author_last_name"] = authorLastName;
        }
        if (body !== undefined) {
          _payload["body"] = body;
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (locale !== undefined) {
          _payload["locale"] = locale;
        }
        if (market !== undefined) {
          _payload["market"] = market;
        }
        if (orderId !== undefined) {
          _payload["order_id"] = orderId;
        }
        if (productId !== undefined) {
          _payload["product_id"] = productId;
        }
        if (productName !== undefined) {
          _payload["product_name"] = productName;
        }
        if (publishedAt !== undefined) {
          _payload["published_at"] = publishedAt;
        }
        if (rating !== undefined) {
          _payload["rating"] = resolveLooseParam(rating);
        }
        if (sku !== undefined) {
          _payload["sku"] = sku;
        }
        if (source !== undefined) {
          _payload["source"] = source;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (state !== undefined) {
          _payload["state"] = state;
        }
        if (title !== undefined) {
          _payload["title"] = title;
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
registerPromptSpecs(reviewsReviews.commands.at(-1)!, createSpecs, { method: "post" });
const backfillProductsSpecs: PromptSpec[] = [
  { key: "after", option: "--after <after>", name: "after", description: "The `next_after` of the previous call; leave out to start at the beginning.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Reviews to look at in this call (default 500).", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
reviewsReviews
  .command(`backfill-products`)
  .description(`Deprecated: the hourly job and \`POST /reviews/maintenance/run\` do the same; this route stays until 2.0. Looks at the next \`limit\` reviews (default 500, by id after \`after\`) that miss \`sku\` or \`product_name\`, looks their products up from products in batches of 500 (\`POST /v1/products/labels\`) and fills what is missing; a value already there is kept, and a product the catalogue holds no name for leaves \`product_name\` empty rather than storing its SKU as one. Idempotent; only a filled review is written, and its \`updated_at\` moves. Continue with \`after: next_after\` until \`done\` is true: a review that cannot be named never holds back the ones behind it. Counts: \`updated\` reviews filled, \`unresolved\` reviews of a product the catalogue does not know, \`unnamed\` reviews whose product has no name to add, \`unanswered\` reviews whose lookup got no answer (not passed by \`next_after\`, so a retry asks again). The hourly job and \`POST /reviews/maintenance/run\` do the same for up to 2000 reviews per run.`)
  .option(`--after <after>`, `The \`next_after\` of the previous call; leave out to start at the beginning.`)
  .option(`--limit <limit>`, `Reviews to look at in this call (default 500).`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { after, limit, idempotencyKey } = await promptForMissing(
          _options,
          backfillProductsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/reviews\/reviews\/backfill-products";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (after !== undefined) {
          _payload["after"] = after;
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
registerPromptSpecs(reviewsReviews.commands.at(-1)!, backfillProductsSpecs, { method: "post" });
const emptyTrashSpecs: PromptSpec[] = [
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
reviewsReviews
  .command(`empty-trash`)
  .description(`Every review in the trash is deleted for good on its own terms. One that something still blocks stays in the trash and is named with its reason, so a partial success says exactly what remained. Not for a storefront contact.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { idempotencyKey } = await promptForMissing(
          _options,
          emptyTrashSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/reviews\/reviews\/trash\/empty";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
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
registerPromptSpecs(reviewsReviews.commands.at(-1)!, emptyTrashSpecs, { method: "post" });
const purgeSpecs: PromptSpec[] = [
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
reviewsReviews
  .command(`purge`)
  .description(`What the nightly purge does, callable by hand: every review in the trash for longer than the tenant trash retention (90 days unless the tenant set another) is deleted for good through the same rules as a second delete. A blocked one stays and carries its reason. When the retention cannot be read, nothing is deleted. Also the cron schedule.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { idempotencyKey } = await promptForMissing(
          _options,
          purgeSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/reviews\/reviews\/trash\/purge";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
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
registerPromptSpecs(reviewsReviews.commands.at(-1)!, purgeSpecs, { method: "post" });
const deleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/reviews/reviews", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
reviewsReviews
  .command(`delete`)
  .description(`The first DELETE moves the review into the trash: it stays, with everything hanging off it, and counts nowhere until it is restored. Any review may go in, published or not; while it is in the trash it leaves the product page and the figures, which are recomputed. A DELETE on a review already in the trash deletes it for good — refused while something still needs it, and not for a storefront contact.`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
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
        await confirmDestructive(`reviews-reviews delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/reviews\/reviews\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(reviewsReviews.commands.at(-1)!, deleteSpecs, { method: "delete", destructive: true });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/reviews/reviews", hasLimit: true } },
];
reviewsReviews
  .command(`get`)
  .description(`Returns one review in any state, with its moderation data, the merchant reply and its author. A review in the trash is still returned, with \`deleted_at\` set. An unknown id answers 404.`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/reviews\/reviews\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(reviewsReviews.commands.at(-1)!, getSpecs, { method: "get" });
const restoreSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/reviews/reviews", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
reviewsReviews
  .command(`restore`)
  .description(`Clears the trash marks on the review. Its parts were never touched, so they come back with it, in the state it was in. The same right as deleting.`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          restoreSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/reviews\/reviews\/{id}\/restore".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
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
registerPromptSpecs(reviewsReviews.commands.at(-1)!, restoreSpecs, { method: "post" });
