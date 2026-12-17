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

export const classificationsSystems = commandGroup("classifications-systems")
  .description(
    commandDescriptions["classificationsSystems"] ??
      `A standard read the way this tenant sees it: the classification service's answer, read live, with the tenant's adaptations laid over it — own labels win per language, hidden entries are not offered, own classes and own features join the standard's. Bulk resolution records every code it resolves in the lookup table. When the service cannot be reached, the lookup table stands in where it can and the answer says \`standards_reachable: false\`.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const classesSpecs: PromptSpec[] = [
  { key: "system", option: "--system <system>", name: "system", description: "The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.", type: "string", required: true },
  { key: "q", option: "--q <q>", name: "q", description: "Text to find in a code, a label or a synonym.", type: "string", required: false },
  { key: "parent", option: "--parent <parent>", name: "parent", description: "Only the classes directly under this group or class.", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "Only this level: 'group', 'class', …", type: "string", required: false },
  { key: "release", option: "--release <release>", name: "release", description: "Read this release (its id or its version) instead of the one in use. Must be a release offered to the tenant.", type: "string", required: false },
  { key: "lang", option: "--lang <lang>", name: "lang", description: "Languages to answer labels in, comma-separated. Absent: the languages in use for the standard.", type: "string", required: false },
  { key: "page", option: "--page <page>", name: "page", description: "Page, from 1 (default 1).", type: "integer", required: false },
  { key: "perPage", option: "--per-page <per-page>", name: "per_page", description: "Classes per page of the standard (default 100, max 500).", type: "integer", required: false },
  { key: "includeHidden", option: "--include-hidden <include-hidden>", name: "include_hidden", description: "true puts the entries the tenant hid back into the answer, marked `hidden: true` — for the screen that unhides them. Default false.", type: "boolean", required: false },
];
classificationsSystems
  .command(`classes`)
  .description(`The classes of the release in use that match, with the tenant's labels laid over and its hidden classes left out. Own classes that match come first, on the first page only; \`page.total\` counts both. A page may hold fewer than \`per_page\` standard classes when some were hidden (\`page.hidden\` says how many). When the service cannot be reached, the classes in the lookup table and the own classes answer, marked \`standards_reachable: false\`; a \`parent\` filter then finds own classes only.`)
  .option(`--system <system>`, `The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.`)
  .option(`--q <q>`, `Text to find in a code, a label or a synonym.`)
  .option(`--parent <parent>`, `Only the classes directly under this group or class.`)
  .option(`--kind <kind>`, `Only this level: 'group', 'class', …`)
  .option(`--release <release>`, `Read this release (its id or its version) instead of the one in use. Must be a release offered to the tenant.`)
  .option(`--lang <lang>`, `Languages to answer labels in, comma-separated. Absent: the languages in use for the standard.`)
  .option(`--page <page>`, `Page, from 1 (default 1).`, parseInteger)
  .option(`--per-page <per-page>`, `Classes per page of the standard (default 100, max 500).`, parseInteger)
  .option(
    `--include-hidden [value]`,
    `true puts the entries the tenant hid back into the answer, marked \`hidden: true\` — for the screen that unhides them. Default false.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { system, q, parent, kind, release, lang, page, perPage, includeHidden } = await promptForMissing(
          _options,
          classesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/systems\/{system}\/classes".replace("{system}", encodeURIComponent(simpleValue(system, false, false)));
        const _query: QueryPair[] = [];
        if (q !== undefined) {
          appendQuery(_query, "q", q, "form", true, false);
        }
        if (parent !== undefined) {
          appendQuery(_query, "parent", parent, "form", true, false);
        }
        if (kind !== undefined) {
          appendQuery(_query, "kind", kind, "form", true, false);
        }
        if (release !== undefined) {
          appendQuery(_query, "release", release, "form", true, false);
        }
        if (lang !== undefined) {
          appendQuery(_query, "lang", lang, "form", true, false);
        }
        if (page !== undefined) {
          appendQuery(_query, "page", page, "form", true, false);
        }
        if (perPage !== undefined) {
          appendQuery(_query, "per_page", perPage, "form", true, false);
        }
        if (includeHidden !== undefined) {
          appendQuery(_query, "include_hidden", includeHidden, "form", true, false);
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
registerPromptSpecs(classificationsSystems.commands.at(-1)!, classesSpecs, { method: "get" });
const classesBatchSpecs: PromptSpec[] = [
  { key: "system", option: "--system <system>", name: "system", description: "The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.", type: "string", required: true },
  { key: "codes", option: "--codes [codes...]", name: "codes", type: "array", required: false },
  { key: "includeHidden", option: "--include-hidden <include-hidden>", name: "include_hidden", type: "boolean", required: false },
  { key: "languages", option: "--languages [languages...]", name: "languages", type: "array", required: false },
  { key: "release", option: "--release <release>", name: "release", description: "Read this release instead of the one in use.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
classificationsSystems
  .command(`classes-batch`)
  .description(`Up to 500 classes in one call, each as the single class read answers it (the tenant's labels laid over, hidden features and values left out, own features after the standard's, own classes with their own features) — without the class it hangs under. The standard is read once for all of them and each kind of adaptation once. \`missing\` names the codes neither the release nor the own classes hold. \`adaptations_version\` changes when an own label or a hidden entry of the standard does: a caller that keeps classes for a while (an import, from chunk to chunk) reads them again when it changes. An empty \`codes\` answers the version alone. Reads only.`)
  .option(`--system <system>`, `The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.`)
  .option(`--codes [codes...]`, ``)
  .option(
    `--include-hidden [value]`,
    ``,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--languages [languages...]`, ``)
  .option(`--release <release>`, `Read this release instead of the one in use.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { system, codes, includeHidden, languages, release, idempotencyKey } = await promptForMissing(
          _options,
          classesBatchSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/systems\/{system}\/classes\/batch".replace("{system}", encodeURIComponent(simpleValue(system, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (codes !== undefined) {
          _payload["codes"] = codes;
        }
        if (includeHidden !== undefined) {
          _payload["include_hidden"] = includeHidden;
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
registerPromptSpecs(classificationsSystems.commands.at(-1)!, classesBatchSpecs, { method: "post" });
const classSpecs: PromptSpec[] = [
  { key: "system", option: "--system <system>", name: "system", description: "The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.", type: "string", required: true },
  { key: "classCode", option: "--class-code <class-code>", name: "class_code", description: "A class (or group) of the system — the standard's own code, or the code of an own class.", type: "string", required: true, resource: { listPath: "/classifications/systems/{system}/classes", hasLimit: false } },
  { key: "release", option: "--release <release>", name: "release", description: "Read this release (its id or its version) instead of the one in use. Must be a release offered to the tenant.", type: "string", required: false },
  { key: "lang", option: "--lang <lang>", name: "lang", description: "Languages to answer labels in, comma-separated. Absent: the languages in use for the standard.", type: "string", required: false },
  { key: "includeHidden", option: "--include-hidden <include-hidden>", name: "include_hidden", description: "true puts the entries the tenant hid back into the answer, marked `hidden: true` — for the screen that unhides them. Default false.", type: "boolean", required: false },
];
classificationsSystems
  .command(`class`)
  .description(`A class and the features it asks for in the release, each with its data type, unit and allowed values — the form a product is classified in. The tenant's labels are laid over, hidden features and values removed, and the tenant's own features follow the standard's, ordered by their \`sort\`. An own class answers with its own features only. A hidden class read directly is answered, marked \`hidden\`.`)
  .option(`--system <system>`, `The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.`)
  .option(`--class-code <class-code>`, `A class (or group) of the system — the standard's own code, or the code of an own class.`)
  .option(`--release <release>`, `Read this release (its id or its version) instead of the one in use. Must be a release offered to the tenant.`)
  .option(`--lang <lang>`, `Languages to answer labels in, comma-separated. Absent: the languages in use for the standard.`)
  .option(
    `--include-hidden [value]`,
    `true puts the entries the tenant hid back into the answer, marked \`hidden: true\` — for the screen that unhides them. Default false.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { system, classCode, release, lang, includeHidden } = await promptForMissing(
          _options,
          classSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/systems\/{system}\/classes\/{class_code}".replace("{system}", encodeURIComponent(simpleValue(system, false, false))).replace("{class_code}", encodeURIComponent(simpleValue(classCode, false, false)));
        const _query: QueryPair[] = [];
        if (release !== undefined) {
          appendQuery(_query, "release", release, "form", true, false);
        }
        if (lang !== undefined) {
          appendQuery(_query, "lang", lang, "form", true, false);
        }
        if (includeHidden !== undefined) {
          appendQuery(_query, "include_hidden", includeHidden, "form", true, false);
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
registerPromptSpecs(classificationsSystems.commands.at(-1)!, classSpecs, { method: "get" });
const valuesSpecs: PromptSpec[] = [
  { key: "system", option: "--system <system>", name: "system", description: "The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.", type: "string", required: true },
  { key: "classCode", option: "--class-code <class-code>", name: "class_code", description: "A class (or group) of the system — the standard's own code, or the code of an own class.", type: "string", required: true, resource: { listPath: "/classifications/systems/{system}/classes", hasLimit: false } },
  { key: "featureCode", option: "--feature-code <feature-code>", name: "feature_code", description: "A feature the class carries — the standard's code, or an own feature's.", type: "string", required: true },
  { key: "q", option: "--q <q>", name: "q", description: "Text to find in a value's code or label.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Values per page (default 100, max 500).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Values to skip (default 0).", type: "integer", required: false },
  { key: "release", option: "--release <release>", name: "release", description: "Read this release (its id or its version) instead of the one in use. Must be a release offered to the tenant.", type: "string", required: false },
  { key: "lang", option: "--lang <lang>", name: "lang", description: "Languages to answer labels in, comma-separated. Absent: the languages in use for the standard.", type: "string", required: false },
  { key: "includeHidden", option: "--include-hidden <include-hidden>", name: "include_hidden", description: "true puts the entries the tenant hid back into the answer, marked `hidden: true` — for the screen that unhides them. Default false.", type: "boolean", required: false },
];
classificationsSystems
  .command(`values`)
  .description(`The allowed values of one feature in one class, adapted like the class read, for a select that loads its options as the user types.`)
  .option(`--system <system>`, `The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.`)
  .option(`--class-code <class-code>`, `A class (or group) of the system — the standard's own code, or the code of an own class.`)
  .option(`--feature-code <feature-code>`, `A feature the class carries — the standard's code, or an own feature's.`)
  .option(`--q <q>`, `Text to find in a value's code or label.`)
  .option(`--limit <limit>`, `Values per page (default 100, max 500).`, parseInteger)
  .option(`--offset <offset>`, `Values to skip (default 0).`, parseInteger)
  .option(`--release <release>`, `Read this release (its id or its version) instead of the one in use. Must be a release offered to the tenant.`)
  .option(`--lang <lang>`, `Languages to answer labels in, comma-separated. Absent: the languages in use for the standard.`)
  .option(
    `--include-hidden [value]`,
    `true puts the entries the tenant hid back into the answer, marked \`hidden: true\` — for the screen that unhides them. Default false.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { system, classCode, featureCode, q, limit, offset, release, lang, includeHidden } = await promptForMissing(
          _options,
          valuesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/systems\/{system}\/classes\/{class_code}\/features\/{feature_code}\/values".replace("{system}", encodeURIComponent(simpleValue(system, false, false))).replace("{class_code}", encodeURIComponent(simpleValue(classCode, false, false))).replace("{feature_code}", encodeURIComponent(simpleValue(featureCode, false, false)));
        const _query: QueryPair[] = [];
        if (q !== undefined) {
          appendQuery(_query, "q", q, "form", true, false);
        }
        if (limit !== undefined) {
          appendQuery(_query, "limit", limit, "form", true, false);
        }
        if (offset !== undefined) {
          appendQuery(_query, "offset", offset, "form", true, false);
        }
        if (release !== undefined) {
          appendQuery(_query, "release", release, "form", true, false);
        }
        if (lang !== undefined) {
          appendQuery(_query, "lang", lang, "form", true, false);
        }
        if (includeHidden !== undefined) {
          appendQuery(_query, "include_hidden", includeHidden, "form", true, false);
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
registerPromptSpecs(classificationsSystems.commands.at(-1)!, valuesSpecs, { method: "get" });
const optionsSpecs: PromptSpec[] = [
  { key: "system", option: "--system <system>", name: "system", description: "The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.", type: "string", required: true },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "What to offer: 'class' (default), 'feature', 'value' or 'unit'.", type: "string", required: false, enum: ["class","feature","value","unit"] },
  { key: "q", option: "--q <q>", name: "q", description: "Text to find in a code or a label (a class also by a synonym).", type: "string", required: false },
  { key: "xclass", option: "--xclass <xclass>", name: "class", description: "With kind 'feature': only the features this class asks for. With kind 'value': only the values this class allows — of `feature` when it is named, else of any of its features.", type: "string", required: false },
  { key: "feature", option: "--feature <feature>", name: "feature", description: "With kind 'value': only the values of this feature.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Choices to answer (default 50, max 200).", type: "integer", required: false },
  { key: "lang", option: "--lang <lang>", name: "lang", description: "Languages to answer labels in, comma-separated. Absent: the languages in use for the standard.", type: "string", required: false },
];
classificationsSystems
  .command(`options`)
  .description(`The codes of the release in use as choices for a picker that searches as the operator types: \`code\`, \`label\` (per language, the tenant's own labels laid over) and \`description\` (the code again, for the line beside the name). Own classes, features and values come with the standard's, marked \`origin: own\`. Hidden entries are offered too, marked. During an outage classes answer from the lookup table and the own classes (\`standards_reachable: false\`); the other kinds are a 503.`)
  .option(`--system <system>`, `The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.`)
  .option(`--kind <kind>`, `What to offer: 'class' (default), 'feature', 'value' or 'unit'.`)
  .option(`--q <q>`, `Text to find in a code or a label (a class also by a synonym).`)
  .option(`--xclass <xclass>`, `With kind 'feature': only the features this class asks for. With kind 'value': only the values this class allows — of \`feature\` when it is named, else of any of its features.`)
  .option(`--feature <feature>`, `With kind 'value': only the values of this feature.`)
  .option(`--limit <limit>`, `Choices to answer (default 50, max 200).`, parseInteger)
  .option(`--lang <lang>`, `Languages to answer labels in, comma-separated. Absent: the languages in use for the standard.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { system, kind, q, xclass, feature, limit, lang } = await promptForMissing(
          _options,
          optionsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/systems\/{system}\/options".replace("{system}", encodeURIComponent(simpleValue(system, false, false)));
        const _query: QueryPair[] = [];
        if (kind !== undefined) {
          appendQuery(_query, "kind", kind, "form", true, false);
        }
        if (q !== undefined) {
          appendQuery(_query, "q", q, "form", true, false);
        }
        if (xclass !== undefined) {
          appendQuery(_query, "class", xclass, "form", true, false);
        }
        if (feature !== undefined) {
          appendQuery(_query, "feature", feature, "form", true, false);
        }
        if (limit !== undefined) {
          appendQuery(_query, "limit", limit, "form", true, false);
        }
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
registerPromptSpecs(classificationsSystems.commands.at(-1)!, optionsSpecs, { method: "get" });
const resolveSpecs: PromptSpec[] = [
  { key: "system", option: "--system <system>", name: "system", description: "The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.", type: "string", required: true },
  { key: "classes", option: "--classes [classes...]", name: "classes", type: "array", required: false },
  { key: "features", option: "--features [features...]", name: "features", type: "array", required: false },
  { key: "languages", option: "--languages [languages...]", name: "languages", type: "array", required: false },
  { key: "release", option: "--release <release>", name: "release", description: "Read this release instead of the one in use.", type: "string", required: false },
  { key: "units", option: "--units [units...]", name: "units", type: "array", required: false },
  { key: "values", option: "--values [values...]", name: "values", type: "array", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
classificationsSystems
  .command(`resolve`)
  .description(`Up to 5000 codes of classes, features, values and units in one call — for an import, and for the products app checking a value. Each code is answered found (with its adapted label, \`origin\`, \`verified\`, and \`hidden\` when the tenant hid it), missing (the release does not hold it), or unverified (the service could not be reached and the lookup table did not know it). Own classes, features and values are answered by this app. Every found code is recorded in the lookup table; a code that arrives during an outage is recorded as not verified rather than refused. Nothing is changed in the standard.`)
  .option(`--system <system>`, `The classification system, by its code: ETIM, ECLASS, UNSPSC, GS1_GPC, a revenexx standard or one of the tenant's own. Compared in capitals.`)
  .option(`--classes [classes...]`, ``)
  .option(`--features [features...]`, ``)
  .option(`--languages [languages...]`, ``)
  .option(`--release <release>`, `Read this release instead of the one in use.`)
  .option(`--units [units...]`, ``)
  .option(`--values [values...]`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { system, classes, features, languages, release, units, values, idempotencyKey } = await promptForMissing(
          _options,
          resolveSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/systems\/{system}\/resolve".replace("{system}", encodeURIComponent(simpleValue(system, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (classes !== undefined) {
          _payload["classes"] = classes;
        }
        if (features !== undefined) {
          _payload["features"] = features;
        }
        if (languages !== undefined) {
          _payload["languages"] = languages;
        }
        if (release !== undefined) {
          _payload["release"] = release;
        }
        if (units !== undefined) {
          _payload["units"] = units;
        }
        if (values !== undefined) {
          _payload["values"] = values;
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
registerPromptSpecs(classificationsSystems.commands.at(-1)!, resolveSpecs, { method: "post" });
