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

export const helpArticles = commandGroup("help-articles")
  .description(
    commandDescriptions["helpArticles"] ??
      `Maintaining articles: short answers in several languages, with the pages they belong to.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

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
helpArticles
  .command(`list`)
  .description(`The merchant's articles in every state.`)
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
        const _apiPath = "\/help\/articles";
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
registerPromptSpecs(helpArticles.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "Names the record in links and progress. Chosen once.", type: "string", required: true },
  { key: "title", option: "--title <title>", name: "title", description: "One text per language.", type: "object", required: true },
  { key: "audience", option: "--audience <audience>", name: "audience", description: "Everyone, or signed-in people only.", type: "string", required: false, enum: ["everyone","signed_in"] },
  { key: "body", option: "--body <body>", name: "body", description: "One text per language.", type: "object", required: false },
  { key: "keywords", option: "--keywords [keywords...]", name: "keywords", description: "Further words the search finds it by.", type: "array", required: false },
  { key: "pages", option: "--pages [pages...]", name: "pages", description: "The pages it belongs to: shown first there.", type: "array", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "The order, ascending.", type: "integer", required: false },
  { key: "surface", option: "--surface <surface>", name: "surface", description: "Where it is shown. Chosen once.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "tourKey", option: "--tour-key <tour-key>", name: "tour_key", description: "A tour that shows the same thing.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
helpArticles
  .command(`create`)
  .description(`Created as a draft.`)
  .option(`--key <key>`, `Names the record in links and progress. Chosen once.`)
  .option(`--title <title>`, `One text per language.`)
  .option(`--audience <audience>`, `Everyone, or signed-in people only.`)
  .option(`--body <body>`, `One text per language.`)
  .option(`--keywords [keywords...]`, `Further words the search finds it by.`)
  .option(`--pages [pages...]`, `The pages it belongs to: shown first there.`)
  .option(`--position <position>`, `The order, ascending.`, parseInteger)
  .option(`--surface <surface>`, `Where it is shown. Chosen once.`)
  .option(`--tour-key <tour-key>`, `A tour that shows the same thing.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, title, audience, body, keywords, pages, position, surface, tourKey, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/articles";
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
        if (body !== undefined) {
          _payload["body"] = resolveBodyParam(body);
        }
        if (key !== undefined) {
          _payload["key"] = key;
        }
        if (keywords !== undefined) {
          _payload["keywords"] = keywords;
        }
        if (pages !== undefined) {
          _payload["pages"] = pages;
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (surface !== undefined) {
          _payload["surface"] = surface;
        }
        if (title !== undefined) {
          _payload["title"] = resolveBodyParam(title);
        }
        if (tourKey !== undefined) {
          _payload["tour_key"] = tourKey;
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
registerPromptSpecs(helpArticles.commands.at(-1)!, createSpecs, { method: "post" });
const deleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The article's id.", type: "string", required: true, resource: { listPath: "/help/articles", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
helpArticles
  .command(`delete`)
  .description(`Deleted for good, with what belongs to it. Standard content does not come back.`)
  .option(`--id <id>`, `The article's id.`)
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
        await confirmDestructive(`help-articles delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/help\/articles\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(helpArticles.commands.at(-1)!, deleteSpecs, { method: "delete", destructive: true });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The article's id.", type: "string", required: true, resource: { listPath: "/help/articles", hasLimit: true } },
];
helpArticles
  .command(`get`)
  .description(`One article as the merchant wrote it, in every language.`)
  .option(`--id <id>`, `The article's id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/articles\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(helpArticles.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The article's id.", type: "string", required: true, resource: { listPath: "/help/articles", hasLimit: true } },
  { key: "audience", option: "--audience <audience>", name: "audience", description: "Everyone, or signed-in people only.", type: "string", required: false, enum: ["everyone","signed_in"] },
  { key: "body", option: "--body <body>", name: "body", description: "One text per language.", type: "object", required: false },
  { key: "key", option: "--key <key>", name: "key", description: "Names the record in links and progress. Chosen once.", type: "string", required: false },
  { key: "keywords", option: "--keywords [keywords...]", name: "keywords", description: "Further words the search finds it by.", type: "array", required: false },
  { key: "pages", option: "--pages [pages...]", name: "pages", description: "The pages it belongs to: shown first there.", type: "array", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "The order, ascending.", type: "integer", required: false },
  { key: "surface", option: "--surface <surface>", name: "surface", description: "Where it is shown. Chosen once.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "title", option: "--title <title>", name: "title", description: "One text per language.", type: "object", required: false },
  { key: "tourKey", option: "--tour-key <tour-key>", name: "tour_key", description: "A tour that shows the same thing.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
helpArticles
  .command(`update`)
  .description(`Only what the body names changes; a text is replaced with all its languages.`)
  .option(`--id <id>`, `The article's id.`)
  .option(`--audience <audience>`, `Everyone, or signed-in people only.`)
  .option(`--body <body>`, `One text per language.`)
  .option(`--key <key>`, `Names the record in links and progress. Chosen once.`)
  .option(`--keywords [keywords...]`, `Further words the search finds it by.`)
  .option(`--pages [pages...]`, `The pages it belongs to: shown first there.`)
  .option(`--position <position>`, `The order, ascending.`, parseInteger)
  .option(`--surface <surface>`, `Where it is shown. Chosen once.`)
  .option(`--title <title>`, `One text per language.`)
  .option(`--tour-key <tour-key>`, `A tour that shows the same thing.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, audience, body, key, keywords, pages, position, surface, title, tourKey, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/articles\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
        if (body !== undefined) {
          _payload["body"] = resolveBodyParam(body);
        }
        if (key !== undefined) {
          _payload["key"] = key;
        }
        if (keywords !== undefined) {
          _payload["keywords"] = keywords;
        }
        if (pages !== undefined) {
          _payload["pages"] = pages;
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (surface !== undefined) {
          _payload["surface"] = surface;
        }
        if (title !== undefined) {
          _payload["title"] = resolveBodyParam(title);
        }
        if (tourKey !== undefined) {
          _payload["tour_key"] = tourKey;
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
registerPromptSpecs(helpArticles.commands.at(-1)!, updateSpecs, { method: "put" });
const archiveSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The article's id.", type: "string", required: true, resource: { listPath: "/help/articles", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
helpArticles
  .command(`archive`)
  .description(`No longer shown; the text stays.`)
  .option(`--id <id>`, `The article's id.`)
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
        const _apiPath = "\/help\/articles\/{id}\/archive".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(helpArticles.commands.at(-1)!, archiveSpecs, { method: "post" });
const publishSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The article's id.", type: "string", required: true, resource: { listPath: "/help/articles", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
helpArticles
  .command(`publish`)
  .description(`Shown from now on.`)
  .option(`--id <id>`, `The article's id.`)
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
        const _apiPath = "\/help\/articles\/{id}\/publish".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(helpArticles.commands.at(-1)!, publishSpecs, { method: "post" });
