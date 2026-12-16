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

export const marketplace = commandGroup("marketplace")
  .description(
    commandDescriptions["marketplace"] ??
      `What the tenant has installed: its apps, Cubes, integrations and themes, each with the version it runs and whether it is active or suspended.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const listInstalledSpecs: PromptSpec[] = [
  { key: "kind", option: "--kind <kind>", name: "kind", description: "Only this kind. Omit for all four. Any other value, or any other parameter, is refused with `400`.", type: "string", required: false, enum: ["apps","cubes","integrations","themes"] },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
marketplace
  .command(`list-installed`)
  .description(`The apps, Cubes, integrations and themes the tenant has installed, each with the version it runs and whether it is active or suspended. The tenant is the one the credential belongs to; there is no way to ask about another. Kept for up to a minute.`)
  .option(`--kind <kind>`, `Only this kind. Omit for all four. Any other value, or any other parameter, is refused with \`400\`.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { kind, filter } = await promptForMissing(
          _options,
          listInstalledSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/marketplace\/installed";
        const _query: QueryPair[] = [];
        if (kind !== undefined) {
          appendQuery(_query, "kind", kind, "form", true, false);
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
registerPromptSpecs(marketplace.commands.at(-1)!, listInstalledSpecs, { method: "get" });
