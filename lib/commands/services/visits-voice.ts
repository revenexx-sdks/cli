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

export const visitsVoice = commandGroup("visits-voice")
  .description(
    commandDescriptions["visitsVoice"] ??
      `A dictated summary turned into a report draft. The audio is never stored.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const transcribeSpecs: PromptSpec[] = [
  { key: "audio", option: "--audio <audio>", name: "audio", description: "The recording, base64.", type: "string", required: true },
  { key: "mimeType", option: "--mime-type <mime-type>", name: "mime_type", description: "e.g. audio/m4a.", type: "string", required: true },
  { key: "visitId", option: "--visit-id <visit-id>", name: "visit_id", description: "The visit.", type: "string", required: true },
  { key: "language", option: "--language <language>", name: "language", description: "e.g. de.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsVoice
  .command(`transcribe`)
  .description(`The visit's owner sends their own spoken summary (base64 audio). The platform's AI service turns it into text, which fills the report draft; fields a model filled are marked. The audio is never stored; the text is gone once the report is submitted. Off unless the tenant switched voice notes on.`)
  .option(`--audio <audio>`, `The recording, base64.`)
  .option(`--mime-type <mime-type>`, `e.g. audio/m4a.`)
  .option(`--visit-id <visit-id>`, `The visit.`)
  .option(`--language <language>`, `e.g. de.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { audio, mimeType, visitId, language, idempotencyKey } = await promptForMissing(
          _options,
          transcribeSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/voice-notes";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (audio !== undefined) {
          _payload["audio"] = audio;
        }
        if (language !== undefined) {
          _payload["language"] = language;
        }
        if (mimeType !== undefined) {
          _payload["mime_type"] = mimeType;
        }
        if (visitId !== undefined) {
          _payload["visit_id"] = visitId;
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
registerPromptSpecs(visitsVoice.commands.at(-1)!, transcribeSpecs, { method: "post" });
