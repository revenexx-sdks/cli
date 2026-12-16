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

export const mailingsHealth = commandGroup("mailings-health")
  .description(
    commandDescriptions["mailingsHealth"] ??
      `The sending health over 30 days: bounce, complaint and unsubscribe rates, with an alert when complaints pass the limit mailbox providers enforce.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

mailingsHealth
  .command(`read`)
  .description(`Sent, delivered, bounced, complained and unsubscribed over the mailings of the last 30 days, the rates, and \`alert\` when the complaint rate passes the setting. \`bars\` are the three rates as bar-list rows in the language of Accept-Language, with the counts behind them and the alert sentence on the complaint row.`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/mailings\/health";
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
const summarySpecs: PromptSpec[] = [
  { key: "lang", option: "--lang <lang>", name: "lang", description: "Language of the texts; Accept-Language otherwise.", type: "string", required: false, enum: ["de","en"] },
  { key: "from", option: "--from <from>", name: "from", description: "First day of the window (tenant time zone); today when absent.", type: "string", required: false },
  { key: "to", option: "--to <to>", name: "to", description: "Last day of the window; 14 days after `from` when absent.", type: "string", required: false },
];
mailingsHealth
  .command(`summary`)
  .description(`For the Cockpit's marketing start page „Was steht an?“: mails sent this month (tenant time zone) as a KPI with how many are scheduled; the complaint alert of the sending health and mails that failed in the last 14 days as things that need attention; the scheduled mails whose send time lies in the window \`from\`…\`to\` (today … today + 14 days by default), dated in the tenant time zone, and mails being sent or prepared now as \`ongoing\`. Plain strings in the language of \`lang\` or Accept-Language (de unless en).`)
  .option(`--lang <lang>`, `Language of the texts; Accept-Language otherwise.`)
  .option(`--from <from>`, `First day of the window (tenant time zone); today when absent.`)
  .option(`--to <to>`, `Last day of the window; 14 days after \`from\` when absent.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { lang, from, to } = await promptForMissing(
          _options,
          summarySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/mailings\/summary";
        const _query: QueryPair[] = [];
        if (lang !== undefined) {
          appendQuery(_query, "lang", lang, "form", true, false);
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
registerPromptSpecs(mailingsHealth.commands.at(-1)!, summarySpecs, { method: "get" });
