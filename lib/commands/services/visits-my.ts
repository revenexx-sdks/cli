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

export const visitsMy = commandGroup("visits-my")
  .description(
    commandDescriptions["visitsMy"] ??
      `The acting person's own views: the day's agenda and what is recorded about them.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const agendaDaySpecs: PromptSpec[] = [
  { key: "date", option: "--date <date>", name: "date", description: "The day; default today.", type: "string", required: false },
];
visitsMy
  .command(`agenda-day`)
  .description(`The caller's own appointments of the day in time order, tasks due by its end, open visits, and busy times.`)
  .alias("visits-agenda-day")
  .option(`--date <date>`, `The day; default today.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { date } = await promptForMissing(
          _options,
          agendaDaySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/agenda";
        const _query: QueryPair[] = [];
        if (date !== undefined) {
          appendQuery(_query, "date", date, "form", true, false);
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
registerPromptSpecs(visitsMy.commands.at(-1)!, agendaDaySpecs, { method: "get" });
visitsMy
  .command(`recording`)
  .description(`Every recording in plain words, whether it is on, who can see it, and the retention period. No setting switches this answer off.`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/my\/recording";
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
