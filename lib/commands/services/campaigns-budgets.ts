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

export const campaignsBudgets = commandGroup("campaigns-budgets")
  .description(
    commandDescriptions["campaignsBudgets"] ??
      `Budget lines of a campaign: planned money and what was spent. Lines entered by hand are edited here; lines fed by ad spend are booked by the ads app and read-only.`,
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
  { key: "campaignId", option: "--campaign-id <campaign-id>", name: "campaign_id", description: "Keep only rows whose `campaign_id` equals this.", type: "string", required: false },
  { key: "line", option: "--line <line>", name: "line", description: "Keep only rows whose `line` equals this.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "Keep only rows whose `currency` equals this.", type: "string", required: false },
  { key: "source", option: "--source <source>", name: "source", description: "Keep only rows whose `source` equals this.", type: "string", required: false },
  { key: "platform", option: "--platform <platform>", name: "platform", description: "Keep only rows whose `platform` equals this.", type: "string", required: false },
  { key: "notes", option: "--notes <notes>", name: "notes", description: "Keep only rows whose `notes` equals this.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
campaignsBudgets
  .command(`list`)
  .description(`List budget lines`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'.`)
  .option(`--id <id>`, `Keep only rows whose \`id\` equals this.`)
  .option(`--campaign-id <campaign-id>`, `Keep only rows whose \`campaign_id\` equals this.`)
  .option(`--line <line>`, `Keep only rows whose \`line\` equals this.`)
  .option(`--currency <currency>`, `Keep only rows whose \`currency\` equals this.`)
  .option(`--source <source>`, `Keep only rows whose \`source\` equals this.`)
  .option(`--platform <platform>`, `Keep only rows whose \`platform\` equals this.`)
  .option(`--notes <notes>`, `Keep only rows whose \`notes\` equals this.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, id, campaignId, line, currency, source, platform, notes, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/campaigns\/budgets";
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
        if (campaignId !== undefined) {
          appendQuery(_query, "campaign_id", campaignId, "form", true, false);
        }
        if (line !== undefined) {
          appendQuery(_query, "line", line, "form", true, false);
        }
        if (currency !== undefined) {
          appendQuery(_query, "currency", currency, "form", true, false);
        }
        if (source !== undefined) {
          appendQuery(_query, "source", source, "form", true, false);
        }
        if (platform !== undefined) {
          appendQuery(_query, "platform", platform, "form", true, false);
        }
        if (notes !== undefined) {
          appendQuery(_query, "notes", notes, "form", true, false);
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
registerPromptSpecs(campaignsBudgets.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "campaignId", option: "--campaign-id <campaign-id>", name: "campaign_id", description: "The campaign this row belongs to.", type: "string", required: true },
  { key: "line", option: "--line <line>", name: "line", description: "The name of the line, unique within the campaign, e.g. Print or ads:meta.", type: "string", required: true },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "Three-letter currency code, e.g. EUR.", type: "string", required: false },
  { key: "notes", option: "--notes <notes>", name: "notes", description: "Anything worth saying about the line.", type: "string", required: false },
  { key: "planned", option: "--planned <planned>", name: "planned", description: "Money planned for this line.", type: "number", required: false },
  { key: "spent", option: "--spent <spent>", name: "spent", description: "Money spent. For a line fed by ad spend, the sum of the booked days.", type: "number", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
campaignsBudgets
  .command(`create`)
  .description(`Adds a budget line, entered by hand, to a campaign, and updates the budget totals of the campaign. \`campaign_id\` and \`line\` are required, and \`currency\` defaults to the currency of the campaign. A line name the campaign already uses is refused with 409 \`line_taken\`. A body that names a \`platform\` or the source \`ads\` is refused with 409 \`budget_line_from_ads\`.`)
  .option(`--campaign-id <campaign-id>`, `The campaign this row belongs to.`)
  .option(`--line <line>`, `The name of the line, unique within the campaign, e.g. Print or ads:meta.`)
  .option(`--currency <currency>`, `Three-letter currency code, e.g. EUR.`)
  .option(`--notes <notes>`, `Anything worth saying about the line.`)
  .option(`--planned <planned>`, `Money planned for this line.`, parseNumber)
  .option(`--spent <spent>`, `Money spent. For a line fed by ad spend, the sum of the booked days.`, parseNumber)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { campaignId, line, currency, notes, planned, spent, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/campaigns\/budgets";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (campaignId !== undefined) {
          _payload["campaign_id"] = campaignId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (line !== undefined) {
          _payload["line"] = line;
        }
        if (notes !== undefined) {
          _payload["notes"] = notes;
        }
        if (planned !== undefined) {
          _payload["planned"] = planned;
        }
        if (spent !== undefined) {
          _payload["spent"] = spent;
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
registerPromptSpecs(campaignsBudgets.commands.at(-1)!, createSpecs, { method: "post" });
const deleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/campaigns/budgets", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
campaignsBudgets
  .command(`delete`)
  .description(`Removes a budget line for good and updates the budget totals of the campaign. A line fed by ad spend is refused with 409 \`budget_line_from_ads\`.`)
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
        await confirmDestructive(`campaigns-budgets delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/campaigns\/budgets\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(campaignsBudgets.commands.at(-1)!, deleteSpecs, { method: "delete", destructive: true });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/campaigns/budgets", hasLimit: true } },
];
campaignsBudgets
  .command(`get`)
  .description(`Returns one budget line with its planned and spent amounts. An unknown id answers 404.`)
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
        const _apiPath = "\/campaigns\/budgets\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(campaignsBudgets.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/campaigns/budgets", hasLimit: true } },
  { key: "campaignId", option: "--campaign-id <campaign-id>", name: "campaign_id", description: "The campaign this row belongs to.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "Three-letter currency code, e.g. EUR.", type: "string", required: false },
  { key: "line", option: "--line <line>", name: "line", description: "The name of the line, unique within the campaign, e.g. Print or ads:meta.", type: "string", required: false },
  { key: "notes", option: "--notes <notes>", name: "notes", description: "Anything worth saying about the line.", type: "string", required: false },
  { key: "planned", option: "--planned <planned>", name: "planned", description: "Money planned for this line.", type: "number", required: false },
  { key: "spent", option: "--spent <spent>", name: "spent", description: "Money spent. For a line fed by ad spend, the sum of the booked days.", type: "number", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
campaignsBudgets
  .command(`update`)
  .description(`Changes the fields the body names and updates the budget totals of the campaign. A line fed by ad spend is refused with 409 \`budget_line_from_ads\`. A budget line cannot move to another campaign (400), and \`planned\` and \`spent\` cannot be negative (400).`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
  .option(`--campaign-id <campaign-id>`, `The campaign this row belongs to.`)
  .option(`--currency <currency>`, `Three-letter currency code, e.g. EUR.`)
  .option(`--line <line>`, `The name of the line, unique within the campaign, e.g. Print or ads:meta.`)
  .option(`--notes <notes>`, `Anything worth saying about the line.`)
  .option(`--planned <planned>`, `Money planned for this line.`, parseNumber)
  .option(`--spent <spent>`, `Money spent. For a line fed by ad spend, the sum of the booked days.`, parseNumber)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, campaignId, currency, line, notes, planned, spent, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/campaigns\/budgets\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (campaignId !== undefined) {
          _payload["campaign_id"] = campaignId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (line !== undefined) {
          _payload["line"] = line;
        }
        if (notes !== undefined) {
          _payload["notes"] = notes;
        }
        if (planned !== undefined) {
          _payload["planned"] = planned;
        }
        if (spent !== undefined) {
          _payload["spent"] = spent;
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
registerPromptSpecs(campaignsBudgets.commands.at(-1)!, updateSpecs, { method: "put" });
