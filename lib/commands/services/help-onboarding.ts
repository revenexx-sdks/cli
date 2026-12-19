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

export const helpOnboarding = commandGroup("help-onboarding")
  .description(
    commandDescriptions["helpOnboarding"] ??
      `How far the contacts of one customer are, for the sales user who looks after them.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const getSpecs: PromptSpec[] = [
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The customer.", type: "string", required: true },
  { key: "lang", option: "--lang <lang>", name: "lang", description: "The language, e.g. `de` or `de-DE`. A missing text answers in English, then German.", type: "string", required: false },
];
helpOnboarding
  .command(`get`)
  .description(`Per contact the start checklist and the tours, whether a prepared list was used, and the tours a sales user can show. A sales user needs revenexx.help.onboarding.read and the customer in its scope.`)
  .option(`--organization-id <organization-id>`, `The customer.`)
  .option(`--lang <lang>`, `The language, e.g. \`de\` or \`de-DE\`. A missing text answers in English, then German.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { organizationId, lang } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/help\/customers\/{organization_id}\/onboarding".replace("{organization_id}", encodeURIComponent(simpleValue(organizationId, false, false)));
        const _query: QueryPair[] = [];
        if (lang !== undefined) {
          appendQuery(_query, "lang", lang, "form", true, false);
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
registerPromptSpecs(helpOnboarding.commands.at(-1)!, getSpecs, { method: "get" });
