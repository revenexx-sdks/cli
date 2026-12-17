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

export const newsAudiences = commandGroup("news-audiences")
  .description(
    commandDescriptions["newsAudiences"] ??
      `How many an announcement would reach, per audience entry, before it is published.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const previewSpecs: PromptSpec[] = [
  { key: "announcementId", option: "--announcement-id <announcement-id>", name: "announcement_id", description: "The draft whose audience is counted.", type: "string", required: false },
];
newsAudiences
  .command(`preview`)
  .description(`How many each entry of a draft's audience reaches, counted by the app that knows it (customers, audiences, sales users). An entry whose app cannot be asked is marked \`counted: false\`.`)
  .option(`--announcement-id <announcement-id>`, `The draft whose audience is counted.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { announcementId } = await promptForMissing(
          _options,
          previewSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/news\/audiences\/preview";
        const _query: QueryPair[] = [];
        if (announcementId !== undefined) {
          appendQuery(_query, "announcement_id", announcementId, "form", true, false);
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
registerPromptSpecs(newsAudiences.commands.at(-1)!, previewSpecs, { method: "get" });
