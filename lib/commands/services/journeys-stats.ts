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

export const journeysStats = commandGroup("journeys-stats")
  .description(
    commandDescriptions["journeysStats"] ??
      `The counters behind the report, per journey, version and step.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const listSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'.", type: "string", required: false },
  { key: "id", option: "--id <id>", name: "id", description: "Keep only rows whose `id` equals this.", type: "string", required: false },
  { key: "journeyId", option: "--journey-id <journey-id>", name: "journey_id", description: "Keep only rows whose `journey_id` equals this.", type: "string", required: false },
  { key: "statsVersion", option: "--stats-version <stats-version>", name: "version", description: "Keep only rows whose `version` equals this.", type: "string", required: false },
  { key: "stepKey", option: "--step-key <step-key>", name: "step_key", description: "Keep only rows whose `step_key` equals this.", type: "string", required: false },
  { key: "entered", option: "--entered <entered>", name: "entered", description: "Keep only rows whose `entered` equals this.", type: "string", required: false },
  { key: "passed", option: "--passed <passed>", name: "passed", description: "Keep only rows whose `passed` equals this.", type: "string", required: false },
  { key: "sent", option: "--sent <sent>", name: "sent", description: "Keep only rows whose `sent` equals this.", type: "string", required: false },
  { key: "skipped", option: "--skipped <skipped>", name: "skipped", description: "Keep only rows whose `skipped` equals this.", type: "string", required: false },
  { key: "failed", option: "--failed <failed>", name: "failed", description: "Keep only rows whose `failed` equals this.", type: "string", required: false },
  { key: "exited", option: "--exited <exited>", name: "exited", description: "Keep only rows whose `exited` equals this.", type: "string", required: false },
  { key: "clicked", option: "--clicked <clicked>", name: "clicked", description: "Keep only rows whose `clicked` equals this.", type: "string", required: false },
  { key: "goalReached", option: "--goal-reached <goal-reached>", name: "goal_reached", description: "Keep only rows whose `goal_reached` equals this.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
journeysStats
  .command(`list`)
  .description(`List step counters`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'.`)
  .option(`--id <id>`, `Keep only rows whose \`id\` equals this.`)
  .option(`--journey-id <journey-id>`, `Keep only rows whose \`journey_id\` equals this.`)
  .option(`--stats-version <stats-version>`, `Keep only rows whose \`version\` equals this.`)
  .option(`--step-key <step-key>`, `Keep only rows whose \`step_key\` equals this.`)
  .option(`--entered <entered>`, `Keep only rows whose \`entered\` equals this.`)
  .option(`--passed <passed>`, `Keep only rows whose \`passed\` equals this.`)
  .option(`--sent <sent>`, `Keep only rows whose \`sent\` equals this.`)
  .option(`--skipped <skipped>`, `Keep only rows whose \`skipped\` equals this.`)
  .option(`--failed <failed>`, `Keep only rows whose \`failed\` equals this.`)
  .option(`--exited <exited>`, `Keep only rows whose \`exited\` equals this.`)
  .option(`--clicked <clicked>`, `Keep only rows whose \`clicked\` equals this.`)
  .option(`--goal-reached <goal-reached>`, `Keep only rows whose \`goal_reached\` equals this.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, id, journeyId, statsVersion, stepKey, entered, passed, sent, skipped, failed, exited, clicked, goalReached, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/journeys\/step-stats";
        const _query: QueryPair[] = [];
        if (limit !== undefined) {
          appendQuery(_query, "limit", limit, "form", true, false);
        }
        if (offset !== undefined) {
          appendQuery(_query, "offset", offset, "form", true, false);
        }
        if (order !== undefined) {
          appendQuery(_query, "order", order, "form", true, false);
        }
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (journeyId !== undefined) {
          appendQuery(_query, "journey_id", journeyId, "form", true, false);
        }
        if (statsVersion !== undefined) {
          appendQuery(_query, "version", statsVersion, "form", true, false);
        }
        if (stepKey !== undefined) {
          appendQuery(_query, "step_key", stepKey, "form", true, false);
        }
        if (entered !== undefined) {
          appendQuery(_query, "entered", entered, "form", true, false);
        }
        if (passed !== undefined) {
          appendQuery(_query, "passed", passed, "form", true, false);
        }
        if (sent !== undefined) {
          appendQuery(_query, "sent", sent, "form", true, false);
        }
        if (skipped !== undefined) {
          appendQuery(_query, "skipped", skipped, "form", true, false);
        }
        if (failed !== undefined) {
          appendQuery(_query, "failed", failed, "form", true, false);
        }
        if (exited !== undefined) {
          appendQuery(_query, "exited", exited, "form", true, false);
        }
        if (clicked !== undefined) {
          appendQuery(_query, "clicked", clicked, "form", true, false);
        }
        if (goalReached !== undefined) {
          appendQuery(_query, "goal_reached", goalReached, "form", true, false);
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
registerPromptSpecs(journeysStats.commands.at(-1)!, listSpecs, { method: "get" });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/journeys/step-stats", hasLimit: true } },
];
journeysStats
  .command(`get`)
  .description(`Returns the counters of one step in one journey version, such as how many entered, passed, were sent a message or left. An unknown id answers 404.`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/journeys\/step-stats\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(journeysStats.commands.at(-1)!, getSpecs, { method: "get" });
