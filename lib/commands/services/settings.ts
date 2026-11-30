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

export const settings = new Command("settings")
  .description(
    commandDescriptions["settings"] ??
      `Resolve an app's effective per-tenant / per-market settings (schema defaults merged with stored values; sensitive values masked).`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const getAppSettingsSpecs: PromptSpec[] = [
  { key: "app", option: "--app <app>", name: "app", description: "App name, e.g. `pages`.", type: "string", required: true },
  { key: "market", option: "--market <market>", name: "market", description: "Resolve market-scoped settings for this market code; falls back to the tenant value.", type: "string", required: false },
];
settings
  .command(`get-app-settings`)
  .description(`The tenant's effective settings for the app — the declared schema's defaults merged with stored tenant/market values. Sensitive settings are masked (listed in \`masked\`, omitted from \`settings\`).`)
  .option(`--app <app>`, `App name, e.g. \`pages\`.`)
  .option(`--market <market>`, `Resolve market-scoped settings for this market code; falls back to the tenant value.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { app, market } = await promptForMissing(
          _options,
          getAppSettingsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = `/settings/apps/{app}`.replace(`{app}`, app);
        const _payload: RequestParams = {};
        if (market !== undefined) {
          _payload[`market`] = market;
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
registerPromptSpecs(settings.commands.at(-1)!, getAppSettingsSpecs, { method: "get" });
const listStorefrontsSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
settings
  .command(`list-storefronts`)
  .description(`The shops the tenant runs: its active web domains in Experience Studio, with the market each is bound to and the page a sign-in link on it lands on. Sign-in and account links point at these.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { filter } = await promptForMissing(
          _options,
          listStorefrontsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = `/settings/storefronts`;
        const _payload: RequestParams = {};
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
registerPromptSpecs(settings.commands.at(-1)!, listStorefrontsSpecs, { method: "get" });
const listTeamSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
settings
  .command(`list-team`)
  .description(`The people who sign in to the tenant's Cockpit, for an app that offers one of them — as the person responsible for a task, say. Read by an app only: the request carries the platform's app context, and the app's installation must hold \`identity: team\` with read access, consented to by the tenant; otherwise the answer is 403 \`identity_team_not_granted\`. Each member's e-mail address takes the separate grant \`identity: team_email\`.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { filter } = await promptForMissing(
          _options,
          listTeamSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = `/settings/team`;
        const _payload: RequestParams = {};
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
registerPromptSpecs(settings.commands.at(-1)!, listTeamSpecs, { method: "get" });
