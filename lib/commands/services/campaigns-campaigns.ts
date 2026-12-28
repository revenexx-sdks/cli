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

export const campaignsCampaigns = commandGroup("campaigns-campaigns")
  .description(
    commandDescriptions["campaignsCampaigns"] ??
      `The campaign records: a named marketing effort with a window, a goal, its audiences, an owner and a UTM value. The stored status is what the marketer set; the effective state is that status read against the window. The workspace (steps, reach, channels), the results, attaching and releasing assets, the performance figures and the UTM link builder hang off one campaign.`,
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
  { key: "code", option: "--code <code>", name: "code", description: "Keep only rows whose `code` equals this.", type: "string", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "Keep only rows whose `name` equals this.", type: "string", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "Keep only rows whose `description` equals this.", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", description: "Keep only rows whose `status` equals this.", type: "string", required: false },
  { key: "effectiveState", option: "--effective-state <effective-state>", name: "effective_state", description: "Keep only rows whose `effective_state` equals this.", type: "string", required: false },
  { key: "startMissed", option: "--start-missed <start-missed>", name: "start_missed", description: "Keep only rows whose `start_missed` equals this.", type: "string", required: false },
  { key: "ownerId", option: "--owner-id <owner-id>", name: "owner_id", description: "Keep only rows whose `owner_id` equals this.", type: "string", required: false },
  { key: "firstAudienceId", option: "--first-audience-id <first-audience-id>", name: "first_audience_id", description: "Keep only rows whose `first_audience_id` equals this.", type: "string", required: false },
  { key: "utmCampaign", option: "--utm-campaign <utm-campaign>", name: "utm_campaign", description: "Keep only rows whose `utm_campaign` equals this.", type: "string", required: false },
  { key: "goalMetric", option: "--goal-metric <goal-metric>", name: "goal_metric", description: "Keep only rows whose `goal_metric` equals this.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "Keep only rows whose `currency` equals this.", type: "string", required: false },
  { key: "attributionModel", option: "--attribution-model <attribution-model>", name: "attribution_model", description: "Keep only rows whose `attribution_model` equals this.", type: "string", required: false },
  { key: "compareCampaignId", option: "--compare-campaign-id <compare-campaign-id>", name: "compare_campaign_id", description: "Keep only rows whose `compare_campaign_id` equals this.", type: "string", required: false },
  { key: "ordersCount", option: "--orders-count <orders-count>", name: "orders_count", description: "Keep only rows whose `orders_count` equals this.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "Keep only rows whose `external_id` equals this.", type: "string", required: false },
  { key: "deletedBy", option: "--deleted-by <deleted-by>", name: "deleted_by", description: "Keep only rows whose `deleted_by` equals this.", type: "string", required: false },
  { key: "deletedById", option: "--deleted-by-id <deleted-by-id>", name: "deleted_by_id", description: "Keep only rows whose `deleted_by_id` equals this.", type: "string", required: false },
  { key: "trashBatch", option: "--trash-batch <trash-batch>", name: "trash_batch", description: "Keep only rows whose `trash_batch` equals this.", type: "string", required: false },
  { key: "purgeBlockedReason", option: "--purge-blocked-reason <purge-blocked-reason>", name: "purge_blocked_reason", description: "Keep only rows whose `purge_blocked_reason` equals this.", type: "string", required: false },
  { key: "audienceId", option: "--audience-id <audience-id>", name: "audience_id", description: "Keep only the campaigns that name this audience among their `audience_ids`. Echoed in `filter`.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
campaignsCampaigns
  .command(`list`)
  .description(`Every campaign of this tenant. Filter \`?effective_state=running\` for what runs now, \`?utm_campaign=\` to resolve the campaign a tracked landing names, \`?audience_id=\` for the campaigns that speak to an audience (its „Wo verwendet“): every campaign naming it among its \`audience_ids\`, with the usual paging, total and other filters, and \`audience_id\` echoed in \`filter\`. A version without this filter refuses it with 400 \`unknown_filter\`.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'.`)
  .option(`--trashed <trashed>`, `\`exclude\` (default) leaves the trash out, \`only\` is the trash itself, \`include\` lists both.`)
  .option(`--id <id>`, `Keep only rows whose \`id\` equals this.`)
  .option(`--code <code>`, `Keep only rows whose \`code\` equals this.`)
  .option(`--name <name>`, `Keep only rows whose \`name\` equals this.`)
  .option(`--description <description>`, `Keep only rows whose \`description\` equals this.`)
  .option(`--status <status>`, `Keep only rows whose \`status\` equals this.`)
  .option(`--effective-state <effective-state>`, `Keep only rows whose \`effective_state\` equals this.`)
  .option(`--start-missed <start-missed>`, `Keep only rows whose \`start_missed\` equals this.`)
  .option(`--owner-id <owner-id>`, `Keep only rows whose \`owner_id\` equals this.`)
  .option(`--first-audience-id <first-audience-id>`, `Keep only rows whose \`first_audience_id\` equals this.`)
  .option(`--utm-campaign <utm-campaign>`, `Keep only rows whose \`utm_campaign\` equals this.`)
  .option(`--goal-metric <goal-metric>`, `Keep only rows whose \`goal_metric\` equals this.`)
  .option(`--currency <currency>`, `Keep only rows whose \`currency\` equals this.`)
  .option(`--attribution-model <attribution-model>`, `Keep only rows whose \`attribution_model\` equals this.`)
  .option(`--compare-campaign-id <compare-campaign-id>`, `Keep only rows whose \`compare_campaign_id\` equals this.`)
  .option(`--orders-count <orders-count>`, `Keep only rows whose \`orders_count\` equals this.`)
  .option(`--external-id <external-id>`, `Keep only rows whose \`external_id\` equals this.`)
  .option(`--deleted-by <deleted-by>`, `Keep only rows whose \`deleted_by\` equals this.`)
  .option(`--deleted-by-id <deleted-by-id>`, `Keep only rows whose \`deleted_by_id\` equals this.`)
  .option(`--trash-batch <trash-batch>`, `Keep only rows whose \`trash_batch\` equals this.`)
  .option(`--purge-blocked-reason <purge-blocked-reason>`, `Keep only rows whose \`purge_blocked_reason\` equals this.`)
  .option(`--audience-id <audience-id>`, `Keep only the campaigns that name this audience among their \`audience_ids\`. Echoed in \`filter\`.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, trashed, id, code, name, description, status, effectiveState, startMissed, ownerId, firstAudienceId, utmCampaign, goalMetric, currency, attributionModel, compareCampaignId, ordersCount, externalId, deletedBy, deletedById, trashBatch, purgeBlockedReason, audienceId, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/campaigns\/campaigns";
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
        if (code !== undefined) {
          appendQuery(_query, "code", code, "form", true, false);
        }
        if (name !== undefined) {
          appendQuery(_query, "name", name, "form", true, false);
        }
        if (description !== undefined) {
          appendQuery(_query, "description", description, "form", true, false);
        }
        if (status !== undefined) {
          appendQuery(_query, "status", status, "form", true, false);
        }
        if (effectiveState !== undefined) {
          appendQuery(_query, "effective_state", effectiveState, "form", true, false);
        }
        if (startMissed !== undefined) {
          appendQuery(_query, "start_missed", startMissed, "form", true, false);
        }
        if (ownerId !== undefined) {
          appendQuery(_query, "owner_id", ownerId, "form", true, false);
        }
        if (firstAudienceId !== undefined) {
          appendQuery(_query, "first_audience_id", firstAudienceId, "form", true, false);
        }
        if (utmCampaign !== undefined) {
          appendQuery(_query, "utm_campaign", utmCampaign, "form", true, false);
        }
        if (goalMetric !== undefined) {
          appendQuery(_query, "goal_metric", goalMetric, "form", true, false);
        }
        if (currency !== undefined) {
          appendQuery(_query, "currency", currency, "form", true, false);
        }
        if (attributionModel !== undefined) {
          appendQuery(_query, "attribution_model", attributionModel, "form", true, false);
        }
        if (compareCampaignId !== undefined) {
          appendQuery(_query, "compare_campaign_id", compareCampaignId, "form", true, false);
        }
        if (ordersCount !== undefined) {
          appendQuery(_query, "orders_count", ordersCount, "form", true, false);
        }
        if (externalId !== undefined) {
          appendQuery(_query, "external_id", externalId, "form", true, false);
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
        if (audienceId !== undefined) {
          appendQuery(_query, "audience_id", audienceId, "form", true, false);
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
registerPromptSpecs(campaignsCampaigns.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "name", option: "--name <name>", name: "name", description: "What the campaign is called, e.g. Black Week 2026.", type: "string", required: true },
  { key: "attributionModel", option: "--attribution-model <attribution-model>", name: "attribution_model", description: "The attribution model this campaign is judged by: first_touch, last_touch, linear or time_decay. Empty means the tenant default. The mirrored figures and a performance read without `?model=` follow it.", type: "string", required: false, enum: ["first_touch","last_touch","linear","time_decay"] },
  { key: "audienceIds", option: "--audience-ids <audience-ids>", name: "audience_ids", description: "The audiences the campaign speaks to, as a list of audience ids of the audiences app, all of equal rank. Duplicates are dropped and an empty list is stored as null. Its reach is read in `GET /campaigns/campaigns/{id}/workspace`, and mails, automations and promotions created from the campaign start with them.", type: "object", required: false },
  { key: "code", option: "--code <code>", name: "code", description: "The short identifier a marketer recognises the campaign by. Unique per tenant. Made from the name when a create leaves it out (`Frühjahrsaktion 2027` becomes `FRUEHJAHRSAKTION-2027`, then `-2`, `-3` while taken); an update that empties it makes it again.", type: "string", required: false },
  { key: "compareCampaignId", option: "--compare-campaign-id <compare-campaign-id>", name: "compare_campaign_id", description: "The campaign this one is compared with in its results, e.g. last year's edition. Empty means the latest campaign that ended before this one started.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "The currency the budget and the revenue figures are stated in.", type: "string", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "What the campaign is for, in the marketer own words.", type: "string", required: false },
  { key: "endsAt", option: "--ends-at <ends-at>", name: "ends_at", description: "When the window closes. Empty means open-ended. Never before `starts_at`.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The key of this record in the system that leads it — a marketing tool, an ERP, an ad platform. Unique per tenant when set; an import matches on it.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this record, keyed by system name. `external_id` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document.", type: "object", required: false },
  { key: "goalMetric", option: "--goal-metric <goal-metric>", name: "goal_metric", description: "The one figure the campaign is judged by: revenue, orders, redemptions, leads, subscriptions or clicks.", type: "string", required: false, enum: ["revenue","orders","redemptions","leads","subscriptions","clicks"] },
  { key: "goalValue", option: "--goal-value <goal-value>", name: "goal_value", description: "The target for `goal_metric`. Needs a metric.", type: "number", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form JSON a caller may keep on the row. Nothing here reads it.", type: "object", required: false },
  { key: "ownerId", option: "--owner-id <owner-id>", name: "owner_id", description: "Who is responsible: a sales-rep code or a platform user.", type: "string", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When a sync last wrote this record from its source system. Null for a record only ever kept here.", type: "string", required: false },
  { key: "startsAt", option: "--starts-at <starts-at>", name: "starts_at", description: "When the campaign window opens. Empty means it runs from its release.", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", description: "What the marketer set: `draft`, `active` (released), `completed` or `archived`. What the campaign is doing right now also depends on its window — read `effective_state`.", type: "string", required: false, enum: ["draft","active","completed","archived"] },
  { key: "tags", option: "--tags <tags>", name: "tags", description: "Free labels a marketer groups campaigns by, as a list of words.", type: "object", required: false },
  { key: "utmCampaign", option: "--utm-campaign <utm-campaign>", name: "utm_campaign", description: "The value a tracked link carries as utm_campaign, lower case. Unique per tenant; an order arriving with it is credited to this campaign. Filter `?utm_campaign=` to resolve a campaign from a landing.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "The source system's own view of the record as the last sync saw it, kept for reconciliation. Nothing in this app reads it.", type: "object", required: false },
];
campaignsCampaigns
  .command(`create`)
  .description(`Creates a campaign, as a \`draft\` unless the body sets another \`status\`. \`name\` is required, and a missing \`code\` is made from the name. A code or UTM value another campaign holds is refused with 409 \`code_taken\` or \`utm_taken\`, or \`in_trash\` when that campaign is in the trash. A \`compare_campaign_id\` that names no campaign is refused with 400 \`unknown_campaign\`.`)
  .option(`--name <name>`, `What the campaign is called, e.g. Black Week 2026.`)
  .option(`--attribution-model <attribution-model>`, `The attribution model this campaign is judged by: first_touch, last_touch, linear or time_decay. Empty means the tenant default. The mirrored figures and a performance read without \`?model=\` follow it.`)
  .option(`--audience-ids <audience-ids>`, `The audiences the campaign speaks to, as a list of audience ids of the audiences app, all of equal rank. Duplicates are dropped and an empty list is stored as null. Its reach is read in \`GET /campaigns/campaigns/{id}/workspace\`, and mails, automations and promotions created from the campaign start with them.`)
  .option(`--code <code>`, `The short identifier a marketer recognises the campaign by. Unique per tenant. Made from the name when a create leaves it out (\`Frühjahrsaktion 2027\` becomes \`FRUEHJAHRSAKTION-2027\`, then \`-2\`, \`-3\` while taken); an update that empties it makes it again.`)
  .option(`--compare-campaign-id <compare-campaign-id>`, `The campaign this one is compared with in its results, e.g. last year's edition. Empty means the latest campaign that ended before this one started.`)
  .option(`--currency <currency>`, `The currency the budget and the revenue figures are stated in.`)
  .option(`--description <description>`, `What the campaign is for, in the marketer own words.`)
  .option(`--ends-at <ends-at>`, `When the window closes. Empty means open-ended. Never before \`starts_at\`.`)
  .option(`--external-id <external-id>`, `The key of this record in the system that leads it — a marketing tool, an ERP, an ad platform. Unique per tenant when set; an import matches on it.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this record, keyed by system name. \`external_id\` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document.`)
  .option(`--goal-metric <goal-metric>`, `The one figure the campaign is judged by: revenue, orders, redemptions, leads, subscriptions or clicks.`)
  .option(`--goal-value <goal-value>`, `The target for \`goal_metric\`. Needs a metric.`, parseNumber)
  .option(`--metadata <metadata>`, `Free-form JSON a caller may keep on the row. Nothing here reads it.`)
  .option(`--owner-id <owner-id>`, `Who is responsible: a sales-rep code or a platform user.`)
  .option(`--source-synced-at <source-synced-at>`, `When a sync last wrote this record from its source system. Null for a record only ever kept here.`)
  .option(`--starts-at <starts-at>`, `When the campaign window opens. Empty means it runs from its release.`)
  .option(`--status <status>`, `What the marketer set: \`draft\`, \`active\` (released), \`completed\` or \`archived\`. What the campaign is doing right now also depends on its window — read \`effective_state\`.`)
  .option(`--tags <tags>`, `Free labels a marketer groups campaigns by, as a list of words.`)
  .option(`--utm-campaign <utm-campaign>`, `The value a tracked link carries as utm_campaign, lower case. Unique per tenant; an order arriving with it is credited to this campaign. Filter \`?utm_campaign=\` to resolve a campaign from a landing.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .option(`--source-data <source-data>`, `The source system's own view of the record as the last sync saw it, kept for reconciliation. Nothing in this app reads it.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { name, attributionModel, audienceIds, code, compareCampaignId, currency, description, endsAt, externalId, externalRefs, goalMetric, goalValue, metadata, ownerId, sourceSyncedAt, startsAt, status, tags, utmCampaign, idempotencyKey, sourceData } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/campaigns\/campaigns";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (attributionModel !== undefined) {
          _payload["attribution_model"] = attributionModel;
        }
        if (audienceIds !== undefined) {
          _payload["audience_ids"] = resolveLooseParam(audienceIds);
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (compareCampaignId !== undefined) {
          _payload["compare_campaign_id"] = compareCampaignId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (endsAt !== undefined) {
          _payload["ends_at"] = endsAt;
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveLooseParam(externalRefs);
        }
        if (goalMetric !== undefined) {
          _payload["goal_metric"] = goalMetric;
        }
        if (goalValue !== undefined) {
          _payload["goal_value"] = goalValue;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveLooseParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (ownerId !== undefined) {
          _payload["owner_id"] = ownerId;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveLooseParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (startsAt !== undefined) {
          _payload["starts_at"] = startsAt;
        }
        if (status !== undefined) {
          _payload["status"] = status;
        }
        if (tags !== undefined) {
          _payload["tags"] = resolveLooseParam(tags);
        }
        if (utmCampaign !== undefined) {
          _payload["utm_campaign"] = utmCampaign;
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
registerPromptSpecs(campaignsCampaigns.commands.at(-1)!, createSpecs, { method: "post" });
const emptyTrashSpecs: PromptSpec[] = [
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
campaignsCampaigns
  .command(`empty-trash`)
  .description(`Every campaign in the trash is deleted for good on its own terms. One that something still blocks stays in the trash and is named with its reason, so a partial success says exactly what remained. Not for a storefront contact.`)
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
        const _apiPath = "\/campaigns\/campaigns\/trash\/empty";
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
registerPromptSpecs(campaignsCampaigns.commands.at(-1)!, emptyTrashSpecs, { method: "post" });
const purgeSpecs: PromptSpec[] = [
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
campaignsCampaigns
  .command(`purge`)
  .description(`What the nightly purge does, callable by hand: every campaign in the trash for longer than the tenant trash retention (90 days unless the tenant set another) is deleted for good through the same rules as a second delete. A blocked one stays and carries its reason. When the retention cannot be read, nothing is deleted. Also the cron schedule.`)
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
        const _apiPath = "\/campaigns\/campaigns\/trash\/purge";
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
registerPromptSpecs(campaignsCampaigns.commands.at(-1)!, purgeSpecs, { method: "post" });
const deleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/campaigns/campaigns", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
campaignsCampaigns
  .command(`delete`)
  .description(`The first DELETE moves the campaign into the trash: it stays, with everything hanging off it, and counts nowhere until it is restored. A campaign with attribution facts or touches is refused (\`trash_blocked\`, blocker \`campaign_in_use\`) — archive it instead; one still holding assets is not deleted for good (\`delete_blocked\`, blocker \`campaign_has_assets\`). A DELETE on a campaign already in the trash deletes it for good — refused while something still needs it, and not for a storefront contact.`)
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
        await confirmDestructive(`campaigns-campaigns delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/campaigns\/campaigns\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(campaignsCampaigns.commands.at(-1)!, deleteSpecs, { method: "delete", destructive: true });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/campaigns/campaigns", hasLimit: true } },
];
campaignsCampaigns
  .command(`get`)
  .description(`Returns one campaign with its effective state, budget totals and result figures. A campaign in the trash is still returned, with \`deleted_at\` set. An unknown id answers 404.`)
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
        const _apiPath = "\/campaigns\/campaigns\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(campaignsCampaigns.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/campaigns/campaigns", hasLimit: true } },
  { key: "attributionModel", option: "--attribution-model <attribution-model>", name: "attribution_model", description: "The attribution model this campaign is judged by: first_touch, last_touch, linear or time_decay. Empty means the tenant default. The mirrored figures and a performance read without `?model=` follow it.", type: "string", required: false, enum: ["first_touch","last_touch","linear","time_decay"] },
  { key: "audienceIds", option: "--audience-ids <audience-ids>", name: "audience_ids", description: "The audiences the campaign speaks to, as a list of audience ids of the audiences app, all of equal rank. Duplicates are dropped and an empty list is stored as null. Its reach is read in `GET /campaigns/campaigns/{id}/workspace`, and mails, automations and promotions created from the campaign start with them.", type: "object", required: false },
  { key: "code", option: "--code <code>", name: "code", description: "The short identifier a marketer recognises the campaign by. Unique per tenant. Made from the name when a create leaves it out (`Frühjahrsaktion 2027` becomes `FRUEHJAHRSAKTION-2027`, then `-2`, `-3` while taken); an update that empties it makes it again.", type: "string", required: false },
  { key: "compareCampaignId", option: "--compare-campaign-id <compare-campaign-id>", name: "compare_campaign_id", description: "The campaign this one is compared with in its results, e.g. last year's edition. Empty means the latest campaign that ended before this one started.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "The currency the budget and the revenue figures are stated in.", type: "string", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "What the campaign is for, in the marketer own words.", type: "string", required: false },
  { key: "endsAt", option: "--ends-at <ends-at>", name: "ends_at", description: "When the window closes. Empty means open-ended. Never before `starts_at`.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The key of this record in the system that leads it — a marketing tool, an ERP, an ad platform. Unique per tenant when set; an import matches on it.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this record, keyed by system name. `external_id` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document.", type: "object", required: false },
  { key: "goalMetric", option: "--goal-metric <goal-metric>", name: "goal_metric", description: "The one figure the campaign is judged by: revenue, orders, redemptions, leads, subscriptions or clicks.", type: "string", required: false, enum: ["revenue","orders","redemptions","leads","subscriptions","clicks"] },
  { key: "goalValue", option: "--goal-value <goal-value>", name: "goal_value", description: "The target for `goal_metric`. Needs a metric.", type: "number", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form JSON a caller may keep on the row. Nothing here reads it.", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "What the campaign is called, e.g. Black Week 2026.", type: "string", required: false },
  { key: "ownerId", option: "--owner-id <owner-id>", name: "owner_id", description: "Who is responsible: a sales-rep code or a platform user.", type: "string", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When a sync last wrote this record from its source system. Null for a record only ever kept here.", type: "string", required: false },
  { key: "startsAt", option: "--starts-at <starts-at>", name: "starts_at", description: "When the campaign window opens. Empty means it runs from its release.", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", description: "What the marketer set: `draft`, `active` (released), `completed` or `archived`. What the campaign is doing right now also depends on its window — read `effective_state`.", type: "string", required: false, enum: ["draft","active","completed","archived"] },
  { key: "tags", option: "--tags <tags>", name: "tags", description: "Free labels a marketer groups campaigns by, as a list of words.", type: "object", required: false },
  { key: "utmCampaign", option: "--utm-campaign <utm-campaign>", name: "utm_campaign", description: "The value a tracked link carries as utm_campaign, lower case. Unique per tenant; an order arriving with it is credited to this campaign. Filter `?utm_campaign=` to resolve a campaign from a landing.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "The source system's own view of the record as the last sync saw it, kept for reconciliation. Nothing in this app reads it.", type: "object", required: false },
];
campaignsCampaigns
  .command(`update`)
  .description(`Changes the fields the body names; fields the app keeps itself are ignored. The effective state is read again against the window, and a new goal or attribution model recalculates the result figures. An emptied \`code\` is made again from the name, and a code or UTM value held by another campaign is refused with 409. A campaign in the trash is refused with 409 \`in_trash\`.`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
  .option(`--attribution-model <attribution-model>`, `The attribution model this campaign is judged by: first_touch, last_touch, linear or time_decay. Empty means the tenant default. The mirrored figures and a performance read without \`?model=\` follow it.`)
  .option(`--audience-ids <audience-ids>`, `The audiences the campaign speaks to, as a list of audience ids of the audiences app, all of equal rank. Duplicates are dropped and an empty list is stored as null. Its reach is read in \`GET /campaigns/campaigns/{id}/workspace\`, and mails, automations and promotions created from the campaign start with them.`)
  .option(`--code <code>`, `The short identifier a marketer recognises the campaign by. Unique per tenant. Made from the name when a create leaves it out (\`Frühjahrsaktion 2027\` becomes \`FRUEHJAHRSAKTION-2027\`, then \`-2\`, \`-3\` while taken); an update that empties it makes it again.`)
  .option(`--compare-campaign-id <compare-campaign-id>`, `The campaign this one is compared with in its results, e.g. last year's edition. Empty means the latest campaign that ended before this one started.`)
  .option(`--currency <currency>`, `The currency the budget and the revenue figures are stated in.`)
  .option(`--description <description>`, `What the campaign is for, in the marketer own words.`)
  .option(`--ends-at <ends-at>`, `When the window closes. Empty means open-ended. Never before \`starts_at\`.`)
  .option(`--external-id <external-id>`, `The key of this record in the system that leads it — a marketing tool, an ERP, an ad platform. Unique per tenant when set; an import matches on it.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this record, keyed by system name. \`external_id\` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document.`)
  .option(`--goal-metric <goal-metric>`, `The one figure the campaign is judged by: revenue, orders, redemptions, leads, subscriptions or clicks.`)
  .option(`--goal-value <goal-value>`, `The target for \`goal_metric\`. Needs a metric.`, parseNumber)
  .option(`--metadata <metadata>`, `Free-form JSON a caller may keep on the row. Nothing here reads it.`)
  .option(`--name <name>`, `What the campaign is called, e.g. Black Week 2026.`)
  .option(`--owner-id <owner-id>`, `Who is responsible: a sales-rep code or a platform user.`)
  .option(`--source-synced-at <source-synced-at>`, `When a sync last wrote this record from its source system. Null for a record only ever kept here.`)
  .option(`--starts-at <starts-at>`, `When the campaign window opens. Empty means it runs from its release.`)
  .option(`--status <status>`, `What the marketer set: \`draft\`, \`active\` (released), \`completed\` or \`archived\`. What the campaign is doing right now also depends on its window — read \`effective_state\`.`)
  .option(`--tags <tags>`, `Free labels a marketer groups campaigns by, as a list of words.`)
  .option(`--utm-campaign <utm-campaign>`, `The value a tracked link carries as utm_campaign, lower case. Unique per tenant; an order arriving with it is credited to this campaign. Filter \`?utm_campaign=\` to resolve a campaign from a landing.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .option(`--source-data <source-data>`, `The source system's own view of the record as the last sync saw it, kept for reconciliation. Nothing in this app reads it.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, attributionModel, audienceIds, code, compareCampaignId, currency, description, endsAt, externalId, externalRefs, goalMetric, goalValue, metadata, name, ownerId, sourceSyncedAt, startsAt, status, tags, utmCampaign, idempotencyKey, sourceData } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/campaigns\/campaigns\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (attributionModel !== undefined) {
          _payload["attribution_model"] = attributionModel;
        }
        if (audienceIds !== undefined) {
          _payload["audience_ids"] = resolveLooseParam(audienceIds);
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (compareCampaignId !== undefined) {
          _payload["compare_campaign_id"] = compareCampaignId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (endsAt !== undefined) {
          _payload["ends_at"] = endsAt;
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveLooseParam(externalRefs);
        }
        if (goalMetric !== undefined) {
          _payload["goal_metric"] = goalMetric;
        }
        if (goalValue !== undefined) {
          _payload["goal_value"] = goalValue;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveLooseParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (ownerId !== undefined) {
          _payload["owner_id"] = ownerId;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveLooseParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (startsAt !== undefined) {
          _payload["starts_at"] = startsAt;
        }
        if (status !== undefined) {
          _payload["status"] = status;
        }
        if (tags !== undefined) {
          _payload["tags"] = resolveLooseParam(tags);
        }
        if (utmCampaign !== undefined) {
          _payload["utm_campaign"] = utmCampaign;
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
registerPromptSpecs(campaignsCampaigns.commands.at(-1)!, updateSpecs, { method: "put" });
const attachSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/campaigns/campaigns", hasLimit: true } },
  { key: "adCampaignLinkId", option: "--ad-campaign-link-id <ad-campaign-link-id>", name: "ad_campaign_link_id", description: "Shorthand for an ad campaign link of the ads app.", type: "string", required: false },
  { key: "assetApp", option: "--asset-app <asset-app>", name: "asset_app", description: "The app that owns the asset.", type: "string", required: false, enum: ["promotions","mailings","journeys","forms","pages","ads"] },
  { key: "assetEntity", option: "--asset-entity <asset-entity>", name: "asset_entity", description: "The kind of record in that app. Defaults per app: promotions, mailings, journeys, forms, pages, ad_campaign_links.", type: "string", required: false },
  { key: "assetId", option: "--asset-id <asset-id>", name: "asset_id", description: "The asset id in its own app.", type: "string", required: false },
  { key: "formId", option: "--form-id <form-id>", name: "form_id", description: "Shorthand for a form.", type: "string", required: false },
  { key: "journeyId", option: "--journey-id <journey-id>", name: "journey_id", description: "Shorthand for an automation.", type: "string", required: false },
  { key: "label", option: "--label <label>", name: "label", description: "What to call the asset here. Defaults to its own name.", type: "string", required: false },
  { key: "libraryItemId", option: "--library-item-id <library-item-id>", name: "library_item_id", description: "Shorthand for a page library item, such as a pop-up.", type: "string", required: false },
  { key: "mailingId", option: "--mailing-id <mailing-id>", name: "mailing_id", description: "Shorthand for a marketing mail.", type: "string", required: false },
  { key: "pageId", option: "--page-id <page-id>", name: "page_id", description: "Shorthand for a page.", type: "string", required: false },
  { key: "promotionId", option: "--promotion-id <promotion-id>", name: "promotion_id", description: "Shorthand for a promotion.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
campaignsCampaigns
  .command(`attach`)
  .description(`Claims a promotion, mailing, journey or form by writing the campaign id into its own campaign_ref through the owning app, and records the asset here. Pages and ad campaigns are recorded here only. Attaching what is already attached to this campaign answers the existing row.`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
  .option(`--ad-campaign-link-id <ad-campaign-link-id>`, `Shorthand for an ad campaign link of the ads app.`)
  .option(`--asset-app <asset-app>`, `The app that owns the asset.`)
  .option(`--asset-entity <asset-entity>`, `The kind of record in that app. Defaults per app: promotions, mailings, journeys, forms, pages, ad_campaign_links.`)
  .option(`--asset-id <asset-id>`, `The asset id in its own app.`)
  .option(`--form-id <form-id>`, `Shorthand for a form.`)
  .option(`--journey-id <journey-id>`, `Shorthand for an automation.`)
  .option(`--label <label>`, `What to call the asset here. Defaults to its own name.`)
  .option(`--library-item-id <library-item-id>`, `Shorthand for a page library item, such as a pop-up.`)
  .option(`--mailing-id <mailing-id>`, `Shorthand for a marketing mail.`)
  .option(`--page-id <page-id>`, `Shorthand for a page.`)
  .option(`--promotion-id <promotion-id>`, `Shorthand for a promotion.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, adCampaignLinkId, assetApp, assetEntity, assetId, formId, journeyId, label, libraryItemId, mailingId, pageId, promotionId, idempotencyKey } = await promptForMissing(
          _options,
          attachSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/campaigns\/campaigns\/{id}\/attach".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (adCampaignLinkId !== undefined) {
          _payload["ad_campaign_link_id"] = adCampaignLinkId;
        }
        if (assetApp !== undefined) {
          _payload["asset_app"] = assetApp;
        }
        if (assetEntity !== undefined) {
          _payload["asset_entity"] = assetEntity;
        }
        if (assetId !== undefined) {
          _payload["asset_id"] = assetId;
        }
        if (formId !== undefined) {
          _payload["form_id"] = formId;
        }
        if (journeyId !== undefined) {
          _payload["journey_id"] = journeyId;
        }
        if (label !== undefined) {
          _payload["label"] = label;
        }
        if (libraryItemId !== undefined) {
          _payload["library_item_id"] = libraryItemId;
        }
        if (mailingId !== undefined) {
          _payload["mailing_id"] = mailingId;
        }
        if (pageId !== undefined) {
          _payload["page_id"] = pageId;
        }
        if (promotionId !== undefined) {
          _payload["promotion_id"] = promotionId;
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
registerPromptSpecs(campaignsCampaigns.commands.at(-1)!, attachSpecs, { method: "post" });
const collectSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/campaigns/campaigns", hasLimit: true } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
campaignsCampaigns
  .command(`collect`)
  .description(`Reads promotions, mailings, journeys and forms filtered by \`campaign_ref\` and makes the asset rows follow them: an asset that names this campaign gets a row (moved here from another campaign if needed), a row whose asset no longer names it is released. Pages and ad campaigns are untouched. Idempotent; the hourly \`sweep-attribution\` run does the same for every campaign that is not archived. An app that did not answer is \`false\` in \`sources\` and changes nothing.`)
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
          collectSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/campaigns\/campaigns\/{id}\/collect".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(campaignsCampaigns.commands.at(-1)!, collectSpecs, { method: "post" });
const detachSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/campaigns/campaigns", hasLimit: true } },
  { key: "adCampaignLinkId", option: "--ad-campaign-link-id <ad-campaign-link-id>", name: "ad_campaign_link_id", description: "Shorthand for an ad campaign link of the ads app.", type: "string", required: false },
  { key: "assetApp", option: "--asset-app <asset-app>", name: "asset_app", description: "The app that owns the asset.", type: "string", required: false, enum: ["promotions","mailings","journeys","forms","pages","ads"] },
  { key: "assetEntity", option: "--asset-entity <asset-entity>", name: "asset_entity", description: "The kind of record in that app. Defaults per app: promotions, mailings, journeys, forms, pages, ad_campaign_links.", type: "string", required: false },
  { key: "assetId", option: "--asset-id <asset-id>", name: "asset_id", description: "The asset id in its own app.", type: "string", required: false },
  { key: "formId", option: "--form-id <form-id>", name: "form_id", description: "Shorthand for a form.", type: "string", required: false },
  { key: "journeyId", option: "--journey-id <journey-id>", name: "journey_id", description: "Shorthand for an automation.", type: "string", required: false },
  { key: "label", option: "--label <label>", name: "label", description: "What to call the asset here. Defaults to its own name.", type: "string", required: false },
  { key: "libraryItemId", option: "--library-item-id <library-item-id>", name: "library_item_id", description: "Shorthand for a page library item, such as a pop-up.", type: "string", required: false },
  { key: "mailingId", option: "--mailing-id <mailing-id>", name: "mailing_id", description: "Shorthand for a marketing mail.", type: "string", required: false },
  { key: "pageId", option: "--page-id <page-id>", name: "page_id", description: "Shorthand for a page.", type: "string", required: false },
  { key: "promotionId", option: "--promotion-id <promotion-id>", name: "promotion_id", description: "Shorthand for a promotion.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
campaignsCampaigns
  .command(`detach`)
  .description(`Clears the campaign_ref on the asset, if it still names this campaign, and removes the asset row.`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
  .option(`--ad-campaign-link-id <ad-campaign-link-id>`, `Shorthand for an ad campaign link of the ads app.`)
  .option(`--asset-app <asset-app>`, `The app that owns the asset.`)
  .option(`--asset-entity <asset-entity>`, `The kind of record in that app. Defaults per app: promotions, mailings, journeys, forms, pages, ad_campaign_links.`)
  .option(`--asset-id <asset-id>`, `The asset id in its own app.`)
  .option(`--form-id <form-id>`, `Shorthand for a form.`)
  .option(`--journey-id <journey-id>`, `Shorthand for an automation.`)
  .option(`--label <label>`, `What to call the asset here. Defaults to its own name.`)
  .option(`--library-item-id <library-item-id>`, `Shorthand for a page library item, such as a pop-up.`)
  .option(`--mailing-id <mailing-id>`, `Shorthand for a marketing mail.`)
  .option(`--page-id <page-id>`, `Shorthand for a page.`)
  .option(`--promotion-id <promotion-id>`, `Shorthand for a promotion.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, adCampaignLinkId, assetApp, assetEntity, assetId, formId, journeyId, label, libraryItemId, mailingId, pageId, promotionId, idempotencyKey } = await promptForMissing(
          _options,
          detachSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/campaigns\/campaigns\/{id}\/detach".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (adCampaignLinkId !== undefined) {
          _payload["ad_campaign_link_id"] = adCampaignLinkId;
        }
        if (assetApp !== undefined) {
          _payload["asset_app"] = assetApp;
        }
        if (assetEntity !== undefined) {
          _payload["asset_entity"] = assetEntity;
        }
        if (assetId !== undefined) {
          _payload["asset_id"] = assetId;
        }
        if (formId !== undefined) {
          _payload["form_id"] = formId;
        }
        if (journeyId !== undefined) {
          _payload["journey_id"] = journeyId;
        }
        if (label !== undefined) {
          _payload["label"] = label;
        }
        if (libraryItemId !== undefined) {
          _payload["library_item_id"] = libraryItemId;
        }
        if (mailingId !== undefined) {
          _payload["mailing_id"] = mailingId;
        }
        if (pageId !== undefined) {
          _payload["page_id"] = pageId;
        }
        if (promotionId !== undefined) {
          _payload["promotion_id"] = promotionId;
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
registerPromptSpecs(campaignsCampaigns.commands.at(-1)!, detachSpecs, { method: "post" });
const linksSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/campaigns/campaigns", hasLimit: true } },
  { key: "medium", option: "--medium <medium>", name: "medium", description: "The channel the link travels in, e.g. email, social, print.", type: "string", required: true },
  { key: "url", option: "--url <url>", name: "url", description: "The absolute http(s) address to tag.", type: "string", required: true },
  { key: "content", option: "--content <content>", name: "content", description: "Tells two links of one campaign apart.", type: "string", required: false },
  { key: "source", option: "--source <source>", name: "source", description: "Overrides the default source.", type: "string", required: false },
  { key: "term", option: "--term <term>", name: "term", description: "A paid search term.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
campaignsCampaigns
  .command(`links`)
  .description(`Adds utm_source (default from the settings), utm_medium, utm_campaign and optionally utm_content and utm_term to a URL, replacing UTM values it already carried. A campaign without a UTM value gets its code slug the first time.`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
  .option(`--medium <medium>`, `The channel the link travels in, e.g. email, social, print.`)
  .option(`--url <url>`, `The absolute http(s) address to tag.`)
  .option(`--content <content>`, `Tells two links of one campaign apart.`)
  .option(`--source <source>`, `Overrides the default source.`)
  .option(`--term <term>`, `A paid search term.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, medium, url, content, source, term, idempotencyKey } = await promptForMissing(
          _options,
          linksSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/campaigns\/campaigns\/{id}\/links".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (content !== undefined) {
          _payload["content"] = content;
        }
        if (medium !== undefined) {
          _payload["medium"] = medium;
        }
        if (source !== undefined) {
          _payload["source"] = source;
        }
        if (term !== undefined) {
          _payload["term"] = term;
        }
        if (url !== undefined) {
          _payload["url"] = url;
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
registerPromptSpecs(campaignsCampaigns.commands.at(-1)!, linksSpecs, { method: "post" });
const performanceSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/campaigns/campaigns", hasLimit: true } },
  { key: "model", option: "--model <model>", name: "model", description: "Attribution model. Defaults to the campaign own model, else the tenant setting.", type: "string", required: false, enum: ["first_touch","last_touch","linear","time_decay"] },
];
campaignsCampaigns
  .command(`performance`)
  .description(`Revenue and orders under the chosen model (first touch, last touch, linear or time decay; the campaign own model, else the tenant default), returns netted out; the same under every model in \`by_model\`; redemptions, clicks, impressions, subscriptions and leads; goal progress; budget planned and spent with return on ad spend; the same figures per attached asset, a form with its submissions and a page with its views instead of revenue (\`metric\`, \`count\`), listed after the revenue ranking. \`results\`, \`goal_rows\`, \`budget_rows\` and \`asset_rows\` carry the same figures as rows of label and value, worded and formatted in the caller language (Accept-Language; German unless English is asked for); \`days\` carries clicks, redemptions, sign-ups and credited orders per day.`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
  .option(`--model <model>`, `Attribution model. Defaults to the campaign own model, else the tenant setting.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, model } = await promptForMissing(
          _options,
          performanceSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/campaigns\/campaigns\/{id}\/performance".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        if (model !== undefined) {
          appendQuery(_query, "model", model, "form", true, false);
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
registerPromptSpecs(campaignsCampaigns.commands.at(-1)!, performanceSpecs, { method: "get" });
const restoreSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/campaigns/campaigns", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
campaignsCampaigns
  .command(`restore`)
  .description(`Clears the trash marks on the campaign. Its parts were never touched, so they come back with it, in the state it was in. The same right as deleting.`)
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
        const _apiPath = "\/campaigns\/campaigns\/{id}\/restore".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(campaignsCampaigns.commands.at(-1)!, restoreSpecs, { method: "post" });
const resultsSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/campaigns/campaigns", hasLimit: true } },
  { key: "model", option: "--model <model>", name: "model", description: "The way revenue is counted. Defaults to the campaign own, else the tenant setting.", type: "string", required: false, enum: ["first_touch","last_touch","linear","time_decay"] },
];
campaignsCampaigns
  .command(`results`)
  .description(`Revenue with goal progress and pace (\`on_track\`, \`behind\`; \`reached\`, \`missed\` once ended), compared with the campaign named in \`compare_campaign_id\`, else the latest one that ended before this one started — over the same number of days while this one runs, as a whole afterwards. Orders and the average order. Revenue per euro of budget, with how much of the spend the ads app booked. \`channels\` is what brought the most: each attached mail, automation and promotion, the ad campaigns together with their costs and what came back per euro, and revenue through links and the shop, the most revenue first; after them each attached form with its submissions and each page with its views (\`metric\`, \`count\`), outside the revenue ranking — never as 0 €. \`view\` names the way revenue is counted in one plain sentence, with the other ways and their revenue. Before the start \`started\` is false and the rows are empty. \`headline_rows\`, \`channel_rows\` and \`view_rows\` carry the same as rows worded in the caller language.`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
  .option(`--model <model>`, `The way revenue is counted. Defaults to the campaign own, else the tenant setting.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, model } = await promptForMissing(
          _options,
          resultsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/campaigns\/campaigns\/{id}\/results".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        if (model !== undefined) {
          appendQuery(_query, "model", model, "form", true, false);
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
registerPromptSpecs(campaignsCampaigns.commands.at(-1)!, resultsSpecs, { method: "get" });
const workspaceSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/campaigns/campaigns", hasLimit: true } },
];
campaignsCampaigns
  .command(`workspace`)
  .description(`The campaign as a workspace. \`steps\` are goal, audience, channels, schedule and result, each \`done\`, \`current\` (the first with a gap), \`open\`, \`blocked\` (nobody reachable, an app did not answer, a missed start) or \`pending\` (the result before the start) with a value, a hint and the tab it opens; \`next\` is the next step with one button, \`ready\` and \`items\` the readiness check. \`open_points\` lists every gap in step order, \`next_step\` is the first, \`can_start\` says there is none. \`audience\` is the reach of the campaign audiences: the union of their members without duplicates, \`reachable\` counting only members the audiences app marks as allowed to receive marketing; \`null\` when the audiences app did not answer, \`exact: false\` when one audience was too large to read whole. \`channels\` lists every mail, automation, promotion and form that names the campaign in its own app (attached here or not), every page attached here and every ad campaign the ads app maps to it, each with its date and a state (\`ready\`, \`open\`, \`running\`, \`done\`, \`unknown\`); a draft mail is judged by the mailings app own check (at most ten per read). Ad rows carry the spend the ads app booked. \`prefill\` is what a channel created from the campaign starts with. \`step_rows\`, \`open_rows\`, \`audience_rows\` and \`channel_rows\` carry the same as rows worded in the caller language (Accept-Language; German unless English is asked for). Writes nothing.`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          workspaceSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/campaigns\/campaigns\/{id}\/workspace".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(campaignsCampaigns.commands.at(-1)!, workspaceSpecs, { method: "get" });
const summarySpecs: PromptSpec[] = [
  { key: "lang", option: "--lang <lang>", name: "lang", description: "Language of the texts; Accept-Language otherwise (de unless en).", type: "string", required: false, enum: ["de","en"] },
  { key: "from", option: "--from <from>", name: "from", description: "Start of the start page window; today by default.", type: "string", required: false },
  { key: "to", option: "--to <to>", name: "to", description: "End of the start page window, the whole day; 14 days after today by default.", type: "string", required: false },
  { key: "market", option: "--market <market>", name: "market", description: "Only campaigns in this market, or in no market.", type: "string", required: false },
];
campaignsCampaigns
  .command(`summary`)
  .description(`For the Cockpit marketing start page „Was steht an?“: the campaigns running now (with how many start in the window) and those that ended this month (with how many reached their goal) as KPIs; a draft whose window has opened and tasks past their due date as attention; campaign starts and ends and due tasks in the window as upcoming. States are read against now. Archived and trashed campaigns are left out. Plain strings in the language of \`lang\` or Accept-Language.`)
  .option(`--lang <lang>`, `Language of the texts; Accept-Language otherwise (de unless en).`)
  .option(`--from <from>`, `Start of the start page window; today by default.`)
  .option(`--to <to>`, `End of the start page window, the whole day; 14 days after today by default.`)
  .option(`--market <market>`, `Only campaigns in this market, or in no market.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { lang, from, to, market } = await promptForMissing(
          _options,
          summarySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/campaigns\/summary";
        const _query: QueryPair[] = [];
        if (lang !== undefined) {
          appendQuery(_query, "lang", lang, "form", true, false);
        }
        if (from !== undefined) {
          appendQuery(_query, "from", from, "form", true, false);
        }
        if (to !== undefined) {
          appendQuery(_query, "to", to, "form", true, false);
        }
        if (market !== undefined) {
          appendQuery(_query, "market", market, "form", true, false);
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
registerPromptSpecs(campaignsCampaigns.commands.at(-1)!, summarySpecs, { method: "get" });
