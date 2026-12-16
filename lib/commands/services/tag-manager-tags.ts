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

export const tagManagerTags = commandGroup("tag-manager-tags")
  .description(
    commandDescriptions["tagManagerTags"] ??
      `Marketing tags, the triggers that say when one is wanted, and the variables their settings use. A marketing tag names the VENDOR it loads and the PURPOSE it serves, exactly as the consent manager discloses them; the storefront loads it only when the visitor's consent covers that pair. There are two kinds and no third: a registry entry (the @nuxt/scripts registry plus etracker, HubSpot and Tawk.to) with a configuration checked against that entry's schema, or an https script. Custom HTML does not exist. Also here: the registry itself and the theme event vocabulary a trigger and an event map may name.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const registryListSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
tagManagerTags
  .command(`registry-list`)
  .description(`Every registry key a marketing tag may name, with its label, category, the consent catalogue vendor code it usually discloses as (\`vendor\`, repeated as \`vendor_key\` for looking up the catalogue logo), its hosts, the JSON Schema of its configuration and its default event map. Every configuration property carries \`title\` and \`description\` as English strings and \`x-title\` / \`x-description\` as { de, en } for the tag form.`)
  .alias("tag-manager-registry-list")
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { filter } = await promptForMissing(
          _options,
          registryListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/registry";
        const _query: QueryPair[] = [];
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, registryListSpecs, { method: "get" });
const listSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "id", option: "--id <id>", name: "id", description: "Only rows whose `id` equals this value.", type: "string", required: false },
  { key: "code", option: "--code <code>", name: "code", description: "Only rows whose `code` equals this value.", type: "string", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "Only rows whose `name` equals this value.", type: "string", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "Only rows whose `description` equals this value.", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "Only rows whose `kind` equals this value.", type: "string", required: false },
  { key: "registryKey", option: "--registry-key <registry-key>", name: "registry_key", description: "Only rows whose `registry_key` equals this value.", type: "string", required: false },
  { key: "scriptUrl", option: "--script-url <script-url>", name: "script_url", description: "Only rows whose `script_url` equals this value.", type: "string", required: false },
  { key: "vendorCode", option: "--vendor-code <vendor-code>", name: "vendor_code", description: "Only rows whose `vendor_code` equals this value.", type: "string", required: false },
  { key: "purposeCode", option: "--purpose-code <purpose-code>", name: "purpose_code", description: "Only rows whose `purpose_code` equals this value.", type: "string", required: false },
  { key: "load", option: "--load <load>", name: "load", description: "Only rows whose `load` equals this value.", type: "string", required: false },
  { key: "isActive", option: "--is-active <is-active>", name: "is_active", description: "Only rows whose `is_active` equals this value.", type: "boolean", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Only rows whose `created_at` equals this value.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "Only rows whose `updated_at` equals this value.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
tagManagerTags
  .command(`list`)
  .description(`Every marketing tag of this tenant visible in the requested market, paged. Equality filters on plain columns; jsonb columns are answered but not filterable.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.`)
  .option(`--id <id>`, `Only rows whose \`id\` equals this value.`)
  .option(`--code <code>`, `Only rows whose \`code\` equals this value.`)
  .option(`--name <name>`, `Only rows whose \`name\` equals this value.`)
  .option(`--description <description>`, `Only rows whose \`description\` equals this value.`)
  .option(`--kind <kind>`, `Only rows whose \`kind\` equals this value.`)
  .option(`--registry-key <registry-key>`, `Only rows whose \`registry_key\` equals this value.`)
  .option(`--script-url <script-url>`, `Only rows whose \`script_url\` equals this value.`)
  .option(`--vendor-code <vendor-code>`, `Only rows whose \`vendor_code\` equals this value.`)
  .option(`--purpose-code <purpose-code>`, `Only rows whose \`purpose_code\` equals this value.`)
  .option(`--load <load>`, `Only rows whose \`load\` equals this value.`)
  .option(
    `--is-active [value]`,
    `Only rows whose \`is_active\` equals this value.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--created-at <created-at>`, `Only rows whose \`created_at\` equals this value.`)
  .option(`--updated-at <updated-at>`, `Only rows whose \`updated_at\` equals this value.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, id, code, name, description, kind, registryKey, scriptUrl, vendorCode, purposeCode, load, isActive, createdAt, updatedAt, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/tags";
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
        if (code !== undefined) {
          appendQuery(_query, "code", code, "form", true, false);
        }
        if (name !== undefined) {
          appendQuery(_query, "name", name, "form", true, false);
        }
        if (description !== undefined) {
          appendQuery(_query, "description", description, "form", true, false);
        }
        if (kind !== undefined) {
          appendQuery(_query, "kind", kind, "form", true, false);
        }
        if (registryKey !== undefined) {
          appendQuery(_query, "registry_key", registryKey, "form", true, false);
        }
        if (scriptUrl !== undefined) {
          appendQuery(_query, "script_url", scriptUrl, "form", true, false);
        }
        if (vendorCode !== undefined) {
          appendQuery(_query, "vendor_code", vendorCode, "form", true, false);
        }
        if (purposeCode !== undefined) {
          appendQuery(_query, "purpose_code", purposeCode, "form", true, false);
        }
        if (load !== undefined) {
          appendQuery(_query, "load", load, "form", true, false);
        }
        if (isActive !== undefined) {
          appendQuery(_query, "is_active", isActive, "form", true, false);
        }
        if (createdAt !== undefined) {
          appendQuery(_query, "created_at", createdAt, "form", true, false);
        }
        if (updatedAt !== undefined) {
          appendQuery(_query, "updated_at", updatedAt, "form", true, false);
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "chainedVendorCodes", option: "--chained-vendor-codes [chained-vendor-codes...]", name: "chained_vendor_codes", description: "Vendors this tag loads by itself — Google Analytics under a Google Tag Manager container. They do not decide whether the tag loads, but each must be disclosed in the policy, or the publish is refused.", type: "array", required: false },
  { key: "code", option: "--code <code>", name: "code", description: "The row's stable handle, unique per tenant: lowercase letters, digits, '-' and '_'.", type: "string", required: false },
  { key: "config", option: "--config <config>", name: "config", description: "For a registry tag: the options passed to that registry entry, checked against its `config_schema` on every write. A value may be a `{{variable}}` placeholder, checked again once resolved at publish. Consent Mode defaults and personal data are never options.", type: "object", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "Free text for the merchant: why this tag exists.", type: "string", required: false },
  { key: "eventMap", option: "--event-map <event-map>", name: "event_map", description: "Theme event → the vendor's own call, `{ name, params? }` or a name. Overrides the registry's default map per event; `null` removes a default. Keys must be events of theme-events/1.", type: "object", required: false },
  { key: "isActive", option: "--is-active <is-active>", name: "is_active", description: "Whether the tag is part of the next published container. An inactive tag is kept but never published.", type: "boolean", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "`registry` (an entry of GET /tag-manager/registry) or `script` (an https address). There is no custom HTML kind, and anything else is refused with 422.", type: "string", required: false, enum: ["registry","script"] },
  { key: "load", option: "--load <load>", name: "load", description: "When the storefront starts loading the tag once allowed: `immediate`, `idle` or `interaction`. A new tag without one takes the market's `default_load` setting.", type: "string", required: false, enum: ["immediate","idle","interaction"] },
  { key: "name", option: "--name <name>", name: "name", description: "What the row is called, as a person reads it.", type: "string", required: false },
  { key: "purposeCode", option: "--purpose-code <purpose-code>", name: "purpose_code", description: "The purpose this tag serves (`statistics`, `marketing`, `necessary`, …). The vendor must be disclosed for exactly this purpose. Required.", type: "string", required: false },
  { key: "registryKey", option: "--registry-key <registry-key>", name: "registry_key", description: "For a registry tag: the @nuxt/scripts registry key (`googleAnalytics`, `etracker`, …). Empty for a script tag.", type: "string", required: false },
  { key: "scriptUrl", option: "--script-url <script-url>", name: "script_url", description: "For a script tag: the absolute https:// address it loads. Empty for a registry tag.", type: "string", required: false },
  { key: "vendorCode", option: "--vendor-code <vendor-code>", name: "vendor_code", description: "The vendor this tag loads, as the consent manager's published policy discloses it (`google-analytics`, `etracker`). Required.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
tagManagerTags
  .command(`create`)
  .description(`Create one marketing tag. Every rule is checked and every broken one is named in the 422.`)
  .option(`--chained-vendor-codes [chained-vendor-codes...]`, `Vendors this tag loads by itself — Google Analytics under a Google Tag Manager container. They do not decide whether the tag loads, but each must be disclosed in the policy, or the publish is refused.`)
  .option(`--code <code>`, `The row's stable handle, unique per tenant: lowercase letters, digits, '-' and '_'.`)
  .option(`--config <config>`, `For a registry tag: the options passed to that registry entry, checked against its \`config_schema\` on every write. A value may be a \`{{variable}}\` placeholder, checked again once resolved at publish. Consent Mode defaults and personal data are never options.`)
  .option(`--description <description>`, `Free text for the merchant: why this tag exists.`)
  .option(`--event-map <event-map>`, `Theme event → the vendor's own call, \`{ name, params? }\` or a name. Overrides the registry's default map per event; \`null\` removes a default. Keys must be events of theme-events/1.`)
  .option(
    `--is-active [value]`,
    `Whether the tag is part of the next published container. An inactive tag is kept but never published.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--kind <kind>`, `\`registry\` (an entry of GET /tag-manager/registry) or \`script\` (an https address). There is no custom HTML kind, and anything else is refused with 422.`)
  .option(`--load <load>`, `When the storefront starts loading the tag once allowed: \`immediate\`, \`idle\` or \`interaction\`. A new tag without one takes the market's \`default_load\` setting.`)
  .option(`--name <name>`, `What the row is called, as a person reads it.`)
  .option(`--purpose-code <purpose-code>`, `The purpose this tag serves (\`statistics\`, \`marketing\`, \`necessary\`, …). The vendor must be disclosed for exactly this purpose. Required.`)
  .option(`--registry-key <registry-key>`, `For a registry tag: the @nuxt/scripts registry key (\`googleAnalytics\`, \`etracker\`, …). Empty for a script tag.`)
  .option(`--script-url <script-url>`, `For a script tag: the absolute https:// address it loads. Empty for a registry tag.`)
  .option(`--vendor-code <vendor-code>`, `The vendor this tag loads, as the consent manager's published policy discloses it (\`google-analytics\`, \`etracker\`). Required.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { chainedVendorCodes, code, config, description, eventMap, isActive, kind, load, name, purposeCode, registryKey, scriptUrl, vendorCode, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/tags";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (chainedVendorCodes !== undefined) {
          _payload["chained_vendor_codes"] = chainedVendorCodes;
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (config !== undefined) {
          _payload["config"] = resolveBodyParam(config);
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (eventMap !== undefined) {
          _payload["event_map"] = resolveBodyParam(eventMap);
        }
        if (isActive !== undefined) {
          _payload["is_active"] = isActive;
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (load !== undefined) {
          _payload["load"] = load;
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (purposeCode !== undefined) {
          _payload["purpose_code"] = purposeCode;
        }
        if (registryKey !== undefined) {
          _payload["registry_key"] = registryKey;
        }
        if (scriptUrl !== undefined) {
          _payload["script_url"] = scriptUrl;
        }
        if (vendorCode !== undefined) {
          _payload["vendor_code"] = vendorCode;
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, createSpecs, { method: "post" });
const deleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The id of the marketing tag.", type: "string", required: true, resource: { listPath: "/tag-manager/tags", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
tagManagerTags
  .command(`delete`)
  .description(`Delete one marketing tag.`)
  .option(`--id <id>`, `The id of the marketing tag.`)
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
        await confirmDestructive(`tag-manager-tags delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/tags\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, deleteSpecs, { method: "delete", destructive: true });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The id of the marketing tag.", type: "string", required: true, resource: { listPath: "/tag-manager/tags", hasLimit: true } },
];
tagManagerTags
  .command(`get`)
  .description(`One marketing tag by id.`)
  .option(`--id <id>`, `The id of the marketing tag.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/tags\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The id of the marketing tag.", type: "string", required: true, resource: { listPath: "/tag-manager/tags", hasLimit: true } },
  { key: "chainedVendorCodes", option: "--chained-vendor-codes [chained-vendor-codes...]", name: "chained_vendor_codes", description: "Vendors this tag loads by itself — Google Analytics under a Google Tag Manager container. They do not decide whether the tag loads, but each must be disclosed in the policy, or the publish is refused.", type: "array", required: false },
  { key: "code", option: "--code <code>", name: "code", description: "The row's stable handle, unique per tenant: lowercase letters, digits, '-' and '_'.", type: "string", required: false },
  { key: "config", option: "--config <config>", name: "config", description: "For a registry tag: the options passed to that registry entry, checked against its `config_schema` on every write. A value may be a `{{variable}}` placeholder, checked again once resolved at publish. Consent Mode defaults and personal data are never options.", type: "object", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "Free text for the merchant: why this tag exists.", type: "string", required: false },
  { key: "eventMap", option: "--event-map <event-map>", name: "event_map", description: "Theme event → the vendor's own call, `{ name, params? }` or a name. Overrides the registry's default map per event; `null` removes a default. Keys must be events of theme-events/1.", type: "object", required: false },
  { key: "isActive", option: "--is-active <is-active>", name: "is_active", description: "Whether the tag is part of the next published container. An inactive tag is kept but never published.", type: "boolean", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "`registry` (an entry of GET /tag-manager/registry) or `script` (an https address). There is no custom HTML kind, and anything else is refused with 422.", type: "string", required: false, enum: ["registry","script"] },
  { key: "load", option: "--load <load>", name: "load", description: "When the storefront starts loading the tag once allowed: `immediate`, `idle` or `interaction`. A new tag without one takes the market's `default_load` setting.", type: "string", required: false, enum: ["immediate","idle","interaction"] },
  { key: "name", option: "--name <name>", name: "name", description: "What the row is called, as a person reads it.", type: "string", required: false },
  { key: "purposeCode", option: "--purpose-code <purpose-code>", name: "purpose_code", description: "The purpose this tag serves (`statistics`, `marketing`, `necessary`, …). The vendor must be disclosed for exactly this purpose. Required.", type: "string", required: false },
  { key: "registryKey", option: "--registry-key <registry-key>", name: "registry_key", description: "For a registry tag: the @nuxt/scripts registry key (`googleAnalytics`, `etracker`, …). Empty for a script tag.", type: "string", required: false },
  { key: "scriptUrl", option: "--script-url <script-url>", name: "script_url", description: "For a script tag: the absolute https:// address it loads. Empty for a registry tag.", type: "string", required: false },
  { key: "vendorCode", option: "--vendor-code <vendor-code>", name: "vendor_code", description: "The vendor this tag loads, as the consent manager's published policy discloses it (`google-analytics`, `etracker`). Required.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
tagManagerTags
  .command(`update`)
  .description(`Edit one marketing tag. The row it would leave is checked whole.`)
  .option(`--id <id>`, `The id of the marketing tag.`)
  .option(`--chained-vendor-codes [chained-vendor-codes...]`, `Vendors this tag loads by itself — Google Analytics under a Google Tag Manager container. They do not decide whether the tag loads, but each must be disclosed in the policy, or the publish is refused.`)
  .option(`--code <code>`, `The row's stable handle, unique per tenant: lowercase letters, digits, '-' and '_'.`)
  .option(`--config <config>`, `For a registry tag: the options passed to that registry entry, checked against its \`config_schema\` on every write. A value may be a \`{{variable}}\` placeholder, checked again once resolved at publish. Consent Mode defaults and personal data are never options.`)
  .option(`--description <description>`, `Free text for the merchant: why this tag exists.`)
  .option(`--event-map <event-map>`, `Theme event → the vendor's own call, \`{ name, params? }\` or a name. Overrides the registry's default map per event; \`null\` removes a default. Keys must be events of theme-events/1.`)
  .option(
    `--is-active [value]`,
    `Whether the tag is part of the next published container. An inactive tag is kept but never published.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--kind <kind>`, `\`registry\` (an entry of GET /tag-manager/registry) or \`script\` (an https address). There is no custom HTML kind, and anything else is refused with 422.`)
  .option(`--load <load>`, `When the storefront starts loading the tag once allowed: \`immediate\`, \`idle\` or \`interaction\`. A new tag without one takes the market's \`default_load\` setting.`)
  .option(`--name <name>`, `What the row is called, as a person reads it.`)
  .option(`--purpose-code <purpose-code>`, `The purpose this tag serves (\`statistics\`, \`marketing\`, \`necessary\`, …). The vendor must be disclosed for exactly this purpose. Required.`)
  .option(`--registry-key <registry-key>`, `For a registry tag: the @nuxt/scripts registry key (\`googleAnalytics\`, \`etracker\`, …). Empty for a script tag.`)
  .option(`--script-url <script-url>`, `For a script tag: the absolute https:// address it loads. Empty for a registry tag.`)
  .option(`--vendor-code <vendor-code>`, `The vendor this tag loads, as the consent manager's published policy discloses it (\`google-analytics\`, \`etracker\`). Required.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, chainedVendorCodes, code, config, description, eventMap, isActive, kind, load, name, purposeCode, registryKey, scriptUrl, vendorCode, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/tags\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (chainedVendorCodes !== undefined) {
          _payload["chained_vendor_codes"] = chainedVendorCodes;
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (config !== undefined) {
          _payload["config"] = resolveBodyParam(config);
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (eventMap !== undefined) {
          _payload["event_map"] = resolveBodyParam(eventMap);
        }
        if (isActive !== undefined) {
          _payload["is_active"] = isActive;
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (load !== undefined) {
          _payload["load"] = load;
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (purposeCode !== undefined) {
          _payload["purpose_code"] = purposeCode;
        }
        if (registryKey !== undefined) {
          _payload["registry_key"] = registryKey;
        }
        if (scriptUrl !== undefined) {
          _payload["script_url"] = scriptUrl;
        }
        if (vendorCode !== undefined) {
          _payload["vendor_code"] = vendorCode;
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, updateSpecs, { method: "put" });
const triggersListSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The id of the marketing tag.", type: "string", required: true, resource: { listPath: "/tag-manager/tags", hasLimit: true } },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
tagManagerTags
  .command(`triggers-list`)
  .description(`The triggers attached to one marketing tag. A tag with none loads on every page.`)
  .option(`--id <id>`, `The id of the marketing tag.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, filter } = await promptForMissing(
          _options,
          triggersListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/tags\/{id}\/triggers".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, triggersListSpecs, { method: "get" });
const triggersAttachSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The id of the marketing tag.", type: "string", required: true, resource: { listPath: "/tag-manager/tags", hasLimit: true } },
  { key: "triggerId", option: "--trigger-id <trigger-id>", name: "trigger_id", description: "The trigger to attach.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
tagManagerTags
  .command(`triggers-attach`)
  .description(`Attach one trigger to one marketing tag. A pair is attached once.`)
  .option(`--id <id>`, `The id of the marketing tag.`)
  .option(`--trigger-id <trigger-id>`, `The trigger to attach.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, triggerId, idempotencyKey } = await promptForMissing(
          _options,
          triggersAttachSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/tags\/{id}\/triggers".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (triggerId !== undefined) {
          _payload["trigger_id"] = triggerId;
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, triggersAttachSpecs, { method: "post" });
const triggersDetachSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The id of the marketing tag.", type: "string", required: true, resource: { listPath: "/tag-manager/tags", hasLimit: true } },
  { key: "triggerId", option: "--trigger-id <trigger-id>", name: "trigger_id", description: "The id of the trigger.", type: "string", required: true, resource: { listPath: "/tag-manager/tags/{id}/triggers", hasLimit: false } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
tagManagerTags
  .command(`triggers-detach`)
  .description(`Remove one trigger from one marketing tag.`)
  .option(`--id <id>`, `The id of the marketing tag.`)
  .option(`--trigger-id <trigger-id>`, `The id of the trigger.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, triggerId, idempotencyKey } = await promptForMissing(
          _options,
          triggersDetachSpecs,
          _command,
        );
        await confirmDestructive(`tag-manager-tags triggers-detach`);
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/tags\/{id}\/triggers\/{trigger_id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false))).replace("{trigger_id}", encodeURIComponent(simpleValue(triggerId, false, false)));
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, triggersDetachSpecs, { method: "delete", destructive: true });
const themeEventsListSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
tagManagerTags
  .command(`theme-events-list`)
  .description(`The theme event contract version this app speaks (theme-events/1), its event names in the contract's order, which a trigger and an event map may name, and the page types a page view names.`)
  .alias("tag-manager-theme-events-list")
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { filter } = await promptForMissing(
          _options,
          themeEventsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/theme-events";
        const _query: QueryPair[] = [];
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, themeEventsListSpecs, { method: "get" });
const tagManagerTriggersListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "id", option: "--id <id>", name: "id", description: "Only rows whose `id` equals this value.", type: "string", required: false },
  { key: "code", option: "--code <code>", name: "code", description: "Only rows whose `code` equals this value.", type: "string", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "Only rows whose `name` equals this value.", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "Only rows whose `kind` equals this value.", type: "string", required: false },
  { key: "eventName", option: "--event-name <event-name>", name: "event_name", description: "Only rows whose `event_name` equals this value.", type: "string", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Only rows whose `created_at` equals this value.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "Only rows whose `updated_at` equals this value.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
tagManagerTags
  .command(`tag-manager-triggers-list`)
  .description(`Every trigger of this tenant visible in the requested market, paged. Equality filters on plain columns; jsonb columns are answered but not filterable.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.`)
  .option(`--id <id>`, `Only rows whose \`id\` equals this value.`)
  .option(`--code <code>`, `Only rows whose \`code\` equals this value.`)
  .option(`--name <name>`, `Only rows whose \`name\` equals this value.`)
  .option(`--kind <kind>`, `Only rows whose \`kind\` equals this value.`)
  .option(`--event-name <event-name>`, `Only rows whose \`event_name\` equals this value.`)
  .option(`--created-at <created-at>`, `Only rows whose \`created_at\` equals this value.`)
  .option(`--updated-at <updated-at>`, `Only rows whose \`updated_at\` equals this value.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, id, code, name, kind, eventName, createdAt, updatedAt, filter } = await promptForMissing(
          _options,
          tagManagerTriggersListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/triggers";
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
        if (code !== undefined) {
          appendQuery(_query, "code", code, "form", true, false);
        }
        if (name !== undefined) {
          appendQuery(_query, "name", name, "form", true, false);
        }
        if (kind !== undefined) {
          appendQuery(_query, "kind", kind, "form", true, false);
        }
        if (eventName !== undefined) {
          appendQuery(_query, "event_name", eventName, "form", true, false);
        }
        if (createdAt !== undefined) {
          appendQuery(_query, "created_at", createdAt, "form", true, false);
        }
        if (updatedAt !== undefined) {
          appendQuery(_query, "updated_at", updatedAt, "form", true, false);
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, tagManagerTriggersListSpecs, { method: "get" });
const triggersCreateSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", description: "The row's stable handle, unique per tenant: lowercase letters, digits, '-' and '_'.", type: "string", required: false },
  { key: "conditions", option: "--conditions <conditions>", name: "conditions", description: "Narrowing, every key optional and all set keys must match: `path_prefixes` (paths starting with /), `page_types` (the contract's page types), `b2b` (true/false).", type: "object", required: false },
  { key: "eventName", option: "--event-name <event-name>", name: "event_name", description: "For a theme_event trigger: an event of theme-events/1. Empty for a page_view trigger.", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "`page_view` (on page views matching the conditions) or `theme_event` (when the named event happens).", type: "string", required: false, enum: ["page_view","theme_event"] },
  { key: "name", option: "--name <name>", name: "name", description: "What the row is called, as a person reads it.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
tagManagerTags
  .command(`triggers-create`)
  .description(`Create one trigger. Every rule is checked and every broken one is named in the 422.`)
  .alias("tag-manager-triggers-create")
  .option(`--code <code>`, `The row's stable handle, unique per tenant: lowercase letters, digits, '-' and '_'.`)
  .option(`--conditions <conditions>`, `Narrowing, every key optional and all set keys must match: \`path_prefixes\` (paths starting with /), \`page_types\` (the contract's page types), \`b2b\` (true/false).`)
  .option(`--event-name <event-name>`, `For a theme_event trigger: an event of theme-events/1. Empty for a page_view trigger.`)
  .option(`--kind <kind>`, `\`page_view\` (on page views matching the conditions) or \`theme_event\` (when the named event happens).`)
  .option(`--name <name>`, `What the row is called, as a person reads it.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, conditions, eventName, kind, name, idempotencyKey } = await promptForMissing(
          _options,
          triggersCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/triggers";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (conditions !== undefined) {
          _payload["conditions"] = resolveBodyParam(conditions);
        }
        if (eventName !== undefined) {
          _payload["event_name"] = eventName;
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (name !== undefined) {
          _payload["name"] = name;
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, triggersCreateSpecs, { method: "post" });
const triggersDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The id of the trigger.", type: "string", required: true, resource: { listPath: "/tag-manager/triggers", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
tagManagerTags
  .command(`triggers-delete`)
  .description(`Delete one trigger.`)
  .alias("tag-manager-triggers-delete")
  .option(`--id <id>`, `The id of the trigger.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          triggersDeleteSpecs,
          _command,
        );
        await confirmDestructive(`tag-manager-tags triggers-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/triggers\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, triggersDeleteSpecs, { method: "delete", destructive: true });
const triggersGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The id of the trigger.", type: "string", required: true, resource: { listPath: "/tag-manager/triggers", hasLimit: true } },
];
tagManagerTags
  .command(`triggers-get`)
  .description(`One trigger by id.`)
  .alias("tag-manager-triggers-get")
  .option(`--id <id>`, `The id of the trigger.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          triggersGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/triggers\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, triggersGetSpecs, { method: "get" });
const triggersUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The id of the trigger.", type: "string", required: true, resource: { listPath: "/tag-manager/triggers", hasLimit: true } },
  { key: "code", option: "--code <code>", name: "code", description: "The row's stable handle, unique per tenant: lowercase letters, digits, '-' and '_'.", type: "string", required: false },
  { key: "conditions", option: "--conditions <conditions>", name: "conditions", description: "Narrowing, every key optional and all set keys must match: `path_prefixes` (paths starting with /), `page_types` (the contract's page types), `b2b` (true/false).", type: "object", required: false },
  { key: "eventName", option: "--event-name <event-name>", name: "event_name", description: "For a theme_event trigger: an event of theme-events/1. Empty for a page_view trigger.", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "`page_view` (on page views matching the conditions) or `theme_event` (when the named event happens).", type: "string", required: false, enum: ["page_view","theme_event"] },
  { key: "name", option: "--name <name>", name: "name", description: "What the row is called, as a person reads it.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
tagManagerTags
  .command(`triggers-update`)
  .description(`Edit one trigger. The row it would leave is checked whole.`)
  .alias("tag-manager-triggers-update")
  .option(`--id <id>`, `The id of the trigger.`)
  .option(`--code <code>`, `The row's stable handle, unique per tenant: lowercase letters, digits, '-' and '_'.`)
  .option(`--conditions <conditions>`, `Narrowing, every key optional and all set keys must match: \`path_prefixes\` (paths starting with /), \`page_types\` (the contract's page types), \`b2b\` (true/false).`)
  .option(`--event-name <event-name>`, `For a theme_event trigger: an event of theme-events/1. Empty for a page_view trigger.`)
  .option(`--kind <kind>`, `\`page_view\` (on page views matching the conditions) or \`theme_event\` (when the named event happens).`)
  .option(`--name <name>`, `What the row is called, as a person reads it.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, code, conditions, eventName, kind, name, idempotencyKey } = await promptForMissing(
          _options,
          triggersUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/triggers\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (conditions !== undefined) {
          _payload["conditions"] = resolveBodyParam(conditions);
        }
        if (eventName !== undefined) {
          _payload["event_name"] = eventName;
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (name !== undefined) {
          _payload["name"] = name;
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, triggersUpdateSpecs, { method: "put" });
const variablesListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "id", option: "--id <id>", name: "id", description: "Only rows whose `id` equals this value.", type: "string", required: false },
  { key: "code", option: "--code <code>", name: "code", description: "Only rows whose `code` equals this value.", type: "string", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "Only rows whose `name` equals this value.", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "Only rows whose `kind` equals this value.", type: "string", required: false },
  { key: "path", option: "--path <path>", name: "path", description: "Only rows whose `path` equals this value.", type: "string", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Only rows whose `created_at` equals this value.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "Only rows whose `updated_at` equals this value.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
tagManagerTags
  .command(`variables-list`)
  .description(`Every variable of this tenant visible in the requested market, paged. Equality filters on plain columns; jsonb columns are answered but not filterable.`)
  .alias("tag-manager-variables-list")
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.`)
  .option(`--id <id>`, `Only rows whose \`id\` equals this value.`)
  .option(`--code <code>`, `Only rows whose \`code\` equals this value.`)
  .option(`--name <name>`, `Only rows whose \`name\` equals this value.`)
  .option(`--kind <kind>`, `Only rows whose \`kind\` equals this value.`)
  .option(`--path <path>`, `Only rows whose \`path\` equals this value.`)
  .option(`--created-at <created-at>`, `Only rows whose \`created_at\` equals this value.`)
  .option(`--updated-at <updated-at>`, `Only rows whose \`updated_at\` equals this value.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, id, code, name, kind, path, createdAt, updatedAt, filter } = await promptForMissing(
          _options,
          variablesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/variables";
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
        if (code !== undefined) {
          appendQuery(_query, "code", code, "form", true, false);
        }
        if (name !== undefined) {
          appendQuery(_query, "name", name, "form", true, false);
        }
        if (kind !== undefined) {
          appendQuery(_query, "kind", kind, "form", true, false);
        }
        if (path !== undefined) {
          appendQuery(_query, "path", path, "form", true, false);
        }
        if (createdAt !== undefined) {
          appendQuery(_query, "created_at", createdAt, "form", true, false);
        }
        if (updatedAt !== undefined) {
          appendQuery(_query, "updated_at", updatedAt, "form", true, false);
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, variablesListSpecs, { method: "get" });
const variablesCreateSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", description: "The name a placeholder uses: `{{code}}`. Lowercase letters, digits and underscores, starting with a letter.", type: "string", required: false },
  { key: "constantValue", option: "--constant-value <constant-value>", name: "constant_value", description: "For a constant variable: its value, of any JSON type.", type: "object", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "`constant` (a value kept here), `event_field` (a field of the theme event) or `page` (a field of the page).", type: "string", required: false, enum: ["event_field","constant","page"] },
  { key: "name", option: "--name <name>", name: "name", description: "What the row is called, as a person reads it.", type: "string", required: false },
  { key: "path", option: "--path <path>", name: "path", description: "For event_field and page variables: the dotted path, e.g. `ecommerce.value_net`.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
tagManagerTags
  .command(`variables-create`)
  .description(`Create one variable. Every rule is checked and every broken one is named in the 422.`)
  .alias("tag-manager-variables-create")
  .option(`--code <code>`, `The name a placeholder uses: \`{{code}}\`. Lowercase letters, digits and underscores, starting with a letter.`)
  .option(`--constant-value <constant-value>`, `For a constant variable: its value, of any JSON type.`)
  .option(`--kind <kind>`, `\`constant\` (a value kept here), \`event_field\` (a field of the theme event) or \`page\` (a field of the page).`)
  .option(`--name <name>`, `What the row is called, as a person reads it.`)
  .option(`--path <path>`, `For event_field and page variables: the dotted path, e.g. \`ecommerce.value_net\`.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, constantValue, kind, name, path, idempotencyKey } = await promptForMissing(
          _options,
          variablesCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/variables";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (constantValue !== undefined) {
          _payload["constant_value"] = resolveLooseParam(constantValue);
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (path !== undefined) {
          _payload["path"] = path;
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, variablesCreateSpecs, { method: "post" });
const variablesDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The id of the variable.", type: "string", required: true, resource: { listPath: "/tag-manager/variables", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
tagManagerTags
  .command(`variables-delete`)
  .description(`Delete one variable.`)
  .alias("tag-manager-variables-delete")
  .option(`--id <id>`, `The id of the variable.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          variablesDeleteSpecs,
          _command,
        );
        await confirmDestructive(`tag-manager-tags variables-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/variables\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, variablesDeleteSpecs, { method: "delete", destructive: true });
const variablesGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The id of the variable.", type: "string", required: true, resource: { listPath: "/tag-manager/variables", hasLimit: true } },
];
tagManagerTags
  .command(`variables-get`)
  .description(`One variable by id.`)
  .alias("tag-manager-variables-get")
  .option(`--id <id>`, `The id of the variable.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          variablesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/variables\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, variablesGetSpecs, { method: "get" });
const variablesUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The id of the variable.", type: "string", required: true, resource: { listPath: "/tag-manager/variables", hasLimit: true } },
  { key: "code", option: "--code <code>", name: "code", description: "The name a placeholder uses: `{{code}}`. Lowercase letters, digits and underscores, starting with a letter.", type: "string", required: false },
  { key: "constantValue", option: "--constant-value <constant-value>", name: "constant_value", description: "For a constant variable: its value, of any JSON type.", type: "object", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "`constant` (a value kept here), `event_field` (a field of the theme event) or `page` (a field of the page).", type: "string", required: false, enum: ["event_field","constant","page"] },
  { key: "name", option: "--name <name>", name: "name", description: "What the row is called, as a person reads it.", type: "string", required: false },
  { key: "path", option: "--path <path>", name: "path", description: "For event_field and page variables: the dotted path, e.g. `ecommerce.value_net`.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
tagManagerTags
  .command(`variables-update`)
  .description(`Edit one variable. The row it would leave is checked whole.`)
  .alias("tag-manager-variables-update")
  .option(`--id <id>`, `The id of the variable.`)
  .option(`--code <code>`, `The name a placeholder uses: \`{{code}}\`. Lowercase letters, digits and underscores, starting with a letter.`)
  .option(`--constant-value <constant-value>`, `For a constant variable: its value, of any JSON type.`)
  .option(`--kind <kind>`, `\`constant\` (a value kept here), \`event_field\` (a field of the theme event) or \`page\` (a field of the page).`)
  .option(`--name <name>`, `What the row is called, as a person reads it.`)
  .option(`--path <path>`, `For event_field and page variables: the dotted path, e.g. \`ecommerce.value_net\`.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, code, constantValue, kind, name, path, idempotencyKey } = await promptForMissing(
          _options,
          variablesUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/variables\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (constantValue !== undefined) {
          _payload["constant_value"] = resolveLooseParam(constantValue);
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (path !== undefined) {
          _payload["path"] = path;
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, variablesUpdateSpecs, { method: "put" });
const vocabulariesListSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
tagManagerTags
  .command(`vocabularies-list`)
  .description(`The value sets this app publishes, without their values: tag-kinds, load-timings, trigger-kinds, variable-kinds, page-types, check-reasons. Read one with GET /tag-manager/vocabularies/{name}, and the theme event names with GET /tag-manager/theme-events. The flat fields after \`vocabularies\` are the earlier shape of this answer, kept as deprecated aliases until 2.0.`)
  .alias("tag-manager-vocabularies-list")
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { filter } = await promptForMissing(
          _options,
          vocabulariesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/vocabularies";
        const _query: QueryPair[] = [];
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, vocabulariesListSpecs, { method: "get" });
const vocabulariesGetSpecs: PromptSpec[] = [
  { key: "name", option: "--name <name>", name: "name", description: "One of tag-kinds, load-timings, trigger-kinds, variable-kinds, page-types, check-reasons.", type: "string", required: true, enum: ["tag-kinds","load-timings","trigger-kinds","variable-kinds","page-types","check-reasons"], resource: { listPath: "/tag-manager/vocabularies", hasLimit: false } },
];
tagManagerTags
  .command(`vocabularies-get`)
  .description(`One value set with every value and its German and English label. The sets are closed: a value outside one is refused by the routes that take it.`)
  .alias("tag-manager-vocabularies-get")
  .option(`--name <name>`, `One of tag-kinds, load-timings, trigger-kinds, variable-kinds, page-types, check-reasons.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { name } = await promptForMissing(
          _options,
          vocabulariesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/tag-manager\/vocabularies\/{name}".replace("{name}", encodeURIComponent(simpleValue(name, false, false)));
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
registerPromptSpecs(tagManagerTags.commands.at(-1)!, vocabulariesGetSpecs, { method: "get" });
