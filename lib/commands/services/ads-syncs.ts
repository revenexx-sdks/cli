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

export const adsSyncs = commandGroup("ads-syncs")
  .description(
    commandDescriptions["adsSyncs"] ??
      `Audiences kept in step with a custom audience on a platform: hashed e-mail addresses of members with a confirmed consent, uploaded by this app or a partner's workflow.`,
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
  { key: "audienceId", option: "--audience-id <audience-id>", name: "audience_id", description: "Keep only rows whose `audience_id` equals this.", type: "string", required: false },
  { key: "audienceCode", option: "--audience-code <audience-code>", name: "audience_code", description: "Keep only rows whose `audience_code` equals this.", type: "string", required: false },
  { key: "subscriptionType", option: "--subscription-type <subscription-type>", name: "subscription_type", description: "Keep only rows whose `subscription_type` equals this.", type: "string", required: false },
  { key: "externalAudienceId", option: "--external-audience-id <external-audience-id>", name: "external_audience_id", description: "Keep only rows whose `external_audience_id` equals this.", type: "string", required: false },
  { key: "state", option: "--state <state>", name: "state", description: "Keep only rows whose `state` equals this.", type: "string", required: false },
  { key: "active", option: "--active <active>", name: "active", description: "Keep only rows whose `active` equals this.", type: "string", required: false },
  { key: "stale", option: "--stale <stale>", name: "stale", description: "Keep only rows whose `stale` equals this.", type: "string", required: false },
  { key: "memberCount", option: "--member-count <member-count>", name: "member_count", description: "Keep only rows whose `member_count` equals this.", type: "string", required: false },
  { key: "matchedCount", option: "--matched-count <matched-count>", name: "matched_count", description: "Keep only rows whose `matched_count` equals this.", type: "string", required: false },
  { key: "uploadedCount", option: "--uploaded-count <uploaded-count>", name: "uploaded_count", description: "Keep only rows whose `uploaded_count` equals this.", type: "string", required: false },
  { key: "skippedCount", option: "--skipped-count <skipped-count>", name: "skipped_count", description: "Keep only rows whose `skipped_count` equals this.", type: "string", required: false },
  { key: "lastError", option: "--last-error <last-error>", name: "last_error", description: "Keep only rows whose `last_error` equals this.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
adsSyncs
  .command(`list`)
  .description(`Filter \`?ad_account_id=\`, \`?audience_id=\`, \`?state=failed\`.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'.`)
  .option(`--id <id>`, `Keep only rows whose \`id\` equals this.`)
  .option(`--ad-account-id <ad-account-id>`, `Keep only rows whose \`ad_account_id\` equals this.`)
  .option(`--audience-id <audience-id>`, `Keep only rows whose \`audience_id\` equals this.`)
  .option(`--audience-code <audience-code>`, `Keep only rows whose \`audience_code\` equals this.`)
  .option(`--subscription-type <subscription-type>`, `Keep only rows whose \`subscription_type\` equals this.`)
  .option(`--external-audience-id <external-audience-id>`, `Keep only rows whose \`external_audience_id\` equals this.`)
  .option(`--state <state>`, `Keep only rows whose \`state\` equals this.`)
  .option(`--active <active>`, `Keep only rows whose \`active\` equals this.`)
  .option(`--stale <stale>`, `Keep only rows whose \`stale\` equals this.`)
  .option(`--member-count <member-count>`, `Keep only rows whose \`member_count\` equals this.`)
  .option(`--matched-count <matched-count>`, `Keep only rows whose \`matched_count\` equals this.`)
  .option(`--uploaded-count <uploaded-count>`, `Keep only rows whose \`uploaded_count\` equals this.`)
  .option(`--skipped-count <skipped-count>`, `Keep only rows whose \`skipped_count\` equals this.`)
  .option(`--last-error <last-error>`, `Keep only rows whose \`last_error\` equals this.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, id, adAccountId, audienceId, audienceCode, subscriptionType, externalAudienceId, state, active, stale, memberCount, matchedCount, uploadedCount, skippedCount, lastError, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/audience-syncs";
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
        if (audienceId !== undefined) {
          appendQuery(_query, "audience_id", audienceId, "form", true, false);
        }
        if (audienceCode !== undefined) {
          appendQuery(_query, "audience_code", audienceCode, "form", true, false);
        }
        if (subscriptionType !== undefined) {
          appendQuery(_query, "subscription_type", subscriptionType, "form", true, false);
        }
        if (externalAudienceId !== undefined) {
          appendQuery(_query, "external_audience_id", externalAudienceId, "form", true, false);
        }
        if (state !== undefined) {
          appendQuery(_query, "state", state, "form", true, false);
        }
        if (active !== undefined) {
          appendQuery(_query, "active", active, "form", true, false);
        }
        if (stale !== undefined) {
          appendQuery(_query, "stale", stale, "form", true, false);
        }
        if (memberCount !== undefined) {
          appendQuery(_query, "member_count", memberCount, "form", true, false);
        }
        if (matchedCount !== undefined) {
          appendQuery(_query, "matched_count", matchedCount, "form", true, false);
        }
        if (uploadedCount !== undefined) {
          appendQuery(_query, "uploaded_count", uploadedCount, "form", true, false);
        }
        if (skippedCount !== undefined) {
          appendQuery(_query, "skipped_count", skippedCount, "form", true, false);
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
registerPromptSpecs(adsSyncs.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "adAccountId", option: "--ad-account-id <ad-account-id>", name: "ad_account_id", description: "The ad account this row belongs to.", type: "string", required: true },
  { key: "audienceId", option: "--audience-id <audience-id>", name: "audience_id", description: "The audience in the audiences app.", type: "string", required: true },
  { key: "subscriptionType", option: "--subscription-type <subscription-type>", name: "subscription_type", description: "The marketing-consents subscription type whose confirmed consent covers uploading a member.", type: "string", required: true },
  { key: "active", option: "--active <active>", name: "active", description: "Switched on. A switched-off row stays for its history and does nothing.", type: "boolean", required: false },
  { key: "audienceCode", option: "--audience-code <audience-code>", name: "audience_code", description: "Its code, copied for display.", type: "string", required: false },
  { key: "externalAudienceId", option: "--external-audience-id <external-audience-id>", name: "external_audience_id", description: "The custom audience id on the platform, once the workflow created it.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form JSON a caller may keep on the row. Nothing here reads it.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
adsSyncs
  .command(`create`)
  .description(`Links an audience to an ad account. \`ad_account_id\`, \`audience_id\` and \`subscription_type\` are required, and a missing subscription type is refused with 400 \`subscription_type_required\`. Nothing is uploaded by this call. An audience already synced to the account is refused with 409 \`sync_exists\`, and an account in the trash with 409 \`in_trash\`.`)
  .option(`--ad-account-id <ad-account-id>`, `The ad account this row belongs to.`)
  .option(`--audience-id <audience-id>`, `The audience in the audiences app.`)
  .option(`--subscription-type <subscription-type>`, `The marketing-consents subscription type whose confirmed consent covers uploading a member.`)
  .option(
    `--active [value]`,
    `Switched on. A switched-off row stays for its history and does nothing.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--audience-code <audience-code>`, `Its code, copied for display.`)
  .option(`--external-audience-id <external-audience-id>`, `The custom audience id on the platform, once the workflow created it.`)
  .option(`--metadata <metadata>`, `Free-form JSON a caller may keep on the row. Nothing here reads it.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { adAccountId, audienceId, subscriptionType, active, audienceCode, externalAudienceId, metadata, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/audience-syncs";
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
        if (audienceCode !== undefined) {
          _payload["audience_code"] = audienceCode;
        }
        if (audienceId !== undefined) {
          _payload["audience_id"] = audienceId;
        }
        if (externalAudienceId !== undefined) {
          _payload["external_audience_id"] = externalAudienceId;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveLooseParam(metadata);
        }
        if (subscriptionType !== undefined) {
          _payload["subscription_type"] = subscriptionType;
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
registerPromptSpecs(adsSyncs.commands.at(-1)!, createSpecs, { method: "post" });
const deleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/audience-syncs", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
adsSyncs
  .command(`delete`)
  .description(`Removes the sync for good, so no further uploads are requested for it. The call sends nothing to the ad platform, so an audience already there stays. To pause a sync, set \`active: false\` instead. An unknown id answers 404.`)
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
        await confirmDestructive(`ads-syncs delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/audience-syncs\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(adsSyncs.commands.at(-1)!, deleteSpecs, { method: "delete", destructive: true });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/audience-syncs", hasLimit: true } },
];
adsSyncs
  .command(`get`)
  .description(`Returns one audience sync with its state, the counts reported for the last upload and the last error. An unknown id answers 404.`)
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
        const _apiPath = "\/ads\/audience-syncs\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(adsSyncs.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/audience-syncs", hasLimit: true } },
  { key: "active", option: "--active <active>", name: "active", description: "Switched on. A switched-off row stays for its history and does nothing.", type: "boolean", required: false },
  { key: "adAccountId", option: "--ad-account-id <ad-account-id>", name: "ad_account_id", description: "The ad account this row belongs to.", type: "string", required: false },
  { key: "audienceCode", option: "--audience-code <audience-code>", name: "audience_code", description: "Its code, copied for display.", type: "string", required: false },
  { key: "audienceId", option: "--audience-id <audience-id>", name: "audience_id", description: "The audience in the audiences app.", type: "string", required: false },
  { key: "externalAudienceId", option: "--external-audience-id <external-audience-id>", name: "external_audience_id", description: "The custom audience id on the platform, once the workflow created it.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form JSON a caller may keep on the row. Nothing here reads it.", type: "object", required: false },
  { key: "subscriptionType", option: "--subscription-type <subscription-type>", name: "subscription_type", description: "The marketing-consents subscription type whose confirmed consent covers uploading a member.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
adsSyncs
  .command(`update`)
  .description(`Changes \`active\`, \`subscription_type\`, \`audience_code\`, \`external_audience_id\` or \`metadata\`; other fields are ignored. Another account or audience is refused with 400 \`sync_fixed\`, and an empty subscription type with 400 \`subscription_type_required\`. A sync of an account in the trash is refused with 409 \`in_trash\`.`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
  .option(
    `--active [value]`,
    `Switched on. A switched-off row stays for its history and does nothing.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--ad-account-id <ad-account-id>`, `The ad account this row belongs to.`)
  .option(`--audience-code <audience-code>`, `Its code, copied for display.`)
  .option(`--audience-id <audience-id>`, `The audience in the audiences app.`)
  .option(`--external-audience-id <external-audience-id>`, `The custom audience id on the platform, once the workflow created it.`)
  .option(`--metadata <metadata>`, `Free-form JSON a caller may keep on the row. Nothing here reads it.`)
  .option(`--subscription-type <subscription-type>`, `The marketing-consents subscription type whose confirmed consent covers uploading a member.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, adAccountId, audienceCode, audienceId, externalAudienceId, metadata, subscriptionType, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/audience-syncs\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
        if (audienceCode !== undefined) {
          _payload["audience_code"] = audienceCode;
        }
        if (audienceId !== undefined) {
          _payload["audience_id"] = audienceId;
        }
        if (externalAudienceId !== undefined) {
          _payload["external_audience_id"] = externalAudienceId;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveLooseParam(metadata);
        }
        if (subscriptionType !== undefined) {
          _payload["subscription_type"] = subscriptionType;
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
registerPromptSpecs(adsSyncs.commands.at(-1)!, updateSpecs, { method: "put" });
const membersSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/audience-syncs", hasLimit: true } },
  { key: "cursor", option: "--cursor <cursor>", name: "cursor", description: "The next_cursor of the previous page.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default and max 500).", type: "integer", required: false },
];
adsSyncs
  .command(`members`)
  .description(`SHA-256 of the trimmed, lower-cased e-mail of every member holding a confirmed subscription of the sync type — by default only consent, not the existing-customer exemption. Members without it are counted as skipped and never served.`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
  .option(`--cursor <cursor>`, `The next_cursor of the previous page.`)
  .option(`--limit <limit>`, `Page size (default and max 500).`, parseInteger)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, cursor, limit } = await promptForMissing(
          _options,
          membersSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/audience-syncs\/{id}\/members".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        if (cursor !== undefined) {
          appendQuery(_query, "cursor", cursor, "form", true, false);
        }
        if (limit !== undefined) {
          appendQuery(_query, "limit", limit, "form", true, false);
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
registerPromptSpecs(adsSyncs.commands.at(-1)!, membersSpecs, { method: "get" });
const requestSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/audience-syncs", hasLimit: true } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
adsSyncs
  .command(`request`)
  .description(`An account used with the own login is uploaded by the next run, within ten minutes, and \`announced\` is false. For any other, \`audience_sync.requested\` is announced for the workflow.`)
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
          requestSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/audience-syncs\/{id}\/request".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(adsSyncs.commands.at(-1)!, requestSpecs, { method: "post" });
const resultSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/audience-syncs", hasLimit: true } },
  { key: "error", option: "--error <error>", name: "error", type: "string", required: false },
  { key: "externalAudienceId", option: "--external-audience-id <external-audience-id>", name: "external_audience_id", type: "string", required: false },
  { key: "matchedCount", option: "--matched-count <matched-count>", name: "matched_count", type: "integer", required: false },
  { key: "memberCount", option: "--member-count <member-count>", name: "member_count", type: "integer", required: false },
  { key: "ok", option: "--ok <ok>", name: "ok", type: "boolean", required: false },
  { key: "skippedCount", option: "--skipped-count <skipped-count>", name: "skipped_count", type: "integer", required: false },
  { key: "uploadedCount", option: "--uploaded-count <uploaded-count>", name: "uploaded_count", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
adsSyncs
  .command(`result`)
  .description(`Records the outcome of an upload, as reported by the connector workflow. With \`ok: false\` or an \`error\` the sync becomes \`failed\`; otherwise it becomes \`synced\` and \`last_synced_at\` is set. The ad account takes over the error, or on success its last error is cleared and an \`error\` status returns to \`connected\`. A sync of an account in the trash is refused with 409 \`account_in_trash\`.`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
  .option(`--error <error>`, ``)
  .option(`--external-audience-id <external-audience-id>`, ``)
  .option(`--matched-count <matched-count>`, ``, parseInteger)
  .option(`--member-count <member-count>`, ``, parseInteger)
  .option(
    `--ok [value]`,
    ``,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--skipped-count <skipped-count>`, ``, parseInteger)
  .option(`--uploaded-count <uploaded-count>`, ``, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, error, externalAudienceId, matchedCount, memberCount, ok, skippedCount, uploadedCount, idempotencyKey } = await promptForMissing(
          _options,
          resultSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/audience-syncs\/{id}\/result".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
        if (externalAudienceId !== undefined) {
          _payload["external_audience_id"] = externalAudienceId;
        }
        if (matchedCount !== undefined) {
          _payload["matched_count"] = matchedCount;
        }
        if (memberCount !== undefined) {
          _payload["member_count"] = memberCount;
        }
        if (ok !== undefined) {
          _payload["ok"] = ok;
        }
        if (skippedCount !== undefined) {
          _payload["skipped_count"] = skippedCount;
        }
        if (uploadedCount !== undefined) {
          _payload["uploaded_count"] = uploadedCount;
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
registerPromptSpecs(adsSyncs.commands.at(-1)!, resultSpecs, { method: "post" });
