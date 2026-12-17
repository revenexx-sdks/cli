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

export const pipelineForecast = commandGroup("pipeline-forecast")
  .description(
    commandDescriptions["pipelineForecast"] ??
      `Open value and forecast, computed live: per stage, per month with an overdue row, and per owner, one total per currency.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const monthsSpecs: PromptSpec[] = [
  { key: "pipelineId", option: "--pipeline-id <pipeline-id>", name: "pipeline_id", description: "Only this pipeline.", type: "string", required: false },
  { key: "from", option: "--from <from>", name: "from", description: "From this month.", type: "string", required: false },
  { key: "to", option: "--to <to>", name: "to", description: "Up to this month.", type: "string", required: false },
  { key: "owner", option: "--owner <owner>", name: "owner", description: "Only this owner.", type: "string", required: false },
];
pipelineForecast
  .command(`months`)
  .description(`Open opportunities by the month of their expected close date, a row overdue for passed dates and undated for none, and what was won per month; one row per currency, never converted. \`owner=me\` always answers; another owner needs the team right and the tenant's switch.`)
  .option(`--pipeline-id <pipeline-id>`, `Only this pipeline.`)
  .option(`--from <from>`, `From this month.`)
  .option(`--to <to>`, `Up to this month.`)
  .option(`--owner <owner>`, `Only this owner.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { pipelineId, from, to, owner } = await promptForMissing(
          _options,
          monthsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/forecast";
        const _query: QueryPair[] = [];
        if (pipelineId !== undefined) {
          appendQuery(_query, "pipeline_id", pipelineId, "form", true, false);
        }
        if (from !== undefined) {
          appendQuery(_query, "from", from, "form", true, false);
        }
        if (to !== undefined) {
          appendQuery(_query, "to", to, "form", true, false);
        }
        if (owner !== undefined) {
          appendQuery(_query, "owner", owner, "form", true, false);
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
registerPromptSpecs(pipelineForecast.commands.at(-1)!, monthsSpecs, { method: "get" });
const byOwnerSpecs: PromptSpec[] = [
  { key: "pipelineId", option: "--pipeline-id <pipeline-id>", name: "pipeline_id", description: "Only this pipeline.", type: "string", required: false },
  { key: "from", option: "--from <from>", name: "from", description: "From this month.", type: "string", required: false },
  { key: "to", option: "--to <to>", name: "to", description: "Up to this month.", type: "string", required: false },
];
pipelineForecast
  .command(`by-owner`)
  .description(`The forecast rows per owner, for the opportunities in the scope of the team right, while the tenant's switch forecast_per_person is on.`)
  .option(`--pipeline-id <pipeline-id>`, `Only this pipeline.`)
  .option(`--from <from>`, `From this month.`)
  .option(`--to <to>`, `Up to this month.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { pipelineId, from, to } = await promptForMissing(
          _options,
          byOwnerSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/forecast\/by-owner";
        const _query: QueryPair[] = [];
        if (pipelineId !== undefined) {
          appendQuery(_query, "pipeline_id", pipelineId, "form", true, false);
        }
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
registerPromptSpecs(pipelineForecast.commands.at(-1)!, byOwnerSpecs, { method: "get" });
const summarySpecs: PromptSpec[] = [
  { key: "pipelineId", option: "--pipeline-id <pipeline-id>", name: "pipeline_id", description: "Only this pipeline; also answers per stage.", type: "string", required: false },
];
pipelineForecast
  .command(`summary`)
  .description(`Count, open and weighted value of the open opportunities in reach, one total per currency, and per stage and currency for one pipeline.`)
  .option(`--pipeline-id <pipeline-id>`, `Only this pipeline; also answers per stage.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { pipelineId } = await promptForMissing(
          _options,
          summarySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pipeline\/summary";
        const _query: QueryPair[] = [];
        if (pipelineId !== undefined) {
          appendQuery(_query, "pipeline_id", pipelineId, "form", true, false);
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
registerPromptSpecs(pipelineForecast.commands.at(-1)!, summarySpecs, { method: "get" });
