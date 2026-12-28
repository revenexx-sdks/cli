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

export const campaignsAttribution = commandGroup("campaigns-attribution")
  .description(
    commandDescriptions["campaignsAttribution"] ??
      `The attribution ledger: one fact per order, campaign and touch, with first- and last-touch flags and linear and time-decay weights so a report can pick its model. Facts are never deleted; a return reduces the amount still credited. The sweep records what the owning apps keep to be read.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const listSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'.", type: "string", required: false },
  { key: "id", option: "--id <id>", name: "id", description: "Keep only rows whose `id` equals this.", type: "string", required: false },
  { key: "factKey", option: "--fact-key <fact-key>", name: "fact_key", description: "Keep only rows whose `fact_key` equals this.", type: "string", required: false },
  { key: "campaignId", option: "--campaign-id <campaign-id>", name: "campaign_id", description: "Keep only rows whose `campaign_id` equals this.", type: "string", required: false },
  { key: "orderId", option: "--order-id <order-id>", name: "order_id", description: "Keep only rows whose `order_id` equals this.", type: "string", required: false },
  { key: "orderNumber", option: "--order-number <order-number>", name: "order_number", description: "Keep only rows whose `order_number` equals this.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "Keep only rows whose `contact_id` equals this.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "Keep only rows whose `organization_id` equals this.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "Keep only rows whose `currency` equals this.", type: "string", required: false },
  { key: "market", option: "--market <market>", name: "market", description: "Keep only rows whose `market` equals this.", type: "string", required: false },
  { key: "touchKind", option: "--touch-kind <touch-kind>", name: "touch_kind", description: "Keep only rows whose `touch_kind` equals this.", type: "string", required: false },
  { key: "touchRef", option: "--touch-ref <touch-ref>", name: "touch_ref", description: "Keep only rows whose `touch_ref` equals this.", type: "string", required: false },
  { key: "variantId", option: "--variant-id <variant-id>", name: "variant_id", description: "Keep only rows whose `variant_id` equals this.", type: "string", required: false },
  { key: "isFirstTouch", option: "--is-first-touch <is-first-touch>", name: "is_first_touch", description: "Keep only rows whose `is_first_touch` equals this.", type: "string", required: false },
  { key: "isLastTouch", option: "--is-last-touch <is-last-touch>", name: "is_last_touch", description: "Keep only rows whose `is_last_touch` equals this.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
campaignsAttribution
  .command(`list`)
  .description(`The ledger. Filter \`?campaign_id=\`, \`?order_id=\`, \`?is_last_touch=true\`. Read-only: facts are written from orders, redemptions and touches.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'.`)
  .option(`--id <id>`, `Keep only rows whose \`id\` equals this.`)
  .option(`--fact-key <fact-key>`, `Keep only rows whose \`fact_key\` equals this.`)
  .option(`--campaign-id <campaign-id>`, `Keep only rows whose \`campaign_id\` equals this.`)
  .option(`--order-id <order-id>`, `Keep only rows whose \`order_id\` equals this.`)
  .option(`--order-number <order-number>`, `Keep only rows whose \`order_number\` equals this.`)
  .option(`--contact-id <contact-id>`, `Keep only rows whose \`contact_id\` equals this.`)
  .option(`--organization-id <organization-id>`, `Keep only rows whose \`organization_id\` equals this.`)
  .option(`--currency <currency>`, `Keep only rows whose \`currency\` equals this.`)
  .option(`--market <market>`, `Keep only rows whose \`market\` equals this.`)
  .option(`--touch-kind <touch-kind>`, `Keep only rows whose \`touch_kind\` equals this.`)
  .option(`--touch-ref <touch-ref>`, `Keep only rows whose \`touch_ref\` equals this.`)
  .option(`--variant-id <variant-id>`, `Keep only rows whose \`variant_id\` equals this.`)
  .option(`--is-first-touch <is-first-touch>`, `Keep only rows whose \`is_first_touch\` equals this.`)
  .option(`--is-last-touch <is-last-touch>`, `Keep only rows whose \`is_last_touch\` equals this.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, id, factKey, campaignId, orderId, orderNumber, contactId, organizationId, currency, market, touchKind, touchRef, variantId, isFirstTouch, isLastTouch, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/campaigns\/attribution-facts";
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
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (factKey !== undefined) {
          appendQuery(_query, "fact_key", factKey, "form", true, false);
        }
        if (campaignId !== undefined) {
          appendQuery(_query, "campaign_id", campaignId, "form", true, false);
        }
        if (orderId !== undefined) {
          appendQuery(_query, "order_id", orderId, "form", true, false);
        }
        if (orderNumber !== undefined) {
          appendQuery(_query, "order_number", orderNumber, "form", true, false);
        }
        if (contactId !== undefined) {
          appendQuery(_query, "contact_id", contactId, "form", true, false);
        }
        if (organizationId !== undefined) {
          appendQuery(_query, "organization_id", organizationId, "form", true, false);
        }
        if (currency !== undefined) {
          appendQuery(_query, "currency", currency, "form", true, false);
        }
        if (market !== undefined) {
          appendQuery(_query, "market", market, "form", true, false);
        }
        if (touchKind !== undefined) {
          appendQuery(_query, "touch_kind", touchKind, "form", true, false);
        }
        if (touchRef !== undefined) {
          appendQuery(_query, "touch_ref", touchRef, "form", true, false);
        }
        if (variantId !== undefined) {
          appendQuery(_query, "variant_id", variantId, "form", true, false);
        }
        if (isFirstTouch !== undefined) {
          appendQuery(_query, "is_first_touch", isFirstTouch, "form", true, false);
        }
        if (isLastTouch !== undefined) {
          appendQuery(_query, "is_last_touch", isLastTouch, "form", true, false);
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
registerPromptSpecs(campaignsAttribution.commands.at(-1)!, listSpecs, { method: "get" });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/campaigns/attribution-facts", hasLimit: true } },
];
campaignsAttribution
  .command(`get`)
  .description(`Returns one attribution fact: the order, the campaign, the touch that links them and the amount credited. An unknown id answers 404.`)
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
        const _apiPath = "\/campaigns\/attribution-facts\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(campaignsAttribution.commands.at(-1)!, getSpecs, { method: "get" });
const sweepSpecs: PromptSpec[] = [
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
campaignsAttribution
  .command(`sweep`)
  .description(`The hourly schedule, callable by hand: reads committed redemptions of attached promotions and orders placed in the last 48 hours from their apps, and records facts under the same keys the event handlers use. Also moves campaigns whose window opened or closed.`)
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
          sweepSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/campaigns\/attribution\/sweep";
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
registerPromptSpecs(campaignsAttribution.commands.at(-1)!, sweepSpecs, { method: "post" });
