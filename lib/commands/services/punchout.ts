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

export const punchout = commandGroup("punchout")
  .description(
    commandDescriptions["punchout"] ??
      `Commerce Studio Punchout App — the punchout session and nothing else (ADR-0001). Owns punchout accounts (credentials, protocol, channel, behaviour), sessions (state, return address, resolved buyer, the cart they name), field mappings and transfer records. Speaks OCI, cXML and IDS 2.5 as three protocol adapters over one session core. The buyer shops on the ordinary storefront as an ordinary contact; a hand-back records a transfer, creates no order and reserves no stock. Ports IntelliShop V8 module-punch-out and module-ids.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const accountsListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "fallbackContactId", option: "--fallback-contact-id <fallback-contact-id>", name: "fallback_contact_id", description: "The accounts that sign an unnamed buyer in as this contact. Asked by customers before a contact is deleted for good: an account whose fallback is gone turns every buyer the ERP does not name away. Applied and echoed in `filter`; any account, enabled or not.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
punchout
  .command(`accounts-list`)
  .description(`Returns punchout accounts, one page at a time, enabled or not, never with their credentials. Each carries \`entry_url\`, the address to give the external system. Columns such as \`code\`, \`protocol\`, \`enabled\` and \`external_id\` filter by exact value; a key that cannot be filtered on is ignored. A \`limit\` above 200 is read as 200.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.`)
  .option(`--fallback-contact-id <fallback-contact-id>`, `The accounts that sign an unnamed buyer in as this contact. Asked by customers before a contact is deleted for good: an account whose fallback is gone turns every buyer the ERP does not name away. Applied and echoed in \`filter\`; any account, enabled or not.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, fallbackContactId, filter } = await promptForMissing(
          _options,
          accountsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/accounts";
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
        if (fallbackContactId !== undefined) {
          appendQuery(_query, "fallback_contact_id", fallbackContactId, "form", true, false);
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
registerPromptSpecs(punchout.commands.at(-1)!, accountsListSpecs, { method: "get" });
const accountsCreateSpecs: PromptSpec[] = [
  { key: "channelCode", option: "--channel-code <channel-code>", name: "channel_code", type: "string", required: true },
  { key: "code", option: "--code <code>", name: "code", type: "string", required: true },
  { key: "name", option: "--name <name>", name: "name", type: "string", required: true },
  { key: "protocol", option: "--protocol <protocol>", name: "protocol", type: "string", required: true },
  { key: "authStrategy", option: "--auth-strategy <auth-strategy>", name: "auth_strategy", description: "Null is ignored: a new account takes the default, a corrected one keeps its value.", type: "string", required: false },
  { key: "classificationTarget", option: "--classification-target <classification-target>", name: "classification_target", description: "The classification system and release this account's procurement system files lines under, `{system, release}` — a system code and a release version as the classifications app offers them (GET /v1/classifications/standards). A mapping reading the `classification` source sends each article's class in that target: exactly where the article carries it, translated where a mapping exists, empty where nothing fits. Null — the ordinary case — means the tenant's delivery default, and with none either the shipped cXML rows send the `unspsc` attribute as before. One half without the other is refused.", type: "object", required: false },
  { key: "credentialDomain", option: "--credential-domain <credential-domain>", name: "credential_domain", type: "string", required: false },
  { key: "credentialIdentity", option: "--credential-identity <credential-identity>", name: "credential_identity", type: "string", required: false },
  { key: "credentialSecret", option: "--credential-secret <credential-secret>", name: "credential_secret", type: "string", required: false, secret: true },
  { key: "echoEntryParameters", option: "--echo-entry-parameters <echo-entry-parameters>", name: "echo_entry_parameters", description: "OCI only: send the entry call's own query parameters back with the hand-back, for an SRM that expects them. Credential parameters are never sent back. Null is ignored: a new account takes the default, a corrected one keeps its value.", type: "boolean", required: false },
  { key: "enabled", option: "--enabled <enabled>", name: "enabled", description: "Null is ignored: a new account takes the default, a corrected one keeps its value.", type: "boolean", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The key this punchout account has in the system that OWNS it. An account is a partner identity, and the procurement platform on the other side knows the relationship by an id of its own — a supplier id, a vendor number, an IDS customer name. Unique per tenant where it is set, so a repeated import updates the account it wrote last time instead of adding a second one. `code` is what this shop calls the partner; this is what the partner calls itself. Null for an account an operator typed in, which is the ordinary case.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this partner, keyed by system name — the ERP's vendor number beside the procurement platform's supplier id, because one customer commonly reaches this shop through both. `external_id` is the leading system; this is the rest, and the next one costs no column. Not something to search on: this contract publishes no column filter at all, and the store compares such a field as a whole document — look the account up by `external_id` and read this off the answer.", type: "object", required: false },
  { key: "fallbackContactId", option: "--fallback-contact-id <fallback-contact-id>", name: "fallback_contact_id", type: "string", required: false },
  { key: "frameAncestors", option: "--frame-ancestors <frame-ancestors>", name: "frame_ancestors", description: "The sites that may show this account's visits inside a frame — the address of the procurement system or trade software that embeds the shop, as http(s) origins separated by spaces or new lines (`*.` allows one level of subdomain). The storefront answers them as the visit's `frame-ancestors`, and only for the visit. Empty — the ordinary case — means the shop opens in a window of its own and cannot be framed. Anything that is not an origin is refused.", type: "string", required: false },
  { key: "idsCustomerName", option: "--ids-customer-name <ids-customer-name>", name: "ids_customer_name", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form jsonb this tenant owns, and the extension point this entity has never had — anything about the partner relationship that this app does not model, up to the day it earns a column. Nothing here is read when a visit is served: the account's own columns are what the app acts on, `source_data` is what the source said, and this is what you say.", type: "object", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", type: "string", required: false },
  { key: "purchaseMode", option: "--purchase-mode <purchase-mode>", name: "purchase_mode", description: "Null is ignored: a new account takes the default, a corrected one keeps its value.", type: "string", required: false },
  { key: "secureOci", option: "--secure-oci <secure-oci>", name: "secure_oci", description: "Null is ignored: a new account takes the default, a corrected one keeps its value.", type: "boolean", required: false },
  { key: "sessionTtlOverrideMinutes", option: "--session-ttl-override-minutes <session-ttl-override-minutes>", name: "session_ttl_override_minutes", description: "How long a visit of this account stays open, overriding the tenant's `session_ttl_minutes` setting. Null — the ordinary case — means the tenant's lifetime.", type: "integer", required: false },
  { key: "sharedSecret", option: "--shared-secret <shared-secret>", name: "shared_secret", type: "string", required: false, secret: true },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this account was last confirmed against its source. A delta run asks for changes since it, and an operator reads it to see that a feed has gone quiet. Editing the account here does not touch it: it says when the SOURCE was last seen, not when the row changed. Null for an account no source owns.", type: "string", required: false },
  { key: "startPageUrl", option: "--start-page-url <start-page-url>", name: "start_page_url", description: "Where a buyer of THIS account lands after entry, overriding the tenant's `storefront_url` setting. Leave it empty: the entry URL is derived from the storefront address (`entry_url`), and an override is for a buyer who should land on a page of their own. Its host is the host the entry URL is derived from.", type: "string", required: false },
  { key: "unknownUserPolicy", option: "--unknown-user-policy <unknown-user-policy>", name: "unknown_user_policy", description: "Null is ignored: a new account takes the default, a corrected one keeps its value.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
  { key: "loginToken", option: "--login-token <login-token>", name: "login_token", type: "string", required: false, secret: true },
  { key: "protocolVersion", option: "--protocol-version <protocol-version>", name: "protocol_version", description: "The version of its protocol the account speaks — one of GET /punchout/vocabularies/protocol-versions for that protocol: OCI 4.0 or 5.0 (it decides which fields a hand-back carries), an IDS version this shop answers `SV` with. A cXML account states none; each cXML document carries its own. Any other value is refused. Omitted means the protocol's default.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said about this account, kept as it said it. Carries the ETag a write-back has to hand back in `If-Match`, and the source fields this app does not model — without it those are lost on the first edit made here. Not a place for anything the partner authenticates with: what an ERP sends to get in is written to the account's own write-only fields, which no route answers.", type: "object", required: false },
];
punchout
  .command(`accounts-create`)
  .description(`Adds a punchout account; its credentials are stored and never returned. \`enabled\` defaults to false, and creating an enabled account is refused with 409 unless the tenant has switched the entry URL check off. A \`code\` or \`external_id\` already in use is refused with 409. A version the protocol does not have, a half-filled \`classification_target\` or a \`frame_ancestors\` entry that is not an origin is refused with 400.`)
  .option(`--channel-code <channel-code>`, ``)
  .option(`--code <code>`, ``)
  .option(`--name <name>`, ``)
  .option(`--protocol <protocol>`, ``)
  .option(`--auth-strategy <auth-strategy>`, `Null is ignored: a new account takes the default, a corrected one keeps its value.`)
  .option(`--classification-target <classification-target>`, `The classification system and release this account's procurement system files lines under, \`{system, release}\` — a system code and a release version as the classifications app offers them (GET /v1/classifications/standards). A mapping reading the \`classification\` source sends each article's class in that target: exactly where the article carries it, translated where a mapping exists, empty where nothing fits. Null — the ordinary case — means the tenant's delivery default, and with none either the shipped cXML rows send the \`unspsc\` attribute as before. One half without the other is refused.`)
  .option(`--credential-domain <credential-domain>`, ``)
  .option(`--credential-identity <credential-identity>`, ``)
  .option(`--credential-secret <credential-secret>`, ``)
  .option(
    `--echo-entry-parameters [value]`,
    `OCI only: send the entry call's own query parameters back with the hand-back, for an SRM that expects them. Credential parameters are never sent back. Null is ignored: a new account takes the default, a corrected one keeps its value.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--enabled [value]`,
    `Null is ignored: a new account takes the default, a corrected one keeps its value.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--external-id <external-id>`, `The key this punchout account has in the system that OWNS it. An account is a partner identity, and the procurement platform on the other side knows the relationship by an id of its own — a supplier id, a vendor number, an IDS customer name. Unique per tenant where it is set, so a repeated import updates the account it wrote last time instead of adding a second one. \`code\` is what this shop calls the partner; this is what the partner calls itself. Null for an account an operator typed in, which is the ordinary case.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this partner, keyed by system name — the ERP's vendor number beside the procurement platform's supplier id, because one customer commonly reaches this shop through both. \`external_id\` is the leading system; this is the rest, and the next one costs no column. Not something to search on: this contract publishes no column filter at all, and the store compares such a field as a whole document — look the account up by \`external_id\` and read this off the answer.`)
  .option(`--fallback-contact-id <fallback-contact-id>`, ``)
  .option(`--frame-ancestors <frame-ancestors>`, `The sites that may show this account's visits inside a frame — the address of the procurement system or trade software that embeds the shop, as http(s) origins separated by spaces or new lines (\`*.\` allows one level of subdomain). The storefront answers them as the visit's \`frame-ancestors\`, and only for the visit. Empty — the ordinary case — means the shop opens in a window of its own and cannot be framed. Anything that is not an origin is refused.`)
  .option(`--ids-customer-name <ids-customer-name>`, ``)
  .option(`--metadata <metadata>`, `Free-form jsonb this tenant owns, and the extension point this entity has never had — anything about the partner relationship that this app does not model, up to the day it earns a column. Nothing here is read when a visit is served: the account's own columns are what the app acts on, \`source_data\` is what the source said, and this is what you say.`)
  .option(`--organization-id <organization-id>`, ``)
  .option(`--purchase-mode <purchase-mode>`, `Null is ignored: a new account takes the default, a corrected one keeps its value.`)
  .option(
    `--secure-oci [value]`,
    `Null is ignored: a new account takes the default, a corrected one keeps its value.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--session-ttl-override-minutes <session-ttl-override-minutes>`, `How long a visit of this account stays open, overriding the tenant's \`session_ttl_minutes\` setting. Null — the ordinary case — means the tenant's lifetime.`, parseInteger)
  .option(`--shared-secret <shared-secret>`, ``)
  .option(`--source-synced-at <source-synced-at>`, `When this account was last confirmed against its source. A delta run asks for changes since it, and an operator reads it to see that a feed has gone quiet. Editing the account here does not touch it: it says when the SOURCE was last seen, not when the row changed. Null for an account no source owns.`)
  .option(`--start-page-url <start-page-url>`, `Where a buyer of THIS account lands after entry, overriding the tenant's \`storefront_url\` setting. Leave it empty: the entry URL is derived from the storefront address (\`entry_url\`), and an override is for a buyer who should land on a page of their own. Its host is the host the entry URL is derived from.`)
  .option(`--unknown-user-policy <unknown-user-policy>`, `Null is ignored: a new account takes the default, a corrected one keeps its value.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .option(`--login-token <login-token>`, ``)
  .option(`--protocol-version <protocol-version>`, `The version of its protocol the account speaks — one of GET /punchout/vocabularies/protocol-versions for that protocol: OCI 4.0 or 5.0 (it decides which fields a hand-back carries), an IDS version this shop answers \`SV\` with. A cXML account states none; each cXML document carries its own. Any other value is refused. Omitted means the protocol's default.`)
  .option(`--source-data <source-data>`, `What the source said about this account, kept as it said it. Carries the ETag a write-back has to hand back in \`If-Match\`, and the source fields this app does not model — without it those are lost on the first edit made here. Not a place for anything the partner authenticates with: what an ERP sends to get in is written to the account's own write-only fields, which no route answers.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { channelCode, code, name, protocol, authStrategy, classificationTarget, credentialDomain, credentialIdentity, credentialSecret, echoEntryParameters, enabled, externalId, externalRefs, fallbackContactId, frameAncestors, idsCustomerName, metadata, organizationId, purchaseMode, secureOci, sessionTtlOverrideMinutes, sharedSecret, sourceSyncedAt, startPageUrl, unknownUserPolicy, idempotencyKey, loginToken, protocolVersion, sourceData } = await promptForMissing(
          _options,
          accountsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/accounts";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (authStrategy !== undefined) {
          _payload["auth_strategy"] = authStrategy;
        }
        if (channelCode !== undefined) {
          _payload["channel_code"] = channelCode;
        }
        if (classificationTarget !== undefined) {
          _payload["classification_target"] = resolveBodyParam(classificationTarget);
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (credentialDomain !== undefined) {
          _payload["credential_domain"] = credentialDomain;
        }
        if (credentialIdentity !== undefined) {
          _payload["credential_identity"] = credentialIdentity;
        }
        if (credentialSecret !== undefined) {
          _payload["credential_secret"] = credentialSecret;
        }
        if (echoEntryParameters !== undefined) {
          _payload["echo_entry_parameters"] = echoEntryParameters;
        }
        if (enabled !== undefined) {
          _payload["enabled"] = enabled;
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (fallbackContactId !== undefined) {
          _payload["fallback_contact_id"] = fallbackContactId;
        }
        if (frameAncestors !== undefined) {
          _payload["frame_ancestors"] = frameAncestors;
        }
        if (idsCustomerName !== undefined) {
          _payload["ids_customer_name"] = idsCustomerName;
        }
        if (loginToken !== undefined) {
          _payload["login_token"] = loginToken;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (protocol !== undefined) {
          _payload["protocol"] = protocol;
        }
        if (protocolVersion !== undefined) {
          _payload["protocol_version"] = protocolVersion;
        }
        if (purchaseMode !== undefined) {
          _payload["purchase_mode"] = purchaseMode;
        }
        if (secureOci !== undefined) {
          _payload["secure_oci"] = secureOci;
        }
        if (sessionTtlOverrideMinutes !== undefined) {
          _payload["session_ttl_override_minutes"] = sessionTtlOverrideMinutes;
        }
        if (sharedSecret !== undefined) {
          _payload["shared_secret"] = sharedSecret;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (startPageUrl !== undefined) {
          _payload["start_page_url"] = startPageUrl;
        }
        if (unknownUserPolicy !== undefined) {
          _payload["unknown_user_policy"] = unknownUserPolicy;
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
registerPromptSpecs(punchout.commands.at(-1)!, accountsCreateSpecs, { method: "post" });
const accountsDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the punchout account.", type: "string", required: true, resource: { listPath: "/punchout/accounts", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
punchout
  .command(`accounts-delete`)
  .description(`Deletes the account together with its sessions, its own field mappings and its refused entries. An account with a transfer on record is refused with 409; set \`enabled: false\` instead. An unknown id answers 404.`)
  .option(`--id <id>`, `Id of the punchout account.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          accountsDeleteSpecs,
          _command,
        );
        await confirmDestructive(`punchout accounts-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/accounts\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(punchout.commands.at(-1)!, accountsDeleteSpecs, { method: "delete", destructive: true });
const accountsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the punchout account.", type: "string", required: true, resource: { listPath: "/punchout/accounts", hasLimit: true } },
];
punchout
  .command(`accounts-get`)
  .description(`Returns one punchout account with its \`entry_url\`. Credentials are never returned. An unknown id answers 404.`)
  .option(`--id <id>`, `Id of the punchout account.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          accountsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/accounts\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(punchout.commands.at(-1)!, accountsGetSpecs, { method: "get" });
const accountsUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the punchout account.", type: "string", required: true, resource: { listPath: "/punchout/accounts", hasLimit: true } },
  { key: "authStrategy", option: "--auth-strategy <auth-strategy>", name: "auth_strategy", description: "Null is ignored: a new account takes the default, a corrected one keeps its value.", type: "string", required: false },
  { key: "channelCode", option: "--channel-code <channel-code>", name: "channel_code", type: "string", required: false },
  { key: "classificationTarget", option: "--classification-target <classification-target>", name: "classification_target", description: "The classification system and release this account's procurement system files lines under, `{system, release}` — a system code and a release version as the classifications app offers them (GET /v1/classifications/standards). A mapping reading the `classification` source sends each article's class in that target: exactly where the article carries it, translated where a mapping exists, empty where nothing fits. Null — the ordinary case — means the tenant's delivery default, and with none either the shipped cXML rows send the `unspsc` attribute as before. One half without the other is refused.", type: "object", required: false },
  { key: "code", option: "--code <code>", name: "code", type: "string", required: false },
  { key: "credentialDomain", option: "--credential-domain <credential-domain>", name: "credential_domain", type: "string", required: false },
  { key: "credentialIdentity", option: "--credential-identity <credential-identity>", name: "credential_identity", type: "string", required: false },
  { key: "credentialSecret", option: "--credential-secret <credential-secret>", name: "credential_secret", type: "string", required: false, secret: true },
  { key: "echoEntryParameters", option: "--echo-entry-parameters <echo-entry-parameters>", name: "echo_entry_parameters", description: "OCI only: send the entry call's own query parameters back with the hand-back, for an SRM that expects them. Credential parameters are never sent back. Null is ignored: a new account takes the default, a corrected one keeps its value.", type: "boolean", required: false },
  { key: "enabled", option: "--enabled <enabled>", name: "enabled", description: "Null is ignored: a new account takes the default, a corrected one keeps its value.", type: "boolean", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The key this punchout account has in the system that OWNS it. An account is a partner identity, and the procurement platform on the other side knows the relationship by an id of its own — a supplier id, a vendor number, an IDS customer name. Unique per tenant where it is set, so a repeated import updates the account it wrote last time instead of adding a second one. `code` is what this shop calls the partner; this is what the partner calls itself. Null for an account an operator typed in, which is the ordinary case.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this partner, keyed by system name — the ERP's vendor number beside the procurement platform's supplier id, because one customer commonly reaches this shop through both. `external_id` is the leading system; this is the rest, and the next one costs no column. Not something to search on: this contract publishes no column filter at all, and the store compares such a field as a whole document — look the account up by `external_id` and read this off the answer.", type: "object", required: false },
  { key: "fallbackContactId", option: "--fallback-contact-id <fallback-contact-id>", name: "fallback_contact_id", type: "string", required: false },
  { key: "frameAncestors", option: "--frame-ancestors <frame-ancestors>", name: "frame_ancestors", description: "The sites that may show this account's visits inside a frame — the address of the procurement system or trade software that embeds the shop, as http(s) origins separated by spaces or new lines (`*.` allows one level of subdomain). The storefront answers them as the visit's `frame-ancestors`, and only for the visit. Empty — the ordinary case — means the shop opens in a window of its own and cannot be framed. Anything that is not an origin is refused.", type: "string", required: false },
  { key: "idsCustomerName", option: "--ids-customer-name <ids-customer-name>", name: "ids_customer_name", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form jsonb this tenant owns, and the extension point this entity has never had — anything about the partner relationship that this app does not model, up to the day it earns a column. Nothing here is read when a visit is served: the account's own columns are what the app acts on, `source_data` is what the source said, and this is what you say.", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", type: "string", required: false },
  { key: "protocol", option: "--protocol <protocol>", name: "protocol", type: "string", required: false },
  { key: "purchaseMode", option: "--purchase-mode <purchase-mode>", name: "purchase_mode", description: "Null is ignored: a new account takes the default, a corrected one keeps its value.", type: "string", required: false },
  { key: "secureOci", option: "--secure-oci <secure-oci>", name: "secure_oci", description: "Null is ignored: a new account takes the default, a corrected one keeps its value.", type: "boolean", required: false },
  { key: "sessionTtlOverrideMinutes", option: "--session-ttl-override-minutes <session-ttl-override-minutes>", name: "session_ttl_override_minutes", description: "How long a visit of this account stays open, overriding the tenant's `session_ttl_minutes` setting. Null — the ordinary case — means the tenant's lifetime.", type: "integer", required: false },
  { key: "sharedSecret", option: "--shared-secret <shared-secret>", name: "shared_secret", type: "string", required: false, secret: true },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this account was last confirmed against its source. A delta run asks for changes since it, and an operator reads it to see that a feed has gone quiet. Editing the account here does not touch it: it says when the SOURCE was last seen, not when the row changed. Null for an account no source owns.", type: "string", required: false },
  { key: "startPageUrl", option: "--start-page-url <start-page-url>", name: "start_page_url", description: "Where a buyer of THIS account lands after entry, overriding the tenant's `storefront_url` setting. Leave it empty: the entry URL is derived from the storefront address (`entry_url`), and an override is for a buyer who should land on a page of their own. Its host is the host the entry URL is derived from.", type: "string", required: false },
  { key: "unknownUserPolicy", option: "--unknown-user-policy <unknown-user-policy>", name: "unknown_user_policy", description: "Null is ignored: a new account takes the default, a corrected one keeps its value.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
  { key: "loginToken", option: "--login-token <login-token>", name: "login_token", type: "string", required: false, secret: true },
  { key: "protocolVersion", option: "--protocol-version <protocol-version>", name: "protocol_version", description: "The version of its protocol the account speaks — one of GET /punchout/vocabularies/protocol-versions for that protocol: OCI 4.0 or 5.0 (it decides which fields a hand-back carries), an IDS version this shop answers `SV` with. A cXML account states none; each cXML document carries its own. Any other value is refused. Omitted means the protocol's default.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said about this account, kept as it said it. Carries the ETag a write-back has to hand back in `If-Match`, and the source fields this app does not model — without it those are lost on the first edit made here. Not a place for anything the partner authenticates with: what an ERP sends to get in is written to the account's own write-only fields, which no route answers.", type: "object", required: false },
];
punchout
  .command(`accounts-update`)
  .description(`Changes the fields the body names, credentials included. Enabling a disabled account is refused with 409 until its current entry URL has passed the probe, unless the tenant has switched that check off. A change that alters the entry URL clears the stored probe result. Invalid values are refused with 400 as on create. An unknown id answers 404.`)
  .option(`--id <id>`, `Id of the punchout account.`)
  .option(`--auth-strategy <auth-strategy>`, `Null is ignored: a new account takes the default, a corrected one keeps its value.`)
  .option(`--channel-code <channel-code>`, ``)
  .option(`--classification-target <classification-target>`, `The classification system and release this account's procurement system files lines under, \`{system, release}\` — a system code and a release version as the classifications app offers them (GET /v1/classifications/standards). A mapping reading the \`classification\` source sends each article's class in that target: exactly where the article carries it, translated where a mapping exists, empty where nothing fits. Null — the ordinary case — means the tenant's delivery default, and with none either the shipped cXML rows send the \`unspsc\` attribute as before. One half without the other is refused.`)
  .option(`--code <code>`, ``)
  .option(`--credential-domain <credential-domain>`, ``)
  .option(`--credential-identity <credential-identity>`, ``)
  .option(`--credential-secret <credential-secret>`, ``)
  .option(
    `--echo-entry-parameters [value]`,
    `OCI only: send the entry call's own query parameters back with the hand-back, for an SRM that expects them. Credential parameters are never sent back. Null is ignored: a new account takes the default, a corrected one keeps its value.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--enabled [value]`,
    `Null is ignored: a new account takes the default, a corrected one keeps its value.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--external-id <external-id>`, `The key this punchout account has in the system that OWNS it. An account is a partner identity, and the procurement platform on the other side knows the relationship by an id of its own — a supplier id, a vendor number, an IDS customer name. Unique per tenant where it is set, so a repeated import updates the account it wrote last time instead of adding a second one. \`code\` is what this shop calls the partner; this is what the partner calls itself. Null for an account an operator typed in, which is the ordinary case.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this partner, keyed by system name — the ERP's vendor number beside the procurement platform's supplier id, because one customer commonly reaches this shop through both. \`external_id\` is the leading system; this is the rest, and the next one costs no column. Not something to search on: this contract publishes no column filter at all, and the store compares such a field as a whole document — look the account up by \`external_id\` and read this off the answer.`)
  .option(`--fallback-contact-id <fallback-contact-id>`, ``)
  .option(`--frame-ancestors <frame-ancestors>`, `The sites that may show this account's visits inside a frame — the address of the procurement system or trade software that embeds the shop, as http(s) origins separated by spaces or new lines (\`*.\` allows one level of subdomain). The storefront answers them as the visit's \`frame-ancestors\`, and only for the visit. Empty — the ordinary case — means the shop opens in a window of its own and cannot be framed. Anything that is not an origin is refused.`)
  .option(`--ids-customer-name <ids-customer-name>`, ``)
  .option(`--metadata <metadata>`, `Free-form jsonb this tenant owns, and the extension point this entity has never had — anything about the partner relationship that this app does not model, up to the day it earns a column. Nothing here is read when a visit is served: the account's own columns are what the app acts on, \`source_data\` is what the source said, and this is what you say.`)
  .option(`--name <name>`, ``)
  .option(`--organization-id <organization-id>`, ``)
  .option(`--protocol <protocol>`, ``)
  .option(`--purchase-mode <purchase-mode>`, `Null is ignored: a new account takes the default, a corrected one keeps its value.`)
  .option(
    `--secure-oci [value]`,
    `Null is ignored: a new account takes the default, a corrected one keeps its value.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--session-ttl-override-minutes <session-ttl-override-minutes>`, `How long a visit of this account stays open, overriding the tenant's \`session_ttl_minutes\` setting. Null — the ordinary case — means the tenant's lifetime.`, parseInteger)
  .option(`--shared-secret <shared-secret>`, ``)
  .option(`--source-synced-at <source-synced-at>`, `When this account was last confirmed against its source. A delta run asks for changes since it, and an operator reads it to see that a feed has gone quiet. Editing the account here does not touch it: it says when the SOURCE was last seen, not when the row changed. Null for an account no source owns.`)
  .option(`--start-page-url <start-page-url>`, `Where a buyer of THIS account lands after entry, overriding the tenant's \`storefront_url\` setting. Leave it empty: the entry URL is derived from the storefront address (\`entry_url\`), and an override is for a buyer who should land on a page of their own. Its host is the host the entry URL is derived from.`)
  .option(`--unknown-user-policy <unknown-user-policy>`, `Null is ignored: a new account takes the default, a corrected one keeps its value.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .option(`--login-token <login-token>`, ``)
  .option(`--protocol-version <protocol-version>`, `The version of its protocol the account speaks — one of GET /punchout/vocabularies/protocol-versions for that protocol: OCI 4.0 or 5.0 (it decides which fields a hand-back carries), an IDS version this shop answers \`SV\` with. A cXML account states none; each cXML document carries its own. Any other value is refused. Omitted means the protocol's default.`)
  .option(`--source-data <source-data>`, `What the source said about this account, kept as it said it. Carries the ETag a write-back has to hand back in \`If-Match\`, and the source fields this app does not model — without it those are lost on the first edit made here. Not a place for anything the partner authenticates with: what an ERP sends to get in is written to the account's own write-only fields, which no route answers.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, authStrategy, channelCode, classificationTarget, code, credentialDomain, credentialIdentity, credentialSecret, echoEntryParameters, enabled, externalId, externalRefs, fallbackContactId, frameAncestors, idsCustomerName, metadata, name, organizationId, protocol, purchaseMode, secureOci, sessionTtlOverrideMinutes, sharedSecret, sourceSyncedAt, startPageUrl, unknownUserPolicy, idempotencyKey, loginToken, protocolVersion, sourceData } = await promptForMissing(
          _options,
          accountsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/accounts\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (authStrategy !== undefined) {
          _payload["auth_strategy"] = authStrategy;
        }
        if (channelCode !== undefined) {
          _payload["channel_code"] = channelCode;
        }
        if (classificationTarget !== undefined) {
          _payload["classification_target"] = resolveBodyParam(classificationTarget);
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (credentialDomain !== undefined) {
          _payload["credential_domain"] = credentialDomain;
        }
        if (credentialIdentity !== undefined) {
          _payload["credential_identity"] = credentialIdentity;
        }
        if (credentialSecret !== undefined) {
          _payload["credential_secret"] = credentialSecret;
        }
        if (echoEntryParameters !== undefined) {
          _payload["echo_entry_parameters"] = echoEntryParameters;
        }
        if (enabled !== undefined) {
          _payload["enabled"] = enabled;
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (fallbackContactId !== undefined) {
          _payload["fallback_contact_id"] = fallbackContactId;
        }
        if (frameAncestors !== undefined) {
          _payload["frame_ancestors"] = frameAncestors;
        }
        if (idsCustomerName !== undefined) {
          _payload["ids_customer_name"] = idsCustomerName;
        }
        if (loginToken !== undefined) {
          _payload["login_token"] = loginToken;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (protocol !== undefined) {
          _payload["protocol"] = protocol;
        }
        if (protocolVersion !== undefined) {
          _payload["protocol_version"] = protocolVersion;
        }
        if (purchaseMode !== undefined) {
          _payload["purchase_mode"] = purchaseMode;
        }
        if (secureOci !== undefined) {
          _payload["secure_oci"] = secureOci;
        }
        if (sessionTtlOverrideMinutes !== undefined) {
          _payload["session_ttl_override_minutes"] = sessionTtlOverrideMinutes;
        }
        if (sharedSecret !== undefined) {
          _payload["shared_secret"] = sharedSecret;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (startPageUrl !== undefined) {
          _payload["start_page_url"] = startPageUrl;
        }
        if (unknownUserPolicy !== undefined) {
          _payload["unknown_user_policy"] = unknownUserPolicy;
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
registerPromptSpecs(punchout.commands.at(-1)!, accountsUpdateSpecs, { method: "put" });
const accountsPreviewSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the punchout account.", type: "string", required: true, resource: { listPath: "/punchout/accounts", hasLimit: true } },
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "The cart to produce the payload for — already priced, the way a hand-back reads one.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
punchout
  .command(`accounts-preview`)
  .description(`What a buyer's system would receive, before a buyer is in the shop: the account's mappings run over a cart that exists, through the same production code a real hand-back runs, and the field set or the document that comes out. Writes nothing — no visit, no transfer, no correlation key kept — and posts nothing. \`mapping\` says which mappings produced nothing and why, because a field the document deliberately leaves out reads exactly like one whose source resolved to nothing and only one of the two is a fault.`)
  .option(`--id <id>`, `Id of the punchout account.`)
  .option(`--cart-id <cart-id>`, `The cart to produce the payload for — already priced, the way a hand-back reads one.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, cartId, idempotencyKey } = await promptForMissing(
          _options,
          accountsPreviewSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/accounts\/{id}\/preview".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (cartId !== undefined) {
          _payload["cart_id"] = cartId;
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
registerPromptSpecs(punchout.commands.at(-1)!, accountsPreviewSpecs, { method: "post" });
const accountsProbeSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the punchout account.", type: "string", required: true, resource: { listPath: "/punchout/accounts", hasLimit: true } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
punchout
  .command(`accounts-probe`)
  .description(`Punchout entry is served on the tenant's own storefront host and never by this app (adr/ADR-0002), so whether an account is reachable is a fact about somebody else's runtime — a per-DOMAIN fact, which no install-time check can see. The probe calls the account's own public entry address, carrying a single-use token this app's entry route echoes back, and records what it found: reachable, not_found, not_entry, wrong_host, tls, timeout, unreachable, unconfigured. Only the echo counts as reachable — a storefront that answers 200 with its own page for every unknown path is exactly the setup this exists to catch. The outcome, the address it was taken on and what came back are answered and kept on the account. Changing the entry URL retires the finding.`)
  .option(`--id <id>`, `Id of the punchout account.`)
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
          accountsProbeSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/accounts\/{id}\/probe".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(punchout.commands.at(-1)!, accountsProbeSpecs, { method: "post" });
const accountsTestSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the punchout account.", type: "string", required: true, resource: { listPath: "/punchout/accounts", hasLimit: true } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
punchout
  .command(`accounts-test`)
  .description(`The operator's way to tell "the ERP is configured wrong" from "we are broken", with no procurement system in the loop. Builds the entry call this account would receive — its own credentials, in the transport its standard uses — hands it to the same adapter an ERP reaches, and answers the status, the headers and the body the storefront would have written out, rather than a summary of them. It leaves nothing that acts: an entry call opens a visit, so the visit it opened is marked as the tester's and revoked before the answer goes back, its refusals do not count against the credential throttle, and it sends no action that imports a cart. It creates no cart and records no transfer.`)
  .option(`--id <id>`, `Id of the punchout account.`)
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
          accountsTestSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/accounts\/{id}\/test".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(punchout.commands.at(-1)!, accountsTestSpecs, { method: "post" });
const defaultsSpecs: PromptSpec[] = [
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
punchout
  .command(`defaults`)
  .description(`Adds the shipped field mappings the tenant is missing, for all three protocols. A tenant-wide mapping with the same scope and target is left as it is, switched off or not. Some older mappings are also moved to current sources. It runs on install and upgrade too, and is safe to repeat.`)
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
        const _apiPath = "\/punchout\/defaults";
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
registerPromptSpecs(punchout.commands.at(-1)!, defaultsSpecs, { method: "post" });
const entryRefusalsListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
punchout
  .command(`entry-refusals-list`)
  .description(`Returns the refused entry calls and claims, with the reason the external system is not told. The app writes them; callers only read. Every column doubles as an exact-match query filter; an unknown query key is refused with 400 \`unknown_filter\`. A \`limit\` above 200 is read as 200.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, filter } = await promptForMissing(
          _options,
          entryRefusalsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/entry-refusals";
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
registerPromptSpecs(punchout.commands.at(-1)!, entryRefusalsListSpecs, { method: "get" });
const entryCxmlSpecs: PromptSpec[] = [
  { key: "accountCode", option: "--account-code <account-code>", name: "account_code", description: "The `code` of the punchout account the external system enters.", type: "string", required: true },
  { key: "method", option: "--method <method>", name: "method", description: "The method the external system used ('GET' for a typical OCI entry, 'POST' for cXML/IDS).", type: "string", required: true },
  { key: "bodyB64", option: "--body-b64 <body-b64>", name: "body_b64", description: "The raw request body, base64-encoded. Base64 because a cXML or IDS document must survive byte-for-byte — re-serialising it breaks signatures and encodings.", type: "string", required: false },
  { key: "clientIp", option: "--client-ip <client-ip>", name: "client_ip", description: "The external system's IP, for the session record and rate accounting.", type: "string", required: false },
  { key: "contentType", option: "--content-type <content-type>", name: "content_type", description: "The body content type as sent.", type: "string", required: false },
  { key: "headers", option: "--headers <headers>", name: "headers", description: "Request headers as sent, minus hop-by-hop and storefront session headers.", type: "object", required: false },
  { key: "query", option: "--query <query>", name: "query", description: "Query parameters as sent — OCI carries USERNAME/PASSWORD/HOOK_URL here.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
punchout
  .command(`entry-cxml`)
  .description(`cXML PunchOutSetupRequest for the account named in the path. The answer must be the PunchOutSetupResponse itself, in the same HTTP response — which is the whole reason ADR-0002 exists. What authenticates is Sender/Credential, not From: in the usual shape a network hub has already verified the buyer and presents its OWN credential (§5.3.2.2). Direct PunchOut (§5.7) authenticates by MAC or client certificate and is not supported. A requisition is reopened with operation — create, edit and inspect are served, with the ERP sending the lines back in the request and inspect recorded as view-only; source is not. Reached from the tenant's storefront host, never from this app's own URL and never as a public gateway route — see adr/ADR-0002. The storefront pass-through forwards the ERP's request as the envelope above and returns this answer unchanged.`)
  .option(`--account-code <account-code>`, `The \`code\` of the punchout account the external system enters.`)
  .option(`--method <method>`, `The method the external system used ('GET' for a typical OCI entry, 'POST' for cXML/IDS).`)
  .option(`--body-b64 <body-b64>`, `The raw request body, base64-encoded. Base64 because a cXML or IDS document must survive byte-for-byte — re-serialising it breaks signatures and encodings.`)
  .option(`--client-ip <client-ip>`, `The external system's IP, for the session record and rate accounting.`)
  .option(`--content-type <content-type>`, `The body content type as sent.`)
  .option(`--headers <headers>`, `Request headers as sent, minus hop-by-hop and storefront session headers.`)
  .option(`--query <query>`, `Query parameters as sent — OCI carries USERNAME/PASSWORD/HOOK_URL here.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { accountCode, method, bodyB64, clientIp, contentType, headers, query, idempotencyKey } = await promptForMissing(
          _options,
          entryCxmlSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/entry\/cxml\/{account_code}".replace("{account_code}", encodeURIComponent(simpleValue(accountCode, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (bodyB64 !== undefined) {
          _payload["body_b64"] = bodyB64;
        }
        if (clientIp !== undefined) {
          _payload["client_ip"] = clientIp;
        }
        if (contentType !== undefined) {
          _payload["content_type"] = contentType;
        }
        if (headers !== undefined) {
          _payload["headers"] = resolveBodyParam(headers);
        }
        if (method !== undefined) {
          _payload["method"] = method;
        }
        if (query !== undefined) {
          _payload["query"] = resolveBodyParam(query);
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
registerPromptSpecs(punchout.commands.at(-1)!, entryCxmlSpecs, { method: "post" });
const entryIdsSpecs: PromptSpec[] = [
  { key: "method", option: "--method <method>", name: "method", description: "The method the external system used ('GET' for a typical OCI entry, 'POST' for cXML/IDS).", type: "string", required: true },
  { key: "bodyB64", option: "--body-b64 <body-b64>", name: "body_b64", description: "The raw request body, base64-encoded. Base64 because a cXML or IDS document must survive byte-for-byte — re-serialising it breaks signatures and encodings.", type: "string", required: false },
  { key: "clientIp", option: "--client-ip <client-ip>", name: "client_ip", description: "The external system's IP, for the session record and rate accounting.", type: "string", required: false },
  { key: "contentType", option: "--content-type <content-type>", name: "content_type", description: "The body content type as sent.", type: "string", required: false },
  { key: "headers", option: "--headers <headers>", name: "headers", description: "Request headers as sent, minus hop-by-hop and storefront session headers.", type: "object", required: false },
  { key: "query", option: "--query <query>", name: "query", description: "Query parameters as sent — OCI carries USERNAME/PASSWORD/HOOK_URL here.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
punchout
  .command(`entry-ids`)
  .description(`IDS entry on one shared endpoint: the account is resolved from name_kunde in the body and authenticated with pw_kunde, plus kndnr where the tenant requires it or the call sends it — what LI answers is what is enforced. POST-only with multipart/form-data — the standard rules GET out because a cart does not fit in a query string (§5.1a) — and parameter names are lower-case single words. WKE (shop), ADL (one article), AS (a search) and WKS (a cart sent in, which always becomes a NEW cart) authenticate; LI and SV are answered BEFORE authentication, because the standard sends only the action code with them and they are what makes setup self-service. HLS, the heating-label list, is refused as not implemented rather than falling through to "come in and shop". Reached from the tenant's storefront host, never from this app's own URL and never as a public gateway route — see adr/ADR-0002. The storefront pass-through forwards the ERP's request as the envelope above and returns this answer unchanged.`)
  .option(`--method <method>`, `The method the external system used ('GET' for a typical OCI entry, 'POST' for cXML/IDS).`)
  .option(`--body-b64 <body-b64>`, `The raw request body, base64-encoded. Base64 because a cXML or IDS document must survive byte-for-byte — re-serialising it breaks signatures and encodings.`)
  .option(`--client-ip <client-ip>`, `The external system's IP, for the session record and rate accounting.`)
  .option(`--content-type <content-type>`, `The body content type as sent.`)
  .option(`--headers <headers>`, `Request headers as sent, minus hop-by-hop and storefront session headers.`)
  .option(`--query <query>`, `Query parameters as sent — OCI carries USERNAME/PASSWORD/HOOK_URL here.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { method, bodyB64, clientIp, contentType, headers, query, idempotencyKey } = await promptForMissing(
          _options,
          entryIdsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/entry\/ids";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (bodyB64 !== undefined) {
          _payload["body_b64"] = bodyB64;
        }
        if (clientIp !== undefined) {
          _payload["client_ip"] = clientIp;
        }
        if (contentType !== undefined) {
          _payload["content_type"] = contentType;
        }
        if (headers !== undefined) {
          _payload["headers"] = resolveBodyParam(headers);
        }
        if (method !== undefined) {
          _payload["method"] = method;
        }
        if (query !== undefined) {
          _payload["query"] = resolveBodyParam(query);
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
registerPromptSpecs(punchout.commands.at(-1)!, entryIdsSpecs, { method: "post" });
const entryOciSpecs: PromptSpec[] = [
  { key: "accountCode", option: "--account-code <account-code>", name: "account_code", description: "The `code` of the punchout account the external system enters.", type: "string", required: true },
  { key: "method", option: "--method <method>", name: "method", description: "The method the external system used ('GET' for a typical OCI entry, 'POST' for cXML/IDS).", type: "string", required: true },
  { key: "bodyB64", option: "--body-b64 <body-b64>", name: "body_b64", description: "The raw request body, base64-encoded. Base64 because a cXML or IDS document must survive byte-for-byte — re-serialising it breaks signatures and encodings.", type: "string", required: false },
  { key: "clientIp", option: "--client-ip <client-ip>", name: "client_ip", description: "The external system's IP, for the session record and rate accounting.", type: "string", required: false },
  { key: "contentType", option: "--content-type <content-type>", name: "content_type", description: "The body content type as sent.", type: "string", required: false },
  { key: "headers", option: "--headers <headers>", name: "headers", description: "Request headers as sent, minus hop-by-hop and storefront session headers.", type: "object", required: false },
  { key: "query", option: "--query <query>", name: "query", description: "Query parameters as sent — OCI carries USERNAME/PASSWORD/HOOK_URL here.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
punchout
  .command(`entry-oci`)
  .description(`OCI entry for the account named in the path — V8's externalIdentifier, so an existing ERP configuration migrates unchanged. Answers a 302 to the account's start page carrying the session handle, and nothing else: no credential and no sign-in secret ride in a redirect. FUNCTION is a closed upper-case set and only its ABSENCE means "let the buyer shop"; the Level 2 functions (DETAIL, VALIDATE, SOURCING, BACKGROUND_SEARCH, DOWNLOADJSON, DETAILADD, QUANTITYCHECK) answer 501 naming the one asked for, and an undefined one a 400 — neither counts against the credential throttle. This address also carries Secure OCI's two backend legs, INITIALIZE and RETRIEVEOCI, where the cart is FETCHED rather than posted. Reached from the tenant's storefront host, never from this app's own URL and never as a public gateway route — see adr/ADR-0002. The storefront pass-through forwards the ERP's request as the envelope above and returns this answer unchanged.`)
  .option(`--account-code <account-code>`, `The \`code\` of the punchout account the external system enters.`)
  .option(`--method <method>`, `The method the external system used ('GET' for a typical OCI entry, 'POST' for cXML/IDS).`)
  .option(`--body-b64 <body-b64>`, `The raw request body, base64-encoded. Base64 because a cXML or IDS document must survive byte-for-byte — re-serialising it breaks signatures and encodings.`)
  .option(`--client-ip <client-ip>`, `The external system's IP, for the session record and rate accounting.`)
  .option(`--content-type <content-type>`, `The body content type as sent.`)
  .option(`--headers <headers>`, `Request headers as sent, minus hop-by-hop and storefront session headers.`)
  .option(`--query <query>`, `Query parameters as sent — OCI carries USERNAME/PASSWORD/HOOK_URL here.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { accountCode, method, bodyB64, clientIp, contentType, headers, query, idempotencyKey } = await promptForMissing(
          _options,
          entryOciSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/entry\/oci\/{account_code}".replace("{account_code}", encodeURIComponent(simpleValue(accountCode, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (bodyB64 !== undefined) {
          _payload["body_b64"] = bodyB64;
        }
        if (clientIp !== undefined) {
          _payload["client_ip"] = clientIp;
        }
        if (contentType !== undefined) {
          _payload["content_type"] = contentType;
        }
        if (headers !== undefined) {
          _payload["headers"] = resolveBodyParam(headers);
        }
        if (method !== undefined) {
          _payload["method"] = method;
        }
        if (query !== undefined) {
          _payload["query"] = resolveBodyParam(query);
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
registerPromptSpecs(punchout.commands.at(-1)!, entryOciSpecs, { method: "post" });
const fieldMappingsListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
punchout
  .command(`field-mappings-list`)
  .description(`Returns field mappings, one page at a time, both the tenant-wide ones and those of single accounts. Every column doubles as an exact-match query filter; an unknown query key is refused with 400 \`unknown_filter\`. A \`limit\` above 200 is read as 200.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, filter } = await promptForMissing(
          _options,
          fieldMappingsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/field-mappings";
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
registerPromptSpecs(punchout.commands.at(-1)!, fieldMappingsListSpecs, { method: "get" });
const fieldMappingsCreateSpecs: PromptSpec[] = [
  { key: "protocol", option: "--protocol <protocol>", name: "protocol", type: "string", required: true },
  { key: "source", option: "--source <source>", name: "source", type: "string", required: true },
  { key: "target", option: "--target <target>", name: "target", type: "string", required: true },
  { key: "targetKind", option: "--target-kind <target-kind>", name: "target_kind", type: "string", required: true },
  { key: "accountId", option: "--account-id <account-id>", name: "account_id", type: "string", required: false },
  { key: "document", option: "--document <document>", name: "document", type: "string", required: false },
  { key: "emit", option: "--emit <emit>", name: "emit", type: "string", required: false },
  { key: "enabled", option: "--enabled <enabled>", name: "enabled", type: "boolean", required: false },
  { key: "mutators", option: "--mutators <mutators>", name: "mutators", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", type: "integer", required: false },
  { key: "scope", option: "--scope <scope>", name: "scope", type: "string", required: false },
  { key: "sourceConfig", option: "--source-config <source-config>", name: "source_config", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
punchout
  .command(`field-mappings-create`)
  .description(`Adds a mapping that fills one field of the hand-back. Without \`account_id\` it applies to every account of the protocol; with one, it replaces the tenant-wide mapping of the same scope and target for that account. A \`target_kind\` the protocol cannot serve is refused with 400. A second mapping for the same account, protocol, document, scope and target is refused with 409.`)
  .option(`--protocol <protocol>`, ``)
  .option(`--source <source>`, ``)
  .option(`--target <target>`, ``)
  .option(`--target-kind <target-kind>`, ``)
  .option(`--account-id <account-id>`, ``)
  .option(`--document <document>`, ``)
  .option(`--emit <emit>`, ``)
  .option(
    `--enabled [value]`,
    ``,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--mutators <mutators>`, ``)
  .option(`--position <position>`, ``, parseInteger)
  .option(`--scope <scope>`, ``)
  .option(`--source-config <source-config>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { protocol, source, target, targetKind, accountId, document, emit, enabled, mutators, position, scope, sourceConfig, idempotencyKey } = await promptForMissing(
          _options,
          fieldMappingsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/field-mappings";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (accountId !== undefined) {
          _payload["account_id"] = accountId;
        }
        if (document !== undefined) {
          _payload["document"] = document;
        }
        if (emit !== undefined) {
          _payload["emit"] = emit;
        }
        if (enabled !== undefined) {
          _payload["enabled"] = enabled;
        }
        if (mutators !== undefined) {
          _payload["mutators"] = resolveBodyParam(mutators);
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (protocol !== undefined) {
          _payload["protocol"] = protocol;
        }
        if (scope !== undefined) {
          _payload["scope"] = scope;
        }
        if (source !== undefined) {
          _payload["source"] = source;
        }
        if (sourceConfig !== undefined) {
          _payload["source_config"] = resolveBodyParam(sourceConfig);
        }
        if (target !== undefined) {
          _payload["target"] = target;
        }
        if (targetKind !== undefined) {
          _payload["target_kind"] = targetKind;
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
registerPromptSpecs(punchout.commands.at(-1)!, fieldMappingsCreateSpecs, { method: "post" });
const fieldMappingsExportSpecs: PromptSpec[] = [
  { key: "accountId", option: "--account-id <account-id>", name: "account_id", description: "The account whose mappings are written out.", type: "string", required: true },
];
punchout
  .command(`field-mappings-export`)
  .description(`The inverse of the import, and what makes a configuration reviewable and restorable outside the editor — and diffable against the installation it came from. Not a perfect inverse, and it says so: a mapping whose source the old platform has no driver for is left out and named in \`dropped\`.`)
  .option(`--account-id <account-id>`, `The account whose mappings are written out.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { accountId } = await promptForMissing(
          _options,
          fieldMappingsExportSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/field-mappings\/export";
        const _query: QueryPair[] = [];
        if (accountId !== undefined) {
          appendQuery(_query, "account_id", accountId, "form", true, false);
        }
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
registerPromptSpecs(punchout.commands.at(-1)!, fieldMappingsExportSpecs, { method: "get" });
const fieldMappingsImportSpecs: PromptSpec[] = [
  { key: "accountId", option: "--account-id <account-id>", name: "account_id", description: "The account the configuration belongs to.", type: "string", required: true },
  { key: "configuration", option: "--configuration <configuration>", name: "configuration", description: "The configuration as the old platform stored it.", type: "object", required: true },
  { key: "protocol", option: "--protocol <protocol>", name: "protocol", description: "Optional, and only as a check: it has to be the protocol the account speaks. IDS has no configuration to carry over — the old platform held its document in code.", type: "string", required: false, enum: ["oci","cxml"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
punchout
  .command(`field-mappings-import`)
  .description(`Takes a V8 \`field_mapping\` — the whole column, one protocol's sub-object, or what V8's own export action writes — and records it as mappings for one account. Idempotent on the record's own key (protocol, document, scope, target): re-importing a corrected configuration corrects the rows rather than adding beside them, which is what makes a migration rehearsable. A rule this vocabulary cannot express is NEVER stored and comes back in \`refused\` with the target it filled, the type it named and why; \`skipped\` names a group the old platform itself never read.`)
  .option(`--account-id <account-id>`, `The account the configuration belongs to.`)
  .option(`--configuration <configuration>`, `The configuration as the old platform stored it.`)
  .option(`--protocol <protocol>`, `Optional, and only as a check: it has to be the protocol the account speaks. IDS has no configuration to carry over — the old platform held its document in code.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { accountId, configuration, protocol, idempotencyKey } = await promptForMissing(
          _options,
          fieldMappingsImportSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/field-mappings\/import";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (accountId !== undefined) {
          _payload["account_id"] = accountId;
        }
        if (configuration !== undefined) {
          _payload["configuration"] = resolveBodyParam(configuration);
        }
        if (protocol !== undefined) {
          _payload["protocol"] = protocol;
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
registerPromptSpecs(punchout.commands.at(-1)!, fieldMappingsImportSpecs, { method: "post" });
const fieldMappingsDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the field mapping.", type: "string", required: true, resource: { listPath: "/punchout/field-mappings", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
punchout
  .command(`field-mappings-delete`)
  .description(`Removes the mapping for good. A deleted shipped default comes back the next time the defaults are seeded, so set \`enabled: false\` to switch one off. An unknown id answers 404.`)
  .option(`--id <id>`, `Id of the field mapping.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          fieldMappingsDeleteSpecs,
          _command,
        );
        await confirmDestructive(`punchout field-mappings-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/field-mappings\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(punchout.commands.at(-1)!, fieldMappingsDeleteSpecs, { method: "delete", destructive: true });
const fieldMappingsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the field mapping.", type: "string", required: true, resource: { listPath: "/punchout/field-mappings", hasLimit: true } },
];
punchout
  .command(`field-mappings-get`)
  .description(`Returns one field mapping with its target, source and mutators. An unknown id answers 404.`)
  .option(`--id <id>`, `Id of the field mapping.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          fieldMappingsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/field-mappings\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(punchout.commands.at(-1)!, fieldMappingsGetSpecs, { method: "get" });
const fieldMappingsUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the field mapping.", type: "string", required: true, resource: { listPath: "/punchout/field-mappings", hasLimit: true } },
  { key: "accountId", option: "--account-id <account-id>", name: "account_id", type: "string", required: false },
  { key: "document", option: "--document <document>", name: "document", type: "string", required: false },
  { key: "emit", option: "--emit <emit>", name: "emit", type: "string", required: false },
  { key: "enabled", option: "--enabled <enabled>", name: "enabled", type: "boolean", required: false },
  { key: "mutators", option: "--mutators <mutators>", name: "mutators", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", type: "integer", required: false },
  { key: "protocol", option: "--protocol <protocol>", name: "protocol", type: "string", required: false },
  { key: "scope", option: "--scope <scope>", name: "scope", type: "string", required: false },
  { key: "source", option: "--source <source>", name: "source", type: "string", required: false },
  { key: "sourceConfig", option: "--source-config <source-config>", name: "source_config", type: "object", required: false },
  { key: "target", option: "--target <target>", name: "target", type: "string", required: false },
  { key: "targetKind", option: "--target-kind <target-kind>", name: "target_kind", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
punchout
  .command(`field-mappings-update`)
  .description(`Changes the fields the body names. The mapping that results must still be one its protocol can serve (400). An unknown id answers 404.`)
  .option(`--id <id>`, `Id of the field mapping.`)
  .option(`--account-id <account-id>`, ``)
  .option(`--document <document>`, ``)
  .option(`--emit <emit>`, ``)
  .option(
    `--enabled [value]`,
    ``,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--mutators <mutators>`, ``)
  .option(`--position <position>`, ``, parseInteger)
  .option(`--protocol <protocol>`, ``)
  .option(`--scope <scope>`, ``)
  .option(`--source <source>`, ``)
  .option(`--source-config <source-config>`, ``)
  .option(`--target <target>`, ``)
  .option(`--target-kind <target-kind>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, accountId, document, emit, enabled, mutators, position, protocol, scope, source, sourceConfig, target, targetKind, idempotencyKey } = await promptForMissing(
          _options,
          fieldMappingsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/field-mappings\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (accountId !== undefined) {
          _payload["account_id"] = accountId;
        }
        if (document !== undefined) {
          _payload["document"] = document;
        }
        if (emit !== undefined) {
          _payload["emit"] = emit;
        }
        if (enabled !== undefined) {
          _payload["enabled"] = enabled;
        }
        if (mutators !== undefined) {
          _payload["mutators"] = resolveBodyParam(mutators);
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (protocol !== undefined) {
          _payload["protocol"] = protocol;
        }
        if (scope !== undefined) {
          _payload["scope"] = scope;
        }
        if (source !== undefined) {
          _payload["source"] = source;
        }
        if (sourceConfig !== undefined) {
          _payload["source_config"] = resolveBodyParam(sourceConfig);
        }
        if (target !== undefined) {
          _payload["target"] = target;
        }
        if (targetKind !== undefined) {
          _payload["target_kind"] = targetKind;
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
registerPromptSpecs(punchout.commands.at(-1)!, fieldMappingsUpdateSpecs, { method: "put" });
const sessionsListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
punchout
  .command(`sessions-list`)
  .description(`Returns punchout sessions, one page at a time, test visits included. Open sessions that have run out are marked \`expired\` before the list is read. Every column doubles as an exact-match query filter, and other query keys are ignored. A \`limit\` above 200 is read as 200.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, filter } = await promptForMissing(
          _options,
          sessionsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/sessions";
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
registerPromptSpecs(punchout.commands.at(-1)!, sessionsListSpecs, { method: "get" });
const sessionsCreateSpecs: PromptSpec[] = [
  { key: "accountId", option: "--account-id <account-id>", name: "account_id", type: "string", required: true },
  { key: "channelCode", option: "--channel-code <channel-code>", name: "channel_code", type: "string", required: true },
  { key: "expiresAt", option: "--expires-at <expires-at>", name: "expires_at", type: "string", required: true },
  { key: "protocol", option: "--protocol <protocol>", name: "protocol", type: "string", required: true },
  { key: "psid", option: "--psid <psid>", name: "psid", type: "string", required: true },
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", type: "string", required: false },
  { key: "claimedAt", option: "--claimed-at <claimed-at>", name: "claimed_at", type: "string", required: false },
  { key: "closedReason", option: "--closed-reason <closed-reason>", name: "closed_reason", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", type: "string", required: false },
  { key: "correlationKey", option: "--correlation-key <correlation-key>", name: "correlation_key", type: "string", required: false },
  { key: "entryAction", option: "--entry-action <entry-action>", name: "entry_action", type: "string", required: false },
  { key: "entryIntent", option: "--entry-intent <entry-intent>", name: "entry_intent", type: "object", required: false },
  { key: "entryPayload", option: "--entry-payload <entry-payload>", name: "entry_payload", type: "object", required: false },
  { key: "externalUserId", option: "--external-user-id <external-user-id>", name: "external_user_id", type: "string", required: false },
  { key: "orderId", option: "--order-id <order-id>", name: "order_id", type: "string", required: false },
  { key: "orderNumber", option: "--order-number <order-number>", name: "order_number", type: "string", required: false },
  { key: "orderStatus", option: "--order-status <order-status>", name: "order_status", type: "string", required: false },
  { key: "orderedAt", option: "--ordered-at <ordered-at>", name: "ordered_at", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", type: "string", required: false },
  { key: "origin", option: "--origin <origin>", name: "origin", type: "string", required: false },
  { key: "purchaseMode", option: "--purchase-mode <purchase-mode>", name: "purchase_mode", type: "string", required: false },
  { key: "returnMethod", option: "--return-method <return-method>", name: "return_method", type: "string", required: false },
  { key: "returnUrl", option: "--return-url <return-url>", name: "return_url", type: "string", required: false },
  { key: "secureSessionId", option: "--secure-session-id <secure-session-id>", name: "secure_session_id", type: "string", required: false },
  { key: "secureSessionUsedAt", option: "--secure-session-used-at <secure-session-used-at>", name: "secure_session_used_at", type: "string", required: false },
  { key: "secureTransmissionId", option: "--secure-transmission-id <secure-transmission-id>", name: "secure_transmission_id", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", type: "string", required: false },
  { key: "transferredAt", option: "--transferred-at <transferred-at>", name: "transferred_at", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
punchout
  .command(`sessions-create`)
  .description(`Opens a session by hand for an account, without the checks an entry call makes. An \`account_id\` that names no account is refused with 400. The session always starts as \`open\` and takes its \`purchase_mode\` from the account.`)
  .option(`--account-id <account-id>`, ``)
  .option(`--channel-code <channel-code>`, ``)
  .option(`--expires-at <expires-at>`, ``)
  .option(`--protocol <protocol>`, ``)
  .option(`--psid <psid>`, ``)
  .option(`--cart-id <cart-id>`, ``)
  .option(`--claimed-at <claimed-at>`, ``)
  .option(`--closed-reason <closed-reason>`, ``)
  .option(`--contact-id <contact-id>`, ``)
  .option(`--correlation-key <correlation-key>`, ``)
  .option(`--entry-action <entry-action>`, ``)
  .option(`--entry-intent <entry-intent>`, ``)
  .option(`--entry-payload <entry-payload>`, ``)
  .option(`--external-user-id <external-user-id>`, ``)
  .option(`--order-id <order-id>`, ``)
  .option(`--order-number <order-number>`, ``)
  .option(`--order-status <order-status>`, ``)
  .option(`--ordered-at <ordered-at>`, ``)
  .option(`--organization-id <organization-id>`, ``)
  .option(`--origin <origin>`, ``)
  .option(`--purchase-mode <purchase-mode>`, ``)
  .option(`--return-method <return-method>`, ``)
  .option(`--return-url <return-url>`, ``)
  .option(`--secure-session-id <secure-session-id>`, ``)
  .option(`--secure-session-used-at <secure-session-used-at>`, ``)
  .option(`--secure-transmission-id <secure-transmission-id>`, ``)
  .option(`--status <status>`, ``)
  .option(`--transferred-at <transferred-at>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { accountId, channelCode, expiresAt, protocol, psid, cartId, claimedAt, closedReason, contactId, correlationKey, entryAction, entryIntent, entryPayload, externalUserId, orderId, orderNumber, orderStatus, orderedAt, organizationId, origin, purchaseMode, returnMethod, returnUrl, secureSessionId, secureSessionUsedAt, secureTransmissionId, status, transferredAt, idempotencyKey } = await promptForMissing(
          _options,
          sessionsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/sessions";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (accountId !== undefined) {
          _payload["account_id"] = accountId;
        }
        if (cartId !== undefined) {
          _payload["cart_id"] = cartId;
        }
        if (channelCode !== undefined) {
          _payload["channel_code"] = channelCode;
        }
        if (claimedAt !== undefined) {
          _payload["claimed_at"] = claimedAt;
        }
        if (closedReason !== undefined) {
          _payload["closed_reason"] = closedReason;
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (correlationKey !== undefined) {
          _payload["correlation_key"] = correlationKey;
        }
        if (entryAction !== undefined) {
          _payload["entry_action"] = entryAction;
        }
        if (entryIntent !== undefined) {
          _payload["entry_intent"] = resolveBodyParam(entryIntent);
        }
        if (entryPayload !== undefined) {
          _payload["entry_payload"] = resolveBodyParam(entryPayload);
        }
        if (expiresAt !== undefined) {
          _payload["expires_at"] = expiresAt;
        }
        if (externalUserId !== undefined) {
          _payload["external_user_id"] = externalUserId;
        }
        if (orderId !== undefined) {
          _payload["order_id"] = orderId;
        }
        if (orderNumber !== undefined) {
          _payload["order_number"] = orderNumber;
        }
        if (orderStatus !== undefined) {
          _payload["order_status"] = orderStatus;
        }
        if (orderedAt !== undefined) {
          _payload["ordered_at"] = orderedAt;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (origin !== undefined) {
          _payload["origin"] = origin;
        }
        if (protocol !== undefined) {
          _payload["protocol"] = protocol;
        }
        if (psid !== undefined) {
          _payload["psid"] = psid;
        }
        if (purchaseMode !== undefined) {
          _payload["purchase_mode"] = purchaseMode;
        }
        if (returnMethod !== undefined) {
          _payload["return_method"] = returnMethod;
        }
        if (returnUrl !== undefined) {
          _payload["return_url"] = returnUrl;
        }
        if (secureSessionId !== undefined) {
          _payload["secure_session_id"] = secureSessionId;
        }
        if (secureSessionUsedAt !== undefined) {
          _payload["secure_session_used_at"] = secureSessionUsedAt;
        }
        if (secureTransmissionId !== undefined) {
          _payload["secure_transmission_id"] = secureTransmissionId;
        }
        if (status !== undefined) {
          _payload["status"] = status;
        }
        if (transferredAt !== undefined) {
          _payload["transferred_at"] = transferredAt;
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
registerPromptSpecs(punchout.commands.at(-1)!, sessionsCreateSpecs, { method: "post" });
const sessionsDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the punchout session, not its `psid`.", type: "string", required: true, resource: { listPath: "/punchout/sessions", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
punchout
  .command(`sessions-delete`)
  .description(`Removes the session for good. A session with a transfer on record is refused with 409. To end a visit and keep its record, set \`status\` to \`revoked\` instead. An unknown id answers 404.`)
  .option(`--id <id>`, `Id of the punchout session, not its \`psid\`.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          sessionsDeleteSpecs,
          _command,
        );
        await confirmDestructive(`punchout sessions-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/sessions\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(punchout.commands.at(-1)!, sessionsDeleteSpecs, { method: "delete", destructive: true });
const sessionsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the punchout session, not its `psid`.", type: "string", required: true, resource: { listPath: "/punchout/sessions", hasLimit: true } },
];
punchout
  .command(`sessions-get`)
  .description(`Returns one session by its id. An open session past \`expires_at\` is marked \`expired\` first. An unknown id answers 404.`)
  .option(`--id <id>`, `Id of the punchout session, not its \`psid\`.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          sessionsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/sessions\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(punchout.commands.at(-1)!, sessionsGetSpecs, { method: "get" });
const sessionsUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the punchout session, not its `psid`.", type: "string", required: true, resource: { listPath: "/punchout/sessions", hasLimit: true } },
  { key: "accountId", option: "--account-id <account-id>", name: "account_id", type: "string", required: false },
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", type: "string", required: false },
  { key: "channelCode", option: "--channel-code <channel-code>", name: "channel_code", type: "string", required: false },
  { key: "claimedAt", option: "--claimed-at <claimed-at>", name: "claimed_at", type: "string", required: false },
  { key: "closedReason", option: "--closed-reason <closed-reason>", name: "closed_reason", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", type: "string", required: false },
  { key: "correlationKey", option: "--correlation-key <correlation-key>", name: "correlation_key", type: "string", required: false },
  { key: "entryAction", option: "--entry-action <entry-action>", name: "entry_action", type: "string", required: false },
  { key: "entryIntent", option: "--entry-intent <entry-intent>", name: "entry_intent", type: "object", required: false },
  { key: "entryPayload", option: "--entry-payload <entry-payload>", name: "entry_payload", type: "object", required: false },
  { key: "expiresAt", option: "--expires-at <expires-at>", name: "expires_at", type: "string", required: false },
  { key: "externalUserId", option: "--external-user-id <external-user-id>", name: "external_user_id", type: "string", required: false },
  { key: "orderId", option: "--order-id <order-id>", name: "order_id", type: "string", required: false },
  { key: "orderNumber", option: "--order-number <order-number>", name: "order_number", type: "string", required: false },
  { key: "orderStatus", option: "--order-status <order-status>", name: "order_status", type: "string", required: false },
  { key: "orderedAt", option: "--ordered-at <ordered-at>", name: "ordered_at", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", type: "string", required: false },
  { key: "origin", option: "--origin <origin>", name: "origin", type: "string", required: false },
  { key: "protocol", option: "--protocol <protocol>", name: "protocol", type: "string", required: false },
  { key: "psid", option: "--psid <psid>", name: "psid", type: "string", required: false },
  { key: "purchaseMode", option: "--purchase-mode <purchase-mode>", name: "purchase_mode", type: "string", required: false },
  { key: "returnMethod", option: "--return-method <return-method>", name: "return_method", type: "string", required: false },
  { key: "returnUrl", option: "--return-url <return-url>", name: "return_url", type: "string", required: false },
  { key: "secureSessionId", option: "--secure-session-id <secure-session-id>", name: "secure_session_id", type: "string", required: false },
  { key: "secureSessionUsedAt", option: "--secure-session-used-at <secure-session-used-at>", name: "secure_session_used_at", type: "string", required: false },
  { key: "secureTransmissionId", option: "--secure-transmission-id <secure-transmission-id>", name: "secure_transmission_id", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", type: "string", required: false },
  { key: "transferredAt", option: "--transferred-at <transferred-at>", name: "transferred_at", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
punchout
  .command(`sessions-update`)
  .description(`Changes an \`open\` session; one that is closed or has run out is refused with 409. Setting \`status\` to \`transferred\`, \`expired\` or \`revoked\` closes it for good. \`ordered\` is refused with 400, because only POST /punchout/sessions/{psid}/ordered records an order. An unknown id answers 404.`)
  .option(`--id <id>`, `Id of the punchout session, not its \`psid\`.`)
  .option(`--account-id <account-id>`, ``)
  .option(`--cart-id <cart-id>`, ``)
  .option(`--channel-code <channel-code>`, ``)
  .option(`--claimed-at <claimed-at>`, ``)
  .option(`--closed-reason <closed-reason>`, ``)
  .option(`--contact-id <contact-id>`, ``)
  .option(`--correlation-key <correlation-key>`, ``)
  .option(`--entry-action <entry-action>`, ``)
  .option(`--entry-intent <entry-intent>`, ``)
  .option(`--entry-payload <entry-payload>`, ``)
  .option(`--expires-at <expires-at>`, ``)
  .option(`--external-user-id <external-user-id>`, ``)
  .option(`--order-id <order-id>`, ``)
  .option(`--order-number <order-number>`, ``)
  .option(`--order-status <order-status>`, ``)
  .option(`--ordered-at <ordered-at>`, ``)
  .option(`--organization-id <organization-id>`, ``)
  .option(`--origin <origin>`, ``)
  .option(`--protocol <protocol>`, ``)
  .option(`--psid <psid>`, ``)
  .option(`--purchase-mode <purchase-mode>`, ``)
  .option(`--return-method <return-method>`, ``)
  .option(`--return-url <return-url>`, ``)
  .option(`--secure-session-id <secure-session-id>`, ``)
  .option(`--secure-session-used-at <secure-session-used-at>`, ``)
  .option(`--secure-transmission-id <secure-transmission-id>`, ``)
  .option(`--status <status>`, ``)
  .option(`--transferred-at <transferred-at>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, accountId, cartId, channelCode, claimedAt, closedReason, contactId, correlationKey, entryAction, entryIntent, entryPayload, expiresAt, externalUserId, orderId, orderNumber, orderStatus, orderedAt, organizationId, origin, protocol, psid, purchaseMode, returnMethod, returnUrl, secureSessionId, secureSessionUsedAt, secureTransmissionId, status, transferredAt, idempotencyKey } = await promptForMissing(
          _options,
          sessionsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/sessions\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (accountId !== undefined) {
          _payload["account_id"] = accountId;
        }
        if (cartId !== undefined) {
          _payload["cart_id"] = cartId;
        }
        if (channelCode !== undefined) {
          _payload["channel_code"] = channelCode;
        }
        if (claimedAt !== undefined) {
          _payload["claimed_at"] = claimedAt;
        }
        if (closedReason !== undefined) {
          _payload["closed_reason"] = closedReason;
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (correlationKey !== undefined) {
          _payload["correlation_key"] = correlationKey;
        }
        if (entryAction !== undefined) {
          _payload["entry_action"] = entryAction;
        }
        if (entryIntent !== undefined) {
          _payload["entry_intent"] = resolveBodyParam(entryIntent);
        }
        if (entryPayload !== undefined) {
          _payload["entry_payload"] = resolveBodyParam(entryPayload);
        }
        if (expiresAt !== undefined) {
          _payload["expires_at"] = expiresAt;
        }
        if (externalUserId !== undefined) {
          _payload["external_user_id"] = externalUserId;
        }
        if (orderId !== undefined) {
          _payload["order_id"] = orderId;
        }
        if (orderNumber !== undefined) {
          _payload["order_number"] = orderNumber;
        }
        if (orderStatus !== undefined) {
          _payload["order_status"] = orderStatus;
        }
        if (orderedAt !== undefined) {
          _payload["ordered_at"] = orderedAt;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (origin !== undefined) {
          _payload["origin"] = origin;
        }
        if (protocol !== undefined) {
          _payload["protocol"] = protocol;
        }
        if (psid !== undefined) {
          _payload["psid"] = psid;
        }
        if (purchaseMode !== undefined) {
          _payload["purchase_mode"] = purchaseMode;
        }
        if (returnMethod !== undefined) {
          _payload["return_method"] = returnMethod;
        }
        if (returnUrl !== undefined) {
          _payload["return_url"] = returnUrl;
        }
        if (secureSessionId !== undefined) {
          _payload["secure_session_id"] = secureSessionId;
        }
        if (secureSessionUsedAt !== undefined) {
          _payload["secure_session_used_at"] = secureSessionUsedAt;
        }
        if (secureTransmissionId !== undefined) {
          _payload["secure_transmission_id"] = secureTransmissionId;
        }
        if (status !== undefined) {
          _payload["status"] = status;
        }
        if (transferredAt !== undefined) {
          _payload["transferred_at"] = transferredAt;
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
registerPromptSpecs(punchout.commands.at(-1)!, sessionsUpdateSpecs, { method: "put" });
const sessionsClaimSpecs: PromptSpec[] = [
  { key: "psid", option: "--psid <psid>", name: "psid", description: "Session handle of the visit, as the entry redirect carried it.", type: "string", required: true, resource: { listPath: "/punchout/sessions", hasLimit: true } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
punchout
  .command(`sessions-claim`)
  .description(`The start of a punchout visit in the shop. Resolves the buyer the external system named to an ordinary contact — the named one, else the account's fallback contact, else whatever the account's policy for an unknown name says — gives the visit a cart of its own if it brought none (a new, empty one, owned by the visit's handle rather than by the contact, because one contact may carry several ERP users' visits at once), asks the app that owns buyer authentication to sign that contact in, and answers the secret together with the channel, the action and that cart. The secret is single-use and short-lived: redeem it server-side, and keep it out of a redirect URL, a browser history and a Referer. Answered exactly ONCE — the handle travelled through the external system in the clear. A second claim, an expired or revoked visit, one already handed back and a handle nobody minted all get the same answer, deliberately.`)
  .option(`--psid <psid>`, `Session handle of the visit, as the entry redirect carried it.`)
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
        const { psid, body, idempotencyKey } = await promptForMissing(
          _options,
          sessionsClaimSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/sessions\/{psid}\/claim".replace("{psid}", encodeURIComponent(simpleValue(psid, false, false)));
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
registerPromptSpecs(punchout.commands.at(-1)!, sessionsClaimSpecs, { method: "post" });
const sessionsOrderedSpecs: PromptSpec[] = [
  { key: "psid", option: "--psid <psid>", name: "psid", description: "Session handle of the visit, as the entry redirect carried it.", type: "string", required: true, resource: { listPath: "/punchout/sessions", hasLimit: true } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
punchout
  .command(`sessions-ordered`)
  .description(`The other way an IDS visit ends, for an account whose purchase mode is order: the buyer checked out in the shop, and the order is an ORDINARY order placed through the ordinary checkout. Call it after the checkout. This app believes the orders app, not the caller: it reads the order the visit's cart became, records its id, number and status on the visit and closes it as ordered. An order awaiting the buyer organisation's approval counts — the cart is converted either way — and a later decline changes nothing here. A visit that ran out while the buyer checked out is still closed as ordered when the order was created before it ran out. A retried call answers the visit as it was closed.`)
  .option(`--psid <psid>`, `Session handle of the visit, as the entry redirect carried it.`)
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
        const { psid, body, idempotencyKey } = await promptForMissing(
          _options,
          sessionsOrderedSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/sessions\/{psid}\/ordered".replace("{psid}", encodeURIComponent(simpleValue(psid, false, false)));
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
registerPromptSpecs(punchout.commands.at(-1)!, sessionsOrderedSpecs, { method: "post" });
const sessionsReturnSpecs: PromptSpec[] = [
  { key: "psid", option: "--psid <psid>", name: "psid", description: "Session handle of the visit, as the entry redirect carried it.", type: "string", required: true, resource: { listPath: "/punchout/sessions", hasLimit: true } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
punchout
  .command(`sessions-return`)
  .description(`The end of a punchout visit. Answers where the cart goes, by which method and encoding, and the mapped fields to submit — one shape for all three protocols, whether that means dozens of named fields (OCI) or one field holding a whole document (cXML, IDS). The payload is ANSWERED, never posted from here: a request from this app carries none of the buyer's ERP session, and the protocols that expect a browser form post would reject it even if it did. Records a transfer with its normalised lines and the exact payload, mints a correlation key into that payload so an order arriving weeks later can be matched to it, and closes the visit as transferred. Creates NO order and reserves NO stock — the procurement system has decided nothing. On an IDS account whose purchase mode is order_and_transfer the cart was already ordered through the ordinary checkout: the hand-back requires that order, reads it from the orders app, names it in the document (RueckgabeKZ, OrderConfNo) and on the transfer, and closes the visit as transferred. A retried call answers the same payload and records no second transfer; a visit that expired or was revoked is refused, with the same answer a handle that never existed gets.`)
  .option(`--psid <psid>`, `Session handle of the visit, as the entry redirect carried it.`)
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
        const { psid, body, idempotencyKey } = await promptForMissing(
          _options,
          sessionsReturnSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/sessions\/{psid}\/return".replace("{psid}", encodeURIComponent(simpleValue(psid, false, false)));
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
registerPromptSpecs(punchout.commands.at(-1)!, sessionsReturnSpecs, { method: "post" });
punchout
  .command(`setup-get`)
  .description(`The steps are the ones cockpit.json declares under setup.steps: the shipped field mappings and the first punchout account. Each is done when its table holds a row, so none is marked by hand.`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/setup";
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
const transferItemsListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
punchout
  .command(`transfer-items-list`)
  .description(`Returns lines of transfers, one page at a time. Filter by \`transfer_id\` for the lines of one transfer. Every column doubles as an exact-match query filter; an unknown query key is refused with 400 \`unknown_filter\`. A \`limit\` above 200 is read as 200.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, filter } = await promptForMissing(
          _options,
          transferItemsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/transfer-items";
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
registerPromptSpecs(punchout.commands.at(-1)!, transferItemsListSpecs, { method: "get" });
const transferItemsCreateSpecs: PromptSpec[] = [
  { key: "name", option: "--name <name>", name: "name", type: "string", required: true },
  { key: "quantity", option: "--quantity <quantity>", name: "quantity", type: "number", required: true },
  { key: "transferId", option: "--transfer-id <transfer-id>", name: "transfer_id", type: "string", required: true },
  { key: "currency", option: "--currency <currency>", name: "currency", type: "string", required: false },
  { key: "externalRef", option: "--external-ref <external-ref>", name: "external_ref", type: "string", required: false },
  { key: "lineGross", option: "--line-gross <line-gross>", name: "line_gross", type: "number", required: false },
  { key: "lineNet", option: "--line-net <line-net>", name: "line_net", type: "number", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", type: "integer", required: false },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", type: "string", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", type: "string", required: false },
  { key: "taxRate", option: "--tax-rate <tax-rate>", name: "tax_rate", type: "number", required: false },
  { key: "unit", option: "--unit <unit>", name: "unit", type: "string", required: false },
  { key: "unitPrice", option: "--unit-price <unit-price>", name: "unit_price", type: "number", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
punchout
  .command(`transfer-items-create`)
  .description(`Records one line on a transfer. The transfer must exist and \`quantity\` must be greater than 0 (400). The transfer's totals are not calculated again, and a line cannot be changed or removed afterwards.`)
  .option(`--name <name>`, ``)
  .option(`--quantity <quantity>`, ``, parseNumber)
  .option(`--transfer-id <transfer-id>`, ``)
  .option(`--currency <currency>`, ``)
  .option(`--external-ref <external-ref>`, ``)
  .option(`--line-gross <line-gross>`, ``, parseNumber)
  .option(`--line-net <line-net>`, ``, parseNumber)
  .option(`--metadata <metadata>`, ``)
  .option(`--position <position>`, ``, parseInteger)
  .option(`--product-id <product-id>`, ``)
  .option(`--sku <sku>`, ``)
  .option(`--tax-rate <tax-rate>`, ``, parseNumber)
  .option(`--unit <unit>`, ``)
  .option(`--unit-price <unit-price>`, ``, parseNumber)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { name, quantity, transferId, currency, externalRef, lineGross, lineNet, metadata, position, productId, sku, taxRate, unit, unitPrice, idempotencyKey } = await promptForMissing(
          _options,
          transferItemsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/transfer-items";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (externalRef !== undefined) {
          _payload["external_ref"] = externalRef;
        }
        if (lineGross !== undefined) {
          _payload["line_gross"] = lineGross;
        }
        if (lineNet !== undefined) {
          _payload["line_net"] = lineNet;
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
        if (productId !== undefined) {
          _payload["product_id"] = productId;
        }
        if (quantity !== undefined) {
          _payload["quantity"] = quantity;
        }
        if (sku !== undefined) {
          _payload["sku"] = sku;
        }
        if (taxRate !== undefined) {
          _payload["tax_rate"] = taxRate;
        }
        if (transferId !== undefined) {
          _payload["transfer_id"] = transferId;
        }
        if (unit !== undefined) {
          _payload["unit"] = unit;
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
registerPromptSpecs(punchout.commands.at(-1)!, transferItemsCreateSpecs, { method: "post" });
const transferItemsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the transfer line.", type: "string", required: true, resource: { listPath: "/punchout/transfer-items", hasLimit: true } },
];
punchout
  .command(`transfer-items-get`)
  .description(`Returns one transfer line with its quantity, prices and tax rate. An unknown id answers 404.`)
  .option(`--id <id>`, `Id of the transfer line.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          transferItemsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/transfer-items\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(punchout.commands.at(-1)!, transferItemsGetSpecs, { method: "get" });
const transfersListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
punchout
  .command(`transfers-list`)
  .description(`Returns the records of carts handed back to external systems, one page at a time. Every column doubles as an exact-match query filter; an unknown query key is refused with 400 \`unknown_filter\`. A \`limit\` above 200 is read as 200.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, filter } = await promptForMissing(
          _options,
          transfersListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/transfers";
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
registerPromptSpecs(punchout.commands.at(-1)!, transfersListSpecs, { method: "get" });
const transfersCreateSpecs: PromptSpec[] = [
  { key: "accountId", option: "--account-id <account-id>", name: "account_id", type: "string", required: true },
  { key: "correlationKey", option: "--correlation-key <correlation-key>", name: "correlation_key", type: "string", required: true },
  { key: "protocol", option: "--protocol <protocol>", name: "protocol", type: "string", required: true },
  { key: "sessionId", option: "--session-id <session-id>", name: "session_id", type: "string", required: true },
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The id the receiving system has for this hand-back — a cXML `PayloadID`, the reference an ERP answers the posted cart with. It is the idempotency key of the protocol rather than of this app: unique per tenant where it is set, so a hand-back a buyer's browser replays cannot leave a second transfer on record. Distinct from `correlation_key`, which this app mints and stamps on the visit before the mapping runs — that one is ours and is always there, this one is theirs and is filled by whoever records the receipt.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every other system that knows this hand-back, keyed by system name — the procurement platform's own id beside the order number the ERP later gives it. `external_id` is the leading system; this is the rest. Not something to search on: this contract publishes no column filter at all, and the store compares such a field as a whole document.", type: "object", required: false },
  { key: "itemCount", option: "--item-count <item-count>", name: "item_count", type: "integer", required: false },
  { key: "matchedAt", option: "--matched-at <matched-at>", name: "matched_at", type: "string", required: false },
  { key: "matchedOrderId", option: "--matched-order-id <matched-order-id>", name: "matched_order_id", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", type: "string", required: false },
  { key: "payload", option: "--payload <payload>", name: "payload", type: "object", required: false },
  { key: "problems", option: "--problems <problems>", name: "problems", description: "Every field the payload is missing, and why: a mapping that failed, or a value the protocol's type could not take. Empty when nothing is missing. `transfer.degraded` announces the same, once.", type: "object", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this transfer was last confirmed against the system that received it — what an acknowledgement run stamps, and what tells an operator that the receipts have stopped arriving. Null while nobody has confirmed it, which is every transfer this app writes on its own: a hand-back answers a payload for a browser to submit, and whether it arrived is somebody else's answer.", type: "string", required: false },
  { key: "targetUrl", option: "--target-url <target-url>", name: "target_url", type: "string", required: false },
  { key: "totalGross", option: "--total-gross <total-gross>", name: "total_gross", type: "number", required: false },
  { key: "totalNet", option: "--total-net <total-net>", name: "total_net", type: "number", required: false },
  { key: "transferredAt", option: "--transferred-at <transferred-at>", name: "transferred_at", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the receiving system said back, kept as it said it — the acknowledgement, its ETag, and the fields of it this app does not model. A transfer is evidence and is added to but never rewritten, so this is where a later answer about it goes rather than over `payload`, which is what was handed over and must stay as it was handed over.", type: "object", required: false },
];
punchout
  .command(`transfers-create`)
  .description(`Records a transfer by hand; nothing is handed back and no session is closed. The hand-back call records its own. \`session_id\` and \`account_id\` must exist (400), and a \`correlation_key\` or \`external_id\` already in use is refused with 409.`)
  .option(`--account-id <account-id>`, ``)
  .option(`--correlation-key <correlation-key>`, ``)
  .option(`--protocol <protocol>`, ``)
  .option(`--session-id <session-id>`, ``)
  .option(`--cart-id <cart-id>`, ``)
  .option(`--contact-id <contact-id>`, ``)
  .option(`--currency <currency>`, ``)
  .option(`--external-id <external-id>`, `The id the receiving system has for this hand-back — a cXML \`PayloadID\`, the reference an ERP answers the posted cart with. It is the idempotency key of the protocol rather than of this app: unique per tenant where it is set, so a hand-back a buyer's browser replays cannot leave a second transfer on record. Distinct from \`correlation_key\`, which this app mints and stamps on the visit before the mapping runs — that one is ours and is always there, this one is theirs and is filled by whoever records the receipt.`)
  .option(`--external-refs <external-refs>`, `Every other system that knows this hand-back, keyed by system name — the procurement platform's own id beside the order number the ERP later gives it. \`external_id\` is the leading system; this is the rest. Not something to search on: this contract publishes no column filter at all, and the store compares such a field as a whole document.`)
  .option(`--item-count <item-count>`, ``, parseInteger)
  .option(`--matched-at <matched-at>`, ``)
  .option(`--matched-order-id <matched-order-id>`, ``)
  .option(`--organization-id <organization-id>`, ``)
  .option(`--payload <payload>`, ``)
  .option(`--problems <problems>`, `Every field the payload is missing, and why: a mapping that failed, or a value the protocol's type could not take. Empty when nothing is missing. \`transfer.degraded\` announces the same, once.`)
  .option(`--source-synced-at <source-synced-at>`, `When this transfer was last confirmed against the system that received it — what an acknowledgement run stamps, and what tells an operator that the receipts have stopped arriving. Null while nobody has confirmed it, which is every transfer this app writes on its own: a hand-back answers a payload for a browser to submit, and whether it arrived is somebody else's answer.`)
  .option(`--target-url <target-url>`, ``)
  .option(`--total-gross <total-gross>`, ``, parseNumber)
  .option(`--total-net <total-net>`, ``, parseNumber)
  .option(`--transferred-at <transferred-at>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .option(`--source-data <source-data>`, `What the receiving system said back, kept as it said it — the acknowledgement, its ETag, and the fields of it this app does not model. A transfer is evidence and is added to but never rewritten, so this is where a later answer about it goes rather than over \`payload\`, which is what was handed over and must stay as it was handed over.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { accountId, correlationKey, protocol, sessionId, cartId, contactId, currency, externalId, externalRefs, itemCount, matchedAt, matchedOrderId, organizationId, payload, problems, sourceSyncedAt, targetUrl, totalGross, totalNet, transferredAt, idempotencyKey, sourceData } = await promptForMissing(
          _options,
          transfersCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/transfers";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (accountId !== undefined) {
          _payload["account_id"] = accountId;
        }
        if (cartId !== undefined) {
          _payload["cart_id"] = cartId;
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (correlationKey !== undefined) {
          _payload["correlation_key"] = correlationKey;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (itemCount !== undefined) {
          _payload["item_count"] = itemCount;
        }
        if (matchedAt !== undefined) {
          _payload["matched_at"] = matchedAt;
        }
        if (matchedOrderId !== undefined) {
          _payload["matched_order_id"] = matchedOrderId;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (payload !== undefined) {
          _payload["payload"] = resolveBodyParam(payload);
        }
        if (problems !== undefined) {
          _payload["problems"] = resolveBodyParam(problems);
        }
        if (protocol !== undefined) {
          _payload["protocol"] = protocol;
        }
        if (sessionId !== undefined) {
          _payload["session_id"] = sessionId;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (targetUrl !== undefined) {
          _payload["target_url"] = targetUrl;
        }
        if (totalGross !== undefined) {
          _payload["total_gross"] = totalGross;
        }
        if (totalNet !== undefined) {
          _payload["total_net"] = totalNet;
        }
        if (transferredAt !== undefined) {
          _payload["transferred_at"] = transferredAt;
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
registerPromptSpecs(punchout.commands.at(-1)!, transfersCreateSpecs, { method: "post" });
const transfersGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the transfer.", type: "string", required: true, resource: { listPath: "/punchout/transfers", hasLimit: true } },
];
punchout
  .command(`transfers-get`)
  .description(`Returns one transfer with its correlation key, totals, payload and any missing fields. Its lines are listed separately, filtered by \`transfer_id\`. An unknown id answers 404.`)
  .option(`--id <id>`, `Id of the transfer.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          transfersGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/transfers\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(punchout.commands.at(-1)!, transfersGetSpecs, { method: "get" });
const transfersUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the transfer.", type: "string", required: true, resource: { listPath: "/punchout/transfers", hasLimit: true } },
  { key: "accountId", option: "--account-id <account-id>", name: "account_id", type: "string", required: false },
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", type: "string", required: false },
  { key: "correlationKey", option: "--correlation-key <correlation-key>", name: "correlation_key", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The id the receiving system has for this hand-back — a cXML `PayloadID`, the reference an ERP answers the posted cart with. It is the idempotency key of the protocol rather than of this app: unique per tenant where it is set, so a hand-back a buyer's browser replays cannot leave a second transfer on record. Distinct from `correlation_key`, which this app mints and stamps on the visit before the mapping runs — that one is ours and is always there, this one is theirs and is filled by whoever records the receipt.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every other system that knows this hand-back, keyed by system name — the procurement platform's own id beside the order number the ERP later gives it. `external_id` is the leading system; this is the rest. Not something to search on: this contract publishes no column filter at all, and the store compares such a field as a whole document.", type: "object", required: false },
  { key: "itemCount", option: "--item-count <item-count>", name: "item_count", type: "integer", required: false },
  { key: "matchedAt", option: "--matched-at <matched-at>", name: "matched_at", type: "string", required: false },
  { key: "matchedOrderId", option: "--matched-order-id <matched-order-id>", name: "matched_order_id", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", type: "string", required: false },
  { key: "payload", option: "--payload <payload>", name: "payload", type: "object", required: false },
  { key: "problems", option: "--problems <problems>", name: "problems", description: "Every field the payload is missing, and why: a mapping that failed, or a value the protocol's type could not take. Empty when nothing is missing. `transfer.degraded` announces the same, once.", type: "object", required: false },
  { key: "protocol", option: "--protocol <protocol>", name: "protocol", type: "string", required: false },
  { key: "sessionId", option: "--session-id <session-id>", name: "session_id", type: "string", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this transfer was last confirmed against the system that received it — what an acknowledgement run stamps, and what tells an operator that the receipts have stopped arriving. Null while nobody has confirmed it, which is every transfer this app writes on its own: a hand-back answers a payload for a browser to submit, and whether it arrived is somebody else's answer.", type: "string", required: false },
  { key: "targetUrl", option: "--target-url <target-url>", name: "target_url", type: "string", required: false },
  { key: "totalGross", option: "--total-gross <total-gross>", name: "total_gross", type: "number", required: false },
  { key: "totalNet", option: "--total-net <total-net>", name: "total_net", type: "number", required: false },
  { key: "transferredAt", option: "--transferred-at <transferred-at>", name: "transferred_at", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the receiving system said back, kept as it said it — the acknowledgement, its ETag, and the fields of it this app does not model. A transfer is evidence and is added to but never rewritten, so this is where a later answer about it goes rather than over `payload`, which is what was handed over and must stay as it was handed over.", type: "object", required: false },
];
punchout
  .command(`transfers-update`)
  .description(`Changes the fields the body names, for example the receiving system's \`external_id\` or a matched order. An \`external_id\` or \`correlation_key\` already in use is refused with 409. An unknown id answers 404.`)
  .option(`--id <id>`, `Id of the transfer.`)
  .option(`--account-id <account-id>`, ``)
  .option(`--cart-id <cart-id>`, ``)
  .option(`--contact-id <contact-id>`, ``)
  .option(`--correlation-key <correlation-key>`, ``)
  .option(`--currency <currency>`, ``)
  .option(`--external-id <external-id>`, `The id the receiving system has for this hand-back — a cXML \`PayloadID\`, the reference an ERP answers the posted cart with. It is the idempotency key of the protocol rather than of this app: unique per tenant where it is set, so a hand-back a buyer's browser replays cannot leave a second transfer on record. Distinct from \`correlation_key\`, which this app mints and stamps on the visit before the mapping runs — that one is ours and is always there, this one is theirs and is filled by whoever records the receipt.`)
  .option(`--external-refs <external-refs>`, `Every other system that knows this hand-back, keyed by system name — the procurement platform's own id beside the order number the ERP later gives it. \`external_id\` is the leading system; this is the rest. Not something to search on: this contract publishes no column filter at all, and the store compares such a field as a whole document.`)
  .option(`--item-count <item-count>`, ``, parseInteger)
  .option(`--matched-at <matched-at>`, ``)
  .option(`--matched-order-id <matched-order-id>`, ``)
  .option(`--organization-id <organization-id>`, ``)
  .option(`--payload <payload>`, ``)
  .option(`--problems <problems>`, `Every field the payload is missing, and why: a mapping that failed, or a value the protocol's type could not take. Empty when nothing is missing. \`transfer.degraded\` announces the same, once.`)
  .option(`--protocol <protocol>`, ``)
  .option(`--session-id <session-id>`, ``)
  .option(`--source-synced-at <source-synced-at>`, `When this transfer was last confirmed against the system that received it — what an acknowledgement run stamps, and what tells an operator that the receipts have stopped arriving. Null while nobody has confirmed it, which is every transfer this app writes on its own: a hand-back answers a payload for a browser to submit, and whether it arrived is somebody else's answer.`)
  .option(`--target-url <target-url>`, ``)
  .option(`--total-gross <total-gross>`, ``, parseNumber)
  .option(`--total-net <total-net>`, ``, parseNumber)
  .option(`--transferred-at <transferred-at>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .option(`--source-data <source-data>`, `What the receiving system said back, kept as it said it — the acknowledgement, its ETag, and the fields of it this app does not model. A transfer is evidence and is added to but never rewritten, so this is where a later answer about it goes rather than over \`payload\`, which is what was handed over and must stay as it was handed over.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, accountId, cartId, contactId, correlationKey, currency, externalId, externalRefs, itemCount, matchedAt, matchedOrderId, organizationId, payload, problems, protocol, sessionId, sourceSyncedAt, targetUrl, totalGross, totalNet, transferredAt, idempotencyKey, sourceData } = await promptForMissing(
          _options,
          transfersUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/transfers\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (accountId !== undefined) {
          _payload["account_id"] = accountId;
        }
        if (cartId !== undefined) {
          _payload["cart_id"] = cartId;
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (correlationKey !== undefined) {
          _payload["correlation_key"] = correlationKey;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (itemCount !== undefined) {
          _payload["item_count"] = itemCount;
        }
        if (matchedAt !== undefined) {
          _payload["matched_at"] = matchedAt;
        }
        if (matchedOrderId !== undefined) {
          _payload["matched_order_id"] = matchedOrderId;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (payload !== undefined) {
          _payload["payload"] = resolveBodyParam(payload);
        }
        if (problems !== undefined) {
          _payload["problems"] = resolveBodyParam(problems);
        }
        if (protocol !== undefined) {
          _payload["protocol"] = protocol;
        }
        if (sessionId !== undefined) {
          _payload["session_id"] = sessionId;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (targetUrl !== undefined) {
          _payload["target_url"] = targetUrl;
        }
        if (totalGross !== undefined) {
          _payload["total_gross"] = totalGross;
        }
        if (totalNet !== undefined) {
          _payload["total_net"] = totalNet;
        }
        if (transferredAt !== undefined) {
          _payload["transferred_at"] = transferredAt;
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
registerPromptSpecs(punchout.commands.at(-1)!, transfersUpdateSpecs, { method: "put" });
const vocabulariesListSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
punchout
  .command(`vocabularies-list`)
  .description(`Discovery for the vocabulary routes: the enums this app enforces, each with its name, its title and its description — and deliberately WITHOUT its values, so a UI can cache this one small answer and fetch only the value sets it renders. Names: auth-strategies, entry-actions, entry-probe-outcome, mapping-documents, mapping-emit, mapping-mutators, mapping-scopes, mapping-sources, mapping-target-kinds, origins, protocol-versions, protocols, purchase-modes, refusal-details, refusal-reasons, return-methods, session-statuses, unknown-user-policies. Fetch one with GET /punchout/vocabularies/{name}.`)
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
        const _apiPath = "\/punchout\/vocabularies";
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
registerPromptSpecs(punchout.commands.at(-1)!, vocabulariesListSpecs, { method: "get" });
const vocabulariesGetSpecs: PromptSpec[] = [
  { key: "name", option: "--name <name>", name: "name", description: "The vocabulary name — the part after the dot in the qualified id.", type: "string", required: true, enum: ["auth-strategies","entry-actions","entry-probe-outcome","mapping-documents","mapping-emit","mapping-mutators","mapping-scopes","mapping-sources","mapping-target-kinds","origins","protocol-versions","protocols","purchase-modes","refusal-details","refusal-reasons","return-methods","session-statuses","unknown-user-policies"], resource: { listPath: "/punchout/vocabularies", hasLimit: false } },
];
punchout
  .command(`vocabularies-get`)
  .description(`One vocabulary in full: every permitted value with its title, its description and the badge tone a UI colours it with. The values are read out of the column's CHECK constraint, so the served set IS the set the database accepts and the set the mapping engine understands — a mapping editor offering anything else would produce silently empty fields. \`mapping-sources\` carries the 26 sources of ADR-0003 (three of them namespaced \`cxml.*\`, offered only for a cXML account) and \`mapping-mutators\` the 20 chainable mutators; each value's description names the config keys it reads and which of them are required. Answers 404 for an unknown name.`)
  .option(`--name <name>`, `The vocabulary name — the part after the dot in the qualified id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { name } = await promptForMissing(
          _options,
          vocabulariesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/punchout\/vocabularies\/{name}".replace("{name}", encodeURIComponent(simpleValue(name, false, false)));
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
registerPromptSpecs(punchout.commands.at(-1)!, vocabulariesGetSpecs, { method: "get" });
