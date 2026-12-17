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

export const classificationsStandards = commandGroup("classifications-standards")
  .description(
    commandDescriptions["classificationsStandards"] ??
      `The classification standards this tenant can work with, as the platform's classification service keeps them: the catalogue with each standard's access for the tenant, the release in use and its languages, licence requests for a licensed standard, and the tenant's own standards. The service decides every one of these; this app relays its answers and refusals and counts the tenant's adaptations per standard. Release archives, licence evidence files and the upload template do NOT come this way: they go to the gateway's /v1/classification-standards/* directly, because a function cannot carry a large file.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const makeFilterableSpecs: PromptSpec[] = [
  { key: "attributeId", option: "--attribute-id <attribute-id>", name: "attribute_id", description: "The attribute of the products app, as a filter suggestion of the overview names it.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
classificationsStandards
  .command(`make-filterable`)
  .description(`Decision E37: nothing becomes a shop filter by itself. This is the click on a filter suggestion: it sets \`is_filterable\` of that one attribute in the products app (\`PUT /v1/products/attributes/{id}\` through the gateway, as the caller). Takes no body.`)
  .option(`--attribute-id <attribute-id>`, `The attribute of the products app, as a filter suggestion of the overview names it.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { attributeId, idempotencyKey } = await promptForMissing(
          _options,
          makeFilterableSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/filter-suggestions\/{attribute_id}\/filterable".replace("{attribute_id}", encodeURIComponent(simpleValue(attributeId, false, false)));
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
registerPromptSpecs(classificationsStandards.commands.at(-1)!, makeFilterableSpecs, { method: "post" });
classificationsStandards
  .command(`overview`)
  .description(`One answer for the first page of the Classification section, drawn from four sources read in parallel. From this app: the adaptations counted per kind and the lookup table's codes not verified or found missing. From the classification service: the standards in use with release, languages and adaptations, the open licence requests. From the products app (\`/v1/products/classification-summary\`, products 1.8.0): coverage (products per standard, without a class, with an unknown class), completeness against a threshold of 80 %, the classes with the most products (labelled from the lookup table), the marked values as a work list per feature, and per most-used class the features that suit a shop filter. From the tenant's import jobs (\`/v1/io/bulk-jobs\`): the last five imports with a classification report and its figures. \`notices\` names what to look at: a newer release of a standard in use, a licence unlock ending within 30 days, a licence request rejected, and every source that did not answer. A source that does not answer empties its own sections and says so in \`sources\`; the answer is still 200. \`standards_reachable\` stays for older readers.`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/overview";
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
const listSpecs: PromptSpec[] = [
  { key: "inUse", option: "--in-use <in-use>", name: "in_use", description: "true: only the standards in use; false: only those not in use. For the system picker of an adaptation.", type: "boolean", required: false },
  { key: "requestable", option: "--requestable <requestable>", name: "requestable", description: "true: only the licensed standards a licence can be asked for now (never asked, expired, rejected, withdrawn or revoked).", type: "boolean", required: false },
  { key: "readable", option: "--readable <readable>", name: "readable", description: "true: only the standards this tenant may read (free, own or licence granted).", type: "boolean", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
classificationsStandards
  .command(`list`)
  .description(`Every standard the platform offers and every own standard of this tenant, each with the tenant's access (free, licence needed, requested, granted, …), the release in use and the releases on offer, and how many adaptations the tenant keeps for it. \`in_use\`, \`requestable\` and \`readable\` narrow the list for a picker. When the classification service cannot be reached the answer is still 200: it lists the systems the lookup table and the adaptations name, with nothing known about access or releases, and says \`standards_reachable: false\`.`)
  .option(
    `--in-use [value]`,
    `true: only the standards in use; false: only those not in use. For the system picker of an adaptation.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--requestable [value]`,
    `true: only the licensed standards a licence can be asked for now (never asked, expired, rejected, withdrawn or revoked).`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--readable [value]`,
    `true: only the standards this tenant may read (free, own or licence granted).`,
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
        const { inUse, requestable, readable, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/standards";
        const _query: QueryPair[] = [];
        if (inUse !== undefined) {
          appendQuery(_query, "in_use", inUse, "form", true, false);
        }
        if (requestable !== undefined) {
          appendQuery(_query, "requestable", requestable, "form", true, false);
        }
        if (readable !== undefined) {
          appendQuery(_query, "readable", readable, "form", true, false);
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
registerPromptSpecs(classificationsStandards.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", type: "string", required: true },
  { key: "hasFeatures", option: "--has-features <has-features>", name: "has_features", type: "boolean", required: true },
  { key: "name", option: "--name <name>", name: "name", type: "string", required: true },
  { key: "description", option: "--description <description>", name: "description", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
classificationsStandards
  .command(`create`)
  .description(`Add a standard of the tenant's own (variant 3). It lives in the classification service, seen and used by this tenant alone; its releases are loaded there from the service's CSV template (uploaded to the gateway directly). Its code may not be one the platform or the tenant already uses.`)
  .option(`--code <code>`, ``)
  .option(`--has-features <has-features>`, ``, parseBool)
  .option(`--name <name>`, ``)
  .option(`--description <description>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, hasFeatures, name, description, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/standards";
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
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (hasFeatures !== undefined) {
          _payload["has_features"] = hasFeatures;
        }
        if (name !== undefined) {
          _payload["name"] = name;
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
registerPromptSpecs(classificationsStandards.commands.at(-1)!, createSpecs, { method: "post" });
classificationsStandards
  .command(`requests`)
  .description(`Every licence request this tenant made for a licensed standard, with its state (requested, granted, rejected, revoked, withdrawn) and the reason revenexx gave.`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/standards\/requests";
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
const withdrawSpecs: PromptSpec[] = [
  { key: "requestId", option: "--request-id <request-id>", name: "request_id", description: "The request, as the request list names it.", type: "string", required: true, resource: { listPath: "/classifications/standards/requests", hasLimit: false } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
classificationsStandards
  .command(`withdraw`)
  .description(`Take back an open licence request. Takes no body.`)
  .option(`--request-id <request-id>`, `The request, as the request list names it.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { requestId, idempotencyKey } = await promptForMissing(
          _options,
          withdrawSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/standards\/requests\/{request_id}\/withdraw".replace("{request_id}", encodeURIComponent(simpleValue(requestId, false, false)));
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
registerPromptSpecs(classificationsStandards.commands.at(-1)!, withdrawSpecs, { method: "post" });
const deleteSpecs: PromptSpec[] = [
  { key: "system", option: "--system <system>", name: "system", description: "The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.", type: "string", required: true, resource: { listPath: "/classifications/standards", hasLimit: false } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
classificationsStandards
  .command(`delete`)
  .description(`Remove an own standard from the classification service, and with it every adaptation this app keeps for it (labels, hidden entries, own classes and features, mappings from or to it). Lookup table rows stay: the codes may still be on products. A platform standard is refused by the service.`)
  .option(`--system <system>`, `The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { system, idempotencyKey } = await promptForMissing(
          _options,
          deleteSpecs,
          _command,
        );
        await confirmDestructive(`classifications-standards delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/standards\/{system}".replace("{system}", encodeURIComponent(simpleValue(system, false, false)));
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
registerPromptSpecs(classificationsStandards.commands.at(-1)!, deleteSpecs, { method: "delete", destructive: true });
const getSpecs: PromptSpec[] = [
  { key: "system", option: "--system <system>", name: "system", description: "The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.", type: "string", required: true, resource: { listPath: "/classifications/standards", hasLimit: false } },
];
classificationsStandards
  .command(`get`)
  .description(`One standard as the catalogue answers it, with this tenant's adaptation counts.`)
  .option(`--system <system>`, `The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { system } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/standards\/{system}".replace("{system}", encodeURIComponent(simpleValue(system, false, false)));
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
registerPromptSpecs(classificationsStandards.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "system", option: "--system <system>", name: "system", description: "The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.", type: "string", required: true, resource: { listPath: "/classifications/standards", hasLimit: false } },
  { key: "description", option: "--description <description>", name: "description", type: "string", required: false },
  { key: "hasFeatures", option: "--has-features <has-features>", name: "has_features", type: "boolean", required: false },
  { key: "name", option: "--name <name>", name: "name", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
classificationsStandards
  .command(`update`)
  .description(`Change the name, the description or whether an own standard carries features. The code never changes. A platform standard is refused by the service.`)
  .option(`--system <system>`, `The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.`)
  .option(`--description <description>`, ``)
  .option(
    `--has-features [value]`,
    ``,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--name <name>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { system, description, hasFeatures, name, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/standards\/{system}".replace("{system}", encodeURIComponent(simpleValue(system, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (hasFeatures !== undefined) {
          _payload["has_features"] = hasFeatures;
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
        }
        const _response = await _client.call(
          `patch`,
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
registerPromptSpecs(classificationsStandards.commands.at(-1)!, updateSpecs, { method: "patch" });
const releasesSpecs: PromptSpec[] = [
  { key: "system", option: "--system <system>", name: "system", description: "The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.", type: "string", required: true, resource: { listPath: "/classifications/standards", hasLimit: false } },
];
classificationsStandards
  .command(`releases`)
  .description(`The releases of one standard on offer to this tenant, newest as the service orders them, each with its version, the languages it holds and whether it is the one in use — for the release picker of "use a standard".`)
  .option(`--system <system>`, `The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { system } = await promptForMissing(
          _options,
          releasesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/standards\/{system}\/releases".replace("{system}", encodeURIComponent(simpleValue(system, false, false)));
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
registerPromptSpecs(classificationsStandards.commands.at(-1)!, releasesSpecs, { method: "get" });
const releaseRemoveSpecs: PromptSpec[] = [
  { key: "system", option: "--system <system>", name: "system", description: "The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.", type: "string", required: true, resource: { listPath: "/classifications/standards", hasLimit: false } },
  { key: "release", option: "--release <release>", name: "release", description: "The release, by its id.", type: "string", required: true, resource: { listPath: "/classifications/standards/{system}/releases", hasLimit: false } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
classificationsStandards
  .command(`release-remove`)
  .description(`Remove a release this tenant loaded itself (an own standard's, or one under its own licence). A release in use is refused: choose another first.`)
  .option(`--system <system>`, `The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.`)
  .option(`--release <release>`, `The release, by its id.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { system, release, idempotencyKey } = await promptForMissing(
          _options,
          releaseRemoveSpecs,
          _command,
        );
        await confirmDestructive(`classifications-standards release-remove`);
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/standards\/{system}\/releases\/{release}".replace("{system}", encodeURIComponent(simpleValue(system, false, false))).replace("{release}", encodeURIComponent(simpleValue(release, false, false)));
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
registerPromptSpecs(classificationsStandards.commands.at(-1)!, releaseRemoveSpecs, { method: "delete", destructive: true });
const releaseLanguagesSpecs: PromptSpec[] = [
  { key: "system", option: "--system <system>", name: "system", description: "The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.", type: "string", required: true, resource: { listPath: "/classifications/standards", hasLimit: false } },
  { key: "release", option: "--release <release>", name: "release", description: "The release, by its id or its version.", type: "string", required: true, resource: { listPath: "/classifications/standards/{system}/releases", hasLimit: false } },
];
classificationsStandards
  .command(`release-languages`)
  .description(`The languages "use this release" offers, each with its name in German and English, instead of a typed list (decision E18). The languages of the tenant's markets (the markets app's \`GET /v1/markets/locale-policy\`, read as the caller) that the release holds come with \`in_release: true\`, under the code the release holds them in; a market language the release lacks comes with \`in_release: false\`, shown but not to be chosen, and again in \`missing\`. A language the release holds that no market sells in is not offered. Where the markets app does not answer (\`market_languages: null\`) or names no language (\`market_languages: []\`), every language the release holds is offered. A release is read in some of these languages, never in one it does not hold.`)
  .option(`--system <system>`, `The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.`)
  .option(`--release <release>`, `The release, by its id or its version.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { system, release } = await promptForMissing(
          _options,
          releaseLanguagesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/standards\/{system}\/releases\/{release}\/languages".replace("{system}", encodeURIComponent(simpleValue(system, false, false))).replace("{release}", encodeURIComponent(simpleValue(release, false, false)));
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
registerPromptSpecs(classificationsStandards.commands.at(-1)!, releaseLanguagesSpecs, { method: "get" });
const requestSpecs: PromptSpec[] = [
  { key: "system", option: "--system <system>", name: "system", description: "The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.", type: "string", required: true, resource: { listPath: "/classifications/standards", hasLimit: false } },
  { key: "evidence", option: "--evidence <evidence>", name: "evidence", type: "string", required: true },
  { key: "comment", option: "--comment <comment>", name: "comment", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
classificationsStandards
  .command(`request`)
  .description(`Ask revenexx to unlock a licensed standard for this tenant, with the evidence that the tenant holds the licence (a contract, a membership number) and an optional comment. revenexx reviews it and grants (possibly until a date) or rejects with a reason. An evidence FILE (PDF or image) is attached by sending the same request multipart to the gateway's /v1/classification-standards/systems/{system}/requests directly — a function does not carry files.`)
  .option(`--system <system>`, `The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.`)
  .option(`--evidence <evidence>`, ``)
  .option(`--comment <comment>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { system, evidence, comment, idempotencyKey } = await promptForMissing(
          _options,
          requestSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/standards\/{system}\/requests".replace("{system}", encodeURIComponent(simpleValue(system, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (comment !== undefined) {
          _payload["comment"] = comment;
        }
        if (evidence !== undefined) {
          _payload["evidence"] = evidence;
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
registerPromptSpecs(classificationsStandards.commands.at(-1)!, requestSpecs, { method: "post" });
const stopSpecs: PromptSpec[] = [
  { key: "system", option: "--system <system>", name: "system", description: "The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.", type: "string", required: true, resource: { listPath: "/classifications/standards", hasLimit: false } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
classificationsStandards
  .command(`stop`)
  .description(`This tenant no longer uses the standard. Its adaptations and its lookup table rows stay — the codes may still be on products.`)
  .option(`--system <system>`, `The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { system, idempotencyKey } = await promptForMissing(
          _options,
          stopSpecs,
          _command,
        );
        await confirmDestructive(`classifications-standards stop`);
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/standards\/{system}\/use".replace("{system}", encodeURIComponent(simpleValue(system, false, false)));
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
registerPromptSpecs(classificationsStandards.commands.at(-1)!, stopSpecs, { method: "delete", destructive: true });
const useSpecs: PromptSpec[] = [
  { key: "system", option: "--system <system>", name: "system", description: "The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.", type: "string", required: true, resource: { listPath: "/classifications/standards", hasLimit: false } },
  { key: "languages", option: "--languages [languages...]", name: "languages", type: "array", required: true },
  { key: "release", option: "--release <release>", name: "release", description: "The release, by its id or its version.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
classificationsStandards
  .command(`use`)
  .description(`Make a release the one this tenant reads the standard in, and choose the languages it is read in (the languages of the tenant's markets). Every adapted read without an explicit \`release\` reads this one. A licensed standard needs its licence first.`)
  .option(`--system <system>`, `The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.`)
  .option(`--languages [languages...]`, ``)
  .option(`--release <release>`, `The release, by its id or its version.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { system, languages, release, idempotencyKey } = await promptForMissing(
          _options,
          useSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/standards\/{system}\/use".replace("{system}", encodeURIComponent(simpleValue(system, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (languages !== undefined) {
          _payload["languages"] = languages;
        }
        if (release !== undefined) {
          _payload["release"] = release;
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
registerPromptSpecs(classificationsStandards.commands.at(-1)!, useSpecs, { method: "put" });
