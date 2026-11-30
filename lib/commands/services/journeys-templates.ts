import { Command } from "commander";
import { hiddenAliasHelp } from "../../legacy-names.js";
import { resolveBodyParam } from "../../utils.js";
import { sdkForProject } from "../../sdks.js";
import type { RequestParams } from "../../types.js";
import {
  actionRunner,
  commandDescriptions,
  cliConfig,
  parse,
  parseInteger,
} from "../../parser.js";
import {
  promptForMissing,
  type PromptSpec,
  registerPromptSpecs,
} from "../../interactive.js";

export const journeysTemplates = new Command("journeys-templates")
  .description(
    commandDescriptions["journeysTemplates"] ??
      `The shipped flows — cart recovery, welcome, post-purchase, back in stock, and the B2B flows quote expiring, reorder reminder and win-back. Copying one makes a draft journey.`,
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
  { key: "code", option: "--code <code>", name: "code", description: "Keep only rows whose `code` equals this.", type: "string", required: false },
  { key: "tier", option: "--tier <tier>", name: "tier", description: "Keep only rows whose `tier` equals this.", type: "string", required: false },
  { key: "availability", option: "--availability <availability>", name: "availability", description: "Keep only rows whose `availability` equals this.", type: "string", required: false },
  { key: "triggerKind", option: "--trigger-kind <trigger-kind>", name: "trigger_kind", description: "Keep only rows whose `trigger_kind` equals this.", type: "string", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Keep only rows whose `position` equals this.", type: "string", required: false },
  { key: "active", option: "--active <active>", name: "active", description: "Keep only rows whose `active` equals this.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
journeysTemplates
  .command(`list`)
  .description(`List the shipped flows`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'.`)
  .option(`--id <id>`, `Keep only rows whose \`id\` equals this.`)
  .option(`--code <code>`, `Keep only rows whose \`code\` equals this.`)
  .option(`--tier <tier>`, `Keep only rows whose \`tier\` equals this.`)
  .option(`--availability <availability>`, `Keep only rows whose \`availability\` equals this.`)
  .option(`--trigger-kind <trigger-kind>`, `Keep only rows whose \`trigger_kind\` equals this.`)
  .option(`--position <position>`, `Keep only rows whose \`position\` equals this.`)
  .option(`--active <active>`, `Keep only rows whose \`active\` equals this.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, id, code, tier, availability, triggerKind, position, active, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = `/journeys/templates`;
        const _payload: RequestParams = {};
        if (limit !== undefined) {
          _payload[`limit`] = limit;
        }
        if (offset !== undefined) {
          _payload[`offset`] = offset;
        }
        if (order !== undefined) {
          _payload[`order`] = order;
        }
        if (id !== undefined) {
          _payload[`id`] = id;
        }
        if (code !== undefined) {
          _payload[`code`] = code;
        }
        if (tier !== undefined) {
          _payload[`tier`] = tier;
        }
        if (availability !== undefined) {
          _payload[`availability`] = availability;
        }
        if (triggerKind !== undefined) {
          _payload[`trigger_kind`] = triggerKind;
        }
        if (position !== undefined) {
          _payload[`position`] = position;
        }
        if (active !== undefined) {
          _payload[`active`] = active;
        }
        for (const _filter of filter as string[]) {
          const _eq = _filter.indexOf("=");
          if (_eq <= 0) {
            throw new Error(`--filter expects column=value, got "${_filter}"`);
          }
          _payload[_filter.slice(0, _eq)] = _filter.slice(_eq + 1);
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
registerPromptSpecs(journeysTemplates.commands.at(-1)!, listSpecs, { method: "get" });
const defaultsSpecs: PromptSpec[] = [
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
];
journeysTemplates
  .command(`defaults`)
  .description(`Deprecated since 0.4.1: use \`POST /journeys/templates/ensure\` (\`journeys.templates.ensure\`). This alias runs the same handler and gives the same answer. Idempotent: writes every shipped template that has no row and corrects one whose flow changed. A template another request wrote in the meantime is answered as existing. Always runs on real time, never backdated.`)
  .option(`--body <body>`, `Request body`)
  .action(
    actionRunner(
      async (_options, _command) => {
        // The global --data is the documented body flag: let it satisfy the
        // required --body before promptForMissing() asks for it.
        if (cliConfig.data !== undefined) {
          (_options as Record<string, unknown>).body ??= cliConfig.data;
        }
        const { body } = await promptForMissing(
          _options,
          defaultsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = `/journeys/templates/defaults`;
        const _payload: RequestParams = {};
        if (body !== undefined || cliConfig.data !== undefined) {
          Object.assign(_payload, resolveBodyParam(body ?? cliConfig.data));
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
        };
        const _response = await _client.call(
          `post`,
          _apiPath,
          _headers,
          _payload,
        );
        parse(_response as Record<string, unknown>);
      },
    ),
  );
registerPromptSpecs(journeysTemplates.commands.at(-1)!, defaultsSpecs, { method: "post" });
const ensureSpecs: PromptSpec[] = [
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
];
journeysTemplates
  .command(`ensure`)
  .description(`Idempotent: writes every shipped template that has no row and corrects one whose flow changed. Installing the app does the same; this is the write for a tenant installed without them. Reading the template list never writes. A template another request wrote in the meantime is answered as existing. Always runs on real time, never backdated.`)
  .option(`--body <body>`, `Request body`)
  .action(
    actionRunner(
      async (_options, _command) => {
        // The global --data is the documented body flag: let it satisfy the
        // required --body before promptForMissing() asks for it.
        if (cliConfig.data !== undefined) {
          (_options as Record<string, unknown>).body ??= cliConfig.data;
        }
        const { body } = await promptForMissing(
          _options,
          ensureSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = `/journeys/templates/ensure`;
        const _payload: RequestParams = {};
        if (body !== undefined || cliConfig.data !== undefined) {
          Object.assign(_payload, resolveBodyParam(body ?? cliConfig.data));
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
        };
        const _response = await _client.call(
          `post`,
          _apiPath,
          _headers,
          _payload,
        );
        parse(_response as Record<string, unknown>);
      },
    ),
  );
registerPromptSpecs(journeysTemplates.commands.at(-1)!, ensureSpecs, { method: "post" });
const copySpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", description: "e.g. cart_recovery", type: "string", required: true, resource: { listPath: "/journeys/templates", hasLimit: true } },
  { key: "campaignRef", option: "--campaign-ref <campaign-ref>", name: "campaign_ref", description: "The campaign the copy belongs to, when a campaign creates it.", type: "string", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "Defaults to the template name.", type: "string", required: false },
];
journeysTemplates
  .command(`copy`)
  .description(`Copy a template into a new draft journey`)
  .option(`--code <code>`, `e.g. cart_recovery`)
  .option(`--campaign-ref <campaign-ref>`, `The campaign the copy belongs to, when a campaign creates it.`)
  .option(`--name <name>`, `Defaults to the template name.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, campaignRef, name } = await promptForMissing(
          _options,
          copySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = `/journeys/templates/{code}/copy`.replace(`{code}`, code);
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (campaignRef !== undefined) {
          _payload[`campaign_ref`] = campaignRef;
        }
        if (name !== undefined) {
          _payload[`name`] = name;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
        };
        const _response = await _client.call(
          `post`,
          _apiPath,
          _headers,
          _payload,
        );
        parse(_response as Record<string, unknown>);
      },
    ),
  );
registerPromptSpecs(journeysTemplates.commands.at(-1)!, copySpecs, { method: "post" });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/journeys/templates", hasLimit: true } },
];
journeysTemplates
  .command(`get`)
  .description(`Read one template`)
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
        const _apiPath = `/journeys/templates/{id}`.replace(`{id}`, id);
        const _payload: RequestParams = {};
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
registerPromptSpecs(journeysTemplates.commands.at(-1)!, getSpecs, { method: "get" });
