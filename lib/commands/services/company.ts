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
  cliConfig,
  parse,
  parseBool,
  parseInteger,
  parseNumber,
} from "../../parser.js";
import {
  confirmDestructive,
  promptForMissing,
  type PromptSpec,
  registerPromptSpecs,
} from "../../interactive.js";

export const company = commandGroup("company")
  .description(
    commandDescriptions["company"] ??
      `The tenant as a merchant: its legal entities with imprint, contact and data protection details, brand profiles with colours and logos, certificates and social profiles, and everything one of its domains may show in one resolved answer. A sub-tenant follows its parent where its own value is empty.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const getBrandSpecs: PromptSpec[] = [
  { key: "domain", option: "--domain <domain>", name: "domain", description: "The host the surface runs on, without https.", type: "string", required: false },
  { key: "brandProfile", option: "--brand-profile <brand-profile>", name: "brand_profile", description: "The profile the surface chose. One that does not exist any more falls back.", type: "string", required: false },
];
company
  .command(`get-brand`)
  .description(`Only the brand.

An API key needs the scope \`company.brand.read\`.`)
  .option(`--domain <domain>`, `The host the surface runs on, without https.`)
  .option(`--brand-profile <brand-profile>`, `The profile the surface chose. One that does not exist any more falls back.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { domain, brandProfile } = await promptForMissing(
          _options,
          getBrandSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/brand";
        const _query: QueryPair[] = [];
        if (domain !== undefined) {
          appendQuery(_query, "domain", domain, "form", true, false);
        }
        if (brandProfile !== undefined) {
          appendQuery(_query, "brand_profile", brandProfile, "form", true, false);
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
registerPromptSpecs(company.commands.at(-1)!, getBrandSpecs, { method: "get" });
const listBrandProfilesSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
company
  .command(`list-brand-profiles`)
  .description(`The looks the tenant's surfaces choose from, the default first.

An API key needs the scope \`company.brands.read\`.`)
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
          listBrandProfilesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/brand-profiles";
        const _query: QueryPair[] = [];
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
registerPromptSpecs(company.commands.at(-1)!, listBrandProfilesSpecs, { method: "get" });
const createBrandProfileSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", type: "string", required: true },
  { key: "name", option: "--name <name>", name: "name", type: "string", required: true },
  { key: "primaryColor", option: "--primary-color <primary-color>", name: "primary_color", description: "Such as #f5a300.", type: "string", required: true },
  { key: "accentColor", option: "--accent-color <accent-color>", name: "accent_color", type: "string", required: false },
];
company
  .command(`create-brand-profile`)
  .description(`Add a brand profile.

An API key needs the scope \`company.brands.write\`.`)
  .option(`--key <key>`, ``)
  .option(`--name <name>`, ``)
  .option(`--primary-color <primary-color>`, `Such as #f5a300.`)
  .option(`--accent-color <accent-color>`, ``)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, name, primaryColor, accentColor } = await promptForMissing(
          _options,
          createBrandProfileSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/brand-profiles";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (key !== undefined) {
          _payload["key"] = key;
        }
        if (accentColor !== undefined) {
          _payload["accent_color"] = accentColor;
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (primaryColor !== undefined) {
          _payload["primary_color"] = primaryColor;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        const _response = await _client.call(
          `post`,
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
registerPromptSpecs(company.commands.at(-1)!, createBrandProfileSpecs, { method: "post" });
const deleteBrandProfileSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.", type: "string", required: true, resource: { listPath: "/company/brand-profiles", hasLimit: false } },
  { key: "ifMatch", option: "--if-match <if-match>", name: "If-Match", description: "The version you read.", type: "string", required: true },
];
company
  .command(`delete-brand-profile`)
  .description(`409 for the default, for a record of the parent, and while a legal entity or a sub-tenant builds on it. Its pictures stay reachable.

An API key needs the scope \`company.brands.write\`.`)
  .option(`--key <key>`, `The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.`)
  .option(`--if-match <if-match>`, `The version you read.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, ifMatch } = await promptForMissing(
          _options,
          deleteBrandProfileSpecs,
          _command,
        );
        await confirmDestructive(`company delete-brand-profile`);
        const _client = await sdkForProject();
        const _apiPath = "\/company\/brand-profiles\/{key}".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
        };
        if (ifMatch !== undefined) {
          _headers["If-Match"] = simpleValue(ifMatch, false, false);
        }
        const _response = await _client.call(
          `delete`,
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
registerPromptSpecs(company.commands.at(-1)!, deleteBrandProfileSpecs, { method: "delete", destructive: true });
const getBrandProfileSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.", type: "string", required: true, resource: { listPath: "/company/brand-profiles", hasLimit: false } },
];
company
  .command(`get-brand-profile`)
  .description(`One brand profile.

An API key needs the scope \`company.brands.read\`.`)
  .option(`--key <key>`, `The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key } = await promptForMissing(
          _options,
          getBrandProfileSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/brand-profiles\/{key}".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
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
registerPromptSpecs(company.commands.at(-1)!, getBrandProfileSpecs, { method: "get" });
const updateBrandProfileSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.", type: "string", required: true, resource: { listPath: "/company/brand-profiles", hasLimit: false } },
  { key: "ifMatch", option: "--if-match <if-match>", name: "If-Match", description: "The version you read.", type: "string", required: true },
  { key: "accentColor", option: "--accent-color <accent-color>", name: "accent_color", type: "string", required: false },
  { key: "name", option: "--name <name>", name: "name", type: "string", required: false },
  { key: "primaryColor", option: "--primary-color <primary-color>", name: "primary_color", description: "Such as #f5a300.", type: "string", required: false },
];
company
  .command(`update-brand-profile`)
  .description(`A colour that no text reads on is stored as given; \`contrast\` shows what the clients draw.

An API key needs the scope \`company.brands.write\`.`)
  .option(`--key <key>`, `The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.`)
  .option(`--if-match <if-match>`, `The version you read.`)
  .option(`--accent-color <accent-color>`, ``)
  .option(`--name <name>`, ``)
  .option(`--primary-color <primary-color>`, `Such as #f5a300.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, ifMatch, accentColor, name, primaryColor } = await promptForMissing(
          _options,
          updateBrandProfileSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/brand-profiles\/{key}".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (accentColor !== undefined) {
          _payload["accent_color"] = accentColor;
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (primaryColor !== undefined) {
          _payload["primary_color"] = primaryColor;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (ifMatch !== undefined) {
          _headers["If-Match"] = simpleValue(ifMatch, false, false);
        }
        const _response = await _client.call(
          `patch`,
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
registerPromptSpecs(company.commands.at(-1)!, updateBrandProfileSpecs, { method: "patch" });
const deleteBrandAssetSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.", type: "string", required: true, resource: { listPath: "/company/brand-profiles", hasLimit: false } },
  { key: "slot", option: "--slot <slot>", name: "slot", description: "Which picture of the profile: `logo_light` for white and light surfaces, `logo_on_color` for the primary colour and dark surfaces, `symbol` for the square mark, `favicon` for where the symbol does not serve as one.", type: "string", required: true, enum: ["logo_light","logo_on_color","symbol","favicon"] },
  { key: "ifMatch", option: "--if-match <if-match>", name: "If-Match", description: "The version you read.", type: "string", required: true },
];
company
  .command(`delete-brand-asset`)
  .description(`Take a picture out of the profile.

An API key needs the scope \`company.brands.write\`.`)
  .option(`--key <key>`, `The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.`)
  .option(`--slot <slot>`, `Which picture of the profile: \`logo_light\` for white and light surfaces, \`logo_on_color\` for the primary colour and dark surfaces, \`symbol\` for the square mark, \`favicon\` for where the symbol does not serve as one.`)
  .option(`--if-match <if-match>`, `The version you read.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, slot, ifMatch } = await promptForMissing(
          _options,
          deleteBrandAssetSpecs,
          _command,
        );
        await confirmDestructive(`company delete-brand-asset`);
        const _client = await sdkForProject();
        const _apiPath = "\/company\/brand-profiles\/{key}\/assets\/{slot}".replace("{key}", encodeURIComponent(simpleValue(key, false, false))).replace("{slot}", encodeURIComponent(simpleValue(slot, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "application/json",
        };
        if (ifMatch !== undefined) {
          _headers["If-Match"] = simpleValue(ifMatch, false, false);
        }
        const _response = await _client.call(
          `delete`,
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
registerPromptSpecs(company.commands.at(-1)!, deleteBrandAssetSpecs, { method: "delete", destructive: true });
const putBrandAssetSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.", type: "string", required: true, resource: { listPath: "/company/brand-profiles", hasLimit: false } },
  { key: "slot", option: "--slot <slot>", name: "slot", description: "Which picture of the profile: `logo_light` for white and light surfaces, `logo_on_color` for the primary colour and dark surfaces, `symbol` for the square mark, `favicon` for where the symbol does not serve as one.", type: "string", required: true, enum: ["logo_light","logo_on_color","symbol","favicon"] },
  { key: "ifMatch", option: "--if-match <if-match>", name: "If-Match", description: "The version you read.", type: "string", required: true },
  { key: "body", option: "--body <body>", name: "data", description: "The picture itself. A logo is at most 1 MB, a symbol or favicon 512 KB.", type: "string", required: true },
];
company
  .command(`put-brand-asset`)
  .description(`Its content decides what it is. An SVG that could run or fetch something is refused; of the rest only known elements and attributes are kept.

An API key needs the scope \`company.brands.write\`.`)
  .option(`--key <key>`, `The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.`)
  .option(`--slot <slot>`, `Which picture of the profile: \`logo_light\` for white and light surfaces, \`logo_on_color\` for the primary colour and dark surfaces, \`symbol\` for the square mark, \`favicon\` for where the symbol does not serve as one.`)
  .option(`--if-match <if-match>`, `The version you read.`)
  .option(`--body <body>`, `The picture itself. A logo is at most 1 MB, a symbol or favicon 512 KB.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        // The global --data is the documented body flag: let it satisfy the
        // required --body before promptForMissing() asks for it.
        if (cliConfig.data !== undefined) {
          (_options as Record<string, unknown>)["body"] ??= cliConfig.data;
        }
        const { key, slot, ifMatch, body } = await promptForMissing(
          _options,
          putBrandAssetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/brand-profiles\/{key}\/assets\/{slot}".replace("{key}", encodeURIComponent(simpleValue(key, false, false))).replace("{slot}", encodeURIComponent(simpleValue(slot, false, false)));
        const _query: QueryPair[] = [];
        const _payload: unknown = body !== undefined || cliConfig.data !== undefined ? (body ?? cliConfig.data) : undefined;
        const _headers: Record<string, string> = {
          "content-type": "image/svg+xml",
          "accept": "application/json",
        };
        if (ifMatch !== undefined) {
          _headers["If-Match"] = simpleValue(ifMatch, false, false);
        }
        const _response = await _client.call(
          `put`,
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
registerPromptSpecs(company.commands.at(-1)!, putBrandAssetSpecs, { method: "put" });
const setDefaultBrandProfileSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.", type: "string", required: true, resource: { listPath: "/company/brand-profiles", hasLimit: false } },
];
company
  .command(`set-default-brand-profile`)
  .description(`Make it the default, shown wherever nobody names another.

An API key needs the scope \`company.brands.write\`.`)
  .option(`--key <key>`, `The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key } = await promptForMissing(
          _options,
          setDefaultBrandProfileSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/brand-profiles\/{key}\/default".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "application/json",
        };
        const _response = await _client.call(
          `post`,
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
registerPromptSpecs(company.commands.at(-1)!, setDefaultBrandProfileSpecs, { method: "post" });
const restoreBrandProfileSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.", type: "string", required: true, resource: { listPath: "/company/brand-profiles", hasLimit: false } },
  { key: "revision", option: "--revision <revision>", name: "revision", description: "The id of the entry.", type: "integer", required: true },
  { key: "ifMatch", option: "--if-match <if-match>", name: "If-Match", description: "The version you read.", type: "string", required: true },
];
company
  .command(`restore-brand-profile`)
  .description(`Takes the values from right after one entry of the history and saves them as a new change.

An API key needs the scope \`company.brands.write\`.`)
  .option(`--key <key>`, `The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.`)
  .option(`--revision <revision>`, `The id of the entry.`, parseInteger)
  .option(`--if-match <if-match>`, `The version you read.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, revision, ifMatch } = await promptForMissing(
          _options,
          restoreBrandProfileSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/brand-profiles\/{key}\/restore".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (revision !== undefined) {
          _payload["revision"] = revision;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (ifMatch !== undefined) {
          _headers["If-Match"] = simpleValue(ifMatch, false, false);
        }
        const _response = await _client.call(
          `post`,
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
registerPromptSpecs(company.commands.at(-1)!, restoreBrandProfileSpecs, { method: "post" });
const listBrandProfileUsagesSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.", type: "string", required: true, resource: { listPath: "/company/brand-profiles", hasLimit: false } },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
company
  .command(`list-brand-profile-usages`)
  .description(`What builds on it, and so keeps it from being removed.

An API key needs the scope \`company.brands.read\`.`)
  .option(`--key <key>`, `The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, filter } = await promptForMissing(
          _options,
          listBrandProfileUsagesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/brand-profiles\/{key}\/usages".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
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
registerPromptSpecs(company.commands.at(-1)!, listBrandProfileUsagesSpecs, { method: "get" });
const listCertificatesSpecs: PromptSpec[] = [
  { key: "legalEntity", option: "--legal-entity <legal-entity>", name: "legal_entity", description: "Only those this company holds, and those all of them hold.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
company
  .command(`list-certificates`)
  .description(`The certificates and standards the companies hold.

An API key needs the scope \`company.entities.read\`.`)
  .option(`--legal-entity <legal-entity>`, `Only those this company holds, and those all of them hold.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { legalEntity, filter } = await promptForMissing(
          _options,
          listCertificatesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/certificates";
        const _query: QueryPair[] = [];
        if (legalEntity !== undefined) {
          appendQuery(_query, "legal_entity", legalEntity, "form", true, false);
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
registerPromptSpecs(company.commands.at(-1)!, listCertificatesSpecs, { method: "get" });
const createCertificateSpecs: PromptSpec[] = [
  { key: "issuer", option: "--issuer <issuer>", name: "issuer", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", type: "string", required: false },
  { key: "legalEntity", option: "--legal-entity <legal-entity>", name: "legal_entity", description: "Key of the company that holds it. Empty means all of them.", type: "string", required: false },
  { key: "name", option: "--name <name>", name: "name", type: "string", required: false },
  { key: "number", option: "--number <number>", name: "number", type: "string", required: false },
  { key: "public", option: "--public <public>", name: "public", description: "Whether visitors see it.", type: "boolean", required: false },
  { key: "url", option: "--url <url>", name: "url", description: "https only.", type: "string", required: false },
  { key: "validUntil", option: "--valid-until <valid-until>", name: "valid_until", description: "The last day, as YYYY-MM-DD. After it, the certificate is not shown any more.", type: "string", required: false },
];
company
  .command(`create-certificate`)
  .description(`Needs a name. It is not public until \`public\` says so.

An API key needs the scope \`company.entities.write\`.`)
  .option(`--issuer <issuer>`, ``)
  .option(`--kind <kind>`, ``)
  .option(`--legal-entity <legal-entity>`, `Key of the company that holds it. Empty means all of them.`)
  .option(`--name <name>`, ``)
  .option(`--number <number>`, ``)
  .option(
    `--public [value]`,
    `Whether visitors see it.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--url <url>`, `https only.`)
  .option(`--valid-until <valid-until>`, `The last day, as YYYY-MM-DD. After it, the certificate is not shown any more.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { issuer, kind, legalEntity, name, number, public: xPublic, url, validUntil } = await promptForMissing(
          _options,
          createCertificateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/certificates";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (issuer !== undefined) {
          _payload["issuer"] = issuer;
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (legalEntity !== undefined) {
          _payload["legal_entity"] = legalEntity;
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (number !== undefined) {
          _payload["number"] = number;
        }
        if (xPublic !== undefined) {
          _payload["public"] = xPublic;
        }
        if (url !== undefined) {
          _payload["url"] = url;
        }
        if (validUntil !== undefined) {
          _payload["valid_until"] = validUntil;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        const _response = await _client.call(
          `post`,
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
registerPromptSpecs(company.commands.at(-1)!, createCertificateSpecs, { method: "post" });
const deleteCertificateSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.", type: "string", required: true, resource: { listPath: "/company/certificates", hasLimit: false } },
  { key: "ifMatch", option: "--if-match <if-match>", name: "If-Match", description: "The version you read.", type: "string", required: true },
];
company
  .command(`delete-certificate`)
  .description(`409 for one of the parent.

An API key needs the scope \`company.entities.write\`.`)
  .option(`--key <key>`, `The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.`)
  .option(`--if-match <if-match>`, `The version you read.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, ifMatch } = await promptForMissing(
          _options,
          deleteCertificateSpecs,
          _command,
        );
        await confirmDestructive(`company delete-certificate`);
        const _client = await sdkForProject();
        const _apiPath = "\/company\/certificates\/{key}".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
        };
        if (ifMatch !== undefined) {
          _headers["If-Match"] = simpleValue(ifMatch, false, false);
        }
        const _response = await _client.call(
          `delete`,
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
registerPromptSpecs(company.commands.at(-1)!, deleteCertificateSpecs, { method: "delete", destructive: true });
const getCertificateSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.", type: "string", required: true, resource: { listPath: "/company/certificates", hasLimit: false } },
];
company
  .command(`get-certificate`)
  .description(`One certificate.

An API key needs the scope \`company.entities.read\`.`)
  .option(`--key <key>`, `The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key } = await promptForMissing(
          _options,
          getCertificateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/certificates\/{key}".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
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
registerPromptSpecs(company.commands.at(-1)!, getCertificateSpecs, { method: "get" });
const updateCertificateSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.", type: "string", required: true, resource: { listPath: "/company/certificates", hasLimit: false } },
  { key: "ifMatch", option: "--if-match <if-match>", name: "If-Match", description: "The version you read.", type: "string", required: true },
  { key: "issuer", option: "--issuer <issuer>", name: "issuer", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", type: "string", required: false },
  { key: "legalEntity", option: "--legal-entity <legal-entity>", name: "legal_entity", description: "Key of the company that holds it. Empty means all of them.", type: "string", required: false },
  { key: "name", option: "--name <name>", name: "name", type: "string", required: false },
  { key: "number", option: "--number <number>", name: "number", type: "string", required: false },
  { key: "public", option: "--public <public>", name: "public", description: "Whether visitors see it.", type: "boolean", required: false },
  { key: "url", option: "--url <url>", name: "url", description: "https only.", type: "string", required: false },
  { key: "validUntil", option: "--valid-until <valid-until>", name: "valid_until", description: "The last day, as YYYY-MM-DD. After it, the certificate is not shown any more.", type: "string", required: false },
];
company
  .command(`update-certificate`)
  .description(`Change a certificate. Only the fields given change.

An API key needs the scope \`company.entities.write\`.`)
  .option(`--key <key>`, `The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.`)
  .option(`--if-match <if-match>`, `The version you read.`)
  .option(`--issuer <issuer>`, ``)
  .option(`--kind <kind>`, ``)
  .option(`--legal-entity <legal-entity>`, `Key of the company that holds it. Empty means all of them.`)
  .option(`--name <name>`, ``)
  .option(`--number <number>`, ``)
  .option(
    `--public [value]`,
    `Whether visitors see it.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--url <url>`, `https only.`)
  .option(`--valid-until <valid-until>`, `The last day, as YYYY-MM-DD. After it, the certificate is not shown any more.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, ifMatch, issuer, kind, legalEntity, name, number, public: xPublic, url, validUntil } = await promptForMissing(
          _options,
          updateCertificateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/certificates\/{key}".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (issuer !== undefined) {
          _payload["issuer"] = issuer;
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (legalEntity !== undefined) {
          _payload["legal_entity"] = legalEntity;
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (number !== undefined) {
          _payload["number"] = number;
        }
        if (xPublic !== undefined) {
          _payload["public"] = xPublic;
        }
        if (url !== undefined) {
          _payload["url"] = url;
        }
        if (validUntil !== undefined) {
          _payload["valid_until"] = validUntil;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (ifMatch !== undefined) {
          _headers["If-Match"] = simpleValue(ifMatch, false, false);
        }
        const _response = await _client.call(
          `patch`,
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
registerPromptSpecs(company.commands.at(-1)!, updateCertificateSpecs, { method: "patch" });
const deleteCertificateDocumentSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.", type: "string", required: true, resource: { listPath: "/company/certificates", hasLimit: false } },
  { key: "ifMatch", option: "--if-match <if-match>", name: "If-Match", description: "The version you read.", type: "string", required: true },
];
company
  .command(`delete-certificate-document`)
  .description(`Take the PDF away from a certificate.

An API key needs the scope \`company.entities.write\`.`)
  .option(`--key <key>`, `The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.`)
  .option(`--if-match <if-match>`, `The version you read.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, ifMatch } = await promptForMissing(
          _options,
          deleteCertificateDocumentSpecs,
          _command,
        );
        await confirmDestructive(`company delete-certificate-document`);
        const _client = await sdkForProject();
        const _apiPath = "\/company\/certificates\/{key}\/document".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "application/json",
        };
        if (ifMatch !== undefined) {
          _headers["If-Match"] = simpleValue(ifMatch, false, false);
        }
        const _response = await _client.call(
          `delete`,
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
registerPromptSpecs(company.commands.at(-1)!, deleteCertificateDocumentSpecs, { method: "delete", destructive: true });
const getCertificateDocumentSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.", type: "string", required: true, resource: { listPath: "/company/certificates", hasLimit: false } },
];
company
  .command(`get-certificate-document`)
  .description(`The PDF kept with a certificate.

An API key needs the scope \`company.entities.read\`.`)
  .option(`--key <key>`, `The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key } = await promptForMissing(
          _options,
          getCertificateDocumentSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/certificates\/{key}\/document".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "application/pdf",
        };
        const _response = await _client.call(
          `get`,
          _apiPath,
          _headers,
          _payload,
          "arraybuffer",
          _query,
        );
        // Raw bytes go to stdout as they are: redirect them into a file.
        process.stdout.write(Buffer.from(_response as ArrayBuffer));
      },
    ),
  );
registerPromptSpecs(company.commands.at(-1)!, getCertificateDocumentSpecs, { method: "get" });
const putCertificateDocumentSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.", type: "string", required: true, resource: { listPath: "/company/certificates", hasLimit: false } },
  { key: "ifMatch", option: "--if-match <if-match>", name: "If-Match", description: "The version you read.", type: "string", required: true },
  { key: "body", option: "--body <body>", name: "data", description: "The PDF itself, at most 5 MB.", type: "file", required: true },
];
company
  .command(`put-certificate-document`)
  .description(`Keep a PDF with a certificate.

An API key needs the scope \`company.entities.write\`.`)
  .option(`--key <key>`, `The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.`)
  .option(`--if-match <if-match>`, `The version you read.`)
  .option(`--body <body>`, `The PDF itself, at most 5 MB.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        // The global --data is the documented body flag: let it satisfy the
        // required --body before promptForMissing() asks for it.
        if (cliConfig.data !== undefined) {
          (_options as Record<string, unknown>)["body"] ??= cliConfig.data;
        }
        const { key, ifMatch, body } = await promptForMissing(
          _options,
          putCertificateDocumentSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/certificates\/{key}\/document".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
        const _payload: unknown = body !== undefined || cliConfig.data !== undefined ? (body ?? cliConfig.data) !== undefined ? await resolveFileParam((body ?? cliConfig.data)) : undefined : undefined;
        const _headers: Record<string, string> = {
          "content-type": "application/pdf",
          "accept": "application/json",
        };
        if (ifMatch !== undefined) {
          _headers["If-Match"] = simpleValue(ifMatch, false, false);
        }
        const _response = await _client.call(
          `put`,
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
registerPromptSpecs(company.commands.at(-1)!, putCertificateDocumentSpecs, { method: "put" });
const listEntitiesSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
company
  .command(`list-entities`)
  .description(`Keys and names for a field in which somebody chooses.

An API key needs the scope \`company.entities.read\`.`)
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
          listEntitiesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/entities";
        const _query: QueryPair[] = [];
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
registerPromptSpecs(company.commands.at(-1)!, listEntitiesSpecs, { method: "get" });
const listLegalEntitiesSpecs: PromptSpec[] = [
  { key: "q", option: "--q <q>", name: "q", description: "Part of a key, a name, a VAT ID or a city.", type: "string", required: false },
  { key: "page", option: "--page <page>", name: "page", description: "Page of the list, starting at 1. A page holds 25 legal entities, and `meta.pages` says how many pages there are.", type: "integer", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
company
  .command(`list-legal-entities`)
  .description(`The companies the tenant sells as, the default first, 25 a page.

An API key needs the scope \`company.entities.read\`.`)
  .option(`--q <q>`, `Part of a key, a name, a VAT ID or a city.`)
  .option(`--page <page>`, `Page of the list, starting at 1. A page holds 25 legal entities, and \`meta.pages\` says how many pages there are.`, parseInteger)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { q, page, filter } = await promptForMissing(
          _options,
          listLegalEntitiesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/legal-entities";
        const _query: QueryPair[] = [];
        if (q !== undefined) {
          appendQuery(_query, "q", q, "form", true, false);
        }
        if (page !== undefined) {
          appendQuery(_query, "page", page, "form", true, false);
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
registerPromptSpecs(company.commands.at(-1)!, listLegalEntitiesSpecs, { method: "get" });
const createLegalEntitySpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", type: "string", required: true },
  { key: "address", option: "--address <address>", name: "address", type: "object", required: true },
  { key: "imprintContact", option: "--imprint-contact <imprint-contact>", name: "imprint_contact", type: "object", required: true },
  { key: "legalForm", option: "--legal-form <legal-form>", name: "legal_form", type: "string", required: true },
  { key: "legalName", option: "--legal-name <legal-name>", name: "legal_name", type: "string", required: true },
  { key: "tradingName", option: "--trading-name <trading-name>", name: "trading_name", type: "string", required: true },
  { key: "brandProfile", option: "--brand-profile <brand-profile>", name: "brand_profile", description: "Key of a brand profile. Empty means the default one.", type: "string", required: false },
  { key: "contact", option: "--contact <contact>", name: "contact", type: "object", required: false },
  { key: "description", option: "--description <description>", name: "description", type: "string", required: false },
  { key: "dpo", option: "--dpo <dpo>", name: "dpo", type: "object", required: false },
  { key: "economicId", option: "--economic-id <economic-id>", name: "economic_id", type: "string", required: false },
  { key: "euRepresentative", option: "--eu-representative <eu-representative>", name: "eu_representative", type: "string", required: false },
  { key: "privacyAuthority", option: "--privacy-authority <privacy-authority>", name: "privacy_authority", type: "string", required: false },
  { key: "privacyContactEmail", option: "--privacy-contact-email <privacy-contact-email>", name: "privacy_contact_email", type: "string", required: false },
  { key: "professionalRules", option: "--professional-rules <professional-rules>", name: "professional_rules", type: "string", required: false },
  { key: "register", option: "--register <register>", name: "register", type: "object", required: false },
  { key: "representatives", option: "--representatives <representatives>", name: "representatives", type: "object", required: false },
  { key: "supervisoryAuthority", option: "--supervisory-authority <supervisory-authority>", name: "supervisory_authority", type: "string", required: false },
  { key: "taxNumber", option: "--tax-number <tax-number>", name: "tax_number", description: "Never public. Absent for somebody who does not administer the tenant.", type: "string", required: false },
  { key: "vatId", option: "--vat-id <vat-id>", name: "vat_id", type: "string", required: false },
];
company
  .command(`create-legal-entity`)
  .description(`Needs \`key\`, \`legal_name\`, \`legal_form\`, \`trading_name\`, \`address\` and \`imprint_contact\`. The key never changes afterwards. Announced as \`revenexx.ledger.profile.changed\`.

An API key needs the scope \`company.entities.write\`.`)
  .option(`--key <key>`, ``)
  .option(`--address <address>`, ``)
  .option(`--imprint-contact <imprint-contact>`, ``)
  .option(`--legal-form <legal-form>`, ``)
  .option(`--legal-name <legal-name>`, ``)
  .option(`--trading-name <trading-name>`, ``)
  .option(`--brand-profile <brand-profile>`, `Key of a brand profile. Empty means the default one.`)
  .option(`--contact <contact>`, ``)
  .option(`--description <description>`, ``)
  .option(`--dpo <dpo>`, ``)
  .option(`--economic-id <economic-id>`, ``)
  .option(`--eu-representative <eu-representative>`, ``)
  .option(`--privacy-authority <privacy-authority>`, ``)
  .option(`--privacy-contact-email <privacy-contact-email>`, ``)
  .option(`--professional-rules <professional-rules>`, ``)
  .option(`--register <register>`, ``)
  .option(`--representatives <representatives>`, ``)
  .option(`--supervisory-authority <supervisory-authority>`, ``)
  .option(`--tax-number <tax-number>`, `Never public. Absent for somebody who does not administer the tenant.`)
  .option(`--vat-id <vat-id>`, ``)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, address, imprintContact, legalForm, legalName, tradingName, brandProfile, contact, description, dpo, economicId, euRepresentative, privacyAuthority, privacyContactEmail, professionalRules, register, representatives, supervisoryAuthority, taxNumber, vatId } = await promptForMissing(
          _options,
          createLegalEntitySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/legal-entities";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (key !== undefined) {
          _payload["key"] = key;
        }
        if (address !== undefined) {
          _payload["address"] = resolveBodyParam(address);
        }
        if (brandProfile !== undefined) {
          _payload["brand_profile"] = brandProfile;
        }
        if (contact !== undefined) {
          _payload["contact"] = resolveBodyParam(contact);
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (dpo !== undefined) {
          _payload["dpo"] = resolveBodyParam(dpo);
        }
        if (economicId !== undefined) {
          _payload["economic_id"] = economicId;
        }
        if (euRepresentative !== undefined) {
          _payload["eu_representative"] = euRepresentative;
        }
        if (imprintContact !== undefined) {
          _payload["imprint_contact"] = resolveBodyParam(imprintContact);
        }
        if (legalForm !== undefined) {
          _payload["legal_form"] = legalForm;
        }
        if (legalName !== undefined) {
          _payload["legal_name"] = legalName;
        }
        if (privacyAuthority !== undefined) {
          _payload["privacy_authority"] = privacyAuthority;
        }
        if (privacyContactEmail !== undefined) {
          _payload["privacy_contact_email"] = privacyContactEmail;
        }
        if (professionalRules !== undefined) {
          _payload["professional_rules"] = professionalRules;
        }
        if (register !== undefined) {
          _payload["register"] = resolveBodyParam(register);
        }
        if (representatives !== undefined) {
          _payload["representatives"] = resolveBodyParam(representatives);
        }
        if (supervisoryAuthority !== undefined) {
          _payload["supervisory_authority"] = supervisoryAuthority;
        }
        if (taxNumber !== undefined) {
          _payload["tax_number"] = taxNumber;
        }
        if (tradingName !== undefined) {
          _payload["trading_name"] = tradingName;
        }
        if (vatId !== undefined) {
          _payload["vat_id"] = vatId;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        const _response = await _client.call(
          `post`,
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
registerPromptSpecs(company.commands.at(-1)!, createLegalEntitySpecs, { method: "post" });
const deleteLegalEntitySpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.", type: "string", required: true, resource: { listPath: "/company/legal-entities", hasLimit: false } },
  { key: "ifMatch", option: "--if-match <if-match>", name: "If-Match", description: "The version you read.", type: "string", required: true },
];
company
  .command(`delete-legal-entity`)
  .description(`In a sub-tenant that changed an inherited one, this drops its own values and the record follows the parent again. 409 for the default, for a record of the parent, and while a sub-tenant builds on it. Also 409 while a market or a domain of the tenant names it as its seller, with the code \`legal_entity_in_use\` and the \`usages\`; 503 when that cannot be checked.

An API key needs the scope \`company.entities.write\`.`)
  .option(`--key <key>`, `The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.`)
  .option(`--if-match <if-match>`, `The version you read.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, ifMatch } = await promptForMissing(
          _options,
          deleteLegalEntitySpecs,
          _command,
        );
        await confirmDestructive(`company delete-legal-entity`);
        const _client = await sdkForProject();
        const _apiPath = "\/company\/legal-entities\/{key}".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
        };
        if (ifMatch !== undefined) {
          _headers["If-Match"] = simpleValue(ifMatch, false, false);
        }
        const _response = await _client.call(
          `delete`,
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
registerPromptSpecs(company.commands.at(-1)!, deleteLegalEntitySpecs, { method: "delete", destructive: true });
const getLegalEntitySpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.", type: "string", required: true, resource: { listPath: "/company/legal-entities", hasLimit: false } },
];
company
  .command(`get-legal-entity`)
  .description(`One legal entity.

An API key needs the scope \`company.entities.read\`.`)
  .option(`--key <key>`, `The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key } = await promptForMissing(
          _options,
          getLegalEntitySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/legal-entities\/{key}".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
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
registerPromptSpecs(company.commands.at(-1)!, getLegalEntitySpecs, { method: "get" });
const updateLegalEntitySpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.", type: "string", required: true, resource: { listPath: "/company/legal-entities", hasLimit: false } },
  { key: "ifMatch", option: "--if-match <if-match>", name: "If-Match", description: "The version you read.", type: "string", required: true },
  { key: "address", option: "--address <address>", name: "address", type: "object", required: false },
  { key: "brandProfile", option: "--brand-profile <brand-profile>", name: "brand_profile", description: "Key of a brand profile. Empty means the default one.", type: "string", required: false },
  { key: "contact", option: "--contact <contact>", name: "contact", type: "object", required: false },
  { key: "description", option: "--description <description>", name: "description", type: "string", required: false },
  { key: "dpo", option: "--dpo <dpo>", name: "dpo", type: "object", required: false },
  { key: "economicId", option: "--economic-id <economic-id>", name: "economic_id", type: "string", required: false },
  { key: "euRepresentative", option: "--eu-representative <eu-representative>", name: "eu_representative", type: "string", required: false },
  { key: "imprintContact", option: "--imprint-contact <imprint-contact>", name: "imprint_contact", type: "object", required: false },
  { key: "legalForm", option: "--legal-form <legal-form>", name: "legal_form", type: "string", required: false },
  { key: "legalName", option: "--legal-name <legal-name>", name: "legal_name", type: "string", required: false },
  { key: "privacyAuthority", option: "--privacy-authority <privacy-authority>", name: "privacy_authority", type: "string", required: false },
  { key: "privacyContactEmail", option: "--privacy-contact-email <privacy-contact-email>", name: "privacy_contact_email", type: "string", required: false },
  { key: "professionalRules", option: "--professional-rules <professional-rules>", name: "professional_rules", type: "string", required: false },
  { key: "register", option: "--register <register>", name: "register", type: "object", required: false },
  { key: "representatives", option: "--representatives <representatives>", name: "representatives", type: "object", required: false },
  { key: "supervisoryAuthority", option: "--supervisory-authority <supervisory-authority>", name: "supervisory_authority", type: "string", required: false },
  { key: "taxNumber", option: "--tax-number <tax-number>", name: "tax_number", description: "Never public. Absent for somebody who does not administer the tenant.", type: "string", required: false },
  { key: "tradingName", option: "--trading-name <trading-name>", name: "trading_name", type: "string", required: false },
  { key: "vatId", option: "--vat-id <vat-id>", name: "vat_id", type: "string", required: false },
];
company
  .command(`update-legal-entity`)
  .description(`Null empties a field; in a sub-tenant it follows the parent again. 412 when the record changed since the version in \`If-Match\`, 428 without one, 409 for a tenant that was taken off.

An API key needs the scope \`company.entities.write\`.`)
  .option(`--key <key>`, `The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.`)
  .option(`--if-match <if-match>`, `The version you read.`)
  .option(`--address <address>`, ``)
  .option(`--brand-profile <brand-profile>`, `Key of a brand profile. Empty means the default one.`)
  .option(`--contact <contact>`, ``)
  .option(`--description <description>`, ``)
  .option(`--dpo <dpo>`, ``)
  .option(`--economic-id <economic-id>`, ``)
  .option(`--eu-representative <eu-representative>`, ``)
  .option(`--imprint-contact <imprint-contact>`, ``)
  .option(`--legal-form <legal-form>`, ``)
  .option(`--legal-name <legal-name>`, ``)
  .option(`--privacy-authority <privacy-authority>`, ``)
  .option(`--privacy-contact-email <privacy-contact-email>`, ``)
  .option(`--professional-rules <professional-rules>`, ``)
  .option(`--register <register>`, ``)
  .option(`--representatives <representatives>`, ``)
  .option(`--supervisory-authority <supervisory-authority>`, ``)
  .option(`--tax-number <tax-number>`, `Never public. Absent for somebody who does not administer the tenant.`)
  .option(`--trading-name <trading-name>`, ``)
  .option(`--vat-id <vat-id>`, ``)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, ifMatch, address, brandProfile, contact, description, dpo, economicId, euRepresentative, imprintContact, legalForm, legalName, privacyAuthority, privacyContactEmail, professionalRules, register, representatives, supervisoryAuthority, taxNumber, tradingName, vatId } = await promptForMissing(
          _options,
          updateLegalEntitySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/legal-entities\/{key}".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (address !== undefined) {
          _payload["address"] = resolveBodyParam(address);
        }
        if (brandProfile !== undefined) {
          _payload["brand_profile"] = brandProfile;
        }
        if (contact !== undefined) {
          _payload["contact"] = resolveBodyParam(contact);
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (dpo !== undefined) {
          _payload["dpo"] = resolveBodyParam(dpo);
        }
        if (economicId !== undefined) {
          _payload["economic_id"] = economicId;
        }
        if (euRepresentative !== undefined) {
          _payload["eu_representative"] = euRepresentative;
        }
        if (imprintContact !== undefined) {
          _payload["imprint_contact"] = resolveBodyParam(imprintContact);
        }
        if (legalForm !== undefined) {
          _payload["legal_form"] = legalForm;
        }
        if (legalName !== undefined) {
          _payload["legal_name"] = legalName;
        }
        if (privacyAuthority !== undefined) {
          _payload["privacy_authority"] = privacyAuthority;
        }
        if (privacyContactEmail !== undefined) {
          _payload["privacy_contact_email"] = privacyContactEmail;
        }
        if (professionalRules !== undefined) {
          _payload["professional_rules"] = professionalRules;
        }
        if (register !== undefined) {
          _payload["register"] = resolveBodyParam(register);
        }
        if (representatives !== undefined) {
          _payload["representatives"] = resolveBodyParam(representatives);
        }
        if (supervisoryAuthority !== undefined) {
          _payload["supervisory_authority"] = supervisoryAuthority;
        }
        if (taxNumber !== undefined) {
          _payload["tax_number"] = taxNumber;
        }
        if (tradingName !== undefined) {
          _payload["trading_name"] = tradingName;
        }
        if (vatId !== undefined) {
          _payload["vat_id"] = vatId;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (ifMatch !== undefined) {
          _headers["If-Match"] = simpleValue(ifMatch, false, false);
        }
        const _response = await _client.call(
          `patch`,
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
registerPromptSpecs(company.commands.at(-1)!, updateLegalEntitySpecs, { method: "patch" });
const setDefaultLegalEntitySpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.", type: "string", required: true, resource: { listPath: "/company/legal-entities", hasLimit: false } },
];
company
  .command(`set-default-legal-entity`)
  .description(`Make it the default, the seller wherever a domain or a market names none.

An API key needs the scope \`company.entities.write\`.`)
  .option(`--key <key>`, `The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key } = await promptForMissing(
          _options,
          setDefaultLegalEntitySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/legal-entities\/{key}\/default".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "application/json",
        };
        const _response = await _client.call(
          `post`,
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
registerPromptSpecs(company.commands.at(-1)!, setDefaultLegalEntitySpecs, { method: "post" });
const listLegalEntityUsagesSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.", type: "string", required: true, resource: { listPath: "/company/legal-entities", hasLimit: false } },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
company
  .command(`list-legal-entity-usages`)
  .description(`What builds on it, and so keeps it from being removed. 503 when the markets or domains cannot be read.

An API key needs the scope \`company.entities.read\`.`)
  .option(`--key <key>`, `The key of the record. It never changes. A legal entity and a brand profile keep the key chosen when they were added; a certificate gets its key from the service. A key with no record behind it is refused with 404.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, filter } = await promptForMissing(
          _options,
          listLegalEntityUsagesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/legal-entities\/{key}\/usages".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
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
registerPromptSpecs(company.commands.at(-1)!, listLegalEntityUsagesSpecs, { method: "get" });
company
  .command(`get-profile`)
  .description(`Social profiles and a short description of the tenant.

An API key needs the scope \`company.entities.read\`.`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/company\/profile";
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
const updateProfileSpecs: PromptSpec[] = [
  { key: "ifMatch", option: "--if-match <if-match>", name: "If-Match", description: "The version you read.", type: "string", required: true },
  { key: "description", option: "--description <description>", name: "description", type: "string", required: false },
  { key: "sameAs", option: "--same-as <same-as>", name: "same_as", type: "object", required: false },
];
company
  .command(`update-profile`)
  .description(`Change the profile. Only the fields given change.

An API key needs the scope \`company.entities.write\`.`)
  .option(`--if-match <if-match>`, `The version you read.`)
  .option(`--description <description>`, ``)
  .option(`--same-as <same-as>`, ``)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { ifMatch, description, sameAs } = await promptForMissing(
          _options,
          updateProfileSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/profile";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (sameAs !== undefined) {
          _payload["same_as"] = resolveBodyParam(sameAs);
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (ifMatch !== undefined) {
          _headers["If-Match"] = simpleValue(ifMatch, false, false);
        }
        const _response = await _client.call(
          `patch`,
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
registerPromptSpecs(company.commands.at(-1)!, updateProfileSpecs, { method: "patch" });
const getPublicSpecs: PromptSpec[] = [
  { key: "domain", option: "--domain <domain>", name: "domain", description: "The host the surface runs on, without https.", type: "string", required: true },
  { key: "brandProfile", option: "--brand-profile <brand-profile>", name: "brand_profile", description: "The profile the surface chose. One that does not exist any more falls back.", type: "string", required: false },
];
company
  .command(`get-public`)
  .description(`Everything a domain may show.

An API key needs the scope \`company.public.read\`.`)
  .option(`--domain <domain>`, `The host the surface runs on, without https.`)
  .option(`--brand-profile <brand-profile>`, `The profile the surface chose. One that does not exist any more falls back.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { domain, brandProfile } = await promptForMissing(
          _options,
          getPublicSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/public";
        const _query: QueryPair[] = [];
        if (domain !== undefined) {
          appendQuery(_query, "domain", domain, "form", true, false);
        }
        if (brandProfile !== undefined) {
          appendQuery(_query, "brand_profile", brandProfile, "form", true, false);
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
registerPromptSpecs(company.commands.at(-1)!, getPublicSpecs, { method: "get" });
const listRevisionsSpecs: PromptSpec[] = [
  { key: "entity", option: "--entity <entity>", name: "entity", description: "Only changes to records of this kind. Any other value is refused with 422.", type: "string", required: false, enum: ["legal_entity","brand_profile","certificate","tenant_profile"] },
  { key: "key", option: "--key <key>", name: "key", description: "The record.", type: "string", required: false },
  { key: "before", option: "--before <before>", name: "before", description: "`meta.next_before` of the previous page.", type: "integer", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
company
  .command(`list-revisions`)
  .description(`Somebody who does not administer the tenant sees neither the tax number nor unpublished details of the data protection officer.

An API key needs the scope \`company.entities.read\`.`)
  .option(`--entity <entity>`, `Only changes to records of this kind. Any other value is refused with 422.`)
  .option(`--key <key>`, `The record.`)
  .option(`--before <before>`, `\`meta.next_before\` of the previous page.`, parseInteger)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { entity, key, before, filter } = await promptForMissing(
          _options,
          listRevisionsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/company\/revisions";
        const _query: QueryPair[] = [];
        if (entity !== undefined) {
          appendQuery(_query, "entity", entity, "form", true, false);
        }
        if (key !== undefined) {
          appendQuery(_query, "key", key, "form", true, false);
        }
        if (before !== undefined) {
          appendQuery(_query, "before", before, "form", true, false);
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
registerPromptSpecs(company.commands.at(-1)!, listRevisionsSpecs, { method: "get" });
