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

export const visitsTeam = commandGroup("visits-team")
  .description(
    commandDescriptions["visitsTeam"] ??
      `Figures per sales user for a manager's scope, while the tenant allows the team view.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const summarySpecs: PromptSpec[] = [
  { key: "from", option: "--from <from>", name: "from", description: "First day; default 30 days back.", type: "string", required: false },
  { key: "to", option: "--to <to>", name: "to", description: "Last day; default today.", type: "string", required: false },
];
visitsTeam
  .command(`summary`)
  .description(`Per person in the caller's team scope (all for a Cockpit user): visits completed, appointments planned, reports submitted, tasks open and done, activities logged. Refused with 409 team_view_off while the tenant switched the team view off.`)
  .option(`--from <from>`, `First day; default 30 days back.`)
  .option(`--to <to>`, `Last day; default today.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { from, to } = await promptForMissing(
          _options,
          summarySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/team\/summary";
        const _query: QueryPair[] = [];
        if (from !== undefined) {
          appendQuery(_query, "from", from, "form", true, false);
        }
        if (to !== undefined) {
          appendQuery(_query, "to", to, "form", true, false);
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
registerPromptSpecs(visitsTeam.commands.at(-1)!, summarySpecs, { method: "get" });
