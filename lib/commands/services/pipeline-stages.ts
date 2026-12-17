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

export const pipelineStages = commandGroup("pipeline-stages")
  .description(
    commandDescriptions["pipelineStages"] ??
      `The stages of a pipeline: add, change, switch off and reorder. Only Cockpit users.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const createSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The pipeline.", type: "string", required: true },
  { key: "name", option: "--name <name>", name: "name", description: "The name.", type: "string", required: true },
  { key: "probability", option: "--probability <probability>", name: "probability", description: "Percent; fixed at 100 for won and 0 for lost.", type: "integer", required: true },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Names per language.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Order among the open stages.", type: "integer", required: false },
  { key: "reachedBy", option: "--reached-by <reached-by>", name: "reached_by", description: "The fact that moves an opportunity here; at most one stage per fact.", type: "string", required: false, enum: ["quote_sent","quote_accepted","order_placed"] },
  { key: "staleAfterDays", option: "--stale-after-days <stale-after-days>", name: "stale_after_days", description: "Overrides the pipeline's stuck days.", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelineStages
  .command(`create`)
  .description(`Adds an open stage before the won and lost stage. A pipeline keeps exactly one won and one lost stage.`)
  .option(`--id <id>`, `The pipeline.`)
  .option(`--name <name>`, `The name.`)
  .option(`--probability <probability>`, `Percent; fixed at 100 for won and 0 for lost.`, parseInteger)
  .option(`--labels <labels>`, `Names per language.`)
  .option(`--position <position>`, `Order among the open stages.`, parseInteger)
  .option(`--reached-by <reached-by>`, `The fact that moves an opportunity here; at most one stage per fact.`)
  .option(`--stale-after-days <stale-after-days>`, `Overrides the pipeline's stuck days.`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, name, probability, labels, position, reachedBy, staleAfterDays, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/pipelines\/{id}\/stages".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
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
        if (probability !== undefined) {
          _payload["probability"] = probability;
        }
        if (reachedBy !== undefined) {
          _payload["reached_by"] = reachedBy;
        }
        if (staleAfterDays !== undefined) {
          _payload["stale_after_days"] = staleAfterDays;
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
registerPromptSpecs(pipelineStages.commands.at(-1)!, createSpecs, { method: "post" });
const orderSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The pipeline.", type: "string", required: true },
  { key: "stageIds", option: "--stage-ids [stage-ids...]", name: "stage_ids", description: "The open stages in their new order.", type: "array", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelineStages
  .command(`order`)
  .description(`Takes every open stage of the pipeline once, in the new order. Won and lost stay after them.`)
  .option(`--id <id>`, `The pipeline.`)
  .option(`--stage-ids [stage-ids...]`, `The open stages in their new order.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, stageIds, idempotencyKey } = await promptForMissing(
          _options,
          orderSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/pipelines\/{id}\/stages\/order".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (stageIds !== undefined) {
          _payload["stage_ids"] = stageIds;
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
registerPromptSpecs(pipelineStages.commands.at(-1)!, orderSpecs, { method: "post" });
const deleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The pipeline.", type: "string", required: true },
  { key: "stageId", option: "--stage-id <stage-id>", name: "stage_id", description: "The stage.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelineStages
  .command(`delete`)
  .description(`Deletes an open stage no opportunity and no history row names. Otherwise it is switched off.`)
  .option(`--id <id>`, `The pipeline.`)
  .option(`--stage-id <stage-id>`, `The stage.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, stageId, idempotencyKey } = await promptForMissing(
          _options,
          deleteSpecs,
          _command,
        );
        await confirmDestructive(`pipeline-stages delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/pipelines\/{id}\/stages\/{stage_id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false))).replace("{stage_id}", encodeURIComponent(simpleValue(stageId, false, false)));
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
registerPromptSpecs(pipelineStages.commands.at(-1)!, deleteSpecs, { method: "delete", destructive: true });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The pipeline.", type: "string", required: true },
  { key: "stageId", option: "--stage-id <stage-id>", name: "stage_id", description: "The stage.", type: "string", required: true },
  { key: "active", option: "--active <active>", name: "active", description: "Switch it on or off.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Names per language.", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "The name.", type: "string", required: false },
  { key: "probability", option: "--probability <probability>", name: "probability", description: "Percent; fixed at 100 for won and 0 for lost.", type: "integer", required: false },
  { key: "reachedBy", option: "--reached-by <reached-by>", name: "reached_by", description: "The fact that moves an opportunity here; at most one stage per fact.", type: "string", required: false, enum: ["quote_sent","quote_accepted","order_placed"] },
  { key: "staleAfterDays", option: "--stale-after-days <stale-after-days>", name: "stale_after_days", description: "Overrides the pipeline's stuck days.", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pipelineStages
  .command(`update`)
  .description(`Changes a stage's name, probability, fact, stuck days or active flag. A changed probability applies to the open opportunities in the stage; their history keeps the probability at entry. Won and lost keep their probability and cannot be switched off.`)
  .option(`--id <id>`, `The pipeline.`)
  .option(`--stage-id <stage-id>`, `The stage.`)
  .option(
    `--active [value]`,
    `Switch it on or off.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Names per language.`)
  .option(`--name <name>`, `The name.`)
  .option(`--probability <probability>`, `Percent; fixed at 100 for won and 0 for lost.`, parseInteger)
  .option(`--reached-by <reached-by>`, `The fact that moves an opportunity here; at most one stage per fact.`)
  .option(`--stale-after-days <stale-after-days>`, `Overrides the pipeline's stuck days.`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, stageId, active, labels, name, probability, reachedBy, staleAfterDays, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/pipelines\/{id}\/stages\/{stage_id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false))).replace("{stage_id}", encodeURIComponent(simpleValue(stageId, false, false)));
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
        if (labels !== undefined) {
          _payload["labels"] = resolveBodyParam(labels);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (probability !== undefined) {
          _payload["probability"] = probability;
        }
        if (reachedBy !== undefined) {
          _payload["reached_by"] = reachedBy;
        }
        if (staleAfterDays !== undefined) {
          _payload["stale_after_days"] = staleAfterDays;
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
registerPromptSpecs(pipelineStages.commands.at(-1)!, updateSpecs, { method: "put" });
