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

export const classificationsDelivery = commandGroup("classifications-delivery")
  .description(
    commandDescriptions["classificationsDelivery"] ??
      `A product's classification as a receiver asks for it — a punchout account, a channel, an export naming a system and release. Each product is delivered exact (it carries that class), derived (translated through the tenant's own mapping, which comes first, or the standard's official table between two releases) or as a gap. A code that maps to several is delivered only where the standard marks its primary successor; nothing is guessed. Features and their values are translated where a mapping gives them. The tenant's default target is a setting of this app.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const deliverSpecs: PromptSpec[] = [
  { key: "productIds", option: "--product-ids [product-ids...]", name: "product_ids", type: "array", required: true },
  { key: "features", option: "--features <features>", name: "features", description: "Deliver the features and values too (default false).", type: "boolean", required: false },
  { key: "locale", option: "--locale <locale>", name: "locale", description: "The language of the names.", type: "string", required: false },
  { key: "target", option: "--target <target>", name: "target", description: "The system and release to deliver in; null for the tenant's default.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
classificationsDelivery
  .command(`deliver`)
  .description(`Up to 200 products into one target (\`target: null\` = the tenant's default, the settings \`delivery_system\` and \`delivery_release\`). Per product, in the order asked: rule 1 \`exact\` — it carries a class in exactly that system and release; rules 2 and 3 \`derived\` — a class of the same system in another release, or of another system, translated (\`via: own_mapping\`, the tenant's own mappings, which come first; \`via: official\`, the standard's mapping table between the two releases, read from the classification service); rule 4 \`gap\` — nothing translates, \`class\` is null. A code that maps to several is delivered only where the standard marks its primary successor, or the tenant's own mappings leave one target (one, or one \`exact\` among several); nothing is guessed. \`from\` names the classification it was derived from. With \`features: true\`, the product's values of the classification attributes of the source system: \`value\` is the select code (a list for several), the amount, \`{min,max}\`, true/false or the text; \`unit\` the unit code; each feature and select value translated where a mapping gives it, else that feature is a \`gap\` with no value. A value the products app kept as free text or of the wrong kind is a gap. \`name\` and \`value_name\` are in the language of \`locale\`. With no target and no default, every product is a gap and \`target\` is null. Reads only, as the caller.`)
  .option(`--product-ids [product-ids...]`, ``)
  .option(
    `--features [value]`,
    `Deliver the features and values too (default false).`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--locale <locale>`, `The language of the names.`)
  .option(`--target <target>`, `The system and release to deliver in; null for the tenant's default.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { productIds, features, locale, target, idempotencyKey } = await promptForMissing(
          _options,
          deliverSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/deliver";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (features !== undefined) {
          _payload["features"] = features;
        }
        if (locale !== undefined) {
          _payload["locale"] = locale;
        }
        if (productIds !== undefined) {
          _payload["product_ids"] = productIds;
        }
        if (target !== undefined) {
          _payload["target"] = resolveBodyParam(target);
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
registerPromptSpecs(classificationsDelivery.commands.at(-1)!, deliverSpecs, { method: "post" });
classificationsDelivery
  .command(`default`)
  .description(`The system and release products are delivered in when a receiver names none (decision E42): the settings \`delivery_system\` and \`delivery_release\` of this app, null until both are set.`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/classifications\/delivery-default";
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
