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

export const costCenters = commandGroup("cost-centers")
  .description(
    commandDescriptions["costCenters"] ??
      `Commerce Studio Cost Centers App — the money/data half of B2B procurement. Cost centres (booking accounts) with restrictions and an accountable contact, budgets with a change LEDGER (sequential consumption, last budget may go negative), and per-contact personal spending limits. Has zero approval concept: the procurement app owns approval rules, purchase requests and the workflow, and calls this app for condition evaluation (the budget-aware availableBudget plus the per-contact personalLimit gate) and budget movement (reserve, adjusting a held reservation, confirm/withdraw/commit). Ports the cost-centre parts of IntelliShop V8 module-booking-accounts.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const budgetChangesListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
costCenters
  .command(`budget-changes-list`)
  .description(`Returns the entries that moved budget money: openings, reservations, orders, adjustments and rollovers. Entries are never changed or removed. Filter by \`budget_id\`, \`cost_center_id\`, \`purchase_request_id\` or \`order_id\` to follow one of them. Every column that is not a JSON field doubles as an exact-match query filter; an unknown query key is refused with 400 \`unknown_filter\`. A \`limit\` above 200 is read as 200.`)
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
          budgetChangesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/budget-changes";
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
registerPromptSpecs(costCenters.commands.at(-1)!, budgetChangesListSpecs, { method: "get" });
const budgetChangesGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the budget change.", type: "string", required: true, resource: { listPath: "/cost-centers/budget-changes", hasLimit: true } },
];
costCenters
  .command(`budget-changes-get`)
  .description(`Returns one entry with the balance before and after it, the signed amount, the reason and, where there is one, the purchase request or order behind it. An unknown id answers 404.`)
  .option(`--id <id>`, `Id of the budget change.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          budgetChangesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/budget-changes\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(costCenters.commands.at(-1)!, budgetChangesGetSpecs, { method: "get" });
const budgetsListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "discarded", option: "--discarded <discarded>", name: "discarded", description: "Discarded drafts are left out by default. 'include' lists them among the rest, 'only' lists nothing else. Any other value is refused with 400.", type: "string", required: false, enum: ["include","only"] },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
costCenters
  .command(`budgets-list`)
  .description(`Returns budgets, one page at a time. Filter by \`cost_center_id\` for the budgets of one centre. Discarded drafts are left out unless \`discarded\` asks for them. Every column that is not a JSON field doubles as an exact-match query filter; an unknown query key is refused with 400 \`unknown_filter\`. A \`limit\` above 200 is read as 200.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.`)
  .option(`--discarded <discarded>`, `Discarded drafts are left out by default. 'include' lists them among the rest, 'only' lists nothing else. Any other value is refused with 400.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, discarded, filter } = await promptForMissing(
          _options,
          budgetsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/budgets";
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
        if (discarded !== undefined) {
          appendQuery(_query, "discarded", discarded, "form", true, false);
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
registerPromptSpecs(costCenters.commands.at(-1)!, budgetsListSpecs, { method: "get" });
const budgetsCreateSpecs: PromptSpec[] = [
  { key: "costCenterId", option: "--cost-center-id <cost-center-id>", name: "cost_center_id", type: "string", required: true },
  { key: "name", option: "--name <name>", name: "name", type: "string", required: true },
  { key: "active", option: "--active <active>", name: "active", type: "boolean", required: false },
  { key: "initialValue", option: "--initial-value <initial-value>", name: "initial_value", type: "number", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", type: "object", required: false },
  { key: "periodLength", option: "--period-length <period-length>", name: "period_length", type: "integer", required: false },
  { key: "periodStart", option: "--period-start <period-start>", name: "period_start", type: "string", required: false },
  { key: "recurring", option: "--recurring <recurring>", name: "recurring", type: "boolean", required: false },
  { key: "sequence", option: "--sequence <sequence>", name: "sequence", type: "integer", required: false },
  { key: "takeover", option: "--takeover <takeover>", name: "takeover", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`budgets-create`)
  .description(`Opens a budget on a cost centre and writes its first entry, which sets \`remaining_value\` to \`initial_value\`. For a budget with a period, name \`period_start\` and \`period_length\` in months; \`period_end\` is calculated from them. With \`recurring: true\` the next period opens by itself once this one has ended, and \`takeover\` decides what carries over: \`never\` (the default), \`always\`, or \`limited\` with a \`limit\`. A tracking-only centre takes no budget (409 \`tracking_only\`).`)
  .option(`--cost-center-id <cost-center-id>`, ``)
  .option(`--name <name>`, ``)
  .option(
    `--active [value]`,
    ``,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--initial-value <initial-value>`, ``, parseNumber)
  .option(`--metadata <metadata>`, ``)
  .option(`--period-length <period-length>`, ``, parseInteger)
  .option(`--period-start <period-start>`, ``)
  .option(
    `--recurring [value]`,
    ``,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--sequence <sequence>`, ``, parseInteger)
  .option(`--takeover <takeover>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { costCenterId, name, active, initialValue, metadata, periodLength, periodStart, recurring, sequence, takeover, idempotencyKey } = await promptForMissing(
          _options,
          budgetsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/budgets";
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
        if (costCenterId !== undefined) {
          _payload["cost_center_id"] = costCenterId;
        }
        if (initialValue !== undefined) {
          _payload["initial_value"] = initialValue;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (periodLength !== undefined) {
          _payload["period_length"] = periodLength;
        }
        if (periodStart !== undefined) {
          _payload["period_start"] = periodStart;
        }
        if (recurring !== undefined) {
          _payload["recurring"] = recurring;
        }
        if (sequence !== undefined) {
          _payload["sequence"] = sequence;
        }
        if (takeover !== undefined) {
          _payload["takeover"] = resolveBodyParam(takeover);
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
registerPromptSpecs(costCenters.commands.at(-1)!, budgetsCreateSpecs, { method: "post" });
const budgetsRolloverSpecs: PromptSpec[] = [
  { key: "today", option: "--today <today>", name: "today", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`budgets-rollover`)
  .description(`Closes every recurring budget whose period has ended and opens the next period. What \`takeover\` allows is moved to the new budget and the unspent rest is written off; an overspend stays on the period that ended. The platform runs this on a schedule, so a call is needed only to run it early or for a given \`today\`. A period already rolled is skipped. A period that ended longer ago than it lasted is not rolled and is listed under \`stale\`.`)
  .option(`--today <today>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { today, idempotencyKey } = await promptForMissing(
          _options,
          budgetsRolloverSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/budgets\/rollover\/run";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (today !== undefined) {
          _payload["today"] = today;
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
registerPromptSpecs(costCenters.commands.at(-1)!, budgetsRolloverSpecs, { method: "post" });
const budgetsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the budget.", type: "string", required: true, resource: { listPath: "/cost-centers/budgets", hasLimit: true } },
];
costCenters
  .command(`budgets-get`)
  .description(`Returns one budget with its allowance (\`initial_value\`) and what is left of it (\`remaining_value\`). Amounts are in the currency of the cost centre. An unknown id answers 404; a discarded budget is still returned.`)
  .option(`--id <id>`, `Id of the budget.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          budgetsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/budgets\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(costCenters.commands.at(-1)!, budgetsGetSpecs, { method: "get" });
const budgetsUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the budget.", type: "string", required: true, resource: { listPath: "/cost-centers/budgets", hasLimit: true } },
  { key: "active", option: "--active <active>", name: "active", type: "boolean", required: false },
  { key: "costCenterId", option: "--cost-center-id <cost-center-id>", name: "cost_center_id", type: "string", required: false },
  { key: "initialValue", option: "--initial-value <initial-value>", name: "initial_value", type: "number", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", type: "string", required: false },
  { key: "periodLength", option: "--period-length <period-length>", name: "period_length", type: "integer", required: false },
  { key: "periodStart", option: "--period-start <period-start>", name: "period_start", type: "string", required: false },
  { key: "recurring", option: "--recurring <recurring>", name: "recurring", type: "boolean", required: false },
  { key: "sequence", option: "--sequence <sequence>", name: "sequence", type: "integer", required: false },
  { key: "takeover", option: "--takeover <takeover>", name: "takeover", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`budgets-update`)
  .description(`Changes the fields the body names. \`remaining_value\` cannot be written; use the adjust operation. \`initial_value\` can be corrected, but the balance does not move with it. The period, \`recurring\` and \`takeover\` can be changed only while nothing but the opening entry exists and the budget does not follow an earlier one (409 \`budget_in_use\`). A discarded budget takes no change (409 \`budget_discarded\`). A budget cannot be deleted: set \`active: false\` to retire it.`)
  .option(`--id <id>`, `Id of the budget.`)
  .option(
    `--active [value]`,
    ``,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--cost-center-id <cost-center-id>`, ``)
  .option(`--initial-value <initial-value>`, ``, parseNumber)
  .option(`--metadata <metadata>`, ``)
  .option(`--name <name>`, ``)
  .option(`--period-length <period-length>`, ``, parseInteger)
  .option(`--period-start <period-start>`, ``)
  .option(
    `--recurring [value]`,
    ``,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--sequence <sequence>`, ``, parseInteger)
  .option(`--takeover <takeover>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, costCenterId, initialValue, metadata, name, periodLength, periodStart, recurring, sequence, takeover, idempotencyKey } = await promptForMissing(
          _options,
          budgetsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/budgets\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
        if (costCenterId !== undefined) {
          _payload["cost_center_id"] = costCenterId;
        }
        if (initialValue !== undefined) {
          _payload["initial_value"] = initialValue;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (periodLength !== undefined) {
          _payload["period_length"] = periodLength;
        }
        if (periodStart !== undefined) {
          _payload["period_start"] = periodStart;
        }
        if (recurring !== undefined) {
          _payload["recurring"] = recurring;
        }
        if (sequence !== undefined) {
          _payload["sequence"] = sequence;
        }
        if (takeover !== undefined) {
          _payload["takeover"] = resolveBodyParam(takeover);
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
registerPromptSpecs(costCenters.commands.at(-1)!, budgetsUpdateSpecs, { method: "put" });
const budgetsAdjustSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the budget.", type: "string", required: true, resource: { listPath: "/cost-centers/budgets", hasLimit: true } },
  { key: "actor", option: "--actor <actor>", name: "actor", type: "string", required: true },
  { key: "amount", option: "--amount <amount>", name: "amount", type: "number", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "ISO 4217 code the amount is stated in. Omit to be read in the cost centre's (or the personal limit's) own currency; a code that differs from it is refused with 409 currency_mismatch.", type: "string", required: false },
  { key: "note", option: "--note <note>", name: "note", type: "string", required: false },
  { key: "target", option: "--target <target>", name: "target", type: "number", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`budgets-adjust`)
  .description(`Corrects what is left on a budget by hand. Send exactly one of \`amount\`, which is added to the balance and may be negative, or \`target\`, the balance to end on. \`actor\` is required and is recorded with the entry. A discarded budget is refused with 409 \`budget_discarded\`.`)
  .option(`--id <id>`, `Id of the budget.`)
  .option(`--actor <actor>`, ``)
  .option(`--amount <amount>`, ``, parseNumber)
  .option(`--currency <currency>`, `ISO 4217 code the amount is stated in. Omit to be read in the cost centre's (or the personal limit's) own currency; a code that differs from it is refused with 409 currency_mismatch.`)
  .option(`--note <note>`, ``)
  .option(`--target <target>`, ``, parseNumber)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, actor, amount, currency, note, target, idempotencyKey } = await promptForMissing(
          _options,
          budgetsAdjustSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/budgets\/{id}\/adjust".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["actor"] = actor;
        }
        if (amount !== undefined) {
          _payload["amount"] = amount;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (note !== undefined) {
          _payload["note"] = note;
        }
        if (target !== undefined) {
          _payload["target"] = target;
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
registerPromptSpecs(costCenters.commands.at(-1)!, budgetsAdjustSpecs, { method: "post" });
const budgetsDiscardSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the budget.", type: "string", required: true, resource: { listPath: "/cost-centers/budgets", hasLimit: true } },
  { key: "actor", option: "--actor <actor>", name: "actor", type: "string", required: false },
  { key: "note", option: "--note <note>", name: "note", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`budgets-discard`)
  .description(`Sets aside a budget nobody has used. Its balance is written to zero, and the budget becomes inactive and keeps its entries; it cannot be reopened. Only a budget with nothing but its opening entry, and no period before or after it, can be discarded. Any other is refused with 409 \`budget_in_use\`, and one already discarded with 409 \`budget_discarded\`.`)
  .option(`--id <id>`, `Id of the budget.`)
  .option(`--actor <actor>`, ``)
  .option(`--note <note>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, actor, note, idempotencyKey } = await promptForMissing(
          _options,
          budgetsDiscardSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/budgets\/{id}\/discard".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["actor"] = actor;
        }
        if (note !== undefined) {
          _payload["note"] = note;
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
registerPromptSpecs(costCenters.commands.at(-1)!, budgetsDiscardSpecs, { method: "post" });
const commitSpecs: PromptSpec[] = [
  { key: "allocations", option: "--allocations <allocations>", name: "allocations", type: "object", required: true },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "ISO 4217 code the amount is stated in. Omit to be read in the cost centre's (or the personal limit's) own currency; a code that differs from it is refused with 409 currency_mismatch.", type: "string", required: false },
  { key: "dryRun", option: "--dry-run <dry-run>", name: "dry_run", description: "true runs the pre-flight (currency, no active budget, tracking-only centres) and answers as the real call would — same status, skipped and refusal — while writing nothing and claiming no key. The purchase request / order id may then be omitted.", type: "boolean", required: false },
  { key: "note", option: "--note <note>", name: "note", type: "string", required: false },
  { key: "orderId", option: "--order-id <order-id>", name: "order_id", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`commit`)
  .description(`Books an order that never had a reservation against the budgets of its cost centres. An allocation that cannot be booked refuses the whole call before anything moves. Tracking-only centres are listed under \`skipped\`. A repeat for the same \`order_id\` books nothing again and answers \`idempotent: true\`.`)
  .option(`--allocations <allocations>`, ``)
  .option(`--contact-id <contact-id>`, ``)
  .option(`--currency <currency>`, `ISO 4217 code the amount is stated in. Omit to be read in the cost centre's (or the personal limit's) own currency; a code that differs from it is refused with 409 currency_mismatch.`)
  .option(
    `--dry-run [value]`,
    `true runs the pre-flight (currency, no active budget, tracking-only centres) and answers as the real call would — same status, skipped and refusal — while writing nothing and claiming no key. The purchase request / order id may then be omitted.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--note <note>`, ``)
  .option(`--order-id <order-id>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { allocations, contactId, currency, dryRun, note, orderId, idempotencyKey } = await promptForMissing(
          _options,
          commitSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/commit";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (allocations !== undefined) {
          _payload["allocations"] = resolveBodyParam(allocations);
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (dryRun !== undefined) {
          _payload["dry_run"] = dryRun;
        }
        if (note !== undefined) {
          _payload["note"] = note;
        }
        if (orderId !== undefined) {
          _payload["order_id"] = orderId;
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
registerPromptSpecs(costCenters.commands.at(-1)!, commitSpecs, { method: "post" });
const confirmSpecs: PromptSpec[] = [
  { key: "purchaseRequestId", option: "--purchase-request-id <purchase-request-id>", name: "purchase_request_id", type: "string", required: true },
  { key: "allocations", option: "--allocations <allocations>", name: "allocations", description: "Optional: the request's allocations (the reserve's shape; an empty array is the same as none, and only cost_center_id is read), used only to classify its cost centres by budget type. A request holding no reservation whose every centre is tracking-only is then settled with nothing written; one naming a monetary centre, or naming none, is refused with 409 as before. Amounts are read from the ledger, never from here.", type: "object", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "ISO 4217 code the amount is stated in. Omit to be read in the cost centre's (or the personal limit's) own currency; a code that differs from it is refused with 409 currency_mismatch.", type: "string", required: false },
  { key: "note", option: "--note <note>", name: "note", type: "string", required: false },
  { key: "orderId", option: "--order-id <order-id>", name: "order_id", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`confirm`)
  .description(`Turns the reservation of a purchase request into a booked order. The money already moved when it was reserved, so the balance stays the same and an entry records the \`order_id\`. A repeat answers \`idempotent: true\`. Refused with 409 when the reservation was withdrawn or nothing is reserved. A request booked only to tracking-only centres never holds anything: name its centres in \`allocations\` and the call succeeds without an entry.`)
  .option(`--purchase-request-id <purchase-request-id>`, ``)
  .option(`--allocations <allocations>`, `Optional: the request's allocations (the reserve's shape; an empty array is the same as none, and only cost_center_id is read), used only to classify its cost centres by budget type. A request holding no reservation whose every centre is tracking-only is then settled with nothing written; one naming a monetary centre, or naming none, is refused with 409 as before. Amounts are read from the ledger, never from here.`)
  .option(`--currency <currency>`, `ISO 4217 code the amount is stated in. Omit to be read in the cost centre's (or the personal limit's) own currency; a code that differs from it is refused with 409 currency_mismatch.`)
  .option(`--note <note>`, ``)
  .option(`--order-id <order-id>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { purchaseRequestId, allocations, currency, note, orderId, idempotencyKey } = await promptForMissing(
          _options,
          confirmSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/confirm";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (allocations !== undefined) {
          _payload["allocations"] = resolveBodyParam(allocations);
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (note !== undefined) {
          _payload["note"] = note;
        }
        if (orderId !== undefined) {
          _payload["order_id"] = orderId;
        }
        if (purchaseRequestId !== undefined) {
          _payload["purchase_request_id"] = purchaseRequestId;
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
registerPromptSpecs(costCenters.commands.at(-1)!, confirmSpecs, { method: "post" });
const contactLimitsListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
costCenters
  .command(`contact-limits-list`)
  .description(`Returns the personal spending limits of contacts. Filter by \`contact_id\` for the limit of one contact. Every column that is not a JSON field doubles as an exact-match query filter; an unknown query key is refused with 400 \`unknown_filter\`. A \`limit\` above 200 is read as 200.`)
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
          contactLimitsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/contact-limits";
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
registerPromptSpecs(costCenters.commands.at(-1)!, contactLimitsListSpecs, { method: "get" });
const contactLimitsCreateSpecs: PromptSpec[] = [
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", type: "string", required: true },
  { key: "currency", option: "--currency <currency>", name: "currency", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", type: "object", required: false },
  { key: "monetaryLimit", option: "--monetary-limit <monetary-limit>", name: "monetary_limit", type: "number", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`contact-limits-create`)
  .description(`Sets the personal limit of a contact; a contact has at most one. The evaluate operation compares a single spend with \`monetary_limit\`. The limit is a threshold and is not used up by spending. Without a \`currency\` it takes the tenant's \`default_currency\`. A contact without a limit is not restricted.`)
  .option(`--contact-id <contact-id>`, ``)
  .option(`--currency <currency>`, ``)
  .option(`--metadata <metadata>`, ``)
  .option(`--monetary-limit <monetary-limit>`, ``, parseNumber)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { contactId, currency, metadata, monetaryLimit, idempotencyKey } = await promptForMissing(
          _options,
          contactLimitsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/contact-limits";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (monetaryLimit !== undefined) {
          _payload["monetary_limit"] = monetaryLimit;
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
registerPromptSpecs(costCenters.commands.at(-1)!, contactLimitsCreateSpecs, { method: "post" });
const contactLimitsDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the personal limit.", type: "string", required: true, resource: { listPath: "/cost-centers/contact-limits", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`contact-limits-delete`)
  .description(`Removes the personal limit for good. The contact is then not restricted by one.`)
  .option(`--id <id>`, `Id of the personal limit.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          contactLimitsDeleteSpecs,
          _command,
        );
        await confirmDestructive(`cost-centers contact-limits-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/contact-limits\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(costCenters.commands.at(-1)!, contactLimitsDeleteSpecs, { method: "delete", destructive: true });
const contactLimitsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the personal limit.", type: "string", required: true, resource: { listPath: "/cost-centers/contact-limits", hasLimit: true } },
];
costCenters
  .command(`contact-limits-get`)
  .description(`Returns one personal limit with its amount and currency. An unknown id answers 404.`)
  .option(`--id <id>`, `Id of the personal limit.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          contactLimitsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/contact-limits\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(costCenters.commands.at(-1)!, contactLimitsGetSpecs, { method: "get" });
const contactLimitsUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the personal limit.", type: "string", required: true, resource: { listPath: "/cost-centers/contact-limits", hasLimit: true } },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", type: "object", required: false },
  { key: "monetaryLimit", option: "--monetary-limit <monetary-limit>", name: "monetary_limit", type: "number", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`contact-limits-update`)
  .description(`Changes the fields the body names, for example a new \`monetary_limit\`. The next evaluation uses the new value.`)
  .option(`--id <id>`, `Id of the personal limit.`)
  .option(`--contact-id <contact-id>`, ``)
  .option(`--currency <currency>`, ``)
  .option(`--metadata <metadata>`, ``)
  .option(`--monetary-limit <monetary-limit>`, ``, parseNumber)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, contactId, currency, metadata, monetaryLimit, idempotencyKey } = await promptForMissing(
          _options,
          contactLimitsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/contact-limits\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (monetaryLimit !== undefined) {
          _payload["monetary_limit"] = monetaryLimit;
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
registerPromptSpecs(costCenters.commands.at(-1)!, contactLimitsUpdateSpecs, { method: "put" });
const costCentersListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "punchoutAccountCode", option: "--punchout-account-code <punchout-account-code>", name: "punchout_account_code", description: "Code of the punchout account the list is read for. Centres a punchout restriction keeps out of reach of that account are left out (and the total counts only what is returned). Omit for the administrative list, which holds nothing back. A value that is not a non-empty string is refused with 400.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "Exact-match filter on the key the system that OWNS the centre knows it by — how an import finds the row it wrote last run instead of opening a second centre and splitting a budget across the two. Unique per tenant, so this answers at most one centre; a centre nobody imported matches nothing.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
costCenters
  .command(`cost-centers-list`)
  .description(`Returns the tenant's cost centres, one page at a time, inactive ones included. Every column that is not a JSON field doubles as an exact-match query filter; an unknown query key is refused with 400 \`unknown_filter\`. A \`limit\` above 200 is read as 200. With \`punchout_account_code\` the page leaves out the centres that punchout session may not book to, and \`total\` counts only what is left.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.`)
  .option(`--punchout-account-code <punchout-account-code>`, `Code of the punchout account the list is read for. Centres a punchout restriction keeps out of reach of that account are left out (and the total counts only what is returned). Omit for the administrative list, which holds nothing back. A value that is not a non-empty string is refused with 400.`)
  .option(`--external-id <external-id>`, `Exact-match filter on the key the system that OWNS the centre knows it by — how an import finds the row it wrote last run instead of opening a second centre and splitting a budget across the two. Unique per tenant, so this answers at most one centre; a centre nobody imported matches nothing.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, punchoutAccountCode, externalId, filter } = await promptForMissing(
          _options,
          costCentersListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/cost-centers";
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
        if (punchoutAccountCode !== undefined) {
          appendQuery(_query, "punchout_account_code", punchoutAccountCode, "form", true, false);
        }
        if (externalId !== undefined) {
          appendQuery(_query, "external_id", externalId, "form", true, false);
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
registerPromptSpecs(costCenters.commands.at(-1)!, costCentersListSpecs, { method: "get" });
const costCentersCreateSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", type: "string", required: true },
  { key: "name", option: "--name <name>", name: "name", type: "string", required: true },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", type: "string", required: true },
  { key: "accountableContactId", option: "--accountable-contact-id <accountable-contact-id>", name: "accountable_contact_id", type: "string", required: false },
  { key: "active", option: "--active <active>", name: "active", type: "boolean", required: false },
  { key: "budgetType", option: "--budget-type <budget-type>", name: "budget_type", type: "string", required: false, enum: ["monetary","tracking_only"] },
  { key: "currency", option: "--currency <currency>", name: "currency", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The key this cost centre has in the system that OWNS it — the dimension value an ERP books against, which is rarely the `code` a controller types here. Unique per tenant where it is set, so a repeated import upserts on it instead of matching on a name; a centre opened in the Cockpit carries none and never will.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this cost centre, keyed by system name — a second ERP, the procurement platform a punchout session comes from, the shop this tenant migrated off. `external_id` names the leading system; this is the rest, and the next one costs no column. Answered on read and carrying no query parameter: the store compares such a field as a WHOLE document, so a filter over part of one is refused. Look the centre up by `external_id` and read this off the answer.", type: "object", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", type: "object", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this cost centre was last confirmed against its source. A delta run asks the source for what changed since it, and a controller reads it to see that a feed has gone quiet. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed — so a stale value beside a fresh `updated_at` means somebody is maintaining by hand what the ERP has stopped delivering.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said about this cost centre, kept as it said it: `{\"system\": …, \"etag\": …, \"raw\": {…}}`. The `etag` is what a write-back has to send back in `If-Match`, and there is nowhere else to keep it between two runs. `raw` holds the source fields this app does not model — a responsible department, an account range — so an edit here does not silently throw them away.", type: "object", required: false },
];
costCenters
  .command(`cost-centers-create`)
  .description(`Opens a cost centre for one organisation. \`organization_id\` is required (400 \`organization_required\`). Without a \`currency\` the centre takes the tenant's \`default_currency\`; without a \`budget_type\` it is \`monetary\`. The budget type is chosen here and cannot be changed later. A \`monetary\` centre needs a budget before anything can be booked to it.`)
  .option(`--code <code>`, ``)
  .option(`--name <name>`, ``)
  .option(`--organization-id <organization-id>`, ``)
  .option(`--accountable-contact-id <accountable-contact-id>`, ``)
  .option(
    `--active [value]`,
    ``,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--budget-type <budget-type>`, ``)
  .option(`--currency <currency>`, ``)
  .option(`--external-id <external-id>`, `The key this cost centre has in the system that OWNS it — the dimension value an ERP books against, which is rarely the \`code\` a controller types here. Unique per tenant where it is set, so a repeated import upserts on it instead of matching on a name; a centre opened in the Cockpit carries none and never will.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this cost centre, keyed by system name — a second ERP, the procurement platform a punchout session comes from, the shop this tenant migrated off. \`external_id\` names the leading system; this is the rest, and the next one costs no column. Answered on read and carrying no query parameter: the store compares such a field as a WHOLE document, so a filter over part of one is refused. Look the centre up by \`external_id\` and read this off the answer.`)
  .option(`--metadata <metadata>`, ``)
  .option(`--source-synced-at <source-synced-at>`, `When this cost centre was last confirmed against its source. A delta run asks the source for what changed since it, and a controller reads it to see that a feed has gone quiet. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed — so a stale value beside a fresh \`updated_at\` means somebody is maintaining by hand what the ERP has stopped delivering.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .option(`--source-data <source-data>`, `What the source said about this cost centre, kept as it said it: \`{"system": …, "etag": …, "raw": {…}}\`. The \`etag\` is what a write-back has to send back in \`If-Match\`, and there is nowhere else to keep it between two runs. \`raw\` holds the source fields this app does not model — a responsible department, an account range — so an edit here does not silently throw them away.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, name, organizationId, accountableContactId, active, budgetType, currency, externalId, externalRefs, metadata, sourceSyncedAt, idempotencyKey, sourceData } = await promptForMissing(
          _options,
          costCentersCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/cost-centers";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (accountableContactId !== undefined) {
          _payload["accountable_contact_id"] = accountableContactId;
        }
        if (active !== undefined) {
          _payload["active"] = active;
        }
        if (budgetType !== undefined) {
          _payload["budget_type"] = budgetType;
        }
        if (code !== undefined) {
          _payload["code"] = code;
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
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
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
registerPromptSpecs(costCenters.commands.at(-1)!, costCentersCreateSpecs, { method: "post" });
const costCentersDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the cost centre.", type: "string", required: true, resource: { listPath: "/cost-centers/cost-centers", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`cost-centers-delete`)
  .description(`Deletes a cost centre that never held a budget, together with its restrictions. A centre with any budget, a discarded one included, is refused with 409 \`cost_center_has_budgets\`, which lists the budgets in the way; archive that centre instead.`)
  .option(`--id <id>`, `Id of the cost centre.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          costCentersDeleteSpecs,
          _command,
        );
        await confirmDestructive(`cost-centers cost-centers-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/cost-centers\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(costCenters.commands.at(-1)!, costCentersDeleteSpecs, { method: "delete", destructive: true });
const costCentersGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the cost centre.", type: "string", required: true, resource: { listPath: "/cost-centers/cost-centers", hasLimit: true } },
];
costCenters
  .command(`cost-centers-get`)
  .description(`Returns one cost centre with its currency, its budget type and the totals of its active budgets (\`budget_total\`, \`budget_used\`, \`budget_remaining\`, \`budget_utilisation\`). An unknown id answers 404.`)
  .option(`--id <id>`, `Id of the cost centre.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          costCentersGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/cost-centers\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(costCenters.commands.at(-1)!, costCentersGetSpecs, { method: "get" });
const costCentersUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the cost centre.", type: "string", required: true, resource: { listPath: "/cost-centers/cost-centers", hasLimit: true } },
  { key: "accountableContactId", option: "--accountable-contact-id <accountable-contact-id>", name: "accountable_contact_id", type: "string", required: false },
  { key: "active", option: "--active <active>", name: "active", type: "boolean", required: false },
  { key: "budgetType", option: "--budget-type <budget-type>", name: "budget_type", type: "string", required: false, enum: ["monetary","tracking_only"] },
  { key: "code", option: "--code <code>", name: "code", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The key this cost centre has in the system that OWNS it — the dimension value an ERP books against, which is rarely the `code` a controller types here. Unique per tenant where it is set, so a repeated import upserts on it instead of matching on a name; a centre opened in the Cockpit carries none and never will.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this cost centre, keyed by system name — a second ERP, the procurement platform a punchout session comes from, the shop this tenant migrated off. `external_id` names the leading system; this is the rest, and the next one costs no column. Answered on read and carrying no query parameter: the store compares such a field as a WHOLE document, so a filter over part of one is refused. Look the centre up by `external_id` and read this off the answer.", type: "object", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", type: "string", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this cost centre was last confirmed against its source. A delta run asks the source for what changed since it, and a controller reads it to see that a feed has gone quiet. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed — so a stale value beside a fresh `updated_at` means somebody is maintaining by hand what the ERP has stopped delivering.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said about this cost centre, kept as it said it: `{\"system\": …, \"etag\": …, \"raw\": {…}}`. The `etag` is what a write-back has to send back in `If-Match`, and there is nowhere else to keep it between two runs. `raw` holds the source fields this app does not model — a responsible department, an account range — so an edit here does not silently throw them away.", type: "object", required: false },
];
costCenters
  .command(`cost-centers-update`)
  .description(`Changes the fields the body names and leaves the rest as they are. A different \`budget_type\` is refused with 409 \`budget_type_immutable\`, and a different \`currency\` with 409 \`currency_mismatch\` once the centre holds money. The budget totals are calculated and cannot be written.`)
  .option(`--id <id>`, `Id of the cost centre.`)
  .option(`--accountable-contact-id <accountable-contact-id>`, ``)
  .option(
    `--active [value]`,
    ``,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--budget-type <budget-type>`, ``)
  .option(`--code <code>`, ``)
  .option(`--currency <currency>`, ``)
  .option(`--external-id <external-id>`, `The key this cost centre has in the system that OWNS it — the dimension value an ERP books against, which is rarely the \`code\` a controller types here. Unique per tenant where it is set, so a repeated import upserts on it instead of matching on a name; a centre opened in the Cockpit carries none and never will.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this cost centre, keyed by system name — a second ERP, the procurement platform a punchout session comes from, the shop this tenant migrated off. \`external_id\` names the leading system; this is the rest, and the next one costs no column. Answered on read and carrying no query parameter: the store compares such a field as a WHOLE document, so a filter over part of one is refused. Look the centre up by \`external_id\` and read this off the answer.`)
  .option(`--metadata <metadata>`, ``)
  .option(`--name <name>`, ``)
  .option(`--organization-id <organization-id>`, ``)
  .option(`--source-synced-at <source-synced-at>`, `When this cost centre was last confirmed against its source. A delta run asks the source for what changed since it, and a controller reads it to see that a feed has gone quiet. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed — so a stale value beside a fresh \`updated_at\` means somebody is maintaining by hand what the ERP has stopped delivering.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .option(`--source-data <source-data>`, `What the source said about this cost centre, kept as it said it: \`{"system": …, "etag": …, "raw": {…}}\`. The \`etag\` is what a write-back has to send back in \`If-Match\`, and there is nowhere else to keep it between two runs. \`raw\` holds the source fields this app does not model — a responsible department, an account range — so an edit here does not silently throw them away.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, accountableContactId, active, budgetType, code, currency, externalId, externalRefs, metadata, name, organizationId, sourceSyncedAt, idempotencyKey, sourceData } = await promptForMissing(
          _options,
          costCentersUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/cost-centers\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (accountableContactId !== undefined) {
          _payload["accountable_contact_id"] = accountableContactId;
        }
        if (active !== undefined) {
          _payload["active"] = active;
        }
        if (budgetType !== undefined) {
          _payload["budget_type"] = budgetType;
        }
        if (code !== undefined) {
          _payload["code"] = code;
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
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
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
registerPromptSpecs(costCenters.commands.at(-1)!, costCentersUpdateSpecs, { method: "put" });
const costCentersArchiveSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the cost centre.", type: "string", required: true, resource: { listPath: "/cost-centers/cost-centers", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`cost-centers-archive`)
  .description(`Sets the cost centre inactive, so it is no longer offered to buyers. Its budgets and their entries stay as they are. Archiving an archived centre answers with the centre unchanged. To reopen it, update it with \`active: true\`.`)
  .option(`--id <id>`, `Id of the cost centre.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          costCentersArchiveSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/cost-centers\/{id}\/archive".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(costCenters.commands.at(-1)!, costCentersArchiveSpecs, { method: "post" });
const costCentersConsumeSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the cost centre.", type: "string", required: true, resource: { listPath: "/cost-centers/cost-centers", hasLimit: true } },
  { key: "amount", option: "--amount <amount>", name: "amount", type: "number", required: true },
  { key: "actor", option: "--actor <actor>", name: "actor", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "ISO 4217 code the amount is stated in. Omit to be read in the cost centre's (or the personal limit's) own currency; a code that differs from it is refused with 409 currency_mismatch.", type: "string", required: false },
  { key: "note", option: "--note <note>", name: "note", type: "string", required: false },
  { key: "orderId", option: "--order-id <order-id>", name: "order_id", type: "string", required: false },
  { key: "purchaseRequestId", option: "--purchase-request-id <purchase-request-id>", name: "purchase_request_id", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`cost-centers-consume`)
  .description(`Spends an amount directly against the centre's active budgets, in \`sequence\` order. Each budget gives what it has left; the last one takes the remainder and may go negative. Every budget touched gets an entry in the budget changes. The call is not idempotent: a repeat spends again. Use the reserve or commit operations for a purchase request or an order. Refused with 409 \`tracking_only\` for a tracking-only centre and 409 \`no_active_budget\` when there is nothing to spend from.`)
  .option(`--id <id>`, `Id of the cost centre.`)
  .option(`--amount <amount>`, ``, parseNumber)
  .option(`--actor <actor>`, ``)
  .option(`--currency <currency>`, `ISO 4217 code the amount is stated in. Omit to be read in the cost centre's (or the personal limit's) own currency; a code that differs from it is refused with 409 currency_mismatch.`)
  .option(`--note <note>`, ``)
  .option(`--order-id <order-id>`, ``)
  .option(`--purchase-request-id <purchase-request-id>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, amount, actor, currency, note, orderId, purchaseRequestId, idempotencyKey } = await promptForMissing(
          _options,
          costCentersConsumeSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/cost-centers\/{id}\/consume".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["actor"] = actor;
        }
        if (amount !== undefined) {
          _payload["amount"] = amount;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (note !== undefined) {
          _payload["note"] = note;
        }
        if (orderId !== undefined) {
          _payload["order_id"] = orderId;
        }
        if (purchaseRequestId !== undefined) {
          _payload["purchase_request_id"] = purchaseRequestId;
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
registerPromptSpecs(costCenters.commands.at(-1)!, costCentersConsumeSpecs, { method: "post" });
const evaluateSpecs: PromptSpec[] = [
  { key: "amount", option: "--amount <amount>", name: "amount", type: "number", required: true },
  { key: "conditions", option: "--conditions [conditions...]", name: "conditions", type: "array", required: false, enum: ["availableBudget","personalLimit"] },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", type: "string", required: false },
  { key: "costCenterId", option: "--cost-center-id <cost-center-id>", name: "cost_center_id", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "ISO 4217 code the amount is stated in. Omit to be read in the cost centre's (or the personal limit's) own currency; a code that differs from it is refused with 409 currency_mismatch.", type: "string", required: false },
  { key: "punchoutAccountCode", option: "--punchout-account-code <punchout-account-code>", name: "punchout_account_code", description: "Code of the punchout account the request is made in. Omit outside a punchout session: a cost centre restricted with mode 'only' is then out of reach, and one restricted with 'except' is offered. A value that is not a non-empty string is refused with 400.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`evaluate`)
  .description(`Checks an amount against the budget of a cost centre (\`availableBudget\`), the personal limit of a contact (\`personalLimit\`), or both when \`conditions\` is omitted. \`availableBudget\` needs a \`cost_center_id\`. A contact without a limit satisfies \`personalLimit\`, and a tracking-only centre satisfies \`availableBudget\`. The answer states facts and approves nothing. A centre the punchout session may not book to is refused with 409 \`punchout_restricted\`. Nothing is written.`)
  .option(`--amount <amount>`, ``, parseNumber)
  .option(`--conditions [conditions...]`, ``)
  .option(`--contact-id <contact-id>`, ``)
  .option(`--cost-center-id <cost-center-id>`, ``)
  .option(`--currency <currency>`, `ISO 4217 code the amount is stated in. Omit to be read in the cost centre's (or the personal limit's) own currency; a code that differs from it is refused with 409 currency_mismatch.`)
  .option(`--punchout-account-code <punchout-account-code>`, `Code of the punchout account the request is made in. Omit outside a punchout session: a cost centre restricted with mode 'only' is then out of reach, and one restricted with 'except' is offered. A value that is not a non-empty string is refused with 400.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { amount, conditions, contactId, costCenterId, currency, punchoutAccountCode, idempotencyKey } = await promptForMissing(
          _options,
          evaluateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/evaluate";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (amount !== undefined) {
          _payload["amount"] = amount;
        }
        if (conditions !== undefined) {
          _payload["conditions"] = conditions;
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (costCenterId !== undefined) {
          _payload["cost_center_id"] = costCenterId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (punchoutAccountCode !== undefined) {
          _payload["punchout_account_code"] = punchoutAccountCode;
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
registerPromptSpecs(costCenters.commands.at(-1)!, evaluateSpecs, { method: "post" });
const releaseSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "Idempotency key of this cancellation within the order (e.g. the cancellation id, or cancellation_id:item_id for one item). A repeat under the same key gives nothing back again.", type: "string", required: true },
  { key: "orderId", option: "--order-id <order-id>", name: "order_id", type: "string", required: true },
  { key: "allocations", option: "--allocations <allocations>", name: "allocations", description: "Optional: the amount to give back per cost centre, capped at what the order booked there. Omit to give back everything still booked for the order.", type: "object", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "ISO 4217 code the amount is stated in. Omit to be read in the cost centre's (or the personal limit's) own currency; a code that differs from it is refused with 409 currency_mismatch.", type: "string", required: false },
  { key: "note", option: "--note <note>", name: "note", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`release`)
  .description(`Gives back the budget a cancelled order booked, in full or, with \`allocations\`, up to an amount per cost centre. Each cancellation has its own \`key\`: a repeat under the same key gives nothing back again, and a new key can give back what is still booked. A budget whose period has closed gets nothing back and is listed under \`skipped\`.`)
  .option(`--key <key>`, `Idempotency key of this cancellation within the order (e.g. the cancellation id, or cancellation_id:item_id for one item). A repeat under the same key gives nothing back again.`)
  .option(`--order-id <order-id>`, ``)
  .option(`--allocations <allocations>`, `Optional: the amount to give back per cost centre, capped at what the order booked there. Omit to give back everything still booked for the order.`)
  .option(`--contact-id <contact-id>`, ``)
  .option(`--currency <currency>`, `ISO 4217 code the amount is stated in. Omit to be read in the cost centre's (or the personal limit's) own currency; a code that differs from it is refused with 409 currency_mismatch.`)
  .option(`--note <note>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, orderId, allocations, contactId, currency, note, idempotencyKey } = await promptForMissing(
          _options,
          releaseSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/release";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (allocations !== undefined) {
          _payload["allocations"] = resolveBodyParam(allocations);
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (key !== undefined) {
          _payload["key"] = key;
        }
        if (note !== undefined) {
          _payload["note"] = note;
        }
        if (orderId !== undefined) {
          _payload["order_id"] = orderId;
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
registerPromptSpecs(costCenters.commands.at(-1)!, releaseSpecs, { method: "post" });
const reserveSpecs: PromptSpec[] = [
  { key: "allocations", option: "--allocations <allocations>", name: "allocations", type: "object", required: true },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "ISO 4217 code the amount is stated in. Omit to be read in the cost centre's (or the personal limit's) own currency; a code that differs from it is refused with 409 currency_mismatch.", type: "string", required: false },
  { key: "dryRun", option: "--dry-run <dry-run>", name: "dry_run", description: "true runs the pre-flight (currency, no active budget, tracking-only centres) and answers as the real call would — same status, skipped and refusal — while writing nothing and claiming no key. The purchase request / order id may then be omitted.", type: "boolean", required: false },
  { key: "note", option: "--note <note>", name: "note", type: "string", required: false },
  { key: "purchaseRequestId", option: "--purchase-request-id <purchase-request-id>", name: "purchase_request_id", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`reserve`)
  .description(`Holds budget for a purchase request, so the balance already reflects it before there is an order. An allocation that cannot be held refuses the whole call before anything moves. Tracking-only centres are listed under \`skipped\`. A repeat for the same \`purchase_request_id\` changes nothing and answers \`idempotent: true\`. Confirm the reservation when the order is placed, or withdraw it when the request is declined.`)
  .option(`--allocations <allocations>`, ``)
  .option(`--contact-id <contact-id>`, ``)
  .option(`--currency <currency>`, `ISO 4217 code the amount is stated in. Omit to be read in the cost centre's (or the personal limit's) own currency; a code that differs from it is refused with 409 currency_mismatch.`)
  .option(
    `--dry-run [value]`,
    `true runs the pre-flight (currency, no active budget, tracking-only centres) and answers as the real call would — same status, skipped and refusal — while writing nothing and claiming no key. The purchase request / order id may then be omitted.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--note <note>`, ``)
  .option(`--purchase-request-id <purchase-request-id>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { allocations, contactId, currency, dryRun, note, purchaseRequestId, idempotencyKey } = await promptForMissing(
          _options,
          reserveSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/reserve";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (allocations !== undefined) {
          _payload["allocations"] = resolveBodyParam(allocations);
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (dryRun !== undefined) {
          _payload["dry_run"] = dryRun;
        }
        if (note !== undefined) {
          _payload["note"] = note;
        }
        if (purchaseRequestId !== undefined) {
          _payload["purchase_request_id"] = purchaseRequestId;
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
registerPromptSpecs(costCenters.commands.at(-1)!, reserveSpecs, { method: "post" });
const reserveAdjustSpecs: PromptSpec[] = [
  { key: "allocations", option: "--allocations <allocations>", name: "allocations", type: "object", required: true },
  { key: "purchaseRequestId", option: "--purchase-request-id <purchase-request-id>", name: "purchase_request_id", type: "string", required: true },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "ISO 4217 code the amount is stated in. Omit to be read in the cost centre's (or the personal limit's) own currency; a code that differs from it is refused with 409 currency_mismatch.", type: "string", required: false },
  { key: "note", option: "--note <note>", name: "note", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`reserve-adjust`)
  .description(`Changes the amount held for a purchase request. \`allocations\` describes the whole reservation as it should be afterwards: only the difference moves, and a cost centre it does not name is released. A request that holds nothing yet is reserved at the new amounts. A confirmed or withdrawn reservation is refused with 409.`)
  .option(`--allocations <allocations>`, ``)
  .option(`--purchase-request-id <purchase-request-id>`, ``)
  .option(`--contact-id <contact-id>`, ``)
  .option(`--currency <currency>`, `ISO 4217 code the amount is stated in. Omit to be read in the cost centre's (or the personal limit's) own currency; a code that differs from it is refused with 409 currency_mismatch.`)
  .option(`--note <note>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { allocations, purchaseRequestId, contactId, currency, note, idempotencyKey } = await promptForMissing(
          _options,
          reserveAdjustSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/reserve\/adjust";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (allocations !== undefined) {
          _payload["allocations"] = resolveBodyParam(allocations);
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (note !== undefined) {
          _payload["note"] = note;
        }
        if (purchaseRequestId !== undefined) {
          _payload["purchase_request_id"] = purchaseRequestId;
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
registerPromptSpecs(costCenters.commands.at(-1)!, reserveAdjustSpecs, { method: "post" });
const restrictionsListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
costCenters
  .command(`restrictions-list`)
  .description(`Returns the restrictions that decide who may book to which cost centre, and for what. Filter by \`cost_center_id\` for the restrictions of one centre. Every column that is not a JSON field doubles as an exact-match query filter; an unknown query key is refused with 400 \`unknown_filter\`. A \`limit\` above 200 is read as 200.`)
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
          restrictionsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/restrictions";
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
registerPromptSpecs(costCenters.commands.at(-1)!, restrictionsListSpecs, { method: "get" });
const restrictionsCreateSpecs: PromptSpec[] = [
  { key: "costCenterId", option: "--cost-center-id <cost-center-id>", name: "cost_center_id", type: "string", required: true },
  { key: "parameters", option: "--parameters <parameters>", name: "parameters", type: "object", required: true },
  { key: "type", option: "--type <type>", name: "type", type: "string", required: true, enum: ["contact","role","product","category","catalog","punchout"] },
  { key: "active", option: "--active <active>", name: "active", type: "boolean", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`restrictions-create`)
  .description(`Restricts a cost centre by \`contact\`, \`role\`, \`product\`, \`category\`, \`catalog\` or \`punchout\`. A centre without restrictions is open to everyone. Restrictions of the same type widen each other, and different types must all match. \`parameters\` depends on the type: \`contact_ids\`, \`roles\`, \`product_ids\`, \`category_ids\` or \`catalog_ids\` as a list, and for \`punchout\` a \`mode\` (\`only\` or \`except\`) with \`account_codes\`. An incomplete punchout restriction is refused with 400 \`punchout_restriction_invalid\`.`)
  .option(`--cost-center-id <cost-center-id>`, ``)
  .option(`--parameters <parameters>`, ``)
  .option(`--type <type>`, ``)
  .option(
    `--active [value]`,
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
        const { costCenterId, parameters, type, active, idempotencyKey } = await promptForMissing(
          _options,
          restrictionsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/restrictions";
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
        if (costCenterId !== undefined) {
          _payload["cost_center_id"] = costCenterId;
        }
        if (parameters !== undefined) {
          _payload["parameters"] = resolveBodyParam(parameters);
        }
        if (type !== undefined) {
          _payload["type"] = type;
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
registerPromptSpecs(costCenters.commands.at(-1)!, restrictionsCreateSpecs, { method: "post" });
const restrictionsDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the restriction.", type: "string", required: true, resource: { listPath: "/cost-centers/restrictions", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`restrictions-delete`)
  .description(`Removes the restriction for good. The cost centre is then open in that respect, unless another active restriction of the same type remains. Set \`active: false\` to suspend a restriction instead.`)
  .option(`--id <id>`, `Id of the restriction.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          restrictionsDeleteSpecs,
          _command,
        );
        await confirmDestructive(`cost-centers restrictions-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/restrictions\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(costCenters.commands.at(-1)!, restrictionsDeleteSpecs, { method: "delete", destructive: true });
const restrictionsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the restriction.", type: "string", required: true, resource: { listPath: "/cost-centers/restrictions", hasLimit: true } },
];
costCenters
  .command(`restrictions-get`)
  .description(`Returns one restriction with its type, its parameters and \`summary\`, a sentence in German that says what it restricts. An unknown id answers 404.`)
  .option(`--id <id>`, `Id of the restriction.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          restrictionsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/restrictions\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(costCenters.commands.at(-1)!, restrictionsGetSpecs, { method: "get" });
const restrictionsUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Id of the restriction.", type: "string", required: true, resource: { listPath: "/cost-centers/restrictions", hasLimit: true } },
  { key: "active", option: "--active <active>", name: "active", type: "boolean", required: false },
  { key: "costCenterId", option: "--cost-center-id <cost-center-id>", name: "cost_center_id", type: "string", required: false },
  { key: "parameters", option: "--parameters <parameters>", name: "parameters", type: "object", required: false },
  { key: "type", option: "--type <type>", name: "type", type: "string", required: false, enum: ["contact","role","product","category","catalog","punchout"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`restrictions-update`)
  .description(`Changes the fields the body names. \`summary\` is written again from the resulting type and parameters. A punchout restriction must still name a \`mode\` and at least one account code afterwards (400 \`punchout_restriction_invalid\`).`)
  .option(`--id <id>`, `Id of the restriction.`)
  .option(
    `--active [value]`,
    ``,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--cost-center-id <cost-center-id>`, ``)
  .option(`--parameters <parameters>`, ``)
  .option(`--type <type>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, costCenterId, parameters, type, idempotencyKey } = await promptForMissing(
          _options,
          restrictionsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/restrictions\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
        if (costCenterId !== undefined) {
          _payload["cost_center_id"] = costCenterId;
        }
        if (parameters !== undefined) {
          _payload["parameters"] = resolveBodyParam(parameters);
        }
        if (type !== undefined) {
          _payload["type"] = type;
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
registerPromptSpecs(costCenters.commands.at(-1)!, restrictionsUpdateSpecs, { method: "put" });
const usableSpecs: PromptSpec[] = [
  { key: "lines", option: "--lines <lines>", name: "lines", type: "object", required: true },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", type: "string", required: true },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", type: "string", required: false },
  { key: "punchoutAccountCode", option: "--punchout-account-code <punchout-account-code>", name: "punchout_account_code", description: "Code of the punchout account the request is made in. Omit outside a punchout session: a cost centre restricted with mode 'only' is then out of reach, and one restricted with 'except' is offered. A value that is not a non-empty string is refused with 400.", type: "string", required: false },
  { key: "roles", option: "--roles [roles...]", name: "roles", type: "array", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`usable`)
  .description(`Answers, for each line, which cost centres a buyer may book it to. Only active centres of the named organisation are considered, a \`monetary\` centre only when it has an active budget, and every restriction has to match the buyer and the line. \`auto_select\` names the centre when exactly one is left. The remaining balance is not checked here; use the evaluate operation for that. Nothing is written.`)
  .option(`--lines <lines>`, ``)
  .option(`--organization-id <organization-id>`, ``)
  .option(`--contact-id <contact-id>`, ``)
  .option(`--punchout-account-code <punchout-account-code>`, `Code of the punchout account the request is made in. Omit outside a punchout session: a cost centre restricted with mode 'only' is then out of reach, and one restricted with 'except' is offered. A value that is not a non-empty string is refused with 400.`)
  .option(`--roles [roles...]`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { lines, organizationId, contactId, punchoutAccountCode, roles, idempotencyKey } = await promptForMissing(
          _options,
          usableSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/usable";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (lines !== undefined) {
          _payload["lines"] = resolveBodyParam(lines);
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (punchoutAccountCode !== undefined) {
          _payload["punchout_account_code"] = punchoutAccountCode;
        }
        if (roles !== undefined) {
          _payload["roles"] = roles;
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
registerPromptSpecs(costCenters.commands.at(-1)!, usableSpecs, { method: "post" });
costCenters
  .command(`vocabularies`)
  .description(`Lists the closed value sets this app uses, such as budget types, with their titles. Read one by name for its values.`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/vocabularies";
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
const vocabularySpecs: PromptSpec[] = [
  { key: "name", option: "--name <name>", name: "name", description: "Which vocabulary to read. The enum is exhaustive; anything else is a 404.", type: "string", required: true, enum: ["budget-change-reasons","budget-types","punchout-modes","restriction-types"], resource: { listPath: "/cost-centers/vocabularies", hasLimit: false } },
];
costCenters
  .command(`vocabulary`)
  .description(`Returns every value of one set with its title, in the order a select should offer them. Titles come per locale. An unknown name answers 404.`)
  .option(`--name <name>`, `Which vocabulary to read. The enum is exhaustive; anything else is a 404.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { name } = await promptForMissing(
          _options,
          vocabularySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/vocabularies\/{name}".replace("{name}", encodeURIComponent(simpleValue(name, false, false)));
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
registerPromptSpecs(costCenters.commands.at(-1)!, vocabularySpecs, { method: "get" });
const withdrawSpecs: PromptSpec[] = [
  { key: "purchaseRequestId", option: "--purchase-request-id <purchase-request-id>", name: "purchase_request_id", type: "string", required: true },
  { key: "allocations", option: "--allocations <allocations>", name: "allocations", description: "Optional: the request's allocations (the reserve's shape; an empty array is the same as none, and only cost_center_id is read), used only to classify its cost centres by budget type. A request holding no reservation whose every centre is tracking-only is then settled with nothing written; one naming a monetary centre, or naming none, is refused with 409 as before. Amounts are read from the ledger, never from here.", type: "object", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "ISO 4217 code the amount is stated in. Omit to be read in the cost centre's (or the personal limit's) own currency; a code that differs from it is refused with 409 currency_mismatch.", type: "string", required: false },
  { key: "note", option: "--note <note>", name: "note", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
costCenters
  .command(`withdraw`)
  .description(`Releases the reservation of a purchase request and credits what is still held back to the same budgets. A repeat answers \`idempotent: true\` and credits nothing again. Refused with 409 when the reservation was confirmed (release the order instead) or nothing is reserved, unless \`allocations\` names only tracking-only centres.`)
  .option(`--purchase-request-id <purchase-request-id>`, ``)
  .option(`--allocations <allocations>`, `Optional: the request's allocations (the reserve's shape; an empty array is the same as none, and only cost_center_id is read), used only to classify its cost centres by budget type. A request holding no reservation whose every centre is tracking-only is then settled with nothing written; one naming a monetary centre, or naming none, is refused with 409 as before. Amounts are read from the ledger, never from here.`)
  .option(`--currency <currency>`, `ISO 4217 code the amount is stated in. Omit to be read in the cost centre's (or the personal limit's) own currency; a code that differs from it is refused with 409 currency_mismatch.`)
  .option(`--note <note>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { purchaseRequestId, allocations, currency, note, idempotencyKey } = await promptForMissing(
          _options,
          withdrawSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/cost-centers\/withdraw";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (allocations !== undefined) {
          _payload["allocations"] = resolveBodyParam(allocations);
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (note !== undefined) {
          _payload["note"] = note;
        }
        if (purchaseRequestId !== undefined) {
          _payload["purchase_request_id"] = purchaseRequestId;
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
registerPromptSpecs(costCenters.commands.at(-1)!, withdrawSpecs, { method: "post" });
