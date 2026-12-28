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

export const adsPlatforms = commandGroup("ads-platforms")
  .description(
    commandDescriptions["adsPlatforms"] ??
      `The merchant's own logins at Google, Meta and LinkedIn: whether each works, which ad accounts it reaches, and what an account can report conversions to.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const targetsSpecs: PromptSpec[] = [
  { key: "adAccountId", option: "--ad-account-id <ad-account-id>", name: "ad_account_id", description: "The ad account.", type: "string", required: true },
];
adsPlatforms
  .command(`targets`)
  .description(`Conversion actions for uploaded clicks at Google Ads, pixels at Meta, nothing at LinkedIn.`)
  .option(`--ad-account-id <ad-account-id>`, `The ad account.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { adAccountId } = await promptForMissing(
          _options,
          targetsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/conversion-targets";
        const _query: QueryPair[] = [];
        if (adAccountId !== undefined) {
          appendQuery(_query, "ad_account_id", adAccountId, "form", true, false);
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
registerPromptSpecs(adsPlatforms.commands.at(-1)!, targetsSpecs, { method: "get" });
const accountsSpecs: PromptSpec[] = [
  { key: "platform", option: "--platform <platform>", name: "platform", description: "Which platform.", type: "string", required: true, enum: ["google_ads","meta","linkedin"] },
];
adsPlatforms
  .command(`accounts`)
  .description(`Read from the platform on every call. \`added\` marks an account that is already here.`)
  .option(`--platform <platform>`, `Which platform.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { platform } = await promptForMissing(
          _options,
          accountsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/platform-accounts";
        const _query: QueryPair[] = [];
        if (platform !== undefined) {
          appendQuery(_query, "platform", platform, "form", true, false);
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
registerPromptSpecs(adsPlatforms.commands.at(-1)!, accountsSpecs, { method: "get" });
const addSpecs: PromptSpec[] = [
  { key: "externalAccountId", option: "--external-account-id <external-account-id>", name: "external_account_id", type: "string", required: true },
  { key: "platform", option: "--platform <platform>", name: "platform", type: "string", required: true, enum: ["google_ads","meta","linkedin"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
adsPlatforms
  .command(`add`)
  .description(`Name and currency are the platform's. From then on this app imports its spend, sends its conversions and uploads its audiences itself.`)
  .option(`--external-account-id <external-account-id>`, ``)
  .option(`--platform <platform>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { externalAccountId, platform, idempotencyKey } = await promptForMissing(
          _options,
          addSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/ads\/platform-accounts";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (externalAccountId !== undefined) {
          _payload["external_account_id"] = externalAccountId;
        }
        if (platform !== undefined) {
          _payload["platform"] = platform;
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
registerPromptSpecs(adsPlatforms.commands.at(-1)!, addSpecs, { method: "post" });
const listSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
adsPlatforms
  .command(`list`)
  .description(`One item per platform: \`state\` is \`connected\` or the reason it is not, and what this app does there. Asks Connect, never the platform.`)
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
        const _apiPath = "\/ads\/platforms";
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
registerPromptSpecs(adsPlatforms.commands.at(-1)!, listSpecs, { method: "get" });
