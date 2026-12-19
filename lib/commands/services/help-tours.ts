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

export const helpTours = commandGroup("help-tours")
  .description(
    commandDescriptions["helpTours"] ??
      `Maintaining tours and their steps. A tour goes live once its check passes; a draft can be seen in the shop through a preview. The figures count, they never name a person.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const stepsListSpecs: PromptSpec[] = [
  { key: "tourId", option: "--tour-id <tour-id>", name: "tour_id", description: "Only this tour_id.", type: "string", required: false },
  { key: "anchor", option: "--anchor <anchor>", name: "anchor", description: "Only this anchor.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' or 'column.desc'.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
helpTours
  .command(`steps-list`)
  .description(`The merchant's steps in every state.`)
  .option(`--tour-id <tour-id>`, `Only this tour_id.`)
  .option(`--anchor <anchor>`, `Only this anchor.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as 'column.asc' or 'column.desc'.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { tourId, anchor, limit, offset, order, filter } = await promptForMissing(
          _options,
          stepsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/steps";
        const _query: QueryPair[] = [];
        if (tourId !== undefined) {
          appendQuery(_query, "tour_id", tourId, "form", true, false);
        }
        if (anchor !== undefined) {
          appendQuery(_query, "anchor", anchor, "form", true, false);
        }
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
registerPromptSpecs(helpTours.commands.at(-1)!, stepsListSpecs, { method: "get" });
const stepsCreateSpecs: PromptSpec[] = [
  { key: "anchor", option: "--anchor <anchor>", name: "anchor", description: "The `data-tour` mark it points at.", type: "string", required: true },
  { key: "title", option: "--title <title>", name: "title", description: "One text per language.", type: "object", required: true },
  { key: "tourId", option: "--tour-id <tour-id>", name: "tour_id", type: "string", required: true },
  { key: "advance", option: "--advance <advance>", name: "advance", description: "How the person goes on: a button, or by using the marked place.", type: "string", required: false, enum: ["next","click"] },
  { key: "body", option: "--body <body>", name: "body", description: "One text per language.", type: "object", required: false },
  { key: "path", option: "--path <path>", name: "path", description: "A page of the surface.", type: "string", required: false },
  { key: "placement", option: "--placement <placement>", name: "placement", type: "string", required: false, enum: ["auto","top","bottom","left","right"] },
  { key: "position", option: "--position <position>", name: "position", description: "The order, ascending.", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
helpTours
  .command(`steps-create`)
  .description(`Added at the end unless a position is given.`)
  .option(`--anchor <anchor>`, `The \`data-tour\` mark it points at.`)
  .option(`--title <title>`, `One text per language.`)
  .option(`--tour-id <tour-id>`, ``)
  .option(`--advance <advance>`, `How the person goes on: a button, or by using the marked place.`)
  .option(`--body <body>`, `One text per language.`)
  .option(`--path <path>`, `A page of the surface.`)
  .option(`--placement <placement>`, ``)
  .option(`--position <position>`, `The order, ascending.`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { anchor, title, tourId, advance, body, path, placement, position, idempotencyKey } = await promptForMissing(
          _options,
          stepsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/steps";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (advance !== undefined) {
          _payload["advance"] = advance;
        }
        if (anchor !== undefined) {
          _payload["anchor"] = anchor;
        }
        if (body !== undefined) {
          _payload["body"] = resolveBodyParam(body);
        }
        if (path !== undefined) {
          _payload["path"] = path;
        }
        if (placement !== undefined) {
          _payload["placement"] = placement;
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (title !== undefined) {
          _payload["title"] = resolveBodyParam(title);
        }
        if (tourId !== undefined) {
          _payload["tour_id"] = tourId;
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
registerPromptSpecs(helpTours.commands.at(-1)!, stepsCreateSpecs, { method: "post" });
const stepsDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The step's id.", type: "string", required: true, resource: { listPath: "/help/steps", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
helpTours
  .command(`steps-delete`)
  .description(`Deleted for good, with what belongs to it. Standard content does not come back.`)
  .option(`--id <id>`, `The step's id.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          stepsDeleteSpecs,
          _command,
        );
        await confirmDestructive(`help-tours steps-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/help\/steps\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(helpTours.commands.at(-1)!, stepsDeleteSpecs, { method: "delete", destructive: true });
const stepsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The step's id.", type: "string", required: true, resource: { listPath: "/help/steps", hasLimit: true } },
];
helpTours
  .command(`steps-get`)
  .description(`One step as the merchant wrote it, in every language.`)
  .option(`--id <id>`, `The step's id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          stepsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/steps\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(helpTours.commands.at(-1)!, stepsGetSpecs, { method: "get" });
const stepsUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The step's id.", type: "string", required: true, resource: { listPath: "/help/steps", hasLimit: true } },
  { key: "advance", option: "--advance <advance>", name: "advance", description: "How the person goes on: a button, or by using the marked place.", type: "string", required: false, enum: ["next","click"] },
  { key: "anchor", option: "--anchor <anchor>", name: "anchor", description: "The `data-tour` mark it points at.", type: "string", required: false },
  { key: "body", option: "--body <body>", name: "body", description: "One text per language.", type: "object", required: false },
  { key: "path", option: "--path <path>", name: "path", description: "A page of the surface.", type: "string", required: false },
  { key: "placement", option: "--placement <placement>", name: "placement", type: "string", required: false, enum: ["auto","top","bottom","left","right"] },
  { key: "position", option: "--position <position>", name: "position", description: "The order, ascending.", type: "integer", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "One text per language.", type: "object", required: false },
  { key: "tourId", option: "--tour-id <tour-id>", name: "tour_id", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
helpTours
  .command(`steps-update`)
  .description(`Only what the body names changes; a text is replaced with all its languages.`)
  .option(`--id <id>`, `The step's id.`)
  .option(`--advance <advance>`, `How the person goes on: a button, or by using the marked place.`)
  .option(`--anchor <anchor>`, `The \`data-tour\` mark it points at.`)
  .option(`--body <body>`, `One text per language.`)
  .option(`--path <path>`, `A page of the surface.`)
  .option(`--placement <placement>`, ``)
  .option(`--position <position>`, `The order, ascending.`, parseInteger)
  .option(`--title <title>`, `One text per language.`)
  .option(`--tour-id <tour-id>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, advance, anchor, body, path, placement, position, title, tourId, idempotencyKey } = await promptForMissing(
          _options,
          stepsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/steps\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (advance !== undefined) {
          _payload["advance"] = advance;
        }
        if (anchor !== undefined) {
          _payload["anchor"] = anchor;
        }
        if (body !== undefined) {
          _payload["body"] = resolveBodyParam(body);
        }
        if (path !== undefined) {
          _payload["path"] = path;
        }
        if (placement !== undefined) {
          _payload["placement"] = placement;
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (title !== undefined) {
          _payload["title"] = resolveBodyParam(title);
        }
        if (tourId !== undefined) {
          _payload["tour_id"] = tourId;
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
registerPromptSpecs(helpTours.commands.at(-1)!, stepsUpdateSpecs, { method: "put" });
const listSpecs: PromptSpec[] = [
  { key: "surface", option: "--surface <surface>", name: "surface", description: "Only this surface.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "status", option: "--status <status>", name: "status", description: "Only this status.", type: "string", required: false, enum: ["draft","live","archived"] },
  { key: "audience", option: "--audience <audience>", name: "audience", description: "Only this audience.", type: "string", required: false, enum: ["everyone","signed_in"] },
  { key: "key", option: "--key <key>", name: "key", description: "Only this key.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as 'column.asc' or 'column.desc'.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
helpTours
  .command(`list`)
  .description(`The merchant's tours in every state.`)
  .option(`--surface <surface>`, `Only this surface.`)
  .option(`--status <status>`, `Only this status.`)
  .option(`--audience <audience>`, `Only this audience.`)
  .option(`--key <key>`, `Only this key.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as 'column.asc' or 'column.desc'.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { surface, status, audience, key, limit, offset, order, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/tours";
        const _query: QueryPair[] = [];
        if (surface !== undefined) {
          appendQuery(_query, "surface", surface, "form", true, false);
        }
        if (status !== undefined) {
          appendQuery(_query, "status", status, "form", true, false);
        }
        if (audience !== undefined) {
          appendQuery(_query, "audience", audience, "form", true, false);
        }
        if (key !== undefined) {
          appendQuery(_query, "key", key, "form", true, false);
        }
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
registerPromptSpecs(helpTours.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "Names the record in links and progress. Chosen once.", type: "string", required: true },
  { key: "title", option: "--title <title>", name: "title", description: "One text per language.", type: "object", required: true },
  { key: "audience", option: "--audience <audience>", name: "audience", description: "Everyone, or signed-in people only.", type: "string", required: false, enum: ["everyone","signed_in"] },
  { key: "durationSeconds", option: "--duration-seconds <duration-seconds>", name: "duration_seconds", type: "integer", required: false },
  { key: "pages", option: "--pages [pages...]", name: "pages", description: "The pages it belongs to: shown first there.", type: "array", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "The order, ascending.", type: "integer", required: false },
  { key: "startPath", option: "--start-path <start-path>", name: "start_path", description: "The page it starts on, without a language prefix.", type: "string", required: false },
  { key: "summary", option: "--summary <summary>", name: "summary", description: "One text per language.", type: "object", required: false },
  { key: "surface", option: "--surface <surface>", name: "surface", description: "Where it is shown. Chosen once.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
helpTours
  .command(`create`)
  .description(`Created as a draft.`)
  .option(`--key <key>`, `Names the record in links and progress. Chosen once.`)
  .option(`--title <title>`, `One text per language.`)
  .option(`--audience <audience>`, `Everyone, or signed-in people only.`)
  .option(`--duration-seconds <duration-seconds>`, ``, parseInteger)
  .option(`--pages [pages...]`, `The pages it belongs to: shown first there.`)
  .option(`--position <position>`, `The order, ascending.`, parseInteger)
  .option(`--start-path <start-path>`, `The page it starts on, without a language prefix.`)
  .option(`--summary <summary>`, `One text per language.`)
  .option(`--surface <surface>`, `Where it is shown. Chosen once.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, title, audience, durationSeconds, pages, position, startPath, summary, surface, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/tours";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (audience !== undefined) {
          _payload["audience"] = audience;
        }
        if (durationSeconds !== undefined) {
          _payload["duration_seconds"] = durationSeconds;
        }
        if (key !== undefined) {
          _payload["key"] = key;
        }
        if (pages !== undefined) {
          _payload["pages"] = pages;
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (startPath !== undefined) {
          _payload["start_path"] = startPath;
        }
        if (summary !== undefined) {
          _payload["summary"] = resolveBodyParam(summary);
        }
        if (surface !== undefined) {
          _payload["surface"] = surface;
        }
        if (title !== undefined) {
          _payload["title"] = resolveBodyParam(title);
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
registerPromptSpecs(helpTours.commands.at(-1)!, createSpecs, { method: "post" });
const deleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The tour's id.", type: "string", required: true, resource: { listPath: "/help/tours", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
helpTours
  .command(`delete`)
  .description(`Deleted for good, with what belongs to it. Standard content does not come back.`)
  .option(`--id <id>`, `The tour's id.`)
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
        await confirmDestructive(`help-tours delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/help\/tours\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(helpTours.commands.at(-1)!, deleteSpecs, { method: "delete", destructive: true });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The tour's id.", type: "string", required: true, resource: { listPath: "/help/tours", hasLimit: true } },
];
helpTours
  .command(`get`)
  .description(`One tour as the merchant wrote it, in every language.`)
  .option(`--id <id>`, `The tour's id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/tours\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(helpTours.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The tour's id.", type: "string", required: true, resource: { listPath: "/help/tours", hasLimit: true } },
  { key: "audience", option: "--audience <audience>", name: "audience", description: "Everyone, or signed-in people only.", type: "string", required: false, enum: ["everyone","signed_in"] },
  { key: "durationSeconds", option: "--duration-seconds <duration-seconds>", name: "duration_seconds", type: "integer", required: false },
  { key: "key", option: "--key <key>", name: "key", description: "Names the record in links and progress. Chosen once.", type: "string", required: false },
  { key: "pages", option: "--pages [pages...]", name: "pages", description: "The pages it belongs to: shown first there.", type: "array", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "The order, ascending.", type: "integer", required: false },
  { key: "startPath", option: "--start-path <start-path>", name: "start_path", description: "The page it starts on, without a language prefix.", type: "string", required: false },
  { key: "summary", option: "--summary <summary>", name: "summary", description: "One text per language.", type: "object", required: false },
  { key: "surface", option: "--surface <surface>", name: "surface", description: "Where it is shown. Chosen once.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "title", option: "--title <title>", name: "title", description: "One text per language.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
helpTours
  .command(`update`)
  .description(`Only what the body names changes; a text is replaced with all its languages.`)
  .option(`--id <id>`, `The tour's id.`)
  .option(`--audience <audience>`, `Everyone, or signed-in people only.`)
  .option(`--duration-seconds <duration-seconds>`, ``, parseInteger)
  .option(`--key <key>`, `Names the record in links and progress. Chosen once.`)
  .option(`--pages [pages...]`, `The pages it belongs to: shown first there.`)
  .option(`--position <position>`, `The order, ascending.`, parseInteger)
  .option(`--start-path <start-path>`, `The page it starts on, without a language prefix.`)
  .option(`--summary <summary>`, `One text per language.`)
  .option(`--surface <surface>`, `Where it is shown. Chosen once.`)
  .option(`--title <title>`, `One text per language.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, audience, durationSeconds, key, pages, position, startPath, summary, surface, title, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/tours\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (audience !== undefined) {
          _payload["audience"] = audience;
        }
        if (durationSeconds !== undefined) {
          _payload["duration_seconds"] = durationSeconds;
        }
        if (key !== undefined) {
          _payload["key"] = key;
        }
        if (pages !== undefined) {
          _payload["pages"] = pages;
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (startPath !== undefined) {
          _payload["start_path"] = startPath;
        }
        if (summary !== undefined) {
          _payload["summary"] = resolveBodyParam(summary);
        }
        if (surface !== undefined) {
          _payload["surface"] = surface;
        }
        if (title !== undefined) {
          _payload["title"] = resolveBodyParam(title);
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
registerPromptSpecs(helpTours.commands.at(-1)!, updateSpecs, { method: "put" });
const archiveSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The tour's id.", type: "string", required: true, resource: { listPath: "/help/tours", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
helpTours
  .command(`archive`)
  .description(`No longer offered; links to it start nothing.`)
  .option(`--id <id>`, `The tour's id.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          archiveSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/tours\/{id}\/archive".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(helpTours.commands.at(-1)!, archiveSpecs, { method: "post" });
const figuresSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The tour's id.", type: "string", required: true, resource: { listPath: "/help/tours", hasLimit: true } },
  { key: "lang", option: "--lang <lang>", name: "lang", description: "The language, e.g. `de` or `de-DE`. A missing text answers in English, then German.", type: "string", required: false },
];
helpTours
  .command(`figures`)
  .description(`How many people started, completed and left it, and at which step. Counted from the progress still kept; never names a person.`)
  .option(`--id <id>`, `The tour's id.`)
  .option(`--lang <lang>`, `The language, e.g. \`de\` or \`de-DE\`. A missing text answers in English, then German.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, lang } = await promptForMissing(
          _options,
          figuresSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/tours\/{id}\/figures".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        if (lang !== undefined) {
          appendQuery(_query, "lang", lang, "form", true, false);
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
registerPromptSpecs(helpTours.commands.at(-1)!, figuresSpecs, { method: "get" });
const previewSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The tour's id.", type: "string", required: true, resource: { listPath: "/help/tours", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
helpTours
  .command(`preview`)
  .description(`Answers an address of the shop or the Sales Portal that shows the tour as it stands, for 24 hours. A preview stores no progress.`)
  .option(`--id <id>`, `The tour's id.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          previewSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/tours\/{id}\/preview".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(helpTours.commands.at(-1)!, previewSpecs, { method: "post" });
const publishSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The tour's id.", type: "string", required: true, resource: { listPath: "/help/tours", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
helpTours
  .command(`publish`)
  .description(`Goes live only when its check passes.`)
  .option(`--id <id>`, `The tour's id.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          publishSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/tours\/{id}\/publish".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(helpTours.commands.at(-1)!, publishSpecs, { method: "post" });
const readinessSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The tour's id.", type: "string", required: true, resource: { listPath: "/help/tours", hasLimit: true } },
  { key: "lang", option: "--lang <lang>", name: "lang", description: "The language, e.g. `de` or `de-DE`. A missing text answers in English, then German.", type: "string", required: false },
];
helpTours
  .command(`readiness`)
  .description(`A start page, at least one step, a text in every step and no anchor known to be missing. Missing translations and unchecked anchors are warnings.`)
  .option(`--id <id>`, `The tour's id.`)
  .option(`--lang <lang>`, `The language, e.g. \`de\` or \`de-DE\`. A missing text answers in English, then German.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, lang } = await promptForMissing(
          _options,
          readinessSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/tours\/{id}\/readiness".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        if (lang !== undefined) {
          appendQuery(_query, "lang", lang, "form", true, false);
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
registerPromptSpecs(helpTours.commands.at(-1)!, readinessSpecs, { method: "get" });
