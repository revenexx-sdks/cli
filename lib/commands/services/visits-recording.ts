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

export const visitsRecording = commandGroup("visits-recording")
  .description(
    commandDescriptions["visitsRecording"] ??
      `The recording switches — check-in, coordinates, visit times, retention — and switching one off with a choice for the recorded data.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const listSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
visitsRecording
  .command(`list`)
  .description(`The tenant's one recording policy, created with the defaults on first read.`)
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
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/recording-policies";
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
registerPromptSpecs(visitsRecording.commands.at(-1)!, listSpecs, { method: "get" });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The policy.", type: "string", required: true, resource: { listPath: "/visits/recording-policies", hasLimit: false } },
];
visitsRecording
  .command(`get`)
  .description(`The one policy.`)
  .option(`--id <id>`, `The policy.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/recording-policies\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(visitsRecording.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The policy.", type: "string", required: true, resource: { listPath: "/visits/recording-policies", hasLimit: false } },
  { key: "changedBy", option: "--changed-by <changed-by>", name: "changed_by", description: "Ignored.", type: "string", required: false },
  { key: "checkIn", option: "--check-in <check-in>", name: "check_in", description: "Check-in.", type: "string", required: false, enum: ["off","time","location"] },
  { key: "onSwitchOff", option: "--on-switch-off <on-switch-off>", name: "on_switch_off", description: "What happens to recorded data when a switch goes off.", type: "string", required: false, enum: ["keep","delete"] },
  { key: "recordTimes", option: "--record-times <record-times>", name: "record_times", description: "Record visit times.", type: "boolean", required: false },
  { key: "retentionDays", option: "--retention-days <retention-days>", name: "retention_days", description: "Days.", type: "integer", required: false },
  { key: "storeCoordinates", option: "--store-coordinates <store-coordinates>", name: "store_coordinates", description: "Store coordinates.", type: "boolean", required: false },
  { key: "recordingVersion", option: "--recording-version <recording-version>", name: "version", description: "Ignored; the Cockpit form sends it.", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsRecording
  .command(`update`)
  .description(`Cockpit users only. Switching a recording off needs on_switch_off: keep (until the retention period ends) or delete (now); without it 422 choice_required. Recording stops at once.`)
  .option(`--id <id>`, `The policy.`)
  .option(`--changed-by <changed-by>`, `Ignored.`)
  .option(`--check-in <check-in>`, `Check-in.`)
  .option(`--on-switch-off <on-switch-off>`, `What happens to recorded data when a switch goes off.`)
  .option(
    `--record-times [value]`,
    `Record visit times.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--retention-days <retention-days>`, `Days.`, parseInteger)
  .option(
    `--store-coordinates [value]`,
    `Store coordinates.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--recording-version <recording-version>`, `Ignored; the Cockpit form sends it.`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, changedBy, checkIn, onSwitchOff, recordTimes, retentionDays, storeCoordinates, recordingVersion, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/recording-policies\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (changedBy !== undefined) {
          _payload["changed_by"] = changedBy;
        }
        if (checkIn !== undefined) {
          _payload["check_in"] = checkIn;
        }
        if (onSwitchOff !== undefined) {
          _payload["on_switch_off"] = onSwitchOff;
        }
        if (recordTimes !== undefined) {
          _payload["record_times"] = recordTimes;
        }
        if (retentionDays !== undefined) {
          _payload["retention_days"] = retentionDays;
        }
        if (storeCoordinates !== undefined) {
          _payload["store_coordinates"] = storeCoordinates;
        }
        if (recordingVersion !== undefined) {
          _payload["version"] = recordingVersion;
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
registerPromptSpecs(visitsRecording.commands.at(-1)!, updateSpecs, { method: "put" });
