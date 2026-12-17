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

export const pipelinePipelines = commandGroup("pipeline-pipelines")
  .description(
    commandDescriptions["pipelinePipelines"] ??
      `Pipelines and their stages: open stages with probabilities, one won and one lost stage, the won rule, the value basis, the default currency, the stuck days, and the board of one pipeline.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const seedSpecs: PromptSpec[] = [
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelinePipelines
  .command(`seed`)
  .description(`Seeds once what an installation seeds: one default pipeline (qualified 20, needs clarified 40, quote sent 60 reached by "quote sent", negotiation 80, won, lost) and the loss reasons. A second call adds nothing.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { idempotencyKey } = await promptForMissing(
          _options,
          seedSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/defaults";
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
registerPromptSpecs(pipelinePipelines.commands.at(-1)!, seedSpecs, { method: "post" });
const listSpecs: PromptSpec[] = [
  { key: "active", option: "--active <active>", name: "active", description: "Cockpit users: only active or only switched-off pipelines.", type: "boolean", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
pipelinePipelines
  .command(`list`)
  .description(`The pipelines with their stages and the open opportunities in the caller's reach. A sales user gets the active pipelines with their active stages; a Cockpit user all, or \`active=true|false\`.`)
  .option(
    `--active [value]`,
    `Cockpit users: only active or only switched-off pipelines.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { active, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/pipelines";
        const _query: QueryPair[] = [];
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
registerPromptSpecs(pipelinePipelines.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "name", option: "--name <name>", name: "name", description: "The name.", type: "string", required: true },
  { key: "code", option: "--code <code>", name: "code", description: "A code; made from the name when absent.", type: "string", required: false },
  { key: "defaultCurrency", option: "--default-currency <default-currency>", name: "default_currency", description: "ISO 4217 code for new opportunities (default EUR).", type: "string", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "A description.", type: "string", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Make it the default pipeline.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Names per language.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Order.", type: "integer", required: false },
  { key: "stages", option: "--stages <stages>", name: "stages", description: "Its open stages, in order.", type: "object", required: false },
  { key: "staleAfterDays", option: "--stale-after-days <stale-after-days>", name: "stale_after_days", description: "Stuck after these days (default 30).", type: "integer", required: false },
  { key: "valueBasis", option: "--value-basis <value-basis>", name: "value_basis", description: "Which quote figure is the value.", type: "string", required: false, enum: ["goods_net","grand_total"] },
  { key: "wonRule", option: "--won-rule <won-rule>", name: "won_rule", description: "When the app wins by itself.", type: "string", required: false, enum: ["quote_accepted","order_placed","manual"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelinePipelines
  .command(`create`)
  .description(`Creates a pipeline with its open stages; it gets one won and one lost stage after them. The first pipeline of a tenant is the default.`)
  .option(`--name <name>`, `The name.`)
  .option(`--code <code>`, `A code; made from the name when absent.`)
  .option(`--default-currency <default-currency>`, `ISO 4217 code for new opportunities (default EUR).`)
  .option(`--description <description>`, `A description.`)
  .option(
    `--is-default [value]`,
    `Make it the default pipeline.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Names per language.`)
  .option(`--position <position>`, `Order.`, parseInteger)
  .option(`--stages <stages>`, `Its open stages, in order.`)
  .option(`--stale-after-days <stale-after-days>`, `Stuck after these days (default 30).`, parseInteger)
  .option(`--value-basis <value-basis>`, `Which quote figure is the value.`)
  .option(`--won-rule <won-rule>`, `When the app wins by itself.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { name, code, defaultCurrency, description, isDefault, labels, position, stages, staleAfterDays, valueBasis, wonRule, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/pipelines";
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
        if (defaultCurrency !== undefined) {
          _payload["default_currency"] = defaultCurrency;
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (isDefault !== undefined) {
          _payload["is_default"] = isDefault;
        }
        if (labels !== undefined) {
          _payload["labels"] = resolveBodyParam(labels);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (stages !== undefined) {
          _payload["stages"] = resolveBodyParam(stages);
        }
        if (staleAfterDays !== undefined) {
          _payload["stale_after_days"] = staleAfterDays;
        }
        if (valueBasis !== undefined) {
          _payload["value_basis"] = valueBasis;
        }
        if (wonRule !== undefined) {
          _payload["won_rule"] = wonRule;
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
registerPromptSpecs(pipelinePipelines.commands.at(-1)!, createSpecs, { method: "post" });
const deleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The pipeline.", type: "string", required: true, resource: { listPath: "/pipeline/pipelines", hasLimit: false } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelinePipelines
  .command(`delete`)
  .description(`Deletes a pipeline that never held an opportunity, in the trash or not. Otherwise it is switched off.`)
  .option(`--id <id>`, `The pipeline.`)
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
        await confirmDestructive(`pipeline-pipelines delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/pipelines\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(pipelinePipelines.commands.at(-1)!, deleteSpecs, { method: "delete", destructive: true });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The pipeline.", type: "string", required: true, resource: { listPath: "/pipeline/pipelines", hasLimit: false } },
];
pipelinePipelines
  .command(`get`)
  .description(`One pipeline with its stages, open ones in order, then won, then lost.`)
  .option(`--id <id>`, `The pipeline.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/pipelines\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(pipelinePipelines.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The pipeline.", type: "string", required: true, resource: { listPath: "/pipeline/pipelines", hasLimit: false } },
  { key: "active", option: "--active <active>", name: "active", description: "Switch it on or off.", type: "boolean", required: false },
  { key: "defaultCurrency", option: "--default-currency <default-currency>", name: "default_currency", description: "ISO 4217 code for new opportunities (default EUR).", type: "string", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "A description.", type: "string", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Make it the default pipeline.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Names per language.", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "The name.", type: "string", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Order.", type: "integer", required: false },
  { key: "staleAfterDays", option: "--stale-after-days <stale-after-days>", name: "stale_after_days", description: "Stuck after these days (default 30).", type: "integer", required: false },
  { key: "valueBasis", option: "--value-basis <value-basis>", name: "value_basis", description: "Which quote figure is the value.", type: "string", required: false, enum: ["goods_net","grand_total"] },
  { key: "wonRule", option: "--won-rule <won-rule>", name: "won_rule", description: "When the app wins by itself.", type: "string", required: false, enum: ["quote_accepted","order_placed","manual"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelinePipelines
  .command(`update`)
  .description(`Changes the name, default currency, won rule, value basis, stuck days, order, default flag or active flag. A pipeline that holds opportunities is switched off, never deleted; the default pipeline cannot be switched off. A changed value basis re-applies to its open opportunities.`)
  .option(`--id <id>`, `The pipeline.`)
  .option(
    `--active [value]`,
    `Switch it on or off.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--default-currency <default-currency>`, `ISO 4217 code for new opportunities (default EUR).`)
  .option(`--description <description>`, `A description.`)
  .option(
    `--is-default [value]`,
    `Make it the default pipeline.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Names per language.`)
  .option(`--name <name>`, `The name.`)
  .option(`--position <position>`, `Order.`, parseInteger)
  .option(`--stale-after-days <stale-after-days>`, `Stuck after these days (default 30).`, parseInteger)
  .option(`--value-basis <value-basis>`, `Which quote figure is the value.`)
  .option(`--won-rule <won-rule>`, `When the app wins by itself.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, defaultCurrency, description, isDefault, labels, name, position, staleAfterDays, valueBasis, wonRule, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/pipelines\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
        if (defaultCurrency !== undefined) {
          _payload["default_currency"] = defaultCurrency;
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (isDefault !== undefined) {
          _payload["is_default"] = isDefault;
        }
        if (labels !== undefined) {
          _payload["labels"] = resolveBodyParam(labels);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (staleAfterDays !== undefined) {
          _payload["stale_after_days"] = staleAfterDays;
        }
        if (valueBasis !== undefined) {
          _payload["value_basis"] = valueBasis;
        }
        if (wonRule !== undefined) {
          _payload["won_rule"] = wonRule;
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
registerPromptSpecs(pipelinePipelines.commands.at(-1)!, updateSpecs, { method: "put" });
const boardSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The pipeline.", type: "string", required: true, resource: { listPath: "/pipeline/pipelines", hasLimit: false } },
  { key: "closed", option: "--closed <closed>", name: "closed", description: "Include the won and lost columns (default true).", type: "boolean", required: false },
  { key: "owner", option: "--owner <owner>", name: "owner", description: "Only this owner.", type: "string", required: false },
  { key: "closeFrom", option: "--close-from <close-from>", name: "close_from", description: "Expected close on or after.", type: "string", required: false },
  { key: "closeTo", option: "--close-to <close-to>", name: "close_to", description: "Expected close on or before.", type: "string", required: false },
  { key: "stageId", option: "--stage-id <stage-id>", name: "stage_id", description: "Only this column.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Cards per column (default 50).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Cards skipped per column.", type: "integer", required: false },
  { key: "flat", option: "--flat <flat>", name: "flat", description: "Cards as one list, figures as totals.", type: "boolean", required: false },
];
pipelinePipelines
  .command(`board`)
  .description(`The open stages as columns in order and the won and lost stage apart as closed columns, each with its count, its sums per currency (never across currencies) and its first cards by close date. \`stage_id\` and \`offset\` read further cards of one column. With \`flat=true\` the cards come as one list \`cards\` and the column figures as \`totals\`, as the Cockpit's board view reads them.`)
  .option(`--id <id>`, `The pipeline.`)
  .option(
    `--closed [value]`,
    `Include the won and lost columns (default true).`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--owner <owner>`, `Only this owner.`)
  .option(`--close-from <close-from>`, `Expected close on or after.`)
  .option(`--close-to <close-to>`, `Expected close on or before.`)
  .option(`--stage-id <stage-id>`, `Only this column.`)
  .option(`--limit <limit>`, `Cards per column (default 50).`, parseInteger)
  .option(`--offset <offset>`, `Cards skipped per column.`, parseInteger)
  .option(
    `--flat [value]`,
    `Cards as one list, figures as totals.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, closed, owner, closeFrom, closeTo, stageId, limit, offset, flat } = await promptForMissing(
          _options,
          boardSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/pipelines\/{id}\/board".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        if (closed !== undefined) {
          appendQuery(_query, "closed", closed, "form", true, false);
        }
        if (owner !== undefined) {
          appendQuery(_query, "owner", owner, "form", true, false);
        }
        if (closeFrom !== undefined) {
          appendQuery(_query, "close_from", closeFrom, "form", true, false);
        }
        if (closeTo !== undefined) {
          appendQuery(_query, "close_to", closeTo, "form", true, false);
        }
        if (stageId !== undefined) {
          appendQuery(_query, "stage_id", stageId, "form", true, false);
        }
        if (limit !== undefined) {
          appendQuery(_query, "limit", limit, "form", true, false);
        }
        if (offset !== undefined) {
          appendQuery(_query, "offset", offset, "form", true, false);
        }
        if (flat !== undefined) {
          appendQuery(_query, "flat", flat, "form", true, false);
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
registerPromptSpecs(pipelinePipelines.commands.at(-1)!, boardSpecs, { method: "get" });
