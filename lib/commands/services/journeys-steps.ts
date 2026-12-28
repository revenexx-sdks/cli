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

export const journeysSteps = commandGroup("journeys-steps")
  .description(
    commandDescriptions["journeysSteps"] ??
      `The steps of each version as rows — kind, settings and the next, yes and no edges. Written by saving the canvas and frozen when the version goes live.`,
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
  { key: "journeyVersionId", option: "--journey-version-id <journey-version-id>", name: "journey_version_id", description: "Keep only rows whose `journey_version_id` equals this.", type: "string", required: false },
  { key: "journeyId", option: "--journey-id <journey-id>", name: "journey_id", description: "Keep only rows whose `journey_id` equals this.", type: "string", required: false },
  { key: "stepsVersion", option: "--steps-version <steps-version>", name: "version", description: "Keep only rows whose `version` equals this.", type: "string", required: false },
  { key: "key", option: "--key <key>", name: "key", description: "Keep only rows whose `key` equals this.", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "Keep only rows whose `kind` equals this.", type: "string", required: false },
  { key: "label", option: "--label <label>", name: "label", description: "Keep only rows whose `label` equals this.", type: "string", required: false },
  { key: "nextKey", option: "--next-key <next-key>", name: "next_key", description: "Keep only rows whose `next_key` equals this.", type: "string", required: false },
  { key: "yesKey", option: "--yes-key <yes-key>", name: "yes_key", description: "Keep only rows whose `yes_key` equals this.", type: "string", required: false },
  { key: "noKey", option: "--no-key <no-key>", name: "no_key", description: "Keep only rows whose `no_key` equals this.", type: "string", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Keep only rows whose `position` equals this.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
journeysSteps
  .command(`list`)
  .description(`Filter \`?journey_version_id=\` or \`?journey_id=&version=\`.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'.`)
  .option(`--id <id>`, `Keep only rows whose \`id\` equals this.`)
  .option(`--journey-version-id <journey-version-id>`, `Keep only rows whose \`journey_version_id\` equals this.`)
  .option(`--journey-id <journey-id>`, `Keep only rows whose \`journey_id\` equals this.`)
  .option(`--steps-version <steps-version>`, `Keep only rows whose \`version\` equals this.`)
  .option(`--key <key>`, `Keep only rows whose \`key\` equals this.`)
  .option(`--kind <kind>`, `Keep only rows whose \`kind\` equals this.`)
  .option(`--label <label>`, `Keep only rows whose \`label\` equals this.`)
  .option(`--next-key <next-key>`, `Keep only rows whose \`next_key\` equals this.`)
  .option(`--yes-key <yes-key>`, `Keep only rows whose \`yes_key\` equals this.`)
  .option(`--no-key <no-key>`, `Keep only rows whose \`no_key\` equals this.`)
  .option(`--position <position>`, `Keep only rows whose \`position\` equals this.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, id, journeyVersionId, journeyId, stepsVersion, key, kind, label, nextKey, yesKey, noKey, position, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/journeys\/steps";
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
        if (journeyVersionId !== undefined) {
          appendQuery(_query, "journey_version_id", journeyVersionId, "form", true, false);
        }
        if (journeyId !== undefined) {
          appendQuery(_query, "journey_id", journeyId, "form", true, false);
        }
        if (stepsVersion !== undefined) {
          appendQuery(_query, "version", stepsVersion, "form", true, false);
        }
        if (key !== undefined) {
          appendQuery(_query, "key", key, "form", true, false);
        }
        if (kind !== undefined) {
          appendQuery(_query, "kind", kind, "form", true, false);
        }
        if (label !== undefined) {
          appendQuery(_query, "label", label, "form", true, false);
        }
        if (nextKey !== undefined) {
          appendQuery(_query, "next_key", nextKey, "form", true, false);
        }
        if (yesKey !== undefined) {
          appendQuery(_query, "yes_key", yesKey, "form", true, false);
        }
        if (noKey !== undefined) {
          appendQuery(_query, "no_key", noKey, "form", true, false);
        }
        if (position !== undefined) {
          appendQuery(_query, "position", position, "form", true, false);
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
registerPromptSpecs(journeysSteps.commands.at(-1)!, listSpecs, { method: "get" });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/journeys/steps", hasLimit: true } },
];
journeysSteps
  .command(`get`)
  .description(`Returns one step of one journey version, with its kind, its settings and where it leads. Saving a draft writes its step rows anew, so a row id of a draft does not last. An unknown id answers 404.`)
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
        const _apiPath = "\/journeys\/steps\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(journeysSteps.commands.at(-1)!, getSpecs, { method: "get" });
