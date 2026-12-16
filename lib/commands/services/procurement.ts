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

export const procurement = commandGroup("procurement")
  .description(
    commandDescriptions["procurement"] ??
      `Commerce Studio E-Procurement App — the approval-workflow half of B2B e-procurement (ADR-0097). Owns approval rules (global or cost-centre-scoped), purchase requests (order-shaped, with their own pending→approved→ordered lifecycle) and pending approvals. Cart → Purchase Request → Order, with the Order created only at final approval; spend with no applicable rule goes Cart → Order directly. Authoritative checkout-submit entry for approval-enabled tenants. Calls the cost-centers app for budget-aware condition evaluation and budget movement, and the orders app to create the placed Order. Ports the approval-workflow parts of IntelliShop V8 module-booking-accounts.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const approvalRulesListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
procurement
  .command(`approval-rules-list`)
  .description(`List ApprovalRule`)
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
          approvalRulesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/approval-rules";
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
registerPromptSpecs(procurement.commands.at(-1)!, approvalRulesListSpecs, { method: "get" });
const approvalRulesCreateSpecs: PromptSpec[] = [
  { key: "condition", option: "--condition <condition>", name: "condition", type: "string", required: true, enum: ["always","constantLimit","availableBudget","personalLimit","contactHasRole","contactMissingPermission"] },
  { key: "effect", option: "--effect <effect>", name: "effect", type: "string", required: true, enum: ["pendingOrder","prevent","sendEmail"] },
  { key: "name", option: "--name <name>", name: "name", type: "string", required: true },
  { key: "active", option: "--active <active>", name: "active", type: "boolean", required: false },
  { key: "approverContactId", option: "--approver-contact-id <approver-contact-id>", name: "approver_contact_id", type: "string", required: false },
  { key: "approverRole", option: "--approver-role <approver-role>", name: "approver_role", type: "string", required: false },
  { key: "approverType", option: "--approver-type <approver-type>", name: "approver_type", type: "string", required: false, enum: ["contact","role","default"] },
  { key: "conditionParameters", option: "--condition-parameters <condition-parameters>", name: "condition_parameters", type: "object", required: false },
  { key: "costCenterId", option: "--cost-center-id <cost-center-id>", name: "cost_center_id", type: "string", required: false },
  { key: "effectParameters", option: "--effect-parameters <effect-parameters>", name: "effect_parameters", type: "object", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", type: "object", required: false },
  { key: "sequence", option: "--sequence <sequence>", name: "sequence", type: "integer", required: false },
  { key: "showCondition", option: "--show-condition <show-condition>", name: "show_condition", type: "boolean", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`approval-rules-create`)
  .description(`Create a approval rule`)
  .option(`--condition <condition>`, ``)
  .option(`--effect <effect>`, ``)
  .option(`--name <name>`, ``)
  .option(
    `--active [value]`,
    ``,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--approver-contact-id <approver-contact-id>`, ``)
  .option(`--approver-role <approver-role>`, ``)
  .option(`--approver-type <approver-type>`, ``)
  .option(`--condition-parameters <condition-parameters>`, ``)
  .option(`--cost-center-id <cost-center-id>`, ``)
  .option(`--effect-parameters <effect-parameters>`, ``)
  .option(`--metadata <metadata>`, ``)
  .option(`--sequence <sequence>`, ``, parseInteger)
  .option(
    `--show-condition [value]`,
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
        const { condition, effect, name, active, approverContactId, approverRole, approverType, conditionParameters, costCenterId, effectParameters, metadata, sequence, showCondition, idempotencyKey } = await promptForMissing(
          _options,
          approvalRulesCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/approval-rules";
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
        if (approverContactId !== undefined) {
          _payload["approver_contact_id"] = approverContactId;
        }
        if (approverRole !== undefined) {
          _payload["approver_role"] = approverRole;
        }
        if (approverType !== undefined) {
          _payload["approver_type"] = approverType;
        }
        if (condition !== undefined) {
          _payload["condition"] = condition;
        }
        if (conditionParameters !== undefined) {
          _payload["condition_parameters"] = resolveBodyParam(conditionParameters);
        }
        if (costCenterId !== undefined) {
          _payload["cost_center_id"] = costCenterId;
        }
        if (effect !== undefined) {
          _payload["effect"] = effect;
        }
        if (effectParameters !== undefined) {
          _payload["effect_parameters"] = resolveBodyParam(effectParameters);
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (sequence !== undefined) {
          _payload["sequence"] = sequence;
        }
        if (showCondition !== undefined) {
          _payload["show_condition"] = showCondition;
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
registerPromptSpecs(procurement.commands.at(-1)!, approvalRulesCreateSpecs, { method: "post" });
const approvalRulesDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/approval-rules", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`approval-rules-delete`)
  .description(`Delete a approval rule`)
  .option(`--id <id>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          approvalRulesDeleteSpecs,
          _command,
        );
        await confirmDestructive(`procurement approval-rules-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/approval-rules\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(procurement.commands.at(-1)!, approvalRulesDeleteSpecs, { method: "delete", destructive: true });
const approvalRulesGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/approval-rules", hasLimit: true } },
];
procurement
  .command(`approval-rules-get`)
  .description(`Read one approval rule`)
  .option(`--id <id>`, ``)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          approvalRulesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/approval-rules\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(procurement.commands.at(-1)!, approvalRulesGetSpecs, { method: "get" });
const approvalRulesUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/approval-rules", hasLimit: true } },
  { key: "active", option: "--active <active>", name: "active", type: "boolean", required: false },
  { key: "approverContactId", option: "--approver-contact-id <approver-contact-id>", name: "approver_contact_id", type: "string", required: false },
  { key: "approverRole", option: "--approver-role <approver-role>", name: "approver_role", type: "string", required: false },
  { key: "approverType", option: "--approver-type <approver-type>", name: "approver_type", type: "string", required: false, enum: ["contact","role","default"] },
  { key: "condition", option: "--condition <condition>", name: "condition", type: "string", required: false, enum: ["always","constantLimit","availableBudget","personalLimit","contactHasRole","contactMissingPermission"] },
  { key: "conditionParameters", option: "--condition-parameters <condition-parameters>", name: "condition_parameters", type: "object", required: false },
  { key: "costCenterId", option: "--cost-center-id <cost-center-id>", name: "cost_center_id", type: "string", required: false },
  { key: "effect", option: "--effect <effect>", name: "effect", type: "string", required: false, enum: ["pendingOrder","prevent","sendEmail"] },
  { key: "effectParameters", option: "--effect-parameters <effect-parameters>", name: "effect_parameters", type: "object", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", type: "string", required: false },
  { key: "sequence", option: "--sequence <sequence>", name: "sequence", type: "integer", required: false },
  { key: "showCondition", option: "--show-condition <show-condition>", name: "show_condition", type: "boolean", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`approval-rules-update`)
  .description(`Update a approval rule`)
  .option(`--id <id>`, ``)
  .option(
    `--active [value]`,
    ``,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--approver-contact-id <approver-contact-id>`, ``)
  .option(`--approver-role <approver-role>`, ``)
  .option(`--approver-type <approver-type>`, ``)
  .option(`--condition <condition>`, ``)
  .option(`--condition-parameters <condition-parameters>`, ``)
  .option(`--cost-center-id <cost-center-id>`, ``)
  .option(`--effect <effect>`, ``)
  .option(`--effect-parameters <effect-parameters>`, ``)
  .option(`--metadata <metadata>`, ``)
  .option(`--name <name>`, ``)
  .option(`--sequence <sequence>`, ``, parseInteger)
  .option(
    `--show-condition [value]`,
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
        const { id, active, approverContactId, approverRole, approverType, condition, conditionParameters, costCenterId, effect, effectParameters, metadata, name, sequence, showCondition, idempotencyKey } = await promptForMissing(
          _options,
          approvalRulesUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/approval-rules\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
        if (approverContactId !== undefined) {
          _payload["approver_contact_id"] = approverContactId;
        }
        if (approverRole !== undefined) {
          _payload["approver_role"] = approverRole;
        }
        if (approverType !== undefined) {
          _payload["approver_type"] = approverType;
        }
        if (condition !== undefined) {
          _payload["condition"] = condition;
        }
        if (conditionParameters !== undefined) {
          _payload["condition_parameters"] = resolveBodyParam(conditionParameters);
        }
        if (costCenterId !== undefined) {
          _payload["cost_center_id"] = costCenterId;
        }
        if (effect !== undefined) {
          _payload["effect"] = effect;
        }
        if (effectParameters !== undefined) {
          _payload["effect_parameters"] = resolveBodyParam(effectParameters);
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (sequence !== undefined) {
          _payload["sequence"] = sequence;
        }
        if (showCondition !== undefined) {
          _payload["show_condition"] = showCondition;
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
registerPromptSpecs(procurement.commands.at(-1)!, approvalRulesUpdateSpecs, { method: "put" });
const budgetReleasesListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
procurement
  .command(`budget-releases-list`)
  .description(`List BudgetRelease`)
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
          budgetReleasesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/budget-releases";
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
registerPromptSpecs(procurement.commands.at(-1)!, budgetReleasesListSpecs, { method: "get" });
const budgetReleasesGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/budget-releases", hasLimit: true } },
];
procurement
  .command(`budget-releases-get`)
  .description(`Read one budget release`)
  .option(`--id <id>`, ``)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          budgetReleasesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/budget-releases\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(procurement.commands.at(-1)!, budgetReleasesGetSpecs, { method: "get" });
const budgetReleasesRetrySpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/budget-releases", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`budget-releases-retry`)
  .description(`Retry giving back a cancelled order's budget — from pending or refused (409 otherwise)`)
  .option(`--id <id>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          budgetReleasesRetrySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/budget-releases\/{id}\/retry".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(procurement.commands.at(-1)!, budgetReleasesRetrySpecs, { method: "post" });
const budgetReleasesSettleSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/budget-releases", hasLimit: true } },
  { key: "note", option: "--note <note>", name: "note", description: "Required free-text reason, kept on the record.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`budget-releases-settle`)
  .description(`Settle a refused budget release by hand, with a note — the budget then stays booked for that order (administrator; 409 unless refused)`)
  .option(`--id <id>`, ``)
  .option(`--note <note>`, `Required free-text reason, kept on the record.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, note, idempotencyKey } = await promptForMissing(
          _options,
          budgetReleasesSettleSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/budget-releases\/{id}\/settle".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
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
registerPromptSpecs(procurement.commands.at(-1)!, budgetReleasesSettleSpecs, { method: "post" });
const directOrdersListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
procurement
  .command(`direct-orders-list`)
  .description(`List DirectOrder`)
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
          directOrdersListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/direct-orders";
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
registerPromptSpecs(procurement.commands.at(-1)!, directOrdersListSpecs, { method: "get" });
const directOrdersGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/direct-orders", hasLimit: true } },
];
procurement
  .command(`direct-orders-get`)
  .description(`Read one direct order`)
  .option(`--id <id>`, ``)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          directOrdersGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/direct-orders\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(procurement.commands.at(-1)!, directOrdersGetSpecs, { method: "get" });
const directOrdersCommitSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/direct-orders", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`direct-orders-commit`)
  .description(`Retry a direct order's budget commit from the movement recorded at submit — from commit_pending or commit_refused (409 otherwise)`)
  .option(`--id <id>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          directOrdersCommitSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/direct-orders\/{id}\/commit".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(procurement.commands.at(-1)!, directOrdersCommitSpecs, { method: "post" });
const directOrdersSettleSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/direct-orders", hasLimit: true } },
  { key: "note", option: "--note <note>", name: "note", description: "Required free-text reason, kept on the record.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`direct-orders-settle`)
  .description(`Settle a refused budget commit by hand, with a note — the budget is then never booked for that order (administrator; 409 unless commit_refused)`)
  .option(`--id <id>`, ``)
  .option(`--note <note>`, `Required free-text reason, kept on the record.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, note, idempotencyKey } = await promptForMissing(
          _options,
          directOrdersSettleSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/direct-orders\/{id}\/settle".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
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
registerPromptSpecs(procurement.commands.at(-1)!, directOrdersSettleSpecs, { method: "post" });
const purchaseRequestItemsOpenSpecs: PromptSpec[] = [
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "The product whose open request lines to list. Required; 400 without it or when it is not a uuid.", type: "string", required: true },
  { key: "status", option: "--status <status>", name: "status", description: "Purchase-request states separated by commas (default `pending,approved`); one of pending, approved, ordered, declined, cancelled each, 400 otherwise.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
];
procurement
  .command(`purchase-request-items-open`)
  .description(`The lines of purchase requests still going somewhere — waiting, or approved and not yet ordered — that name one product. Asked before a product is deleted for good (RAD-247): a request that names it would become an order line pointing at nothing. \`status\` widens or narrows which request states count. Each line carries its request's \`request_number\` and \`request_status\`; lines are ordered by request number, then position. Not narrowed for a storefront contact, like every read address here.`)
  .option(`--product-id <product-id>`, `The product whose open request lines to list. Required; 400 without it or when it is not a uuid.`)
  .option(`--status <status>`, `Purchase-request states separated by commas (default \`pending,approved\`); one of pending, approved, ordered, declined, cancelled each, 400 otherwise.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { productId, status, limit, offset } = await promptForMissing(
          _options,
          purchaseRequestItemsOpenSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/open-request-items";
        const _query: QueryPair[] = [];
        if (productId !== undefined) {
          appendQuery(_query, "product_id", productId, "form", true, false);
        }
        if (status !== undefined) {
          appendQuery(_query, "status", status, "form", true, false);
        }
        if (limit !== undefined) {
          appendQuery(_query, "limit", limit, "form", true, false);
        }
        if (offset !== undefined) {
          appendQuery(_query, "offset", offset, "form", true, false);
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
registerPromptSpecs(procurement.commands.at(-1)!, purchaseRequestItemsOpenSpecs, { method: "get" });
const pendingApprovalsListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
procurement
  .command(`pending-approvals-list`)
  .description(`List PendingApproval`)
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
          pendingApprovalsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/pending-approvals";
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
registerPromptSpecs(procurement.commands.at(-1)!, pendingApprovalsListSpecs, { method: "get" });
const pendingApprovalsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/pending-approvals", hasLimit: true } },
];
procurement
  .command(`pending-approvals-get`)
  .description(`Read one pending approval`)
  .option(`--id <id>`, ``)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          pendingApprovalsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/pending-approvals\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(procurement.commands.at(-1)!, pendingApprovalsGetSpecs, { method: "get" });
const pendingApprovalsApproveSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/pending-approvals", hasLimit: true } },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Free-text note (decline/cancel reason, approval remark).", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`pending-approvals-approve`)
  .description(`Approve one pending approval layer; unlocks the next, or approves the PR when all chains clear`)
  .option(`--id <id>`, ``)
  .option(`--reason <reason>`, `Free-text note (decline/cancel reason, approval remark).`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, reason, idempotencyKey } = await promptForMissing(
          _options,
          pendingApprovalsApproveSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/pending-approvals\/{id}\/approve".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (reason !== undefined) {
          _payload["reason"] = reason;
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
registerPromptSpecs(procurement.commands.at(-1)!, pendingApprovalsApproveSpecs, { method: "post" });
const pendingApprovalsDeclineSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/pending-approvals", hasLimit: true } },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Free-text note (decline/cancel reason, approval remark).", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`pending-approvals-decline`)
  .description(`Decline one pending approval — terminates the whole purchase request and withdraws its budget`)
  .option(`--id <id>`, ``)
  .option(`--reason <reason>`, `Free-text note (decline/cancel reason, approval remark).`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, reason, idempotencyKey } = await promptForMissing(
          _options,
          pendingApprovalsDeclineSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/pending-approvals\/{id}\/decline".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (reason !== undefined) {
          _payload["reason"] = reason;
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
registerPromptSpecs(procurement.commands.at(-1)!, pendingApprovalsDeclineSpecs, { method: "post" });
const purchaseRequestEventsListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
procurement
  .command(`purchase-request-events-list`)
  .description(`List PurchaseRequestEvent`)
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
          purchaseRequestEventsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/purchase-request-events";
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
registerPromptSpecs(procurement.commands.at(-1)!, purchaseRequestEventsListSpecs, { method: "get" });
const purchaseRequestEventsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/purchase-request-events", hasLimit: true } },
];
procurement
  .command(`purchase-request-events-get`)
  .description(`Read one purchase request outcome event`)
  .option(`--id <id>`, ``)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          purchaseRequestEventsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/purchase-request-events\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(procurement.commands.at(-1)!, purchaseRequestEventsGetSpecs, { method: "get" });
const purchaseRequestItemsListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "Exact-match filter on the key the system that owns or mirrors the purchase request line knows it by — how an import finds the row it wrote last run instead of opening a second one. Unique per tenant, so this answers at most one purchase request line; one nobody imported matches nothing.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
procurement
  .command(`purchase-request-items-list`)
  .description(`List PurchaseRequestItem`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.`)
  .option(`--external-id <external-id>`, `Exact-match filter on the key the system that owns or mirrors the purchase request line knows it by — how an import finds the row it wrote last run instead of opening a second one. Unique per tenant, so this answers at most one purchase request line; one nobody imported matches nothing.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, externalId, filter } = await promptForMissing(
          _options,
          purchaseRequestItemsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/purchase-request-items";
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
registerPromptSpecs(procurement.commands.at(-1)!, purchaseRequestItemsListSpecs, { method: "get" });
const purchaseRequestItemsCreateSpecs: PromptSpec[] = [
  { key: "name", option: "--name <name>", name: "name", type: "string", required: true },
  { key: "purchaseRequestId", option: "--purchase-request-id <purchase-request-id>", name: "purchase_request_id", type: "string", required: true },
  { key: "quantity", option: "--quantity <quantity>", name: "quantity", type: "number", required: true },
  { key: "configuration", option: "--configuration <configuration>", name: "configuration", type: "object", required: false },
  { key: "costCenter", option: "--cost-center <cost-center>", name: "cost_center", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The key this purchase request line has in the system that OWNS or mirrors it — rarely this app's own number. Unique per tenant where it is set (a second purchase request line with the same key is a 409), so a repeated import finds the row it wrote instead of opening another; `?external_id=` on the list is how it finds it. Not `external_ref`, which is the readable document number. Writable in every state of the request: it describes the purchase request line, not the spend.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this purchase request line, keyed by system name. `external_id` names the leading system; this is the rest, and the next one costs no column. Answered on read and carrying no query parameter: the store compares such a field as a WHOLE document, so a filter over part of one is refused. Look the row up by `external_id` and read this off the answer.", type: "object", required: false },
  { key: "lineTotal", option: "--line-total <line-total>", name: "line_total", type: "number", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", type: "integer", required: false },
  { key: "positionText", option: "--position-text <position-text>", name: "position_text", type: "string", required: false },
  { key: "product", option: "--product <product>", name: "product", type: "object", required: false },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", type: "string", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said about this purchase request line, kept as it said it: `{\"system\": …, \"etag\": …, \"raw\": {…}}`. The `etag` is what a write-back has to send back in `If-Match`; `raw` holds the source fields this app does not model, so a correction here does not throw them away. Replaced wholesale, never merged.", type: "object", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this purchase request line was last confirmed against its source. A delta run asks the source for what changed since it. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed.", type: "string", required: false },
  { key: "taxAmount", option: "--tax-amount <tax-amount>", name: "tax_amount", type: "number", required: false },
  { key: "taxRate", option: "--tax-rate <tax-rate>", name: "tax_rate", type: "number", required: false },
  { key: "type", option: "--type <type>", name: "type", type: "string", required: false, enum: ["product","configuration","custom"] },
  { key: "unit", option: "--unit <unit>", name: "unit", type: "string", required: false },
  { key: "unitPrice", option: "--unit-price <unit-price>", name: "unit_price", type: "number", required: false },
  { key: "userData", option: "--user-data <user-data>", name: "user_data", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`purchase-request-items-create`)
  .description(`Create a purchase request item`)
  .option(`--name <name>`, ``)
  .option(`--purchase-request-id <purchase-request-id>`, ``)
  .option(`--quantity <quantity>`, ``, parseNumber)
  .option(`--configuration <configuration>`, ``)
  .option(`--cost-center <cost-center>`, ``)
  .option(`--external-id <external-id>`, `The key this purchase request line has in the system that OWNS or mirrors it — rarely this app's own number. Unique per tenant where it is set (a second purchase request line with the same key is a 409), so a repeated import finds the row it wrote instead of opening another; \`?external_id=\` on the list is how it finds it. Not \`external_ref\`, which is the readable document number. Writable in every state of the request: it describes the purchase request line, not the spend.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this purchase request line, keyed by system name. \`external_id\` names the leading system; this is the rest, and the next one costs no column. Answered on read and carrying no query parameter: the store compares such a field as a WHOLE document, so a filter over part of one is refused. Look the row up by \`external_id\` and read this off the answer.`)
  .option(`--line-total <line-total>`, ``, parseNumber)
  .option(`--metadata <metadata>`, ``)
  .option(`--position <position>`, ``, parseInteger)
  .option(`--position-text <position-text>`, ``)
  .option(`--product <product>`, ``)
  .option(`--product-id <product-id>`, ``)
  .option(`--sku <sku>`, ``)
  .option(`--source-data <source-data>`, `What the source said about this purchase request line, kept as it said it: \`{"system": …, "etag": …, "raw": {…}}\`. The \`etag\` is what a write-back has to send back in \`If-Match\`; \`raw\` holds the source fields this app does not model, so a correction here does not throw them away. Replaced wholesale, never merged.`)
  .option(`--source-synced-at <source-synced-at>`, `When this purchase request line was last confirmed against its source. A delta run asks the source for what changed since it. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed.`)
  .option(`--tax-amount <tax-amount>`, ``, parseNumber)
  .option(`--tax-rate <tax-rate>`, ``, parseNumber)
  .option(`--type <type>`, ``)
  .option(`--unit <unit>`, ``)
  .option(`--unit-price <unit-price>`, ``, parseNumber)
  .option(`--user-data <user-data>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { name, purchaseRequestId, quantity, configuration, costCenter, externalId, externalRefs, lineTotal, metadata, position, positionText, product, productId, sku, sourceData, sourceSyncedAt, taxAmount, taxRate, type, unit, unitPrice, userData, idempotencyKey } = await promptForMissing(
          _options,
          purchaseRequestItemsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/purchase-request-items";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (configuration !== undefined) {
          _payload["configuration"] = resolveBodyParam(configuration);
        }
        if (costCenter !== undefined) {
          _payload["cost_center"] = costCenter;
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (lineTotal !== undefined) {
          _payload["line_total"] = lineTotal;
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
        if (positionText !== undefined) {
          _payload["position_text"] = positionText;
        }
        if (product !== undefined) {
          _payload["product"] = resolveBodyParam(product);
        }
        if (productId !== undefined) {
          _payload["product_id"] = productId;
        }
        if (purchaseRequestId !== undefined) {
          _payload["purchase_request_id"] = purchaseRequestId;
        }
        if (quantity !== undefined) {
          _payload["quantity"] = quantity;
        }
        if (sku !== undefined) {
          _payload["sku"] = sku;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (taxAmount !== undefined) {
          _payload["tax_amount"] = taxAmount;
        }
        if (taxRate !== undefined) {
          _payload["tax_rate"] = taxRate;
        }
        if (type !== undefined) {
          _payload["type"] = type;
        }
        if (unit !== undefined) {
          _payload["unit"] = unit;
        }
        if (unitPrice !== undefined) {
          _payload["unit_price"] = unitPrice;
        }
        if (userData !== undefined) {
          _payload["user_data"] = resolveBodyParam(userData);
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
registerPromptSpecs(procurement.commands.at(-1)!, purchaseRequestItemsCreateSpecs, { method: "post" });
const purchaseRequestItemsDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/purchase-request-items", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`purchase-request-items-delete`)
  .description(`Delete a purchase request item`)
  .option(`--id <id>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          purchaseRequestItemsDeleteSpecs,
          _command,
        );
        await confirmDestructive(`procurement purchase-request-items-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/purchase-request-items\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(procurement.commands.at(-1)!, purchaseRequestItemsDeleteSpecs, { method: "delete", destructive: true });
const purchaseRequestItemsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/purchase-request-items", hasLimit: true } },
];
procurement
  .command(`purchase-request-items-get`)
  .description(`Read one purchase request item`)
  .option(`--id <id>`, ``)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          purchaseRequestItemsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/purchase-request-items\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(procurement.commands.at(-1)!, purchaseRequestItemsGetSpecs, { method: "get" });
const purchaseRequestItemsUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/purchase-request-items", hasLimit: true } },
  { key: "configuration", option: "--configuration <configuration>", name: "configuration", type: "object", required: false },
  { key: "costCenter", option: "--cost-center <cost-center>", name: "cost_center", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The key this purchase request line has in the system that OWNS or mirrors it — rarely this app's own number. Unique per tenant where it is set (a second purchase request line with the same key is a 409), so a repeated import finds the row it wrote instead of opening another; `?external_id=` on the list is how it finds it. Not `external_ref`, which is the readable document number. Writable in every state of the request: it describes the purchase request line, not the spend.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this purchase request line, keyed by system name. `external_id` names the leading system; this is the rest, and the next one costs no column. Answered on read and carrying no query parameter: the store compares such a field as a WHOLE document, so a filter over part of one is refused. Look the row up by `external_id` and read this off the answer.", type: "object", required: false },
  { key: "lineTotal", option: "--line-total <line-total>", name: "line_total", type: "number", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", type: "string", required: false },
  { key: "position", option: "--position <position>", name: "position", type: "integer", required: false },
  { key: "positionText", option: "--position-text <position-text>", name: "position_text", type: "string", required: false },
  { key: "product", option: "--product <product>", name: "product", type: "object", required: false },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", type: "string", required: false },
  { key: "purchaseRequestId", option: "--purchase-request-id <purchase-request-id>", name: "purchase_request_id", type: "string", required: false },
  { key: "quantity", option: "--quantity <quantity>", name: "quantity", type: "number", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said about this purchase request line, kept as it said it: `{\"system\": …, \"etag\": …, \"raw\": {…}}`. The `etag` is what a write-back has to send back in `If-Match`; `raw` holds the source fields this app does not model, so a correction here does not throw them away. Replaced wholesale, never merged.", type: "object", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this purchase request line was last confirmed against its source. A delta run asks the source for what changed since it. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed.", type: "string", required: false },
  { key: "taxAmount", option: "--tax-amount <tax-amount>", name: "tax_amount", type: "number", required: false },
  { key: "taxRate", option: "--tax-rate <tax-rate>", name: "tax_rate", type: "number", required: false },
  { key: "type", option: "--type <type>", name: "type", type: "string", required: false, enum: ["product","configuration","custom"] },
  { key: "unit", option: "--unit <unit>", name: "unit", type: "string", required: false },
  { key: "unitPrice", option: "--unit-price <unit-price>", name: "unit_price", type: "number", required: false },
  { key: "userData", option: "--user-data <user-data>", name: "user_data", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`purchase-request-items-update`)
  .description(`Update a purchase request item`)
  .option(`--id <id>`, ``)
  .option(`--configuration <configuration>`, ``)
  .option(`--cost-center <cost-center>`, ``)
  .option(`--external-id <external-id>`, `The key this purchase request line has in the system that OWNS or mirrors it — rarely this app's own number. Unique per tenant where it is set (a second purchase request line with the same key is a 409), so a repeated import finds the row it wrote instead of opening another; \`?external_id=\` on the list is how it finds it. Not \`external_ref\`, which is the readable document number. Writable in every state of the request: it describes the purchase request line, not the spend.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this purchase request line, keyed by system name. \`external_id\` names the leading system; this is the rest, and the next one costs no column. Answered on read and carrying no query parameter: the store compares such a field as a WHOLE document, so a filter over part of one is refused. Look the row up by \`external_id\` and read this off the answer.`)
  .option(`--line-total <line-total>`, ``, parseNumber)
  .option(`--metadata <metadata>`, ``)
  .option(`--name <name>`, ``)
  .option(`--position <position>`, ``, parseInteger)
  .option(`--position-text <position-text>`, ``)
  .option(`--product <product>`, ``)
  .option(`--product-id <product-id>`, ``)
  .option(`--purchase-request-id <purchase-request-id>`, ``)
  .option(`--quantity <quantity>`, ``, parseNumber)
  .option(`--sku <sku>`, ``)
  .option(`--source-data <source-data>`, `What the source said about this purchase request line, kept as it said it: \`{"system": …, "etag": …, "raw": {…}}\`. The \`etag\` is what a write-back has to send back in \`If-Match\`; \`raw\` holds the source fields this app does not model, so a correction here does not throw them away. Replaced wholesale, never merged.`)
  .option(`--source-synced-at <source-synced-at>`, `When this purchase request line was last confirmed against its source. A delta run asks the source for what changed since it. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed.`)
  .option(`--tax-amount <tax-amount>`, ``, parseNumber)
  .option(`--tax-rate <tax-rate>`, ``, parseNumber)
  .option(`--type <type>`, ``)
  .option(`--unit <unit>`, ``)
  .option(`--unit-price <unit-price>`, ``, parseNumber)
  .option(`--user-data <user-data>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, configuration, costCenter, externalId, externalRefs, lineTotal, metadata, name, position, positionText, product, productId, purchaseRequestId, quantity, sku, sourceData, sourceSyncedAt, taxAmount, taxRate, type, unit, unitPrice, userData, idempotencyKey } = await promptForMissing(
          _options,
          purchaseRequestItemsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/purchase-request-items\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (configuration !== undefined) {
          _payload["configuration"] = resolveBodyParam(configuration);
        }
        if (costCenter !== undefined) {
          _payload["cost_center"] = costCenter;
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (lineTotal !== undefined) {
          _payload["line_total"] = lineTotal;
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
        if (positionText !== undefined) {
          _payload["position_text"] = positionText;
        }
        if (product !== undefined) {
          _payload["product"] = resolveBodyParam(product);
        }
        if (productId !== undefined) {
          _payload["product_id"] = productId;
        }
        if (purchaseRequestId !== undefined) {
          _payload["purchase_request_id"] = purchaseRequestId;
        }
        if (quantity !== undefined) {
          _payload["quantity"] = quantity;
        }
        if (sku !== undefined) {
          _payload["sku"] = sku;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (taxAmount !== undefined) {
          _payload["tax_amount"] = taxAmount;
        }
        if (taxRate !== undefined) {
          _payload["tax_rate"] = taxRate;
        }
        if (type !== undefined) {
          _payload["type"] = type;
        }
        if (unit !== undefined) {
          _payload["unit"] = unit;
        }
        if (unitPrice !== undefined) {
          _payload["unit_price"] = unitPrice;
        }
        if (userData !== undefined) {
          _payload["user_data"] = resolveBodyParam(userData);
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
registerPromptSpecs(procurement.commands.at(-1)!, purchaseRequestItemsUpdateSpecs, { method: "put" });
const purchaseRequestsListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "Exact-match filter on the key the system that owns or mirrors the purchase request knows it by — how an import finds the row it wrote last run instead of opening a second one. Unique per tenant, so this answers at most one purchase request; one nobody imported matches nothing.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
procurement
  .command(`purchase-requests-list`)
  .description(`List PurchaseRequest`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as 'column.asc' | 'column.desc', e.g. 'created_at.desc'.`)
  .option(`--external-id <external-id>`, `Exact-match filter on the key the system that owns or mirrors the purchase request knows it by — how an import finds the row it wrote last run instead of opening a second one. Unique per tenant, so this answers at most one purchase request; one nobody imported matches nothing.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, externalId, filter } = await promptForMissing(
          _options,
          purchaseRequestsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/purchase-requests";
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
registerPromptSpecs(procurement.commands.at(-1)!, purchaseRequestsListSpecs, { method: "get" });
const purchaseRequestsImportSpecs: PromptSpec[] = [
  { key: "rows", option: "--rows <rows>", name: "rows", description: "The rows, answered in this order. A row is an object of purchase-request columns as a file carries them: an empty cell keeps the stored value, a jsonb column is its JSON text, a boolean is true or false. A column the request has not got fails the row (unknown_field); `updated_at` is ignored.", type: "object", required: true },
  { key: "dryRun", option: "--dry-run <dry-run>", name: "dry_run", description: "True: answer what would happen, write nothing.", type: "boolean", required: false, default: "false" },
  { key: "unmatched", option: "--unmatched <unmatched>", name: "unmatched", description: "What a row whose key names no request does. reject: it fails with request_not_found. history: it is taken over as a request that ended in another system — status ordered, declined or cancelled, its number required — written with its own number, stamps and totals and marked imported_at. A request from history reserves no budget, opens no approval, places no order, announces nothing, and the reconciliation sweep passes it by.", type: "string", required: false, default: "reject", enum: ["reject","history"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`purchase-requests-import`)
  .description(`What the Cockpit's CSV import of purchase requests calls (RAD-433). Each row finds a request by the first of \`id\`, \`number\`, \`external_id\` it carries and is held to every rule of the correction address: the state columns and their stamps, what the request was submitted for, the settled spend of a decided request and the addresses of an ordered one are refused with that address's codes. A row whose key names no request fails with \`request_not_found\` (a purchase request is created by submitting a cart, where its rules, approvals and budget are decided), unless the run sends \`unmatched: "history"\`: then it is taken over as a request that ended in another system — ordered, declined or cancelled, with its own number, stamps and totals, marked \`imported_at\` — and nothing a submission or a decision does follows (no budget, no approval, no order, no announcement). A row that says what is stored is \`unchanged\`. One row per request per batch (\`duplicate_in_batch\`). 1 to 100 rows per call (400 \`batch_too_large\` / \`invalid_batch\`); rows the call has no time left for are answered \`not_processed\`.`)
  .option(`--rows <rows>`, `The rows, answered in this order. A row is an object of purchase-request columns as a file carries them: an empty cell keeps the stored value, a jsonb column is its JSON text, a boolean is true or false. A column the request has not got fails the row (unknown_field); \`updated_at\` is ignored.`)
  .option(
    `--dry-run [value]`,
    `True: answer what would happen, write nothing.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--unmatched <unmatched>`, `What a row whose key names no request does. reject: it fails with request_not_found. history: it is taken over as a request that ended in another system — status ordered, declined or cancelled, its number required — written with its own number, stamps and totals and marked imported_at. A request from history reserves no budget, opens no approval, places no order, announces nothing, and the reconciliation sweep passes it by.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { rows, dryRun, unmatched, idempotencyKey } = await promptForMissing(
          _options,
          purchaseRequestsImportSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/purchase-requests\/import";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (dryRun !== undefined) {
          _payload["dry_run"] = dryRun;
        }
        if (rows !== undefined) {
          _payload["rows"] = resolveBodyParam(rows);
        }
        if (unmatched !== undefined) {
          _payload["unmatched"] = unmatched;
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
registerPromptSpecs(procurement.commands.at(-1)!, purchaseRequestsImportSpecs, { method: "post" });
const purchaseRequestsDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/purchase-requests", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`purchase-requests-delete`)
  .description(`Removes a request that holds no lines and no approvals — one nothing was submitted, reserved or signed for (RAD-427). A request with lines or approvals is refused with 409 \`request_has_lines\` / \`request_has_approvals\`, \`details: { lines, approvals }\`: cancel it instead. Answers \`{ deleted: true, id }\`.`)
  .option(`--id <id>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          purchaseRequestsDeleteSpecs,
          _command,
        );
        await confirmDestructive(`procurement purchase-requests-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/purchase-requests\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(procurement.commands.at(-1)!, purchaseRequestsDeleteSpecs, { method: "delete", destructive: true });
const purchaseRequestsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/purchase-requests", hasLimit: true } },
];
procurement
  .command(`purchase-requests-get`)
  .description(`Read one purchase request`)
  .option(`--id <id>`, ``)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          purchaseRequestsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/purchase-requests\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(procurement.commands.at(-1)!, purchaseRequestsGetSpecs, { method: "get" });
const purchaseRequestsUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/purchase-requests", hasLimit: true } },
  { key: "billingAddress", option: "--billing-address <billing-address>", name: "billing_address", description: "An address of the platform address type (customers, https://schemas.revenexx.com/apps/customers/address/). The old flat shape (street, zip, city, country, …) and the storefront shape (companyName, contactName, postalCode, id) are accepted and stored as the type; an `id` becomes `source_address_id`; an invalid address is refused (400) naming the field. From submission on it carries `formatted` (the lines as printed) and `source_address_id`. Reads answer the type plus the old flat keys derived from it, until the storefront moves. Not correctable once the request is ordered (409).", type: "object", required: false },
  { key: "budgetBasis", option: "--budget-basis <budget-basis>", name: "budget_basis", type: "string", required: false, enum: ["discounted"] },
  { key: "buyer", option: "--buyer <buyer>", name: "buyer", type: "object", required: false },
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", type: "string", required: false },
  { key: "channelId", option: "--channel-id <channel-id>", name: "channel_id", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", type: "string", required: false },
  { key: "customerOrderNumber", option: "--customer-order-number <customer-order-number>", name: "customer_order_number", type: "string", required: false },
  { key: "discountIncludesZeroRated", option: "--discount-includes-zero-rated <discount-includes-zero-rated>", name: "discount_includes_zero_rated", type: "boolean", required: false },
  { key: "discounts", option: "--discounts <discounts>", name: "discounts", type: "object", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The key this purchase request has in the system that OWNS or mirrors it — rarely this app's own number. Unique per tenant where it is set (a second purchase request with the same key is a 409), so a repeated import finds the row it wrote instead of opening another; `?external_id=` on the list is how it finds it. Not `external_ref`, which is the readable document number. Writable in every state of the request: it describes the purchase request, not the spend.", type: "string", required: false },
  { key: "externalRef", option: "--external-ref <external-ref>", name: "external_ref", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this purchase request, keyed by system name. `external_id` names the leading system; this is the rest, and the next one costs no column. Answered on read and carrying no query parameter: the store compares such a field as a WHOLE document, so a filter over part of one is refused. Look the row up by `external_id` and read this off the answer.", type: "object", required: false },
  { key: "grandTotal", option: "--grand-total <grand-total>", name: "grand_total", type: "number", required: false },
  { key: "importedAt", option: "--imported-at <imported-at>", name: "imported_at", type: "string", required: false },
  { key: "itemCount", option: "--item-count <item-count>", name: "item_count", type: "integer", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", type: "object", required: false },
  { key: "number", option: "--number <number>", name: "number", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", type: "string", required: false },
  { key: "payment", option: "--payment <payment>", name: "payment", type: "object", required: false },
  { key: "senderCountry", option: "--sender-country <sender-country>", name: "sender_country", description: "The country the goods are sent from, ISO 3166-1 alpha-2 (DE). It decides what the frozen address lines print in capitals: a destination's capitalised fields when the request goes abroad, none at home. Omit it and the sender country the request was submitted for counts (for a request stored without one, the market's). Used to print, not stored. Anything that is not a country's code is a 400.", type: "string", required: false },
  { key: "shipping", option: "--shipping <shipping>", name: "shipping", type: "object", required: false },
  { key: "shippingAddress", option: "--shipping-address <shipping-address>", name: "shipping_address", description: "An address of the platform address type (customers, https://schemas.revenexx.com/apps/customers/address/). The old flat shape (street, zip, city, country, …) and the storefront shape (companyName, contactName, postalCode, id) are accepted and stored as the type; an `id` becomes `source_address_id`; an invalid address is refused (400) naming the field. From submission on it carries `formatted` (the lines as printed) and `source_address_id`. Reads answer the type plus the old flat keys derived from it, until the storefront moves. Not correctable once the request is ordered (409).", type: "object", required: false },
  { key: "shippingTotal", option: "--shipping-total <shipping-total>", name: "shipping_total", type: "number", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said about this purchase request, kept as it said it: `{\"system\": …, \"etag\": …, \"raw\": {…}}`. The `etag` is what a write-back has to send back in `If-Match`; `raw` holds the source fields this app does not model, so a correction here does not throw them away. Replaced wholesale, never merged.", type: "object", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this purchase request was last confirmed against its source. A delta run asks the source for what changed since it. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed.", type: "string", required: false },
  { key: "subtotal", option: "--subtotal <subtotal>", name: "subtotal", type: "number", required: false },
  { key: "taxTotal", option: "--tax-total <tax-total>", name: "tax_total", type: "number", required: false },
  { key: "userData", option: "--user-data <user-data>", name: "user_data", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`purchase-requests-update`)
  .description(`Update a purchase request`)
  .option(`--id <id>`, ``)
  .option(`--billing-address <billing-address>`, `An address of the platform address type (customers, https://schemas.revenexx.com/apps/customers/address/). The old flat shape (street, zip, city, country, …) and the storefront shape (companyName, contactName, postalCode, id) are accepted and stored as the type; an \`id\` becomes \`source_address_id\`; an invalid address is refused (400) naming the field. From submission on it carries \`formatted\` (the lines as printed) and \`source_address_id\`. Reads answer the type plus the old flat keys derived from it, until the storefront moves. Not correctable once the request is ordered (409).`)
  .option(`--budget-basis <budget-basis>`, ``)
  .option(`--buyer <buyer>`, ``)
  .option(`--cart-id <cart-id>`, ``)
  .option(`--channel-id <channel-id>`, ``)
  .option(`--contact-id <contact-id>`, ``)
  .option(`--currency <currency>`, ``)
  .option(`--customer-order-number <customer-order-number>`, ``)
  .option(
    `--discount-includes-zero-rated [value]`,
    ``,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--discounts <discounts>`, ``)
  .option(`--external-id <external-id>`, `The key this purchase request has in the system that OWNS or mirrors it — rarely this app's own number. Unique per tenant where it is set (a second purchase request with the same key is a 409), so a repeated import finds the row it wrote instead of opening another; \`?external_id=\` on the list is how it finds it. Not \`external_ref\`, which is the readable document number. Writable in every state of the request: it describes the purchase request, not the spend.`)
  .option(`--external-ref <external-ref>`, ``)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this purchase request, keyed by system name. \`external_id\` names the leading system; this is the rest, and the next one costs no column. Answered on read and carrying no query parameter: the store compares such a field as a WHOLE document, so a filter over part of one is refused. Look the row up by \`external_id\` and read this off the answer.`)
  .option(`--grand-total <grand-total>`, ``, parseNumber)
  .option(`--imported-at <imported-at>`, ``)
  .option(`--item-count <item-count>`, ``, parseInteger)
  .option(`--metadata <metadata>`, ``)
  .option(`--number <number>`, ``)
  .option(`--organization-id <organization-id>`, ``)
  .option(`--payment <payment>`, ``)
  .option(`--sender-country <sender-country>`, `The country the goods are sent from, ISO 3166-1 alpha-2 (DE). It decides what the frozen address lines print in capitals: a destination's capitalised fields when the request goes abroad, none at home. Omit it and the sender country the request was submitted for counts (for a request stored without one, the market's). Used to print, not stored. Anything that is not a country's code is a 400.`)
  .option(`--shipping <shipping>`, ``)
  .option(`--shipping-address <shipping-address>`, `An address of the platform address type (customers, https://schemas.revenexx.com/apps/customers/address/). The old flat shape (street, zip, city, country, …) and the storefront shape (companyName, contactName, postalCode, id) are accepted and stored as the type; an \`id\` becomes \`source_address_id\`; an invalid address is refused (400) naming the field. From submission on it carries \`formatted\` (the lines as printed) and \`source_address_id\`. Reads answer the type plus the old flat keys derived from it, until the storefront moves. Not correctable once the request is ordered (409).`)
  .option(`--shipping-total <shipping-total>`, ``, parseNumber)
  .option(`--source-data <source-data>`, `What the source said about this purchase request, kept as it said it: \`{"system": …, "etag": …, "raw": {…}}\`. The \`etag\` is what a write-back has to send back in \`If-Match\`; \`raw\` holds the source fields this app does not model, so a correction here does not throw them away. Replaced wholesale, never merged.`)
  .option(`--source-synced-at <source-synced-at>`, `When this purchase request was last confirmed against its source. A delta run asks the source for what changed since it. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed.`)
  .option(`--subtotal <subtotal>`, ``, parseNumber)
  .option(`--tax-total <tax-total>`, ``, parseNumber)
  .option(`--user-data <user-data>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, billingAddress, budgetBasis, buyer, cartId, channelId, contactId, currency, customerOrderNumber, discountIncludesZeroRated, discounts, externalId, externalRef, externalRefs, grandTotal, importedAt, itemCount, metadata, number, organizationId, payment, senderCountry, shipping, shippingAddress, shippingTotal, sourceData, sourceSyncedAt, subtotal, taxTotal, userData, idempotencyKey } = await promptForMissing(
          _options,
          purchaseRequestsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/purchase-requests\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (billingAddress !== undefined) {
          _payload["billing_address"] = resolveBodyParam(billingAddress);
        }
        if (budgetBasis !== undefined) {
          _payload["budget_basis"] = budgetBasis;
        }
        if (buyer !== undefined) {
          _payload["buyer"] = resolveBodyParam(buyer);
        }
        if (cartId !== undefined) {
          _payload["cart_id"] = cartId;
        }
        if (channelId !== undefined) {
          _payload["channel_id"] = channelId;
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (customerOrderNumber !== undefined) {
          _payload["customer_order_number"] = customerOrderNumber;
        }
        if (discountIncludesZeroRated !== undefined) {
          _payload["discount_includes_zero_rated"] = discountIncludesZeroRated;
        }
        if (discounts !== undefined) {
          _payload["discounts"] = resolveBodyParam(discounts);
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRef !== undefined) {
          _payload["external_ref"] = externalRef;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (grandTotal !== undefined) {
          _payload["grand_total"] = grandTotal;
        }
        if (importedAt !== undefined) {
          _payload["imported_at"] = importedAt;
        }
        if (itemCount !== undefined) {
          _payload["item_count"] = itemCount;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (number !== undefined) {
          _payload["number"] = number;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (payment !== undefined) {
          _payload["payment"] = resolveBodyParam(payment);
        }
        if (senderCountry !== undefined) {
          _payload["sender_country"] = senderCountry;
        }
        if (shipping !== undefined) {
          _payload["shipping"] = resolveBodyParam(shipping);
        }
        if (shippingAddress !== undefined) {
          _payload["shipping_address"] = resolveBodyParam(shippingAddress);
        }
        if (shippingTotal !== undefined) {
          _payload["shipping_total"] = shippingTotal;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (subtotal !== undefined) {
          _payload["subtotal"] = subtotal;
        }
        if (taxTotal !== undefined) {
          _payload["tax_total"] = taxTotal;
        }
        if (userData !== undefined) {
          _payload["user_data"] = resolveBodyParam(userData);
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
registerPromptSpecs(procurement.commands.at(-1)!, purchaseRequestsUpdateSpecs, { method: "put" });
const purchaseRequestsApproveSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/purchase-requests", hasLimit: true } },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Free-text note (decline/cancel reason, approval remark).", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`purchase-requests-approve`)
  .description(`Super-approve — clear all outstanding approval layers at once and drive the PR to ordered`)
  .option(`--id <id>`, ``)
  .option(`--reason <reason>`, `Free-text note (decline/cancel reason, approval remark).`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, reason, idempotencyKey } = await promptForMissing(
          _options,
          purchaseRequestsApproveSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/purchase-requests\/{id}\/approve".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (reason !== undefined) {
          _payload["reason"] = reason;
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
registerPromptSpecs(procurement.commands.at(-1)!, purchaseRequestsApproveSpecs, { method: "post" });
const purchaseRequestsCancelSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/purchase-requests", hasLimit: true } },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Free-text note (decline/cancel reason, approval remark).", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`purchase-requests-cancel`)
  .description(`Cancel a pending purchase request (admin) and withdraw its budget`)
  .option(`--id <id>`, ``)
  .option(`--reason <reason>`, `Free-text note (decline/cancel reason, approval remark).`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, reason, idempotencyKey } = await promptForMissing(
          _options,
          purchaseRequestsCancelSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/purchase-requests\/{id}\/cancel".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (reason !== undefined) {
          _payload["reason"] = reason;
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
registerPromptSpecs(procurement.commands.at(-1)!, purchaseRequestsCancelSpecs, { method: "post" });
const purchaseRequestsOrderSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", type: "string", required: true, resource: { listPath: "/procurement/purchase-requests", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`purchase-requests-order`)
  .description(`Retry-safe approved→ordered: idempotently place the Order and confirm the budget`)
  .option(`--id <id>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          purchaseRequestsOrderSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/purchase-requests\/{id}\/order".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(procurement.commands.at(-1)!, purchaseRequestsOrderSpecs, { method: "post" });
const reconcileSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Records examined per status (default 50, max 200).", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`reconcile`)
  .description(`Reconciliation sweep — complete stuck approved→ordered promotions, release orphaned budget reservations, record any outcome whose write failed, finish direct orders whose budget commit is owed, and retry budget releases of cancelled orders`)
  .option(`--limit <limit>`, `Records examined per status (default 50, max 200).`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, idempotencyKey } = await promptForMissing(
          _options,
          reconcileSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/reconcile";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (limit !== undefined) {
          _payload["limit"] = limit;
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
registerPromptSpecs(procurement.commands.at(-1)!, reconcileSpecs, { method: "post" });
const submitSpecs: PromptSpec[] = [
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "Idempotency key — a re-submit for the same cart returns the existing PR/Order; a cart whose request was declined or cancelled is refused (409).", type: "string", required: true },
  { key: "items", option: "--items <items>", name: "items", type: "object", required: true },
  { key: "billingAddress", option: "--billing-address <billing-address>", name: "billing_address", description: "An address of the platform address type (customers, https://schemas.revenexx.com/apps/customers/address/). The old flat shape (street, zip, city, country, …) and the storefront shape (companyName, contactName, postalCode, id) are accepted and stored as the type; an `id` becomes `source_address_id`; an invalid address is refused (400) naming the field. From submission on it carries `formatted` (the lines as printed) and `source_address_id`. Reads answer the type plus the old flat keys derived from it, until the storefront moves. Not correctable once the request is ordered (409).", type: "object", required: false },
  { key: "buyer", option: "--buyer <buyer>", name: "buyer", type: "object", required: false },
  { key: "channelId", option: "--channel-id <channel-id>", name: "channel_id", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "ISO 4217 code the line amounts are stated in. It travels with every question and every movement put to cost-centers; a cost centre or personal limit holding another currency refuses the submission (409, outcome `currency_mismatch`). Omit to be read in the record's own currency.", type: "string", required: false },
  { key: "customerOrderNumber", option: "--customer-order-number <customer-order-number>", name: "customer_order_number", type: "string", required: false },
  { key: "externalRef", option: "--external-ref <external-ref>", name: "external_ref", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", type: "object", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", type: "string", required: false },
  { key: "payment", option: "--payment <payment>", name: "payment", type: "object", required: false },
  { key: "senderCountry", option: "--sender-country <sender-country>", name: "sender_country", description: "The country the goods are sent from, ISO 3166-1 alpha-2 (DE). It decides what the frozen address lines print in capitals: a destination's capitalised fields when the request goes abroad, none at home. Omit it and the market's ship-from country counts, else the market code when it is a country's code (de, at); otherwise nothing but the country line is in capitals. Stored on the request as what it was submitted for, with the market; the order an approval places is handed it and placed in that market. Anything that is not a country's code is a 400.", type: "string", required: false },
  { key: "shipping", option: "--shipping <shipping>", name: "shipping", type: "object", required: false },
  { key: "shippingAddress", option: "--shipping-address <shipping-address>", name: "shipping_address", description: "An address of the platform address type (customers, https://schemas.revenexx.com/apps/customers/address/). The old flat shape (street, zip, city, country, …) and the storefront shape (companyName, contactName, postalCode, id) are accepted and stored as the type; an `id` becomes `source_address_id`; an invalid address is refused (400) naming the field. From submission on it carries `formatted` (the lines as printed) and `source_address_id`. Reads answer the type plus the old flat keys derived from it, until the storefront moves. Not correctable once the request is ordered (409).", type: "object", required: false },
  { key: "userData", option: "--user-data <user-data>", name: "user_data", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`submit`)
  .description(`Authoritative checkout submit — evaluate approval rules and create a direct Order, a Purchase Request, or block (409)`)
  .option(`--cart-id <cart-id>`, `Idempotency key — a re-submit for the same cart returns the existing PR/Order; a cart whose request was declined or cancelled is refused (409).`)
  .option(`--items <items>`, ``)
  .option(`--billing-address <billing-address>`, `An address of the platform address type (customers, https://schemas.revenexx.com/apps/customers/address/). The old flat shape (street, zip, city, country, …) and the storefront shape (companyName, contactName, postalCode, id) are accepted and stored as the type; an \`id\` becomes \`source_address_id\`; an invalid address is refused (400) naming the field. From submission on it carries \`formatted\` (the lines as printed) and \`source_address_id\`. Reads answer the type plus the old flat keys derived from it, until the storefront moves. Not correctable once the request is ordered (409).`)
  .option(`--buyer <buyer>`, ``)
  .option(`--channel-id <channel-id>`, ``)
  .option(`--contact-id <contact-id>`, ``)
  .option(`--currency <currency>`, `ISO 4217 code the line amounts are stated in. It travels with every question and every movement put to cost-centers; a cost centre or personal limit holding another currency refuses the submission (409, outcome \`currency_mismatch\`). Omit to be read in the record's own currency.`)
  .option(`--customer-order-number <customer-order-number>`, ``)
  .option(`--external-ref <external-ref>`, ``)
  .option(`--metadata <metadata>`, ``)
  .option(`--organization-id <organization-id>`, ``)
  .option(`--payment <payment>`, ``)
  .option(`--sender-country <sender-country>`, `The country the goods are sent from, ISO 3166-1 alpha-2 (DE). It decides what the frozen address lines print in capitals: a destination's capitalised fields when the request goes abroad, none at home. Omit it and the market's ship-from country counts, else the market code when it is a country's code (de, at); otherwise nothing but the country line is in capitals. Stored on the request as what it was submitted for, with the market; the order an approval places is handed it and placed in that market. Anything that is not a country's code is a 400.`)
  .option(`--shipping <shipping>`, ``)
  .option(`--shipping-address <shipping-address>`, `An address of the platform address type (customers, https://schemas.revenexx.com/apps/customers/address/). The old flat shape (street, zip, city, country, …) and the storefront shape (companyName, contactName, postalCode, id) are accepted and stored as the type; an \`id\` becomes \`source_address_id\`; an invalid address is refused (400) naming the field. From submission on it carries \`formatted\` (the lines as printed) and \`source_address_id\`. Reads answer the type plus the old flat keys derived from it, until the storefront moves. Not correctable once the request is ordered (409).`)
  .option(`--user-data <user-data>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { cartId, items, billingAddress, buyer, channelId, contactId, currency, customerOrderNumber, externalRef, metadata, organizationId, payment, senderCountry, shipping, shippingAddress, userData, idempotencyKey } = await promptForMissing(
          _options,
          submitSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/submit";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (billingAddress !== undefined) {
          _payload["billing_address"] = resolveBodyParam(billingAddress);
        }
        if (buyer !== undefined) {
          _payload["buyer"] = resolveBodyParam(buyer);
        }
        if (cartId !== undefined) {
          _payload["cart_id"] = cartId;
        }
        if (channelId !== undefined) {
          _payload["channel_id"] = channelId;
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (customerOrderNumber !== undefined) {
          _payload["customer_order_number"] = customerOrderNumber;
        }
        if (externalRef !== undefined) {
          _payload["external_ref"] = externalRef;
        }
        if (items !== undefined) {
          _payload["items"] = resolveBodyParam(items);
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (payment !== undefined) {
          _payload["payment"] = resolveBodyParam(payment);
        }
        if (senderCountry !== undefined) {
          _payload["sender_country"] = senderCountry;
        }
        if (shipping !== undefined) {
          _payload["shipping"] = resolveBodyParam(shipping);
        }
        if (shippingAddress !== undefined) {
          _payload["shipping_address"] = resolveBodyParam(shippingAddress);
        }
        if (userData !== undefined) {
          _payload["user_data"] = resolveBodyParam(userData);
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
registerPromptSpecs(procurement.commands.at(-1)!, submitSpecs, { method: "post" });
const submitCartSpecs: PromptSpec[] = [
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "The cart to check out. It must be active (409 `cart_not_active` otherwise); a re-submit answers the order or request already made for it.", type: "string", required: true },
  { key: "costCenterId", option: "--cost-center-id <cost-center-id>", name: "cost_center_id", description: "The cost centre every line books to. A cart line names none, so without one no budget moves.", type: "string", required: false },
  { key: "customerOrderNumber", option: "--customer-order-number <customer-order-number>", name: "customer_order_number", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
procurement
  .command(`submit-cart`)
  .description(`Check out a stored cart by id — read it from carts and submit it as /procurement/submit does, then mark the cart ordered once an Order exists`)
  .option(`--cart-id <cart-id>`, `The cart to check out. It must be active (409 \`cart_not_active\` otherwise); a re-submit answers the order or request already made for it.`)
  .option(`--cost-center-id <cost-center-id>`, `The cost centre every line books to. A cart line names none, so without one no budget moves.`)
  .option(`--customer-order-number <customer-order-number>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { cartId, costCenterId, customerOrderNumber, idempotencyKey } = await promptForMissing(
          _options,
          submitCartSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/submit-cart";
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
        if (costCenterId !== undefined) {
          _payload["cost_center_id"] = costCenterId;
        }
        if (customerOrderNumber !== undefined) {
          _payload["customer_order_number"] = customerOrderNumber;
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
registerPromptSpecs(procurement.commands.at(-1)!, submitCartSpecs, { method: "post" });
const vocabulariesListSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
procurement
  .command(`vocabularies-list`)
  .description(`List the enums this app publishes, by name and title, without their values`)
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
        const _apiPath = "\/procurement\/vocabularies";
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
registerPromptSpecs(procurement.commands.at(-1)!, vocabulariesListSpecs, { method: "get" });
const vocabulariesGetSpecs: PromptSpec[] = [
  { key: "name", option: "--name <name>", name: "name", description: "Which vocabulary to read — the part after the dot in `procurement.<name>`.", type: "string", required: true, enum: ["approval-statuses","approver-types","budget-release-scopes","budget-release-statuses","direct-order-statuses","event-names","item-types","request-statuses","rule-conditions","rule-effects"], resource: { listPath: "/procurement/vocabularies", hasLimit: false } },
];
procurement
  .command(`vocabularies-get`)
  .description(`Read one vocabulary — every permitted value in constraint order, with its title and badge tone; 404 for a name that is not one`)
  .option(`--name <name>`, `Which vocabulary to read — the part after the dot in \`procurement.<name>\`.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { name } = await promptForMissing(
          _options,
          vocabulariesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/procurement\/vocabularies\/{name}".replace("{name}", encodeURIComponent(simpleValue(name, false, false)));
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
registerPromptSpecs(procurement.commands.at(-1)!, vocabulariesGetSpecs, { method: "get" });
