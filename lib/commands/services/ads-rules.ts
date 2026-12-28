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

export const adsRules = commandGroup("ads-rules")
  .description(
    commandDescriptions["adsRules"] ??
      `Which event is reported to which ad account, with which value and under which consent purpose.`,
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
  { key: "adAccountId", option: "--ad-account-id <ad-account-id>", name: "ad_account_id", description: "Keep only rows whose `ad_account_id` equals this.", type: "string", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "Keep only rows whose `name` equals this.", type: "string", required: false },
  { key: "event", option: "--event <event>", name: "event", description: "Keep only rows whose `event` equals this.", type: "string", required: false },
  { key: "valueSource", option: "--value-source <value-source>", name: "value_source", description: "Keep only rows whose `value_source` equals this.", type: "string", required: false },
  { key: "externalConversionRef", option: "--external-conversion-ref <external-conversion-ref>", name: "external_conversion_ref", description: "Keep only rows whose `external_conversion_ref` equals this.", type: "string", required: false },
  { key: "consentPurpose", option: "--consent-purpose <consent-purpose>", name: "consent_purpose", description: "Keep only rows whose `consent_purpose` equals this.", type: "string", required: false },
  { key: "active", option: "--active <active>", name: "active", description: "Keep only rows whose `active` equals this.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
adsRules
  .command(`list`)
  .description(`Filter \`?ad_account_id=\`, \`?event=\`, \`?active=true\`.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'.`)
  .option(`--id <id>`, `Keep only rows whose \`id\` equals this.`)
  .option(`--ad-account-id <ad-account-id>`, `Keep only rows whose \`ad_account_id\` equals this.`)
  .option(`--name <name>`, `Keep only rows whose \`name\` equals this.`)
  .option(`--event <event>`, `Keep only rows whose \`event\` equals this.`)
  .option(`--value-source <value-source>`, `Keep only rows whose \`value_source\` equals this.`)
  .option(`--external-conversion-ref <external-conversion-ref>`, `Keep only rows whose \`external_conversion_ref\` equals this.`)
  .option(`--consent-purpose <consent-purpose>`, `Keep only rows whose \`consent_purpose\` equals this.`)
  .option(`--active <active>`, `Keep only rows whose \`active\` equals this.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, id, adAccountId, name, event, valueSource, externalConversionRef, consentPurpose, active, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/conversion-rules";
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
        if (adAccountId !== undefined) {
          appendQuery(_query, "ad_account_id", adAccountId, "form", true, false);
        }
        if (name !== undefined) {
          appendQuery(_query, "name", name, "form", true, false);
        }
        if (event !== undefined) {
          appendQuery(_query, "event", event, "form", true, false);
        }
        if (valueSource !== undefined) {
          appendQuery(_query, "value_source", valueSource, "form", true, false);
        }
        if (externalConversionRef !== undefined) {
          appendQuery(_query, "external_conversion_ref", externalConversionRef, "form", true, false);
        }
        if (consentPurpose !== undefined) {
          appendQuery(_query, "consent_purpose", consentPurpose, "form", true, false);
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
registerPromptSpecs(adsRules.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "adAccountId", option: "--ad-account-id <ad-account-id>", name: "ad_account_id", description: "The ad account this row belongs to.", type: "string", required: true },
  { key: "event", option: "--event <event>", name: "event", description: "`order.placed`, `subscription.confirmed` or `form.submitted`.", type: "string", required: true, enum: ["order.placed","subscription.confirmed","form.submitted"] },
  { key: "name", option: "--name <name>", name: "name", description: "What the merchant calls the rule.", type: "string", required: true },
  { key: "active", option: "--active <active>", name: "active", description: "Switched on. A switched-off row stays for its history and does nothing.", type: "boolean", required: false },
  { key: "consentPurpose", option: "--consent-purpose <consent-purpose>", name: "consent_purpose", description: "The consent manager purpose the visitor must have allowed.", type: "string", required: false },
  { key: "externalConversionRef", option: "--external-conversion-ref <external-conversion-ref>", name: "external_conversion_ref", description: "The conversion on the platform: the conversion action id at Google Ads, the pixel id at Meta. Conversions of a rule without one wait.", type: "string", required: false },
  { key: "fixedValue", option: "--fixed-value <fixed-value>", name: "fixed_value", description: "The value when value_source is fixed.", type: "number", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form JSON a caller may keep on the row. Nothing here reads it.", type: "object", required: false },
  { key: "valueSource", option: "--value-source <value-source>", name: "value_source", description: "`order_net` (goods after discount, no tax or freight), `order_gross`, `fixed` or `none`. A sign-up or a form has no order, so it reports a value only when it is `fixed`.", type: "string", required: false, enum: ["order_net","order_gross","fixed","none"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
adsRules
  .command(`create`)
  .description(`Adds a rule that reports one kind of event to one ad account. \`ad_account_id\`, \`name\` and \`event\` are required. \`value_source\` defaults to \`order_net\`, \`consent_purpose\` to the tenant setting, and the rule starts active. A \`fixed\` value needs a \`fixed_value\` above 0 (400), and an account in the trash is refused with 409 \`in_trash\`.`)
  .option(`--ad-account-id <ad-account-id>`, `The ad account this row belongs to.`)
  .option(`--event <event>`, `\`order.placed\`, \`subscription.confirmed\` or \`form.submitted\`.`)
  .option(`--name <name>`, `What the merchant calls the rule.`)
  .option(
    `--active [value]`,
    `Switched on. A switched-off row stays for its history and does nothing.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--consent-purpose <consent-purpose>`, `The consent manager purpose the visitor must have allowed.`)
  .option(`--external-conversion-ref <external-conversion-ref>`, `The conversion on the platform: the conversion action id at Google Ads, the pixel id at Meta. Conversions of a rule without one wait.`)
  .option(`--fixed-value <fixed-value>`, `The value when value_source is fixed.`, parseNumber)
  .option(`--metadata <metadata>`, `Free-form JSON a caller may keep on the row. Nothing here reads it.`)
  .option(`--value-source <value-source>`, `\`order_net\` (goods after discount, no tax or freight), \`order_gross\`, \`fixed\` or \`none\`. A sign-up or a form has no order, so it reports a value only when it is \`fixed\`.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { adAccountId, event, name, active, consentPurpose, externalConversionRef, fixedValue, metadata, valueSource, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/conversion-rules";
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
        if (adAccountId !== undefined) {
          _payload["ad_account_id"] = adAccountId;
        }
        if (consentPurpose !== undefined) {
          _payload["consent_purpose"] = consentPurpose;
        }
        if (event !== undefined) {
          _payload["event"] = event;
        }
        if (externalConversionRef !== undefined) {
          _payload["external_conversion_ref"] = externalConversionRef;
        }
        if (fixedValue !== undefined) {
          _payload["fixed_value"] = fixedValue;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveLooseParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (valueSource !== undefined) {
          _payload["value_source"] = valueSource;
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
registerPromptSpecs(adsRules.commands.at(-1)!, createSpecs, { method: "post" });
const deleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/conversion-rules", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
adsRules
  .command(`delete`)
  .description(`Removes a rule for good. A rule that has recorded a conversion, sent or not, is refused with 409 \`rule_in_use\`; set \`active: false\` to switch it off instead.`)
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
        await confirmDestructive(`ads-rules delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/conversion-rules\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(adsRules.commands.at(-1)!, deleteSpecs, { method: "delete", destructive: true });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/conversion-rules", hasLimit: true } },
];
adsRules
  .command(`get`)
  .description(`Returns one conversion rule. An unknown id answers 404.`)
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
        const _apiPath = "\/ads\/conversion-rules\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(adsRules.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/conversion-rules", hasLimit: true } },
  { key: "active", option: "--active <active>", name: "active", description: "Switched on. A switched-off row stays for its history and does nothing.", type: "boolean", required: false },
  { key: "adAccountId", option: "--ad-account-id <ad-account-id>", name: "ad_account_id", description: "The ad account this row belongs to.", type: "string", required: false },
  { key: "consentPurpose", option: "--consent-purpose <consent-purpose>", name: "consent_purpose", description: "The consent manager purpose the visitor must have allowed.", type: "string", required: false },
  { key: "event", option: "--event <event>", name: "event", description: "`order.placed`, `subscription.confirmed` or `form.submitted`.", type: "string", required: false, enum: ["order.placed","subscription.confirmed","form.submitted"] },
  { key: "externalConversionRef", option: "--external-conversion-ref <external-conversion-ref>", name: "external_conversion_ref", description: "The conversion on the platform: the conversion action id at Google Ads, the pixel id at Meta. Conversions of a rule without one wait.", type: "string", required: false },
  { key: "fixedValue", option: "--fixed-value <fixed-value>", name: "fixed_value", description: "The value when value_source is fixed.", type: "number", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form JSON a caller may keep on the row. Nothing here reads it.", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "What the merchant calls the rule.", type: "string", required: false },
  { key: "valueSource", option: "--value-source <value-source>", name: "value_source", description: "`order_net` (goods after discount, no tax or freight), `order_gross`, `fixed` or `none`. A sign-up or a form has no order, so it reports a value only when it is `fixed`.", type: "string", required: false, enum: ["order_net","order_gross","fixed","none"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
adsRules
  .command(`update`)
  .description(`Changes the fields the body names; the resulting rule is checked like a new one. Another \`ad_account_id\` is refused with 400 \`rule_fixed\`, and an empty \`consent_purpose\` with 400. Conversions already recorded keep their value and state. A rule of an account in the trash is refused with 409 \`in_trash\`.`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
  .option(
    `--active [value]`,
    `Switched on. A switched-off row stays for its history and does nothing.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--ad-account-id <ad-account-id>`, `The ad account this row belongs to.`)
  .option(`--consent-purpose <consent-purpose>`, `The consent manager purpose the visitor must have allowed.`)
  .option(`--event <event>`, `\`order.placed\`, \`subscription.confirmed\` or \`form.submitted\`.`)
  .option(`--external-conversion-ref <external-conversion-ref>`, `The conversion on the platform: the conversion action id at Google Ads, the pixel id at Meta. Conversions of a rule without one wait.`)
  .option(`--fixed-value <fixed-value>`, `The value when value_source is fixed.`, parseNumber)
  .option(`--metadata <metadata>`, `Free-form JSON a caller may keep on the row. Nothing here reads it.`)
  .option(`--name <name>`, `What the merchant calls the rule.`)
  .option(`--value-source <value-source>`, `\`order_net\` (goods after discount, no tax or freight), \`order_gross\`, \`fixed\` or \`none\`. A sign-up or a form has no order, so it reports a value only when it is \`fixed\`.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, adAccountId, consentPurpose, event, externalConversionRef, fixedValue, metadata, name, valueSource, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/conversion-rules\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
        if (adAccountId !== undefined) {
          _payload["ad_account_id"] = adAccountId;
        }
        if (consentPurpose !== undefined) {
          _payload["consent_purpose"] = consentPurpose;
        }
        if (event !== undefined) {
          _payload["event"] = event;
        }
        if (externalConversionRef !== undefined) {
          _payload["external_conversion_ref"] = externalConversionRef;
        }
        if (fixedValue !== undefined) {
          _payload["fixed_value"] = fixedValue;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveLooseParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (valueSource !== undefined) {
          _payload["value_source"] = valueSource;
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
registerPromptSpecs(adsRules.commands.at(-1)!, updateSpecs, { method: "put" });
