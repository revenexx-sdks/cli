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

export const helpMy = commandGroup("help-my")
  .description(
    commandDescriptions["helpMy"] ??
      `What a person sees and does: the articles and tours meant for them, their start checklist, the welcome, and the progress they make. The person is the one the gateway named; a call that names nobody is a guest of the shop.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const getSpecs: PromptSpec[] = [
  { key: "surface", option: "--surface <surface>", name: "surface", description: "Where the help is shown. Default `shop`.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "lang", option: "--lang <lang>", name: "lang", description: "The language, e.g. `de` or `de-DE`. A missing text answers in English, then German.", type: "string", required: false },
  { key: "acting", option: "--acting <acting>", name: "acting", description: "`1` in a session a sales user opened for this buyer: no welcome.", type: "string", required: false, enum: ["0","1"] },
];
helpMy
  .command(`get`)
  .description(`Everything a person needs in one call: whether the help is shown at all, the welcome, the start checklist with its state, the live articles and tours with the pages they belong to, the general contact and the form for requests. A guest has no checklist and no welcome. \`visible: false\` means the surface draws no help.`)
  .option(`--surface <surface>`, `Where the help is shown. Default \`shop\`.`)
  .option(`--lang <lang>`, `The language, e.g. \`de\` or \`de-DE\`. A missing text answers in English, then German.`)
  .option(`--acting <acting>`, `\`1\` in a session a sales user opened for this buyer: no welcome.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { surface, lang, acting } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/my";
        const _query: QueryPair[] = [];
        if (surface !== undefined) {
          appendQuery(_query, "surface", surface, "form", true, false);
        }
        if (lang !== undefined) {
          appendQuery(_query, "lang", lang, "form", true, false);
        }
        if (acting !== undefined) {
          appendQuery(_query, "acting", acting, "form", true, false);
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
registerPromptSpecs(helpMy.commands.at(-1)!, getSpecs, { method: "get" });
const articleSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The article's key.", type: "string", required: true },
  { key: "surface", option: "--surface <surface>", name: "surface", description: "Where the help is shown. Default `shop`.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "lang", option: "--lang <lang>", name: "lang", description: "The language, e.g. `de` or `de-DE`. A missing text answers in English, then German.", type: "string", required: false },
];
helpMy
  .command(`article`)
  .description(`The text is plain: blank lines between paragraphs, \`- \` before a list item. Never markup.`)
  .option(`--key <key>`, `The article's key.`)
  .option(`--surface <surface>`, `Where the help is shown. Default \`shop\`.`)
  .option(`--lang <lang>`, `The language, e.g. \`de\` or \`de-DE\`. A missing text answers in English, then German.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, surface, lang } = await promptForMissing(
          _options,
          articleSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/my\/articles\/{key}".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
        if (surface !== undefined) {
          appendQuery(_query, "surface", surface, "form", true, false);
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
registerPromptSpecs(helpMy.commands.at(-1)!, articleSpecs, { method: "get" });
const progressSpecs: PromptSpec[] = [
  { key: "kind", option: "--kind <kind>", name: "kind", type: "string", required: true, enum: ["welcome","tour","item"] },
  { key: "ref", option: "--ref <ref>", name: "ref", description: "`welcome`, the tour's key or the checklist item's id.", type: "string", required: true },
  { key: "state", option: "--state <state>", name: "state", type: "string", required: true, enum: ["started","completed","abandoned","dismissed"] },
  { key: "acting", option: "--acting <acting>", name: "acting", description: "A sales user opened this session for the buyer.", type: "boolean", required: false },
  { key: "counts", option: "--counts <counts>", name: "counts", description: "With `acting`: let it count for the buyer. A welcome never does.", type: "boolean", required: false },
  { key: "step", option: "--step <step>", name: "step", description: "The step reached, from 1.", type: "integer", required: false },
  { key: "surface", option: "--surface <surface>", name: "surface", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
helpMy
  .command(`progress`)
  .description(`A guest, and a sales user showing the shop as a buyer without \`counts\`, store nothing and get \`stored: false\`. A completed tour stays completed.`)
  .option(`--kind <kind>`, ``)
  .option(`--ref <ref>`, `\`welcome\`, the tour's key or the checklist item's id.`)
  .option(`--state <state>`, ``)
  .option(
    `--acting [value]`,
    `A sales user opened this session for the buyer.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--counts [value]`,
    `With \`acting\`: let it count for the buyer. A welcome never does.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--step <step>`, `The step reached, from 1.`, parseInteger)
  .option(`--surface <surface>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { kind, ref, state, acting, counts, step, surface, idempotencyKey } = await promptForMissing(
          _options,
          progressSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/my\/progress";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (acting !== undefined) {
          _payload["acting"] = acting;
        }
        if (counts !== undefined) {
          _payload["counts"] = counts;
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (ref !== undefined) {
          _payload["ref"] = ref;
        }
        if (state !== undefined) {
          _payload["state"] = state;
        }
        if (step !== undefined) {
          _payload["step"] = step;
        }
        if (surface !== undefined) {
          _payload["surface"] = surface;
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
registerPromptSpecs(helpMy.commands.at(-1)!, progressSpecs, { method: "post" });
const tourSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The tour's key.", type: "string", required: true },
  { key: "surface", option: "--surface <surface>", name: "surface", description: "Where the help is shown. Default `shop`.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "lang", option: "--lang <lang>", name: "lang", description: "The language, e.g. `de` or `de-DE`. A missing text answers in English, then German.", type: "string", required: false },
  { key: "preview", option: "--preview <preview>", name: "preview", description: "A preview token.", type: "string", required: false },
];
helpMy
  .command(`tour`)
  .description(`With a valid preview token a draft is answered too, to whoever holds the token.`)
  .option(`--key <key>`, `The tour's key.`)
  .option(`--surface <surface>`, `Where the help is shown. Default \`shop\`.`)
  .option(`--lang <lang>`, `The language, e.g. \`de\` or \`de-DE\`. A missing text answers in English, then German.`)
  .option(`--preview <preview>`, `A preview token.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, surface, lang, preview } = await promptForMissing(
          _options,
          tourSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/my\/tours\/{key}".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
        if (surface !== undefined) {
          appendQuery(_query, "surface", surface, "form", true, false);
        }
        if (lang !== undefined) {
          appendQuery(_query, "lang", lang, "form", true, false);
        }
        if (preview !== undefined) {
          appendQuery(_query, "preview", preview, "form", true, false);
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
registerPromptSpecs(helpMy.commands.at(-1)!, tourSpecs, { method: "get" });
const searchSpecs: PromptSpec[] = [
  { key: "surface", option: "--surface <surface>", name: "surface", description: "Where the help is shown. Default `shop`.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "lang", option: "--lang <lang>", name: "lang", description: "The language, e.g. `de` or `de-DE`. A missing text answers in English, then German.", type: "string", required: false },
  { key: "q", option: "--q <q>", name: "q", description: "What to look for.", type: "string", required: false },
];
helpMy
  .command(`search`)
  .description(`Every word has to be found. A hit in the title comes first. From two characters, at most 20 hits, and only what the caller may read.`)
  .option(`--surface <surface>`, `Where the help is shown. Default \`shop\`.`)
  .option(`--lang <lang>`, `The language, e.g. \`de\` or \`de-DE\`. A missing text answers in English, then German.`)
  .option(`--q <q>`, `What to look for.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { surface, lang, q } = await promptForMissing(
          _options,
          searchSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/search";
        const _query: QueryPair[] = [];
        if (surface !== undefined) {
          appendQuery(_query, "surface", surface, "form", true, false);
        }
        if (lang !== undefined) {
          appendQuery(_query, "lang", lang, "form", true, false);
        }
        if (q !== undefined) {
          appendQuery(_query, "q", q, "form", true, false);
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
registerPromptSpecs(helpMy.commands.at(-1)!, searchSpecs, { method: "get" });
