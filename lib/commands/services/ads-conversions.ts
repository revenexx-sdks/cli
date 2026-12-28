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

export const adsConversions = commandGroup("ads-conversions")
  .description(
    commandDescriptions["adsConversions"] ??
      `Orders from an ad click, recorded per rule: ready to send when the visitor allowed ad tracking, skipped when not. This app sends them, or a partner's workflow does and reports back.`,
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
  { key: "ruleId", option: "--rule-id <rule-id>", name: "rule_id", description: "Keep only rows whose `rule_id` equals this.", type: "string", required: false },
  { key: "adAccountId", option: "--ad-account-id <ad-account-id>", name: "ad_account_id", description: "Keep only rows whose `ad_account_id` equals this.", type: "string", required: false },
  { key: "eventKey", option: "--event-key <event-key>", name: "event_key", description: "Keep only rows whose `event_key` equals this.", type: "string", required: false },
  { key: "event", option: "--event <event>", name: "event", description: "Keep only rows whose `event` equals this.", type: "string", required: false },
  { key: "platform", option: "--platform <platform>", name: "platform", description: "Keep only rows whose `platform` equals this.", type: "string", required: false },
  { key: "sourceRef", option: "--source-ref <source-ref>", name: "source_ref", description: "Keep only rows whose `source_ref` equals this.", type: "string", required: false },
  { key: "orderId", option: "--order-id <order-id>", name: "order_id", description: "Keep only rows whose `order_id` equals this.", type: "string", required: false },
  { key: "clickId", option: "--click-id <click-id>", name: "click_id", description: "Keep only rows whose `click_id` equals this.", type: "string", required: false },
  { key: "clickIdKind", option: "--click-id-kind <click-id-kind>", name: "click_id_kind", description: "Keep only rows whose `click_id_kind` equals this.", type: "string", required: false },
  { key: "hashedEmail", option: "--hashed-email <hashed-email>", name: "hashed_email", description: "Keep only rows whose `hashed_email` equals this.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "Keep only rows whose `currency` equals this.", type: "string", required: false },
  { key: "state", option: "--state <state>", name: "state", description: "Keep only rows whose `state` equals this.", type: "string", required: false },
  { key: "attempts", option: "--attempts <attempts>", name: "attempts", description: "Keep only rows whose `attempts` equals this.", type: "string", required: false },
  { key: "externalRef", option: "--external-ref <external-ref>", name: "external_ref", description: "Keep only rows whose `external_ref` equals this.", type: "string", required: false },
  { key: "lastError", option: "--last-error <last-error>", name: "last_error", description: "Keep only rows whose `last_error` equals this.", type: "string", required: false },
  { key: "pageUrl", option: "--page-url <page-url>", name: "page_url", description: "Keep only rows whose `page_url` equals this.", type: "string", required: false },
  { key: "clientUserAgent", option: "--client-user-agent <client-user-agent>", name: "client_user_agent", description: "Keep only rows whose `client_user_agent` equals this.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
adsConversions
  .command(`list`)
  .description(`The workflow reads \`?state=ready\`; filter also \`?order_id=\`, \`?rule_id=\`, \`?platform=\`.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'.`)
  .option(`--id <id>`, `Keep only rows whose \`id\` equals this.`)
  .option(`--rule-id <rule-id>`, `Keep only rows whose \`rule_id\` equals this.`)
  .option(`--ad-account-id <ad-account-id>`, `Keep only rows whose \`ad_account_id\` equals this.`)
  .option(`--event-key <event-key>`, `Keep only rows whose \`event_key\` equals this.`)
  .option(`--event <event>`, `Keep only rows whose \`event\` equals this.`)
  .option(`--platform <platform>`, `Keep only rows whose \`platform\` equals this.`)
  .option(`--source-ref <source-ref>`, `Keep only rows whose \`source_ref\` equals this.`)
  .option(`--order-id <order-id>`, `Keep only rows whose \`order_id\` equals this.`)
  .option(`--click-id <click-id>`, `Keep only rows whose \`click_id\` equals this.`)
  .option(`--click-id-kind <click-id-kind>`, `Keep only rows whose \`click_id_kind\` equals this.`)
  .option(`--hashed-email <hashed-email>`, `Keep only rows whose \`hashed_email\` equals this.`)
  .option(`--currency <currency>`, `Keep only rows whose \`currency\` equals this.`)
  .option(`--state <state>`, `Keep only rows whose \`state\` equals this.`)
  .option(`--attempts <attempts>`, `Keep only rows whose \`attempts\` equals this.`)
  .option(`--external-ref <external-ref>`, `Keep only rows whose \`external_ref\` equals this.`)
  .option(`--last-error <last-error>`, `Keep only rows whose \`last_error\` equals this.`)
  .option(`--page-url <page-url>`, `Keep only rows whose \`page_url\` equals this.`)
  .option(`--client-user-agent <client-user-agent>`, `Keep only rows whose \`client_user_agent\` equals this.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, id, ruleId, adAccountId, eventKey, event, platform, sourceRef, orderId, clickId, clickIdKind, hashedEmail, currency, state, attempts, externalRef, lastError, pageUrl, clientUserAgent, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/conversions";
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
        if (ruleId !== undefined) {
          appendQuery(_query, "rule_id", ruleId, "form", true, false);
        }
        if (adAccountId !== undefined) {
          appendQuery(_query, "ad_account_id", adAccountId, "form", true, false);
        }
        if (eventKey !== undefined) {
          appendQuery(_query, "event_key", eventKey, "form", true, false);
        }
        if (event !== undefined) {
          appendQuery(_query, "event", event, "form", true, false);
        }
        if (platform !== undefined) {
          appendQuery(_query, "platform", platform, "form", true, false);
        }
        if (sourceRef !== undefined) {
          appendQuery(_query, "source_ref", sourceRef, "form", true, false);
        }
        if (orderId !== undefined) {
          appendQuery(_query, "order_id", orderId, "form", true, false);
        }
        if (clickId !== undefined) {
          appendQuery(_query, "click_id", clickId, "form", true, false);
        }
        if (clickIdKind !== undefined) {
          appendQuery(_query, "click_id_kind", clickIdKind, "form", true, false);
        }
        if (hashedEmail !== undefined) {
          appendQuery(_query, "hashed_email", hashedEmail, "form", true, false);
        }
        if (pageUrl !== undefined) {
          appendQuery(_query, "page_url", pageUrl, "form", true, false);
        }
        if (clientUserAgent !== undefined) {
          appendQuery(_query, "client_user_agent", clientUserAgent, "form", true, false);
        }
        if (currency !== undefined) {
          appendQuery(_query, "currency", currency, "form", true, false);
        }
        if (state !== undefined) {
          appendQuery(_query, "state", state, "form", true, false);
        }
        if (attempts !== undefined) {
          appendQuery(_query, "attempts", attempts, "form", true, false);
        }
        if (externalRef !== undefined) {
          appendQuery(_query, "external_ref", externalRef, "form", true, false);
        }
        if (lastError !== undefined) {
          appendQuery(_query, "last_error", lastError, "form", true, false);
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
registerPromptSpecs(adsConversions.commands.at(-1)!, listSpecs, { method: "get" });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/conversions", hasLimit: true } },
];
adsConversions
  .command(`get`)
  .description(`Returns one recorded conversion with its state, value and send attempts. The click id and the hashed e-mail address are kept only when the visitor consented. An unknown id answers 404.`)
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
        const _apiPath = "\/ads\/conversions\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(adsConversions.commands.at(-1)!, getSpecs, { method: "get" });
const resultSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/conversions", hasLimit: true } },
  { key: "error", option: "--error <error>", name: "error", type: "string", required: false },
  { key: "externalRef", option: "--external-ref <external-ref>", name: "external_ref", type: "string", required: false },
  { key: "ok", option: "--ok <ok>", name: "ok", type: "boolean", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
adsConversions
  .command(`result`)
  .description(`Records the outcome of a send, as reported by the connector workflow. With \`ok: false\` or an \`error\` the conversion becomes \`failed\`, otherwise \`sent\`; both count as an attempt. A conversion already \`sent\` is answered unchanged. One recorded without consent is refused with 409 \`not_sendable\`.`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
  .option(`--error <error>`, ``)
  .option(`--external-ref <external-ref>`, ``)
  .option(
    `--ok [value]`,
    ``,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, error, externalRef, ok, idempotencyKey } = await promptForMissing(
          _options,
          resultSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/conversions\/{id}\/result".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (error !== undefined) {
          _payload["error"] = error;
        }
        if (externalRef !== undefined) {
          _payload["external_ref"] = externalRef;
        }
        if (ok !== undefined) {
          _payload["ok"] = ok;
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
registerPromptSpecs(adsConversions.commands.at(-1)!, resultSpecs, { method: "post" });
const retrySpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/conversions", hasLimit: true } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
adsConversions
  .command(`retry`)
  .description(`Sets a \`failed\` conversion back to \`ready\` and announces it again for the connector workflow. Nothing is announced while the ad account is in the trash. A conversion in any other state is refused with 409 \`not_failed\`.`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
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
          retrySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/conversions\/{id}\/retry".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(adsConversions.commands.at(-1)!, retrySpecs, { method: "post" });
