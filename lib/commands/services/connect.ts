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

export const connect = commandGroup("connect")
  .description(
    commandDescriptions["connect"] ??
      `Short-lived provider tokens (Microsoft, Google, Meta, LinkedIn) for an app, for the connections its own manifest declares and the tenant connected and consented to in the Cockpit.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const createTokenSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The connection's `key` in the app's manifest.", type: "string", required: true },
  { key: "scopes", option: "--scopes [scopes...]", name: "scopes", description: "Only these of the declared scopes. Omit for all of them.", type: "array", required: false },
];
connect
  .command(`create-token`)
  .description(`Called by an app, with the platform's app context, for a connection its own manifest declares under \`connections\`. The tenant is the credential's; provider and scopes come from the declaration, and \`scopes\` can only narrow them. The answer is never cached by the gateway and carries \`Cache-Control: no-store\`.`)
  .option(`--key <key>`, `The connection's \`key\` in the app's manifest.`)
  .option(`--scopes [scopes...]`, `Only these of the declared scopes. Omit for all of them.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, scopes } = await promptForMissing(
          _options,
          createTokenSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/connect\/tokens";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (key !== undefined) {
          _payload["key"] = key;
        }
        if (scopes !== undefined) {
          _payload["scopes"] = scopes;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(connect.commands.at(-1)!, createTokenSpecs, { method: "post" });
