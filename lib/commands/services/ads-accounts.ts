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

export const adsAccounts = commandGroup("ads-accounts")
  .description(
    commandDescriptions["adsAccounts"] ??
      `Ad accounts on Meta, Google Ads and LinkedIn, used with the merchant's own login or served by a partner's workflow. Platform and account id are fixed once added.`,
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
  { key: "id", option: "--id <id>", name: "id", description: "Keep only rows whose `id` equals this.", type: "string", required: false },
  { key: "platform", option: "--platform <platform>", name: "platform", description: "Keep only rows whose `platform` equals this.", type: "string", required: false },
  { key: "externalAccountId", option: "--external-account-id <external-account-id>", name: "external_account_id", description: "Keep only rows whose `external_account_id` equals this.", type: "string", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "Keep only rows whose `name` equals this.", type: "string", required: false },
  { key: "connectionRef", option: "--connection-ref <connection-ref>", name: "connection_ref", description: "Keep only rows whose `connection_ref` equals this.", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", description: "Keep only rows whose `status` equals this.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "Keep only rows whose `currency` equals this.", type: "string", required: false },
  { key: "lastError", option: "--last-error <last-error>", name: "last_error", description: "Keep only rows whose `last_error` equals this.", type: "string", required: false },
  { key: "clicksTotal", option: "--clicks-total <clicks-total>", name: "clicks_total", description: "Keep only rows whose `clicks_total` equals this.", type: "string", required: false },
  { key: "conversionsTotal", option: "--conversions-total <conversions-total>", name: "conversions_total", description: "Keep only rows whose `conversions_total` equals this.", type: "string", required: false },
  { key: "deletedBy", option: "--deleted-by <deleted-by>", name: "deleted_by", description: "Keep only rows whose `deleted_by` equals this.", type: "string", required: false },
  { key: "deletedById", option: "--deleted-by-id <deleted-by-id>", name: "deleted_by_id", description: "Keep only rows whose `deleted_by_id` equals this.", type: "string", required: false },
  { key: "trashBatch", option: "--trash-batch <trash-batch>", name: "trash_batch", description: "Keep only rows whose `trash_batch` equals this.", type: "string", required: false },
  { key: "purgeBlockedReason", option: "--purge-blocked-reason <purge-blocked-reason>", name: "purge_blocked_reason", description: "Keep only rows whose `purge_blocked_reason` equals this.", type: "string", required: false },
  { key: "connectionSource", option: "--connection-source <connection-source>", name: "connection_source", description: "Keep only rows whose `connection_source` equals this.", type: "string", required: false },
  { key: "managerAccountId", option: "--manager-account-id <manager-account-id>", name: "manager_account_id", description: "Keep only rows whose `manager_account_id` equals this.", type: "string", required: false },
  { key: "customerTermsAccepted", option: "--customer-terms-accepted <customer-terms-accepted>", name: "customer_terms_accepted", description: "Keep only rows whose `customer_terms_accepted` equals this.", type: "string", required: false },
  { key: "problem", option: "--problem <problem>", name: "problem", description: "Keep only rows whose `problem` equals this.", type: "string", required: false },
  { key: "spendThrough", option: "--spend-through <spend-through>", name: "spend_through", description: "Keep only rows whose `spend_through` equals this.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
adsAccounts
  .command(`list`)
  .description(`Every ad account, without the trash unless \`trashed\` asks for it. Filter \`?platform=\`, \`?status=connected\`.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'.`)
  .option(`--trashed <trashed>`, `\`exclude\` (default) leaves the trash out, \`only\` is the trash itself, \`include\` lists both.`)
  .option(`--id <id>`, `Keep only rows whose \`id\` equals this.`)
  .option(`--platform <platform>`, `Keep only rows whose \`platform\` equals this.`)
  .option(`--external-account-id <external-account-id>`, `Keep only rows whose \`external_account_id\` equals this.`)
  .option(`--name <name>`, `Keep only rows whose \`name\` equals this.`)
  .option(`--connection-ref <connection-ref>`, `Keep only rows whose \`connection_ref\` equals this.`)
  .option(`--status <status>`, `Keep only rows whose \`status\` equals this.`)
  .option(`--currency <currency>`, `Keep only rows whose \`currency\` equals this.`)
  .option(`--last-error <last-error>`, `Keep only rows whose \`last_error\` equals this.`)
  .option(`--clicks-total <clicks-total>`, `Keep only rows whose \`clicks_total\` equals this.`)
  .option(`--conversions-total <conversions-total>`, `Keep only rows whose \`conversions_total\` equals this.`)
  .option(`--deleted-by <deleted-by>`, `Keep only rows whose \`deleted_by\` equals this.`)
  .option(`--deleted-by-id <deleted-by-id>`, `Keep only rows whose \`deleted_by_id\` equals this.`)
  .option(`--trash-batch <trash-batch>`, `Keep only rows whose \`trash_batch\` equals this.`)
  .option(`--purge-blocked-reason <purge-blocked-reason>`, `Keep only rows whose \`purge_blocked_reason\` equals this.`)
  .option(`--connection-source <connection-source>`, `Keep only rows whose \`connection_source\` equals this.`)
  .option(`--manager-account-id <manager-account-id>`, `Keep only rows whose \`manager_account_id\` equals this.`)
  .option(`--customer-terms-accepted <customer-terms-accepted>`, `Keep only rows whose \`customer_terms_accepted\` equals this.`)
  .option(`--problem <problem>`, `Keep only rows whose \`problem\` equals this.`)
  .option(`--spend-through <spend-through>`, `Keep only rows whose \`spend_through\` equals this.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, trashed, id, platform, externalAccountId, name, connectionRef, status, currency, lastError, clicksTotal, conversionsTotal, deletedBy, deletedById, trashBatch, purgeBlockedReason, connectionSource, managerAccountId, customerTermsAccepted, problem, spendThrough, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/accounts";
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
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (platform !== undefined) {
          appendQuery(_query, "platform", platform, "form", true, false);
        }
        if (externalAccountId !== undefined) {
          appendQuery(_query, "external_account_id", externalAccountId, "form", true, false);
        }
        if (name !== undefined) {
          appendQuery(_query, "name", name, "form", true, false);
        }
        if (connectionRef !== undefined) {
          appendQuery(_query, "connection_ref", connectionRef, "form", true, false);
        }
        if (connectionSource !== undefined) {
          appendQuery(_query, "connection_source", connectionSource, "form", true, false);
        }
        if (managerAccountId !== undefined) {
          appendQuery(_query, "manager_account_id", managerAccountId, "form", true, false);
        }
        if (customerTermsAccepted !== undefined) {
          appendQuery(_query, "customer_terms_accepted", customerTermsAccepted, "form", true, false);
        }
        if (status !== undefined) {
          appendQuery(_query, "status", status, "form", true, false);
        }
        if (currency !== undefined) {
          appendQuery(_query, "currency", currency, "form", true, false);
        }
        if (lastError !== undefined) {
          appendQuery(_query, "last_error", lastError, "form", true, false);
        }
        if (problem !== undefined) {
          appendQuery(_query, "problem", problem, "form", true, false);
        }
        if (spendThrough !== undefined) {
          appendQuery(_query, "spend_through", spendThrough, "form", true, false);
        }
        if (clicksTotal !== undefined) {
          appendQuery(_query, "clicks_total", clicksTotal, "form", true, false);
        }
        if (conversionsTotal !== undefined) {
          appendQuery(_query, "conversions_total", conversionsTotal, "form", true, false);
        }
        if (deletedBy !== undefined) {
          appendQuery(_query, "deleted_by", deletedBy, "form", true, false);
        }
        if (deletedById !== undefined) {
          appendQuery(_query, "deleted_by_id", deletedById, "form", true, false);
        }
        if (trashBatch !== undefined) {
          appendQuery(_query, "trash_batch", trashBatch, "form", true, false);
        }
        if (purgeBlockedReason !== undefined) {
          appendQuery(_query, "purge_blocked_reason", purgeBlockedReason, "form", true, false);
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
registerPromptSpecs(adsAccounts.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "externalAccountId", option: "--external-account-id <external-account-id>", name: "external_account_id", description: "The account id on the platform (ad account, customer id, LinkedIn account).", type: "string", required: true },
  { key: "name", option: "--name <name>", name: "name", description: "What the merchant calls the account.", type: "string", required: true },
  { key: "platform", option: "--platform <platform>", name: "platform", description: "`meta`, `google_ads` or `linkedin`.", type: "string", required: true, enum: ["meta","google_ads","linkedin"] },
  { key: "clicksTotal", option: "--clicks-total <clicks-total>", name: "clicks_total", description: "All clicks the spend imports reported. Recounted with spend_total.", type: "integer", required: false },
  { key: "connectionRef", option: "--connection-ref <connection-ref>", name: "connection_ref", description: "The connection a partner's workflow uses. Empty for an account used with the merchant's own login.", type: "string", required: false },
  { key: "conversionValueTotal", option: "--conversion-value-total <conversion-value-total>", name: "conversion_value_total", description: "The value of those conversions in the account's currency. Recounted with spend_total.", type: "number", required: false },
  { key: "conversionsTotal", option: "--conversions-total <conversions-total>", name: "conversions_total", description: "Conversions recorded with consent — skipped ones not counted. Recounted with spend_total.", type: "integer", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "Three-letter currency code, e.g. EUR.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this record, keyed by system name. `external_id` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document.", type: "object", required: false },
  { key: "figuresAt", option: "--figures-at <figures-at>", name: "figures_at", description: "When the totals were last recounted.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form JSON a caller may keep on the row. Nothing here reads it.", type: "object", required: false },
  { key: "roas", option: "--roas <roas>", name: "roas", description: "conversion_value_total divided by spend_total, two decimals; empty while nothing was spent.", type: "number", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When a sync last wrote this record from its source system. Null for a record only ever kept here.", type: "string", required: false },
  { key: "spendTotal", option: "--spend-total <spend-total>", name: "spend_total", description: "All spend imported for the account, in its currency. Recounted by the hourly run and after each spend import; never written by a caller.", type: "number", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
  { key: "customerTermsAccepted", option: "--customer-terms-accepted <customer-terms-accepted>", name: "customer_terms_accepted", description: "Google Ads: the merchant confirmed Google's customer data terms. Without it no audience is uploaded with the own login.", type: "boolean", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "The source system's own view of the record as the last sync saw it, kept for reconciliation. Nothing in this app reads it.", type: "object", required: false },
];
adsAccounts
  .command(`create`)
  .description(`Adds an ad account. \`platform\`, \`external_account_id\` and \`name\` are required, and \`currency\` defaults to EUR. With a \`connection_ref\` the account starts as \`connected\`, without one as \`disconnected\`; status and totals sent in the body are ignored. An account that already exists is refused with 409 \`account_exists\`, or 409 \`in_trash\` when it is in the trash.`)
  .option(`--external-account-id <external-account-id>`, `The account id on the platform (ad account, customer id, LinkedIn account).`)
  .option(`--name <name>`, `What the merchant calls the account.`)
  .option(`--platform <platform>`, `\`meta\`, \`google_ads\` or \`linkedin\`.`)
  .option(`--clicks-total <clicks-total>`, `All clicks the spend imports reported. Recounted with spend_total.`, parseInteger)
  .option(`--connection-ref <connection-ref>`, `The connection a partner's workflow uses. Empty for an account used with the merchant's own login.`)
  .option(`--conversion-value-total <conversion-value-total>`, `The value of those conversions in the account's currency. Recounted with spend_total.`, parseNumber)
  .option(`--conversions-total <conversions-total>`, `Conversions recorded with consent — skipped ones not counted. Recounted with spend_total.`, parseInteger)
  .option(`--currency <currency>`, `Three-letter currency code, e.g. EUR.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this record, keyed by system name. \`external_id\` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document.`)
  .option(`--figures-at <figures-at>`, `When the totals were last recounted.`)
  .option(`--metadata <metadata>`, `Free-form JSON a caller may keep on the row. Nothing here reads it.`)
  .option(`--roas <roas>`, `conversion_value_total divided by spend_total, two decimals; empty while nothing was spent.`, parseNumber)
  .option(`--source-synced-at <source-synced-at>`, `When a sync last wrote this record from its source system. Null for a record only ever kept here.`)
  .option(`--spend-total <spend-total>`, `All spend imported for the account, in its currency. Recounted by the hourly run and after each spend import; never written by a caller.`, parseNumber)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .option(
    `--customer-terms-accepted [value]`,
    `Google Ads: the merchant confirmed Google's customer data terms. Without it no audience is uploaded with the own login.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--source-data <source-data>`, `The source system's own view of the record as the last sync saw it, kept for reconciliation. Nothing in this app reads it.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { externalAccountId, name, platform, clicksTotal, connectionRef, conversionValueTotal, conversionsTotal, currency, externalRefs, figuresAt, metadata, roas, sourceSyncedAt, spendTotal, idempotencyKey, customerTermsAccepted, sourceData } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/accounts";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (clicksTotal !== undefined) {
          _payload["clicks_total"] = clicksTotal;
        }
        if (connectionRef !== undefined) {
          _payload["connection_ref"] = connectionRef;
        }
        if (conversionValueTotal !== undefined) {
          _payload["conversion_value_total"] = conversionValueTotal;
        }
        if (conversionsTotal !== undefined) {
          _payload["conversions_total"] = conversionsTotal;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (customerTermsAccepted !== undefined) {
          _payload["customer_terms_accepted"] = customerTermsAccepted;
        }
        if (externalAccountId !== undefined) {
          _payload["external_account_id"] = externalAccountId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveLooseParam(externalRefs);
        }
        if (figuresAt !== undefined) {
          _payload["figures_at"] = figuresAt;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveLooseParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (platform !== undefined) {
          _payload["platform"] = platform;
        }
        if (roas !== undefined) {
          _payload["roas"] = roas;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveLooseParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (spendTotal !== undefined) {
          _payload["spend_total"] = spendTotal;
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
registerPromptSpecs(adsAccounts.commands.at(-1)!, createSpecs, { method: "post" });
const emptyTrashSpecs: PromptSpec[] = [
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
adsAccounts
  .command(`empty-trash`)
  .description(`Every ad account in the trash is deleted for good on its own terms. One that something still blocks stays in the trash and is named with its reason, so a partial success says exactly what remained. Not for a storefront contact.`)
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
        const _apiPath = "\/ads\/accounts\/trash\/empty";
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
registerPromptSpecs(adsAccounts.commands.at(-1)!, emptyTrashSpecs, { method: "post" });
const purgeSpecs: PromptSpec[] = [
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
adsAccounts
  .command(`purge`)
  .description(`What the nightly purge does, callable by hand: every ad account in the trash for longer than the tenant trash retention (90 days unless the tenant set another) is deleted for good through the same rules as a second delete. A blocked one stays and carries its reason. When the retention cannot be read, nothing is deleted. Also the cron schedule.`)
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
        const _apiPath = "\/ads\/accounts\/trash\/purge";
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
registerPromptSpecs(adsAccounts.commands.at(-1)!, purgeSpecs, { method: "post" });
const deleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/accounts", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
adsAccounts
  .command(`delete`)
  .description(`The first DELETE moves the ad account into the trash: it stays, with everything hanging off it, and counts nowhere until it is restored. Only an account that never booked spend or sent a conversion goes into the trash; one that did is refused (\`trash_blocked\`, blocker \`has_history\`) — disconnect it instead. Its audience syncs, conversion rules and campaign links stay untouched and do nothing while it is in the trash; they are deleted with it for good. A DELETE on a ad account already in the trash deletes it for good — refused while something still needs it, and not for a storefront contact.`)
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
        await confirmDestructive(`ads-accounts delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/accounts\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(adsAccounts.commands.at(-1)!, deleteSpecs, { method: "delete", destructive: true });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/accounts", hasLimit: true } },
];
adsAccounts
  .command(`get`)
  .description(`Returns one ad account with its connection state and its spend, click and conversion totals. The totals are recounted by the hourly run and after a spend import. An account in the trash is still returned, with \`deleted_at\` set. An unknown id answers 404.`)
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
        const _apiPath = "\/ads\/accounts\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(adsAccounts.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/accounts", hasLimit: true } },
  { key: "clicksTotal", option: "--clicks-total <clicks-total>", name: "clicks_total", description: "All clicks the spend imports reported. Recounted with spend_total.", type: "integer", required: false },
  { key: "connectionRef", option: "--connection-ref <connection-ref>", name: "connection_ref", description: "The connection a partner's workflow uses. Empty for an account used with the merchant's own login.", type: "string", required: false },
  { key: "conversionValueTotal", option: "--conversion-value-total <conversion-value-total>", name: "conversion_value_total", description: "The value of those conversions in the account's currency. Recounted with spend_total.", type: "number", required: false },
  { key: "conversionsTotal", option: "--conversions-total <conversions-total>", name: "conversions_total", description: "Conversions recorded with consent — skipped ones not counted. Recounted with spend_total.", type: "integer", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "Three-letter currency code, e.g. EUR.", type: "string", required: false },
  { key: "externalAccountId", option: "--external-account-id <external-account-id>", name: "external_account_id", description: "The account id on the platform (ad account, customer id, LinkedIn account).", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this record, keyed by system name. `external_id` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document.", type: "object", required: false },
  { key: "figuresAt", option: "--figures-at <figures-at>", name: "figures_at", description: "When the totals were last recounted.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form JSON a caller may keep on the row. Nothing here reads it.", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "What the merchant calls the account.", type: "string", required: false },
  { key: "platform", option: "--platform <platform>", name: "platform", description: "`meta`, `google_ads` or `linkedin`.", type: "string", required: false, enum: ["meta","google_ads","linkedin"] },
  { key: "roas", option: "--roas <roas>", name: "roas", description: "conversion_value_total divided by spend_total, two decimals; empty while nothing was spent.", type: "number", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When a sync last wrote this record from its source system. Null for a record only ever kept here.", type: "string", required: false },
  { key: "spendTotal", option: "--spend-total <spend-total>", name: "spend_total", description: "All spend imported for the account, in its currency. Recounted by the hourly run and after each spend import; never written by a caller.", type: "number", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
  { key: "customerTermsAccepted", option: "--customer-terms-accepted <customer-terms-accepted>", name: "customer_terms_accepted", description: "Google Ads: the merchant confirmed Google's customer data terms. Without it no audience is uploaded with the own login.", type: "boolean", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "The source system's own view of the record as the last sync saw it, kept for reconciliation. Nothing in this app reads it.", type: "object", required: false },
];
adsAccounts
  .command(`update`)
  .description(`Changes the fields the body names; status and totals are ignored. Another \`platform\` or \`external_account_id\` is refused with 400 \`account_fixed\`. A new \`connection_ref\` sets the status to \`connected\`, or \`disconnected\` when it is empty, and clears \`last_error\`; the same value leaves both as they are. An account in the trash is refused with 409 \`in_trash\`.`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
  .option(`--clicks-total <clicks-total>`, `All clicks the spend imports reported. Recounted with spend_total.`, parseInteger)
  .option(`--connection-ref <connection-ref>`, `The connection a partner's workflow uses. Empty for an account used with the merchant's own login.`)
  .option(`--conversion-value-total <conversion-value-total>`, `The value of those conversions in the account's currency. Recounted with spend_total.`, parseNumber)
  .option(`--conversions-total <conversions-total>`, `Conversions recorded with consent — skipped ones not counted. Recounted with spend_total.`, parseInteger)
  .option(`--currency <currency>`, `Three-letter currency code, e.g. EUR.`)
  .option(`--external-account-id <external-account-id>`, `The account id on the platform (ad account, customer id, LinkedIn account).`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this record, keyed by system name. \`external_id\` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document.`)
  .option(`--figures-at <figures-at>`, `When the totals were last recounted.`)
  .option(`--metadata <metadata>`, `Free-form JSON a caller may keep on the row. Nothing here reads it.`)
  .option(`--name <name>`, `What the merchant calls the account.`)
  .option(`--platform <platform>`, `\`meta\`, \`google_ads\` or \`linkedin\`.`)
  .option(`--roas <roas>`, `conversion_value_total divided by spend_total, two decimals; empty while nothing was spent.`, parseNumber)
  .option(`--source-synced-at <source-synced-at>`, `When a sync last wrote this record from its source system. Null for a record only ever kept here.`)
  .option(`--spend-total <spend-total>`, `All spend imported for the account, in its currency. Recounted by the hourly run and after each spend import; never written by a caller.`, parseNumber)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .option(
    `--customer-terms-accepted [value]`,
    `Google Ads: the merchant confirmed Google's customer data terms. Without it no audience is uploaded with the own login.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--source-data <source-data>`, `The source system's own view of the record as the last sync saw it, kept for reconciliation. Nothing in this app reads it.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, clicksTotal, connectionRef, conversionValueTotal, conversionsTotal, currency, externalAccountId, externalRefs, figuresAt, metadata, name, platform, roas, sourceSyncedAt, spendTotal, idempotencyKey, customerTermsAccepted, sourceData } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/accounts\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (clicksTotal !== undefined) {
          _payload["clicks_total"] = clicksTotal;
        }
        if (connectionRef !== undefined) {
          _payload["connection_ref"] = connectionRef;
        }
        if (conversionValueTotal !== undefined) {
          _payload["conversion_value_total"] = conversionValueTotal;
        }
        if (conversionsTotal !== undefined) {
          _payload["conversions_total"] = conversionsTotal;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (customerTermsAccepted !== undefined) {
          _payload["customer_terms_accepted"] = customerTermsAccepted;
        }
        if (externalAccountId !== undefined) {
          _payload["external_account_id"] = externalAccountId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveLooseParam(externalRefs);
        }
        if (figuresAt !== undefined) {
          _payload["figures_at"] = figuresAt;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveLooseParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (platform !== undefined) {
          _payload["platform"] = platform;
        }
        if (roas !== undefined) {
          _payload["roas"] = roas;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveLooseParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (spendTotal !== undefined) {
          _payload["spend_total"] = spendTotal;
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
registerPromptSpecs(adsAccounts.commands.at(-1)!, updateSpecs, { method: "put" });
const connectSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/accounts", hasLimit: true } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
adsAccounts
  .command(`connect`)
  .description(`Checks that the login reaches the account and clears its problem. An account a partner served is served by this app from then on, and nothing is announced for it any more.`)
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
          connectSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/accounts\/{id}\/connect".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(adsAccounts.commands.at(-1)!, connectSpecs, { method: "post" });
const restoreSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/accounts", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
adsAccounts
  .command(`restore`)
  .description(`Clears the trash marks on the ad account. Its parts were never touched, so they come back with it, in the state it was in. The same right as deleting.`)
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
        const _apiPath = "\/ads\/accounts\/{id}\/restore".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(adsAccounts.commands.at(-1)!, restoreSpecs, { method: "post" });
const importSpendSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/accounts", hasLimit: true } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
adsAccounts
  .command(`import-spend`)
  .description(`The first import reads 30 days, a later one the last week again. \`finished\` is false when it needs longer than one call: the next run continues.`)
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
          importSpendSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/accounts\/{id}\/spend\/import".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(adsAccounts.commands.at(-1)!, importSpendSpecs, { method: "post" });
const statusSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/accounts", hasLimit: true } },
  { key: "status", option: "--status <status>", name: "status", type: "string", required: true, enum: ["connected","error","disconnected"] },
  { key: "error", option: "--error <error>", name: "error", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
adsAccounts
  .command(`status`)
  .description(`Called by a connector workflow when a login expired or works again.`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
  .option(`--status <status>`, ``)
  .option(`--error <error>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, status, error, idempotencyKey } = await promptForMissing(
          _options,
          statusSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/accounts\/{id}\/status".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
        if (status !== undefined) {
          _payload["status"] = status;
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
registerPromptSpecs(adsAccounts.commands.at(-1)!, statusSpecs, { method: "post" });
