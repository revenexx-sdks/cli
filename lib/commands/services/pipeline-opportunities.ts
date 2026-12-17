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

export const pipelineOpportunities = commandGroup("pipeline-opportunities")
  .description(
    commandDescriptions["pipelineOpportunities"] ??
      `Opportunities: expected business with a value in its currency, an owner and a stage history; moving, winning, losing and reopening; quote links; products of interest; the trash.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const listSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as column.asc or column.desc.", type: "string", required: false, enum: ["expected_close_on.asc","expected_close_on.desc","created_at.asc","created_at.desc","updated_at.asc","updated_at.desc","stage_changed_at.asc","stage_changed_at.desc","value.asc","value.desc","number.asc","number.desc"] },
  { key: "pipelineId", option: "--pipeline-id <pipeline-id>", name: "pipeline_id", description: "Only this pipeline.", type: "string", required: false },
  { key: "stageId", option: "--stage-id <stage-id>", name: "stage_id", description: "Only this stage.", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", description: "Only this status.", type: "string", required: false, enum: ["open","won","lost"] },
  { key: "owner", option: "--owner <owner>", name: "owner", description: "Only this owner.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "Only this customer.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "Only this person.", type: "string", required: false },
  { key: "queue", option: "--queue <queue>", name: "queue", description: "A queue.", type: "string", required: false, enum: ["open","closing_this_month","overdue","stuck","needs_attention","unassigned","owner_inactive","won","lost","trash"] },
  { key: "closeFrom", option: "--close-from <close-from>", name: "close_from", description: "Expected close on or after.", type: "string", required: false },
  { key: "closeTo", option: "--close-to <close-to>", name: "close_to", description: "Expected close on or before.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
pipelineOpportunities
  .command(`list`)
  .description(`The opportunities the caller reaches: a sales user those they own and those of customers in the scope of their read right; a Cockpit user all. Queues: open, closing_this_month, overdue, stuck, needs_attention, unassigned, owner_inactive, won, lost, trash (trash needs the delete right).`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as column.asc or column.desc.`)
  .option(`--pipeline-id <pipeline-id>`, `Only this pipeline.`)
  .option(`--stage-id <stage-id>`, `Only this stage.`)
  .option(`--status <status>`, `Only this status.`)
  .option(`--owner <owner>`, `Only this owner.`)
  .option(`--organization-id <organization-id>`, `Only this customer.`)
  .option(`--contact-id <contact-id>`, `Only this person.`)
  .option(`--queue <queue>`, `A queue.`)
  .option(`--close-from <close-from>`, `Expected close on or after.`)
  .option(`--close-to <close-to>`, `Expected close on or before.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, pipelineId, stageId, status, owner, organizationId, contactId, queue, closeFrom, closeTo, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/opportunities";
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
        if (pipelineId !== undefined) {
          appendQuery(_query, "pipeline_id", pipelineId, "form", true, false);
        }
        if (stageId !== undefined) {
          appendQuery(_query, "stage_id", stageId, "form", true, false);
        }
        if (status !== undefined) {
          appendQuery(_query, "status", status, "form", true, false);
        }
        if (owner !== undefined) {
          appendQuery(_query, "owner", owner, "form", true, false);
        }
        if (organizationId !== undefined) {
          appendQuery(_query, "organization_id", organizationId, "form", true, false);
        }
        if (contactId !== undefined) {
          appendQuery(_query, "contact_id", contactId, "form", true, false);
        }
        if (queue !== undefined) {
          appendQuery(_query, "queue", queue, "form", true, false);
        }
        if (closeFrom !== undefined) {
          appendQuery(_query, "close_from", closeFrom, "form", true, false);
        }
        if (closeTo !== undefined) {
          appendQuery(_query, "close_to", closeTo, "form", true, false);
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
registerPromptSpecs(pipelineOpportunities.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "title", option: "--title <title>", name: "title", description: "What might be sold.", type: "string", required: true },
  { key: "clientId", option: "--client-id <client-id>", name: "client_id", description: "A UUID the device made.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The person; their customer is taken when none is named.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "ISO 4217; default the pipeline's.", type: "string", required: false },
  { key: "estimate", option: "--estimate <estimate>", name: "estimate", description: "The estimated value.", type: "number", required: false },
  { key: "expectedCloseOn", option: "--expected-close-on <expected-close-on>", name: "expected_close_on", description: "Expected close date.", type: "string", required: false },
  { key: "nextStep", option: "--next-step <next-step>", name: "next_step", description: "The next step.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The customer; or name a person.", type: "string", required: false },
  { key: "owner", option: "--owner <owner>", name: "owner", description: "The owner; default the caller.", type: "string", required: false },
  { key: "ownerName", option: "--owner-name <owner-name>", name: "owner_name", description: "The owner's name.", type: "string", required: false },
  { key: "pipelineId", option: "--pipeline-id <pipeline-id>", name: "pipeline_id", description: "The pipeline; default the default pipeline.", type: "string", required: false },
  { key: "source", option: "--source <source>", name: "source", description: "Where it came from, free text.", type: "string", required: false },
  { key: "stageId", option: "--stage-id <stage-id>", name: "stage_id", description: "An open stage of it; default its first.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelineOpportunities
  .command(`create`)
  .description(`Creates an open opportunity for a customer in the caller's scope, or for a person. The caller owns it; naming another owner needs the assign right. The probability is the stage's. With client_id, a repeat by the same person answers the existing opportunity with 200. Files one line in the customer's timeline and moves the person's funnel stage to opportunity, never backwards.`)
  .option(`--title <title>`, `What might be sold.`)
  .option(`--client-id <client-id>`, `A UUID the device made.`)
  .option(`--contact-id <contact-id>`, `The person; their customer is taken when none is named.`)
  .option(`--currency <currency>`, `ISO 4217; default the pipeline's.`)
  .option(`--estimate <estimate>`, `The estimated value.`, parseNumber)
  .option(`--expected-close-on <expected-close-on>`, `Expected close date.`)
  .option(`--next-step <next-step>`, `The next step.`)
  .option(`--organization-id <organization-id>`, `The customer; or name a person.`)
  .option(`--owner <owner>`, `The owner; default the caller.`)
  .option(`--owner-name <owner-name>`, `The owner's name.`)
  .option(`--pipeline-id <pipeline-id>`, `The pipeline; default the default pipeline.`)
  .option(`--source <source>`, `Where it came from, free text.`)
  .option(`--stage-id <stage-id>`, `An open stage of it; default its first.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { title, clientId, contactId, currency, estimate, expectedCloseOn, nextStep, organizationId, owner, ownerName, pipelineId, source, stageId, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/opportunities";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (clientId !== undefined) {
          _payload["client_id"] = clientId;
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (estimate !== undefined) {
          _payload["estimate"] = estimate;
        }
        if (expectedCloseOn !== undefined) {
          _payload["expected_close_on"] = expectedCloseOn;
        }
        if (nextStep !== undefined) {
          _payload["next_step"] = nextStep;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (owner !== undefined) {
          _payload["owner"] = owner;
        }
        if (ownerName !== undefined) {
          _payload["owner_name"] = ownerName;
        }
        if (pipelineId !== undefined) {
          _payload["pipeline_id"] = pipelineId;
        }
        if (source !== undefined) {
          _payload["source"] = source;
        }
        if (stageId !== undefined) {
          _payload["stage_id"] = stageId;
        }
        if (title !== undefined) {
          _payload["title"] = title;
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
registerPromptSpecs(pipelineOpportunities.commands.at(-1)!, createSpecs, { method: "post" });
const deleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The opportunity.", type: "string", required: true, resource: { listPath: "/pipeline/opportunities", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelineOpportunities
  .command(`delete`)
  .description(`Moves it to the trash: it leaves every list, board and figure, and can be restored.`)
  .option(`--id <id>`, `The opportunity.`)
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
        await confirmDestructive(`pipeline-opportunities delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/opportunities\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(pipelineOpportunities.commands.at(-1)!, deleteSpecs, { method: "delete", destructive: true });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The opportunity.", type: "string", required: true, resource: { listPath: "/pipeline/opportunities", hasLimit: true } },
];
pipelineOpportunities
  .command(`get`)
  .description(`One opportunity in reach with its interests and linked quotes; outside the scope it does not exist (404).`)
  .option(`--id <id>`, `The opportunity.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/opportunities\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(pipelineOpportunities.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The opportunity.", type: "string", required: true, resource: { listPath: "/pipeline/opportunities", hasLimit: true } },
  { key: "baseVersion", option: "--base-version <base-version>", name: "base_version", description: "The version this change was based on; an outdated one answers 409 version_conflict with the opportunity as it is. Without it the change applies to the opportunity as it is now.", type: "integer", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The person; their customer is taken when none is named.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "ISO 4217; default the pipeline's.", type: "string", required: false },
  { key: "estimate", option: "--estimate <estimate>", name: "estimate", description: "The estimated value.", type: "number", required: false },
  { key: "expectedCloseOn", option: "--expected-close-on <expected-close-on>", name: "expected_close_on", description: "Expected close date.", type: "string", required: false },
  { key: "nextStep", option: "--next-step <next-step>", name: "next_step", description: "The next step.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The customer; or name a person.", type: "string", required: false },
  { key: "pipelineId", option: "--pipeline-id <pipeline-id>", name: "pipeline_id", description: "The pipeline; default the default pipeline.", type: "string", required: false },
  { key: "source", option: "--source <source>", name: "source", description: "Where it came from, free text.", type: "string", required: false },
  { key: "stageId", option: "--stage-id <stage-id>", name: "stage_id", description: "An open stage of it; default its first.", type: "string", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "What might be sold.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelineOpportunities
  .command(`update`)
  .description(`Changes the title, estimate, currency, expected close date, next step or source, based on a version. A won or lost opportunity changes only its next step. The probability, the owner and the stage change elsewhere.`)
  .option(`--id <id>`, `The opportunity.`)
  .option(`--base-version <base-version>`, `The version this change was based on; an outdated one answers 409 version_conflict with the opportunity as it is. Without it the change applies to the opportunity as it is now.`, parseInteger)
  .option(`--contact-id <contact-id>`, `The person; their customer is taken when none is named.`)
  .option(`--currency <currency>`, `ISO 4217; default the pipeline's.`)
  .option(`--estimate <estimate>`, `The estimated value.`, parseNumber)
  .option(`--expected-close-on <expected-close-on>`, `Expected close date.`)
  .option(`--next-step <next-step>`, `The next step.`)
  .option(`--organization-id <organization-id>`, `The customer; or name a person.`)
  .option(`--pipeline-id <pipeline-id>`, `The pipeline; default the default pipeline.`)
  .option(`--source <source>`, `Where it came from, free text.`)
  .option(`--stage-id <stage-id>`, `An open stage of it; default its first.`)
  .option(`--title <title>`, `What might be sold.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, baseVersion, contactId, currency, estimate, expectedCloseOn, nextStep, organizationId, pipelineId, source, stageId, title, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/opportunities\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (baseVersion !== undefined) {
          _payload["base_version"] = baseVersion;
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (estimate !== undefined) {
          _payload["estimate"] = estimate;
        }
        if (expectedCloseOn !== undefined) {
          _payload["expected_close_on"] = expectedCloseOn;
        }
        if (nextStep !== undefined) {
          _payload["next_step"] = nextStep;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (pipelineId !== undefined) {
          _payload["pipeline_id"] = pipelineId;
        }
        if (source !== undefined) {
          _payload["source"] = source;
        }
        if (stageId !== undefined) {
          _payload["stage_id"] = stageId;
        }
        if (title !== undefined) {
          _payload["title"] = title;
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
registerPromptSpecs(pipelineOpportunities.commands.at(-1)!, updateSpecs, { method: "put" });
const assignSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The opportunity.", type: "string", required: true, resource: { listPath: "/pipeline/opportunities", hasLimit: true } },
  { key: "owner", option: "--owner <owner>", name: "owner", description: "The new owner.", type: "string", required: true },
  { key: "baseVersion", option: "--base-version <base-version>", name: "base_version", description: "The version this change was based on; an outdated one answers 409 version_conflict with the opportunity as it is. Without it the change applies to the opportunity as it is now.", type: "integer", required: false },
  { key: "ownerName", option: "--owner-name <owner-name>", name: "owner_name", description: "Their name.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelineOpportunities
  .command(`assign`)
  .description(`Sets the owner (or null for nobody), takes it out of the queue owner inactive and tells the new owner when somebody else gave it. Publishes opportunity.owner_changed.`)
  .option(`--id <id>`, `The opportunity.`)
  .option(`--owner <owner>`, `The new owner.`)
  .option(`--base-version <base-version>`, `The version this change was based on; an outdated one answers 409 version_conflict with the opportunity as it is. Without it the change applies to the opportunity as it is now.`, parseInteger)
  .option(`--owner-name <owner-name>`, `Their name.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, owner, baseVersion, ownerName, idempotencyKey } = await promptForMissing(
          _options,
          assignSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/opportunities\/{id}\/assign".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (baseVersion !== undefined) {
          _payload["base_version"] = baseVersion;
        }
        if (owner !== undefined) {
          _payload["owner"] = owner;
        }
        if (ownerName !== undefined) {
          _payload["owner_name"] = ownerName;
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
registerPromptSpecs(pipelineOpportunities.commands.at(-1)!, assignSpecs, { method: "post" });
const historySpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The opportunity.", type: "string", required: true, resource: { listPath: "/pipeline/opportunities", hasLimit: true } },
];
pipelineOpportunities
  .command(`history`)
  .description(`Every stage entered, in time order: from, to, when, who or automation, why, the value, currency and probability at entry, and the days in the stage.`)
  .option(`--id <id>`, `The opportunity.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          historySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/opportunities\/{id}\/history".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(pipelineOpportunities.commands.at(-1)!, historySpecs, { method: "get" });
const interestsSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The opportunity.", type: "string", required: true, resource: { listPath: "/pipeline/opportunities", hasLimit: true } },
];
pipelineOpportunities
  .command(`interests`)
  .description(`The unpriced list of products or categories with a quantity, and the opportunity's version to save it against.`)
  .option(`--id <id>`, `The opportunity.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          interestsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/opportunities\/{id}\/interests".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(pipelineOpportunities.commands.at(-1)!, interestsSpecs, { method: "get" });
const interestsSaveSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The opportunity.", type: "string", required: true, resource: { listPath: "/pipeline/opportunities", hasLimit: true } },
  { key: "items", option: "--items <items>", name: "items", description: "The whole list.", type: "object", required: true },
  { key: "baseVersion", option: "--base-version <base-version>", name: "base_version", description: "The version this change was based on; an outdated one answers 409 version_conflict with the opportunity as it is. Without it the change applies to the opportunity as it is now.", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelineOpportunities
  .command(`interests-save`)
  .description(`Replaces the list (at most 100): each names a product or a category with a positive quantity, never a price. The list never changes the value.`)
  .option(`--id <id>`, `The opportunity.`)
  .option(`--items <items>`, `The whole list.`)
  .option(`--base-version <base-version>`, `The version this change was based on; an outdated one answers 409 version_conflict with the opportunity as it is. Without it the change applies to the opportunity as it is now.`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, items, baseVersion, idempotencyKey } = await promptForMissing(
          _options,
          interestsSaveSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/opportunities\/{id}\/interests".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (baseVersion !== undefined) {
          _payload["base_version"] = baseVersion;
        }
        if (items !== undefined) {
          _payload["items"] = resolveBodyParam(items);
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
registerPromptSpecs(pipelineOpportunities.commands.at(-1)!, interestsSaveSpecs, { method: "put" });
const loseSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The opportunity.", type: "string", required: true, resource: { listPath: "/pipeline/opportunities", hasLimit: true } },
  { key: "baseVersion", option: "--base-version <base-version>", name: "base_version", description: "The version this change was based on; an outdated one answers 409 version_conflict with the opportunity as it is. Without it the change applies to the opportunity as it is now.", type: "integer", required: false },
  { key: "lostNote", option: "--lost-note <lost-note>", name: "lost_note", description: "A note.", type: "string", required: false },
  { key: "lostReason", option: "--lost-reason <lost-reason>", name: "lost_reason", description: "A code of the loss reasons.", type: "string", required: false },
  { key: "stageId", option: "--stage-id <stage-id>", name: "stage_id", description: "The target stage.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelineOpportunities
  .command(`lose`)
  .description(`Puts it in its pipeline's lost stage with a reason from the list (required while the tenant asks for one) and a note. A lost one is answered unchanged.`)
  .option(`--id <id>`, `The opportunity.`)
  .option(`--base-version <base-version>`, `The version this change was based on; an outdated one answers 409 version_conflict with the opportunity as it is. Without it the change applies to the opportunity as it is now.`, parseInteger)
  .option(`--lost-note <lost-note>`, `A note.`)
  .option(`--lost-reason <lost-reason>`, `A code of the loss reasons.`)
  .option(`--stage-id <stage-id>`, `The target stage.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, baseVersion, lostNote, lostReason, stageId, idempotencyKey } = await promptForMissing(
          _options,
          loseSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/opportunities\/{id}\/lose".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (baseVersion !== undefined) {
          _payload["base_version"] = baseVersion;
        }
        if (lostNote !== undefined) {
          _payload["lost_note"] = lostNote;
        }
        if (lostReason !== undefined) {
          _payload["lost_reason"] = lostReason;
        }
        if (stageId !== undefined) {
          _payload["stage_id"] = stageId;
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
registerPromptSpecs(pipelineOpportunities.commands.at(-1)!, loseSpecs, { method: "post" });
const moveSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The opportunity.", type: "string", required: true, resource: { listPath: "/pipeline/opportunities", hasLimit: true } },
  { key: "stageId", option: "--stage-id <stage-id>", name: "stage_id", description: "The target stage.", type: "string", required: true },
  { key: "baseVersion", option: "--base-version <base-version>", name: "base_version", description: "The version this change was based on; an outdated one answers 409 version_conflict with the opportunity as it is. Without it the change applies to the opportunity as it is now.", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelineOpportunities
  .command(`move`)
  .description(`Moves an open opportunity between open stages, forward or back, also into another pipeline (cause pipeline_changed). A move never closes: won and lost go through win and lose. A move to the stage it stands in changes nothing.`)
  .option(`--id <id>`, `The opportunity.`)
  .option(`--stage-id <stage-id>`, `The target stage.`)
  .option(`--base-version <base-version>`, `The version this change was based on; an outdated one answers 409 version_conflict with the opportunity as it is. Without it the change applies to the opportunity as it is now.`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, stageId, baseVersion, idempotencyKey } = await promptForMissing(
          _options,
          moveSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/opportunities\/{id}\/move".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (baseVersion !== undefined) {
          _payload["base_version"] = baseVersion;
        }
        if (stageId !== undefined) {
          _payload["stage_id"] = stageId;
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
registerPromptSpecs(pipelineOpportunities.commands.at(-1)!, moveSpecs, { method: "post" });
const quotesSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The opportunity.", type: "string", required: true, resource: { listPath: "/pipeline/opportunities", hasLimit: true } },
];
pipelineOpportunities
  .command(`quotes`)
  .description(`The linked quotes with their number, status, total under the pipeline's value basis, currency, validity and which is primary.`)
  .option(`--id <id>`, `The opportunity.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          quotesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/opportunities\/{id}\/quotes".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(pipelineOpportunities.commands.at(-1)!, quotesSpecs, { method: "get" });
const quoteLinkSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The opportunity.", type: "string", required: true, resource: { listPath: "/pipeline/opportunities", hasLimit: true } },
  { key: "quoteId", option: "--quote-id <quote-id>", name: "quote_id", description: "The quote.", type: "string", required: true },
  { key: "baseVersion", option: "--base-version <base-version>", name: "base_version", description: "The version this change was based on; an outdated one answers 409 version_conflict with the opportunity as it is. Without it the change applies to the opportunity as it is now.", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelineOpportunities
  .command(`quote-link`)
  .description(`Links a quote of the same customer (or, for a person alone, the same person) that the caller can read. A quote belongs to at most one opportunity. The first link is primary. Clears the flag quote_ended.`)
  .option(`--id <id>`, `The opportunity.`)
  .option(`--quote-id <quote-id>`, `The quote.`)
  .option(`--base-version <base-version>`, `The version this change was based on; an outdated one answers 409 version_conflict with the opportunity as it is. Without it the change applies to the opportunity as it is now.`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, quoteId, baseVersion, idempotencyKey } = await promptForMissing(
          _options,
          quoteLinkSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/opportunities\/{id}\/quotes".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (baseVersion !== undefined) {
          _payload["base_version"] = baseVersion;
        }
        if (quoteId !== undefined) {
          _payload["quote_id"] = quoteId;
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
registerPromptSpecs(pipelineOpportunities.commands.at(-1)!, quoteLinkSpecs, { method: "post" });
const quoteUnlinkSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The opportunity.", type: "string", required: true, resource: { listPath: "/pipeline/opportunities", hasLimit: true } },
  { key: "quoteId", option: "--quote-id <quote-id>", name: "quote_id", description: "The quote.", type: "string", required: true, resource: { listPath: "/pipeline/opportunities/{id}/quotes", hasLimit: false } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelineOpportunities
  .command(`quote-unlink`)
  .description(`Removes the link. Unlinking the primary quote makes the most recently sent open one primary; with no quote left the value is the estimate.`)
  .option(`--id <id>`, `The opportunity.`)
  .option(`--quote-id <quote-id>`, `The quote.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, quoteId, idempotencyKey } = await promptForMissing(
          _options,
          quoteUnlinkSpecs,
          _command,
        );
        await confirmDestructive(`pipeline-opportunities quote-unlink`);
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/opportunities\/{id}\/quotes\/{quote_id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false))).replace("{quote_id}", encodeURIComponent(simpleValue(quoteId, false, false)));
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
registerPromptSpecs(pipelineOpportunities.commands.at(-1)!, quoteUnlinkSpecs, { method: "delete", destructive: true });
const quotePrimarySpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The opportunity.", type: "string", required: true, resource: { listPath: "/pipeline/opportunities", hasLimit: true } },
  { key: "quoteId", option: "--quote-id <quote-id>", name: "quote_id", description: "The quote.", type: "string", required: true, resource: { listPath: "/pipeline/opportunities/{id}/quotes", hasLimit: false } },
  { key: "baseVersion", option: "--base-version <base-version>", name: "base_version", description: "The version this change was based on; an outdated one answers 409 version_conflict with the opportunity as it is. Without it the change applies to the opportunity as it is now.", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelineOpportunities
  .command(`quote-primary`)
  .description(`Makes the linked quote primary; the value follows it.`)
  .option(`--id <id>`, `The opportunity.`)
  .option(`--quote-id <quote-id>`, `The quote.`)
  .option(`--base-version <base-version>`, `The version this change was based on; an outdated one answers 409 version_conflict with the opportunity as it is. Without it the change applies to the opportunity as it is now.`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, quoteId, baseVersion, idempotencyKey } = await promptForMissing(
          _options,
          quotePrimarySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/opportunities\/{id}\/quotes\/{quote_id}\/primary".replace("{id}", encodeURIComponent(simpleValue(id, false, false))).replace("{quote_id}", encodeURIComponent(simpleValue(quoteId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (baseVersion !== undefined) {
          _payload["base_version"] = baseVersion;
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
registerPromptSpecs(pipelineOpportunities.commands.at(-1)!, quotePrimarySpecs, { method: "post" });
const reopenSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The opportunity.", type: "string", required: true, resource: { listPath: "/pipeline/opportunities", hasLimit: true } },
  { key: "baseVersion", option: "--base-version <base-version>", name: "base_version", description: "The version this change was based on; an outdated one answers 409 version_conflict with the opportunity as it is. Without it the change applies to the opportunity as it is now.", type: "integer", required: false },
  { key: "stageId", option: "--stage-id <stage-id>", name: "stage_id", description: "An open stage of its pipeline.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelineOpportunities
  .command(`reopen`)
  .description(`Opens it again in the stage it was closed from, or in the open stage named. An open one is answered unchanged.`)
  .option(`--id <id>`, `The opportunity.`)
  .option(`--base-version <base-version>`, `The version this change was based on; an outdated one answers 409 version_conflict with the opportunity as it is. Without it the change applies to the opportunity as it is now.`, parseInteger)
  .option(`--stage-id <stage-id>`, `An open stage of its pipeline.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, baseVersion, stageId, idempotencyKey } = await promptForMissing(
          _options,
          reopenSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/opportunities\/{id}\/reopen".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (baseVersion !== undefined) {
          _payload["base_version"] = baseVersion;
        }
        if (stageId !== undefined) {
          _payload["stage_id"] = stageId;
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
registerPromptSpecs(pipelineOpportunities.commands.at(-1)!, reopenSpecs, { method: "post" });
const restoreSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The opportunity.", type: "string", required: true, resource: { listPath: "/pipeline/opportunities", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelineOpportunities
  .command(`restore`)
  .description(`Brings it back into its stage with its history, interests and linked quotes.`)
  .option(`--id <id>`, `The opportunity.`)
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
        const _apiPath = "\/pipeline\/opportunities\/{id}\/restore".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(pipelineOpportunities.commands.at(-1)!, restoreSpecs, { method: "post" });
const winSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The opportunity.", type: "string", required: true, resource: { listPath: "/pipeline/opportunities", hasLimit: true } },
  { key: "baseVersion", option: "--base-version <base-version>", name: "base_version", description: "The version this change was based on; an outdated one answers 409 version_conflict with the opportunity as it is. Without it the change applies to the opportunity as it is now.", type: "integer", required: false },
  { key: "stageId", option: "--stage-id <stage-id>", name: "stage_id", description: "The target stage.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelineOpportunities
  .command(`win`)
  .description(`Puts it in its pipeline's won stage, whatever the won rule, with the cause manual. A won one is answered unchanged. Files a timeline line, moves the person's funnel stage to customer, publishes opportunity.won.`)
  .option(`--id <id>`, `The opportunity.`)
  .option(`--base-version <base-version>`, `The version this change was based on; an outdated one answers 409 version_conflict with the opportunity as it is. Without it the change applies to the opportunity as it is now.`, parseInteger)
  .option(`--stage-id <stage-id>`, `The target stage.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, baseVersion, stageId, idempotencyKey } = await promptForMissing(
          _options,
          winSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/opportunities\/{id}\/win".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (baseVersion !== undefined) {
          _payload["base_version"] = baseVersion;
        }
        if (stageId !== undefined) {
          _payload["stage_id"] = stageId;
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
registerPromptSpecs(pipelineOpportunities.commands.at(-1)!, winSpecs, { method: "post" });
