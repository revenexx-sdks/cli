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

export const newsPreferences = commandGroup("news-preferences")
  .description(
    commandDescriptions["newsPreferences"] ??
      `A person's notification settings per category and channel, quiet hours and digest, kept by the platform's messaging service and read and changed here for the person the gateway named.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

newsPreferences
  .command(`get`)
  .description(`The person's settings per category and channel, quiet hours and digest, as the messaging service keeps them for the person the gateway named.`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/news\/my\/preferences";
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
const setSpecs: PromptSpec[] = [
  { key: "choices", option: "--choices <choices>", name: "choices", type: "object", required: false },
  { key: "digest", option: "--digest <digest>", name: "digest", type: "object", required: false },
  { key: "quietHours", option: "--quiet-hours <quiet-hours>", name: "quiet_hours", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
newsPreferences
  .command(`set`)
  .description(`Only what the body names changes: \`choices[]\` (\`{app, category, channel, enabled}\`, \`enabled: null\` back to the default), \`quiet_hours\` (\`{start, end}\` or null), \`digest\` (\`{enabled}\` or null). Any other field — a person above all — is refused with 422.`)
  .option(`--choices <choices>`, ``)
  .option(`--digest <digest>`, ``)
  .option(`--quiet-hours <quiet-hours>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { choices, digest, quietHours, idempotencyKey } = await promptForMissing(
          _options,
          setSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/news\/my\/preferences";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (choices !== undefined) {
          _payload["choices"] = resolveBodyParam(choices);
        }
        if (digest !== undefined) {
          _payload["digest"] = resolveBodyParam(digest);
        }
        if (quietHours !== undefined) {
          _payload["quiet_hours"] = resolveBodyParam(quietHours);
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
registerPromptSpecs(newsPreferences.commands.at(-1)!, setSpecs, { method: "put" });
