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

export const adsSpend = commandGroup("ads-spend")
  .description(
    commandDescriptions["adsSpend"] ??
      `Daily ad spend per ad campaign, booked into the budget of the mapped campaign, and return on ad spend per campaign.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const figuresSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The ad account.", type: "string", required: true },
];
adsSpend
  .command(`figures`)
  .description(`Spend per day, clicks and consented conversions per day, from the first active day to the last with every day between, at most the latest 60; and spend per ad campaign, largest first. Spend in the account's currency only; words in the caller's language. Reads only.`)
  .option(`--id <id>`, `The ad account.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          figuresSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/accounts\/{id}\/figures".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(adsSpend.commands.at(-1)!, figuresSpecs, { method: "get" });
const campaignsSpecs: PromptSpec[] = [
  { key: "campaignIds", option: "--campaign-ids <campaign-ids>", name: "campaign_ids", description: "Comma-separated campaign ids, at most 100.", type: "string", required: true },
  { key: "from", option: "--from <from>", name: "from", description: "First day counted (inclusive).", type: "string", required: false },
  { key: "to", option: "--to <to>", name: "to", description: "Last day counted (inclusive).", type: "string", required: false },
];
adsSpend
  .command(`campaigns`)
  .description(`The same figures for up to 100 campaigns at once, for a list: one item per requested id in request order, zeros when a campaign has no spend. Reads only.`)
  .option(`--campaign-ids <campaign-ids>`, `Comma-separated campaign ids, at most 100.`)
  .option(`--from <from>`, `First day counted (inclusive).`)
  .option(`--to <to>`, `Last day counted (inclusive).`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { campaignIds, from, to } = await promptForMissing(
          _options,
          campaignsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/campaigns\/spend";
        const _query: QueryPair[] = [];
        if (campaignIds !== undefined) {
          appendQuery(_query, "campaign_ids", campaignIds, "form", true, false);
        }
        if (from !== undefined) {
          appendQuery(_query, "from", from, "form", true, false);
        }
        if (to !== undefined) {
          appendQuery(_query, "to", to, "form", true, false);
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
registerPromptSpecs(adsSpend.commands.at(-1)!, campaignsSpecs, { method: "get" });
const roasSpecs: PromptSpec[] = [
  { key: "campaignId", option: "--campaign-id <campaign-id>", name: "campaign_id", description: "The campaign.", type: "string", required: true },
  { key: "model", option: "--model <model>", name: "model", description: "Default last_touch.", type: "string", required: false, enum: ["first_touch","last_touch"] },
];
adsSpend
  .command(`roas`)
  .description(`Revenue as campaigns attributes it under the model, divided by the ad spend booked here in the campaign's currency, with spend per platform.`)
  .option(`--campaign-id <campaign-id>`, `The campaign.`)
  .option(`--model <model>`, `Default last_touch.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { campaignId, model } = await promptForMissing(
          _options,
          roasSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/campaigns\/{campaign_id}\/roas".replace("{campaign_id}", encodeURIComponent(simpleValue(campaignId, false, false)));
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
registerPromptSpecs(adsSpend.commands.at(-1)!, roasSpecs, { method: "get" });
const campaignSpecs: PromptSpec[] = [
  { key: "campaignId", option: "--campaign-id <campaign-id>", name: "campaign_id", description: "The campaign.", type: "string", required: true },
  { key: "from", option: "--from <from>", name: "from", description: "First day counted (inclusive).", type: "string", required: false },
  { key: "to", option: "--to <to>", name: "to", description: "Last day counted (inclusive).", type: "string", required: false },
];
adsSpend
  .command(`campaign`)
  .description(`The ad channel of a campaign: imported spend, impressions and clicks per platform and currency, largest first, with the days still waiting to be booked; totals in the currency with the most spend; and whether any ad account is connected. Reads only, never calls campaigns. An unknown campaign answers zeros.`)
  .option(`--campaign-id <campaign-id>`, `The campaign.`)
  .option(`--from <from>`, `First day counted (inclusive).`)
  .option(`--to <to>`, `Last day counted (inclusive).`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { campaignId, from, to } = await promptForMissing(
          _options,
          campaignSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/campaigns\/{campaign_id}\/spend".replace("{campaign_id}", encodeURIComponent(simpleValue(campaignId, false, false)));
        const _query: QueryPair[] = [];
        if (from !== undefined) {
          appendQuery(_query, "from", from, "form", true, false);
        }
        if (to !== undefined) {
          appendQuery(_query, "to", to, "form", true, false);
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
registerPromptSpecs(adsSpend.commands.at(-1)!, campaignSpecs, { method: "get" });
const listSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'.", type: "string", required: false },
  { key: "id", option: "--id <id>", name: "id", description: "Keep only rows whose `id` equals this.", type: "string", required: false },
  { key: "adAccountId", option: "--ad-account-id <ad-account-id>", name: "ad_account_id", description: "Keep only rows whose `ad_account_id` equals this.", type: "string", required: false },
  { key: "externalCampaignId", option: "--external-campaign-id <external-campaign-id>", name: "external_campaign_id", description: "Keep only rows whose `external_campaign_id` equals this.", type: "string", required: false },
  { key: "linkId", option: "--link-id <link-id>", name: "link_id", description: "Keep only rows whose `link_id` equals this.", type: "string", required: false },
  { key: "campaignId", option: "--campaign-id <campaign-id>", name: "campaign_id", description: "Keep only rows whose `campaign_id` equals this.", type: "string", required: false },
  { key: "platform", option: "--platform <platform>", name: "platform", description: "Keep only rows whose `platform` equals this.", type: "string", required: false },
  { key: "spendDate", option: "--spend-date <spend-date>", name: "spend_date", description: "Keep only rows whose `spend_date` equals this.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "Keep only rows whose `currency` equals this.", type: "string", required: false },
  { key: "impressions", option: "--impressions <impressions>", name: "impressions", description: "Keep only rows whose `impressions` equals this.", type: "string", required: false },
  { key: "clicks", option: "--clicks <clicks>", name: "clicks", description: "Keep only rows whose `clicks` equals this.", type: "string", required: false },
  { key: "bookingState", option: "--booking-state <booking-state>", name: "booking_state", description: "Keep only rows whose `booking_state` equals this.", type: "string", required: false },
  { key: "bookingError", option: "--booking-error <booking-error>", name: "booking_error", description: "Keep only rows whose `booking_error` equals this.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
adsSpend
  .command(`list`)
  .description(`Filter \`?campaign_id=\`, \`?ad_account_id=\`, \`?booking_state=unlinked\`, \`?spend_date=\`.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'.`)
  .option(`--id <id>`, `Keep only rows whose \`id\` equals this.`)
  .option(`--ad-account-id <ad-account-id>`, `Keep only rows whose \`ad_account_id\` equals this.`)
  .option(`--external-campaign-id <external-campaign-id>`, `Keep only rows whose \`external_campaign_id\` equals this.`)
  .option(`--link-id <link-id>`, `Keep only rows whose \`link_id\` equals this.`)
  .option(`--campaign-id <campaign-id>`, `Keep only rows whose \`campaign_id\` equals this.`)
  .option(`--platform <platform>`, `Keep only rows whose \`platform\` equals this.`)
  .option(`--spend-date <spend-date>`, `Keep only rows whose \`spend_date\` equals this.`)
  .option(`--currency <currency>`, `Keep only rows whose \`currency\` equals this.`)
  .option(`--impressions <impressions>`, `Keep only rows whose \`impressions\` equals this.`)
  .option(`--clicks <clicks>`, `Keep only rows whose \`clicks\` equals this.`)
  .option(`--booking-state <booking-state>`, `Keep only rows whose \`booking_state\` equals this.`)
  .option(`--booking-error <booking-error>`, `Keep only rows whose \`booking_error\` equals this.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, id, adAccountId, externalCampaignId, linkId, campaignId, platform, spendDate, currency, impressions, clicks, bookingState, bookingError, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/spend";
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
        if (externalCampaignId !== undefined) {
          appendQuery(_query, "external_campaign_id", externalCampaignId, "form", true, false);
        }
        if (linkId !== undefined) {
          appendQuery(_query, "link_id", linkId, "form", true, false);
        }
        if (campaignId !== undefined) {
          appendQuery(_query, "campaign_id", campaignId, "form", true, false);
        }
        if (platform !== undefined) {
          appendQuery(_query, "platform", platform, "form", true, false);
        }
        if (spendDate !== undefined) {
          appendQuery(_query, "spend_date", spendDate, "form", true, false);
        }
        if (currency !== undefined) {
          appendQuery(_query, "currency", currency, "form", true, false);
        }
        if (impressions !== undefined) {
          appendQuery(_query, "impressions", impressions, "form", true, false);
        }
        if (clicks !== undefined) {
          appendQuery(_query, "clicks", clicks, "form", true, false);
        }
        if (bookingState !== undefined) {
          appendQuery(_query, "booking_state", bookingState, "form", true, false);
        }
        if (bookingError !== undefined) {
          appendQuery(_query, "booking_error", bookingError, "form", true, false);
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
registerPromptSpecs(adsSpend.commands.at(-1)!, listSpecs, { method: "get" });
const importSpecs: PromptSpec[] = [
  { key: "rows", option: "--rows <rows>", name: "rows", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
adsSpend
  .command(`import`)
  .description(`Called by the daily spend workflow. Each row is kept per account, ad campaign and day; a second import of a day replaces it. Mapped spend is booked into the campaign budget, summed per campaign, platform and day.`)
  .option(`--rows <rows>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { rows, idempotencyKey } = await promptForMissing(
          _options,
          importSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/spend";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (rows !== undefined) {
          _payload["rows"] = resolveBodyParam(rows);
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
registerPromptSpecs(adsSpend.commands.at(-1)!, importSpecs, { method: "post" });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/ads/spend", hasLimit: true } },
];
adsSpend
  .command(`get`)
  .description(`Returns the imported spend of one ad campaign on one day, with its budget booking state. An unknown id answers 404.`)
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
        const _apiPath = "\/ads\/spend\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(adsSpend.commands.at(-1)!, getSpecs, { method: "get" });
const summarySpecs: PromptSpec[] = [
  { key: "lang", option: "--lang <lang>", name: "lang", description: "Language of the texts; Accept-Language otherwise.", type: "string", required: false, enum: ["de","en"] },
  { key: "from", option: "--from <from>", name: "from", description: "Start of the start page's window; its month is the month the spend is summed for (default: this month).", type: "string", required: false },
  { key: "to", option: "--to <to>", name: "to", description: "End of the start page's window; not used.", type: "string", required: false },
];
adsSpend
  .command(`summary`)
  .description(`For the Cockpit's marketing start page „Was steht an?“: the ad campaigns with spend in the month and that spend (money in the currency with the most spend days — amounts in different currencies are never compared — other currencies named in \`sub\`; a month without spend takes the currency most ad accounts bill in, and with no account the figure is a plain 0) as KPIs; ad accounts outside the trash reporting a connection error, and ad campaigns whose spend (above 0) waits for a campaign mapping, as something that needs attention. Spend is as fresh as the last daily import. Reads only. Plain strings in the language of \`lang\` or Accept-Language (de unless en).`)
  .option(`--lang <lang>`, `Language of the texts; Accept-Language otherwise.`)
  .option(`--from <from>`, `Start of the start page's window; its month is the month the spend is summed for (default: this month).`)
  .option(`--to <to>`, `End of the start page's window; not used.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { lang, from, to } = await promptForMissing(
          _options,
          summarySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/summary";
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
registerPromptSpecs(adsSpend.commands.at(-1)!, summarySpecs, { method: "get" });
