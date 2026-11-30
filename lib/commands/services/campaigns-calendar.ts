import { Command } from "commander";
import { hiddenAliasHelp } from "../../legacy-names.js";
import { sdkForProject } from "../../sdks.js";
import type { RequestParams } from "../../types.js";
import {
  actionRunner,
  commandDescriptions,
  parse,
} from "../../parser.js";
import {
  promptForMissing,
  type PromptSpec,
  registerPromptSpecs,
} from "../../interactive.js";

export const campaignsCalendar = new Command("campaigns-calendar")
  .description(
    commandDescriptions["campaignsCalendar"] ??
      `The marketing calendar: campaign windows, mail send times, promotion windows, automation live periods, page publish dates and due tasks in one range, each read from the app that owns it.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const readSpecs: PromptSpec[] = [
  { key: "from", option: "--from <from>", name: "from", description: "Start of the range, a date or a time. Required.", type: "string", required: false },
  { key: "to", option: "--to <to>", name: "to", description: "End of the range; a bare date means the whole day. At most 400 days after from.", type: "string", required: false },
  { key: "type", option: "--type <type>", name: "type", description: "Comma-separated kinds: campaign, mailing, promotion, journey, page, task.", type: "string", required: false },
  { key: "market", option: "--market <market>", name: "market", description: "Only campaigns in this market, or in no market.", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", description: "Only campaigns with this status.", type: "string", required: false },
  { key: "ownerId", option: "--owner-id <owner-id>", name: "owner_id", description: "Only campaigns of this owner.", type: "string", required: false },
  { key: "campaignId", option: "--campaign-id <campaign-id>", name: "campaign_id", description: "Only this campaign.", type: "string", required: false },
  { key: "scope", option: "--scope <scope>", name: "scope", description: "`all` (default) adds mails, promotions and automations of no campaign; `campaigns` shows campaign activity only. A campaign, status, owner or market filter implies `campaigns`.", type: "string", required: false, enum: ["all","campaigns"] },
];
campaignsCalendar
  .command(`read`)
  .description(`Campaign windows and due tasks from this app; mail send times, promotion windows, automation live periods and page publish dates read from their own apps on every call. Mails, promotions and automations of no campaign appear too unless \`scope=campaigns\` or a filter is set. With a filter (campaign, status, owner, market, \`scope=campaigns\`) every campaign it keeps is asked for its items whatever its window — the range applies to the items; campaign bars still show only the campaigns whose window touches the range. Every item names its \`lane\`; a promotion without an end and a live automation without an end are \`ongoing\`. A campaign still in draft inside its window carries \`warning: start_missed\`; two mails to one audience on one day are a \`same_audience_same_day\` warning. \`sources\` says which app answered.`)
  .option(`--from <from>`, `Start of the range, a date or a time. Required.`)
  .option(`--to <to>`, `End of the range; a bare date means the whole day. At most 400 days after from.`)
  .option(`--type <type>`, `Comma-separated kinds: campaign, mailing, promotion, journey, page, task.`)
  .option(`--market <market>`, `Only campaigns in this market, or in no market.`)
  .option(`--status <status>`, `Only campaigns with this status.`)
  .option(`--owner-id <owner-id>`, `Only campaigns of this owner.`)
  .option(`--campaign-id <campaign-id>`, `Only this campaign.`)
  .option(`--scope <scope>`, `\`all\` (default) adds mails, promotions and automations of no campaign; \`campaigns\` shows campaign activity only. A campaign, status, owner or market filter implies \`campaigns\`.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { from, to, type, market, status, ownerId, campaignId, scope } = await promptForMissing(
          _options,
          readSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = `/campaigns/calendar`;
        const _payload: RequestParams = {};
        if (from !== undefined) {
          _payload[`from`] = from;
        }
        if (to !== undefined) {
          _payload[`to`] = to;
        }
        if (type !== undefined) {
          _payload[`type`] = type;
        }
        if (market !== undefined) {
          _payload[`market`] = market;
        }
        if (status !== undefined) {
          _payload[`status`] = status;
        }
        if (ownerId !== undefined) {
          _payload[`owner_id`] = ownerId;
        }
        if (campaignId !== undefined) {
          _payload[`campaign_id`] = campaignId;
        }
        if (scope !== undefined) {
          _payload[`scope`] = scope;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
        };
        const _response = await _client.call(
          `get`,
          _apiPath,
          _headers,
          _payload,
        );
        parse(_response as Record<string, unknown>);
      },
    ),
  );
registerPromptSpecs(campaignsCalendar.commands.at(-1)!, readSpecs, { method: "get" });
