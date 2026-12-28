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

export const links = commandGroup("links")
  .description(
    commandDescriptions["links"] ??
      `Short links, fixed links, redirects, QR codes and their click counts on the tenant's link hosts (the cue links service).`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const hostIndexSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
links
  .command(`host-index`)
  .description(`The tenant's link hosts.`)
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
          hostIndexSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/links\/hosts";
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
registerPromptSpecs(links.commands.at(-1)!, hostIndexSpecs, { method: "get" });
const hostUpdateSpecs: PromptSpec[] = [
  { key: "host", option: "--host <host>", name: "host", description: "The link domain to change, as its hostname or its id. A host that is not one of your link domains is refused with 404 `host_not_found`.", type: "string", required: true, resource: { listPath: "/links/hosts", hasLimit: false } },
  { key: "codeAlphabet", option: "--code-alphabet <code-alphabet>", name: "code_alphabet", type: "string", required: false, enum: ["print_safe","alphanumeric","digits"] },
  { key: "codeCaseSensitive", option: "--code-case-sensitive <code-case-sensitive>", name: "code_case_sensitive", type: "boolean", required: false },
  { key: "codeLength", option: "--code-length <code-length>", name: "code_length", type: "integer", required: false },
  { key: "rootRedirect", option: "--root-redirect <root-redirect>", name: "root_redirect", type: "string", required: false },
  { key: "unknownPath", option: "--unknown-path <unknown-path>", name: "unknown_path", type: "string", required: false, enum: ["redirect_root","not_found"] },
];
links
  .command(`host-update`)
  .description(`Change a host's link settings. Administrator role.`)
  .option(`--host <host>`, `The link domain to change, as its hostname or its id. A host that is not one of your link domains is refused with 404 \`host_not_found\`.`)
  .option(`--code-alphabet <code-alphabet>`, ``)
  .option(
    `--code-case-sensitive [value]`,
    ``,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--code-length <code-length>`, ``, parseInteger)
  .option(`--root-redirect <root-redirect>`, ``)
  .option(`--unknown-path <unknown-path>`, ``)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { host, codeAlphabet, codeCaseSensitive, codeLength, rootRedirect, unknownPath } = await promptForMissing(
          _options,
          hostUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/links\/hosts\/{host}".replace("{host}", encodeURIComponent(simpleValue(host, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (codeAlphabet !== undefined) {
          _payload["code_alphabet"] = codeAlphabet;
        }
        if (codeCaseSensitive !== undefined) {
          _payload["code_case_sensitive"] = codeCaseSensitive;
        }
        if (codeLength !== undefined) {
          _payload["code_length"] = codeLength;
        }
        if (rootRedirect !== undefined) {
          _payload["root_redirect"] = rootRedirect;
        }
        if (unknownPath !== undefined) {
          _payload["unknown_path"] = unknownPath;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(links.commands.at(-1)!, hostUpdateSpecs, { method: "patch" });
const linkIndexSpecs: PromptSpec[] = [
  { key: "host", option: "--host <host>", name: "host", description: "Only links on this link domain, given as its hostname, for example go.example.com. Case does not matter.", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "Only links of this kind: `short`, `fixed`, `redirect_rule`, `product` or `app`. Any other value is ignored.", type: "string", required: false },
  { key: "q", option: "--q <q>", name: "q", description: "Text to search for in the path, the title and the target URLs. Case does not matter.", type: "string", required: false },
  { key: "page", option: "--page <page>", name: "page", description: "Page of the list, starting at 1. A page holds 50 links.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
links
  .command(`link-index`)
  .description(`The tenant's links, newest first.`)
  .option(`--host <host>`, `Only links on this link domain, given as its hostname, for example go.example.com. Case does not matter.`)
  .option(`--kind <kind>`, `Only links of this kind: \`short\`, \`fixed\`, \`redirect_rule\`, \`product\` or \`app\`. Any other value is ignored.`)
  .option(`--q <q>`, `Text to search for in the path, the title and the target URLs. Case does not matter.`)
  .option(`--page <page>`, `Page of the list, starting at 1. A page holds 50 links.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { host, kind, q, page, filter } = await promptForMissing(
          _options,
          linkIndexSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/links\/links";
        const _query: QueryPair[] = [];
        if (host !== undefined) {
          appendQuery(_query, "host", host, "form", true, false);
        }
        if (kind !== undefined) {
          appendQuery(_query, "kind", kind, "form", true, false);
        }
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
registerPromptSpecs(links.commands.at(-1)!, linkIndexSpecs, { method: "get" });
const linkStoreSpecs: PromptSpec[] = [
  { key: "campaignId", option: "--campaign-id <campaign-id>", name: "campaign_id", type: "string", required: false },
  { key: "expiresAt", option: "--expires-at <expires-at>", name: "expires_at", type: "string", required: false },
  { key: "host", option: "--host <host>", name: "host", description: "Tenant surface only: one of the tenant's link hosts.", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", type: "string", required: false, enum: ["short","fixed","redirect_rule"] },
  { key: "match", option: "--match <match>", name: "match", type: "string", required: false, enum: ["exact","prefix"] },
  { key: "passQuery", option: "--pass-query <pass-query>", name: "pass_query", type: "boolean", required: false },
  { key: "path", option: "--path <path>", name: "path", description: "Leave out for a short link to get a code from the host's settings.", type: "string", required: false },
  { key: "redirectStatus", option: "--redirect-status <redirect-status>", name: "redirect_status", type: "integer", required: false, enum: ["301","302"] },
  { key: "status", option: "--status <status>", name: "status", type: "string", required: false, enum: ["active","paused"] },
  { key: "tags", option: "--tags [tags...]", name: "tags", type: "array", required: false },
  { key: "targets", option: "--targets <targets>", name: "targets", type: "object", required: false },
  { key: "title", option: "--title <title>", name: "title", type: "string", required: false },
];
links
  .command(`link-store`)
  .description(`Create a link on one of the tenant's hosts. Administrator role.`)
  .option(`--campaign-id <campaign-id>`, ``)
  .option(`--expires-at <expires-at>`, ``)
  .option(`--host <host>`, `Tenant surface only: one of the tenant's link hosts.`)
  .option(`--kind <kind>`, ``)
  .option(`--match <match>`, ``)
  .option(
    `--pass-query [value]`,
    ``,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--path <path>`, `Leave out for a short link to get a code from the host's settings.`)
  .option(`--redirect-status <redirect-status>`, ``, parseInteger)
  .option(`--status <status>`, ``)
  .option(`--tags [tags...]`, ``)
  .option(`--targets <targets>`, ``)
  .option(`--title <title>`, ``)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { campaignId, expiresAt, host, kind, match, passQuery, path, redirectStatus, status, tags, targets, title } = await promptForMissing(
          _options,
          linkStoreSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/links\/links";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (campaignId !== undefined) {
          _payload["campaign_id"] = campaignId;
        }
        if (expiresAt !== undefined) {
          _payload["expires_at"] = expiresAt;
        }
        if (host !== undefined) {
          _payload["host"] = host;
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (match !== undefined) {
          _payload["match"] = match;
        }
        if (passQuery !== undefined) {
          _payload["pass_query"] = passQuery;
        }
        if (path !== undefined) {
          _payload["path"] = path;
        }
        if (redirectStatus !== undefined) {
          _payload["redirect_status"] = redirectStatus;
        }
        if (status !== undefined) {
          _payload["status"] = status;
        }
        if (tags !== undefined) {
          _payload["tags"] = tags;
        }
        if (targets !== undefined) {
          _payload["targets"] = resolveBodyParam(targets);
        }
        if (title !== undefined) {
          _payload["title"] = title;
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
registerPromptSpecs(links.commands.at(-1)!, linkStoreSpecs, { method: "post" });
const linkDestroySpecs: PromptSpec[] = [
  { key: "link", option: "--link <link>", name: "link", description: "The id of the link. An unknown id is refused with 404 `link_not_found`.", type: "string", required: true, resource: { listPath: "/links/links", hasLimit: false } },
];
links
  .command(`link-destroy`)
  .description(`Delete a link. Administrator role.`)
  .option(`--link <link>`, `The id of the link. An unknown id is refused with 404 \`link_not_found\`.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { link } = await promptForMissing(
          _options,
          linkDestroySpecs,
          _command,
        );
        await confirmDestructive(`links link-destroy`);
        const _client = await sdkForProject();
        const _apiPath = "\/links\/links\/{link}".replace("{link}", encodeURIComponent(simpleValue(link, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
        };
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
registerPromptSpecs(links.commands.at(-1)!, linkDestroySpecs, { method: "delete", destructive: true });
const linkShowSpecs: PromptSpec[] = [
  { key: "link", option: "--link <link>", name: "link", description: "The id of the link. An unknown id is refused with 404 `link_not_found`.", type: "string", required: true, resource: { listPath: "/links/links", hasLimit: false } },
];
links
  .command(`link-show`)
  .description(`One link.`)
  .option(`--link <link>`, `The id of the link. An unknown id is refused with 404 \`link_not_found\`.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { link } = await promptForMissing(
          _options,
          linkShowSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/links\/links\/{link}".replace("{link}", encodeURIComponent(simpleValue(link, false, false)));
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
registerPromptSpecs(links.commands.at(-1)!, linkShowSpecs, { method: "get" });
const linkUpdateSpecs: PromptSpec[] = [
  { key: "link", option: "--link <link>", name: "link", description: "The id of the link. An unknown id is refused with 404 `link_not_found`.", type: "string", required: true, resource: { listPath: "/links/links", hasLimit: false } },
  { key: "campaignId", option: "--campaign-id <campaign-id>", name: "campaign_id", type: "string", required: false },
  { key: "expiresAt", option: "--expires-at <expires-at>", name: "expires_at", type: "string", required: false },
  { key: "host", option: "--host <host>", name: "host", description: "Tenant surface only: one of the tenant's link hosts.", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", type: "string", required: false, enum: ["short","fixed","redirect_rule"] },
  { key: "match", option: "--match <match>", name: "match", type: "string", required: false, enum: ["exact","prefix"] },
  { key: "passQuery", option: "--pass-query <pass-query>", name: "pass_query", type: "boolean", required: false },
  { key: "path", option: "--path <path>", name: "path", description: "Leave out for a short link to get a code from the host's settings.", type: "string", required: false },
  { key: "redirectStatus", option: "--redirect-status <redirect-status>", name: "redirect_status", type: "integer", required: false, enum: ["301","302"] },
  { key: "status", option: "--status <status>", name: "status", type: "string", required: false, enum: ["active","paused"] },
  { key: "tags", option: "--tags [tags...]", name: "tags", type: "array", required: false },
  { key: "targets", option: "--targets <targets>", name: "targets", type: "object", required: false },
  { key: "title", option: "--title <title>", name: "title", type: "string", required: false },
];
links
  .command(`link-update`)
  .description(`Change a link. Administrator role.`)
  .option(`--link <link>`, `The id of the link. An unknown id is refused with 404 \`link_not_found\`.`)
  .option(`--campaign-id <campaign-id>`, ``)
  .option(`--expires-at <expires-at>`, ``)
  .option(`--host <host>`, `Tenant surface only: one of the tenant's link hosts.`)
  .option(`--kind <kind>`, ``)
  .option(`--match <match>`, ``)
  .option(
    `--pass-query [value]`,
    ``,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--path <path>`, `Leave out for a short link to get a code from the host's settings.`)
  .option(`--redirect-status <redirect-status>`, ``, parseInteger)
  .option(`--status <status>`, ``)
  .option(`--tags [tags...]`, ``)
  .option(`--targets <targets>`, ``)
  .option(`--title <title>`, ``)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { link, campaignId, expiresAt, host, kind, match, passQuery, path, redirectStatus, status, tags, targets, title } = await promptForMissing(
          _options,
          linkUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/links\/links\/{link}".replace("{link}", encodeURIComponent(simpleValue(link, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (campaignId !== undefined) {
          _payload["campaign_id"] = campaignId;
        }
        if (expiresAt !== undefined) {
          _payload["expires_at"] = expiresAt;
        }
        if (host !== undefined) {
          _payload["host"] = host;
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (match !== undefined) {
          _payload["match"] = match;
        }
        if (passQuery !== undefined) {
          _payload["pass_query"] = passQuery;
        }
        if (path !== undefined) {
          _payload["path"] = path;
        }
        if (redirectStatus !== undefined) {
          _payload["redirect_status"] = redirectStatus;
        }
        if (status !== undefined) {
          _payload["status"] = status;
        }
        if (tags !== undefined) {
          _payload["tags"] = tags;
        }
        if (targets !== undefined) {
          _payload["targets"] = resolveBodyParam(targets);
        }
        if (title !== undefined) {
          _payload["title"] = title;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(links.commands.at(-1)!, linkUpdateSpecs, { method: "patch" });
const linkQrSpecs: PromptSpec[] = [
  { key: "link", option: "--link <link>", name: "link", description: "The id of the link. An unknown id is refused with 404 `link_not_found`.", type: "string", required: true, resource: { listPath: "/links/links", hasLimit: false } },
  { key: "format", option: "--format <format>", name: "format", description: "`png` gives a PNG image. Any other value, or none, gives SVG.", type: "string", required: false },
  { key: "design", option: "--design <design>", name: "design", description: "The id of the QR design to draw with. Without it the default design is used, or plain black on white when there is none. An unknown id is refused with 404 `design_not_found`.", type: "string", required: false },
  { key: "size", option: "--size <size>", name: "size", description: "Width of the PNG in pixels, from 128 to 4096, 1024 by default. A value outside the range is moved to the nearest bound. Each module is drawn in whole pixels, so the image can differ a little from this size. SVG ignores it.", type: "string", required: false },
];
links
  .command(`link-qr`)
  .description(`The link's QR code as SVG or PNG; it encodes the link, never the target.`)
  .option(`--link <link>`, `The id of the link. An unknown id is refused with 404 \`link_not_found\`.`)
  .option(`--format <format>`, `\`png\` gives a PNG image. Any other value, or none, gives SVG.`)
  .option(`--design <design>`, `The id of the QR design to draw with. Without it the default design is used, or plain black on white when there is none. An unknown id is refused with 404 \`design_not_found\`.`)
  .option(`--size <size>`, `Width of the PNG in pixels, from 128 to 4096, 1024 by default. A value outside the range is moved to the nearest bound. Each module is drawn in whole pixels, so the image can differ a little from this size. SVG ignores it.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { link, format, design, size } = await promptForMissing(
          _options,
          linkQrSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/links\/links\/{link}\/qr".replace("{link}", encodeURIComponent(simpleValue(link, false, false)));
        const _query: QueryPair[] = [];
        if (format !== undefined) {
          appendQuery(_query, "format", format, "form", true, false);
        }
        if (design !== undefined) {
          appendQuery(_query, "design", design, "form", true, false);
        }
        if (size !== undefined) {
          appendQuery(_query, "size", size, "form", true, false);
        }
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "image/svg+xml",
        };
        const _response = await _client.call(
          `get`,
          _apiPath,
          _headers,
          _payload,
          "text",
          _query,
        );
        process.stdout.write(String(_response));
      },
    ),
  );
registerPromptSpecs(links.commands.at(-1)!, linkQrSpecs, { method: "get" });
const linkQrCheckSpecs: PromptSpec[] = [
  { key: "link", option: "--link <link>", name: "link", description: "The id of the link. An unknown id is refused with 404 `link_not_found`.", type: "string", required: true, resource: { listPath: "/links/links", hasLimit: false } },
  { key: "design", option: "--design <design>", name: "design", description: "The id of the QR design to check. Without it the default design is used, or plain black on white when there is none. An unknown id is refused with 404 `design_not_found`.", type: "string", required: false },
  { key: "distanceCm", option: "--distance-cm <distance-cm>", name: "distance_cm", description: "The distance in centimetres the code is scanned from, 30 by default. A value outside 5 to 500 is moved to the nearest bound. The minimum print width in the answer follows from it.", type: "string", required: false },
];
links
  .command(`link-qr-check`)
  .description(`Whether the QR code will scan, and its minimum print width.`)
  .option(`--link <link>`, `The id of the link. An unknown id is refused with 404 \`link_not_found\`.`)
  .option(`--design <design>`, `The id of the QR design to check. Without it the default design is used, or plain black on white when there is none. An unknown id is refused with 404 \`design_not_found\`.`)
  .option(`--distance-cm <distance-cm>`, `The distance in centimetres the code is scanned from, 30 by default. A value outside 5 to 500 is moved to the nearest bound. The minimum print width in the answer follows from it.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { link, design, distanceCm } = await promptForMissing(
          _options,
          linkQrCheckSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/links\/links\/{link}\/qr\/check".replace("{link}", encodeURIComponent(simpleValue(link, false, false)));
        const _query: QueryPair[] = [];
        if (design !== undefined) {
          appendQuery(_query, "design", design, "form", true, false);
        }
        if (distanceCm !== undefined) {
          appendQuery(_query, "distance_cm", distanceCm, "form", true, false);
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
registerPromptSpecs(links.commands.at(-1)!, linkQrCheckSpecs, { method: "get" });
const linkStatsSpecs: PromptSpec[] = [
  { key: "link", option: "--link <link>", name: "link", description: "The id of the link. An unknown id is refused with 404 `link_not_found`.", type: "string", required: true, resource: { listPath: "/links/links", hasLimit: false } },
  { key: "from", option: "--from <from>", name: "from", description: "First day of the period, as YYYY-MM-DD. Without it the period covers the seven days up to its end. A value in another form is ignored.", type: "string", required: false },
  { key: "to", option: "--to <to>", name: "to", description: "Last day of the period, as YYYY-MM-DD. That day is counted. Without it the period ends today. A value in another form is ignored.", type: "string", required: false },
];
links
  .command(`link-stats`)
  .description(`The clicks of a link, per day, by source, country, device and referrer, from beats.`)
  .option(`--link <link>`, `The id of the link. An unknown id is refused with 404 \`link_not_found\`.`)
  .option(`--from <from>`, `First day of the period, as YYYY-MM-DD. Without it the period covers the seven days up to its end. A value in another form is ignored.`)
  .option(`--to <to>`, `Last day of the period, as YYYY-MM-DD. That day is counted. Without it the period ends today. A value in another form is ignored.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { link, from, to } = await promptForMissing(
          _options,
          linkStatsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/links\/links\/{link}\/stats".replace("{link}", encodeURIComponent(simpleValue(link, false, false)));
        const _query: QueryPair[] = [];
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
registerPromptSpecs(links.commands.at(-1)!, linkStatsSpecs, { method: "get" });
links
  .command(`me-show`)
  .description(`The signed-in merchant, in the tenant they named.`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/links\/me";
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
const qrColorIndexSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
links
  .command(`qr-color-index`)
  .description(`The QR palette.`)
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
          qrColorIndexSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/links\/qr\/colors";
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
registerPromptSpecs(links.commands.at(-1)!, qrColorIndexSpecs, { method: "get" });
const qrColorStoreSpecs: PromptSpec[] = [
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: false },
];
links
  .command(`qr-color-store`)
  .description(`Add a colour to the QR palette.`)
  .option(`--body <body>`, `Request body`)
  .action(
    actionRunner(
      async (_options, _command) => {
        // The global --data is the documented body flag: let it satisfy the
        // required --body before promptForMissing() asks for it.
        if (cliConfig.data !== undefined) {
          (_options as Record<string, unknown>)["body"] ??= cliConfig.data;
        }
        const { body } = await promptForMissing(
          _options,
          qrColorStoreSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/links\/qr\/colors";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (body !== undefined || cliConfig.data !== undefined) {
          Object.assign(_payload, resolveBodyParam(body ?? cliConfig.data));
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
registerPromptSpecs(links.commands.at(-1)!, qrColorStoreSpecs, { method: "post" });
const qrColorDestroySpecs: PromptSpec[] = [
  { key: "color", option: "--color <color>", name: "color", description: "The id of the palette colour. An unknown id is refused with 404 `colour_not_found`.", type: "string", required: true, resource: { listPath: "/links/qr/colors", hasLimit: false } },
];
links
  .command(`qr-color-destroy`)
  .description(`Remove a palette colour.`)
  .option(`--color <color>`, `The id of the palette colour. An unknown id is refused with 404 \`colour_not_found\`.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { color } = await promptForMissing(
          _options,
          qrColorDestroySpecs,
          _command,
        );
        await confirmDestructive(`links qr-color-destroy`);
        const _client = await sdkForProject();
        const _apiPath = "\/links\/qr\/colors\/{color}".replace("{color}", encodeURIComponent(simpleValue(color, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
        };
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
registerPromptSpecs(links.commands.at(-1)!, qrColorDestroySpecs, { method: "delete", destructive: true });
const qrColorUpdateSpecs: PromptSpec[] = [
  { key: "color", option: "--color <color>", name: "color", description: "The id of the palette colour. An unknown id is refused with 404 `colour_not_found`.", type: "string", required: true, resource: { listPath: "/links/qr/colors", hasLimit: false } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: false },
];
links
  .command(`qr-color-update`)
  .description(`Change a palette colour.`)
  .option(`--color <color>`, `The id of the palette colour. An unknown id is refused with 404 \`colour_not_found\`.`)
  .option(`--body <body>`, `Request body`)
  .action(
    actionRunner(
      async (_options, _command) => {
        // The global --data is the documented body flag: let it satisfy the
        // required --body before promptForMissing() asks for it.
        if (cliConfig.data !== undefined) {
          (_options as Record<string, unknown>)["body"] ??= cliConfig.data;
        }
        const { color, body } = await promptForMissing(
          _options,
          qrColorUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/links\/qr\/colors\/{color}".replace("{color}", encodeURIComponent(simpleValue(color, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (body !== undefined || cliConfig.data !== undefined) {
          Object.assign(_payload, resolveBodyParam(body ?? cliConfig.data));
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(links.commands.at(-1)!, qrColorUpdateSpecs, { method: "patch" });
const qrDesignIndexSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
links
  .command(`qr-design-index`)
  .description(`The QR designs.`)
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
          qrDesignIndexSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/links\/qr\/designs";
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
registerPromptSpecs(links.commands.at(-1)!, qrDesignIndexSpecs, { method: "get" });
const qrDesignStoreSpecs: PromptSpec[] = [
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: false },
];
links
  .command(`qr-design-store`)
  .description(`Create a QR design.`)
  .option(`--body <body>`, `Request body`)
  .action(
    actionRunner(
      async (_options, _command) => {
        // The global --data is the documented body flag: let it satisfy the
        // required --body before promptForMissing() asks for it.
        if (cliConfig.data !== undefined) {
          (_options as Record<string, unknown>)["body"] ??= cliConfig.data;
        }
        const { body } = await promptForMissing(
          _options,
          qrDesignStoreSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/links\/qr\/designs";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (body !== undefined || cliConfig.data !== undefined) {
          Object.assign(_payload, resolveBodyParam(body ?? cliConfig.data));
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
registerPromptSpecs(links.commands.at(-1)!, qrDesignStoreSpecs, { method: "post" });
const qrDesignDestroySpecs: PromptSpec[] = [
  { key: "design", option: "--design <design>", name: "design", description: "The id of the QR design. An unknown id is refused with 404 `design_not_found`.", type: "string", required: true, resource: { listPath: "/links/qr/designs", hasLimit: false } },
];
links
  .command(`qr-design-destroy`)
  .description(`Delete a QR design and its logo.`)
  .option(`--design <design>`, `The id of the QR design. An unknown id is refused with 404 \`design_not_found\`.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { design } = await promptForMissing(
          _options,
          qrDesignDestroySpecs,
          _command,
        );
        await confirmDestructive(`links qr-design-destroy`);
        const _client = await sdkForProject();
        const _apiPath = "\/links\/qr\/designs\/{design}".replace("{design}", encodeURIComponent(simpleValue(design, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
        };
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
registerPromptSpecs(links.commands.at(-1)!, qrDesignDestroySpecs, { method: "delete", destructive: true });
const qrDesignUpdateSpecs: PromptSpec[] = [
  { key: "design", option: "--design <design>", name: "design", description: "The id of the QR design. An unknown id is refused with 404 `design_not_found`.", type: "string", required: true, resource: { listPath: "/links/qr/designs", hasLimit: false } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: false },
];
links
  .command(`qr-design-update`)
  .description(`Change a QR design.`)
  .option(`--design <design>`, `The id of the QR design. An unknown id is refused with 404 \`design_not_found\`.`)
  .option(`--body <body>`, `Request body`)
  .action(
    actionRunner(
      async (_options, _command) => {
        // The global --data is the documented body flag: let it satisfy the
        // required --body before promptForMissing() asks for it.
        if (cliConfig.data !== undefined) {
          (_options as Record<string, unknown>)["body"] ??= cliConfig.data;
        }
        const { design, body } = await promptForMissing(
          _options,
          qrDesignUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/links\/qr\/designs\/{design}".replace("{design}", encodeURIComponent(simpleValue(design, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (body !== undefined || cliConfig.data !== undefined) {
          Object.assign(_payload, resolveBodyParam(body ?? cliConfig.data));
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(links.commands.at(-1)!, qrDesignUpdateSpecs, { method: "patch" });
const qrDesignLogoDestroySpecs: PromptSpec[] = [
  { key: "design", option: "--design <design>", name: "design", description: "The id of the QR design. An unknown id is refused with 404 `design_not_found`.", type: "string", required: true, resource: { listPath: "/links/qr/designs", hasLimit: false } },
];
links
  .command(`qr-design-logo-destroy`)
  .description(`Remove the design's logo.`)
  .option(`--design <design>`, `The id of the QR design. An unknown id is refused with 404 \`design_not_found\`.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { design } = await promptForMissing(
          _options,
          qrDesignLogoDestroySpecs,
          _command,
        );
        await confirmDestructive(`links qr-design-logo-destroy`);
        const _client = await sdkForProject();
        const _apiPath = "\/links\/qr\/designs\/{design}\/logo".replace("{design}", encodeURIComponent(simpleValue(design, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "application/json",
        };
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
registerPromptSpecs(links.commands.at(-1)!, qrDesignLogoDestroySpecs, { method: "delete", destructive: true });
const qrDesignLogoStoreSpecs: PromptSpec[] = [
  { key: "design", option: "--design <design>", name: "design", description: "The id of the QR design. An unknown id is refused with 404 `design_not_found`.", type: "string", required: true, resource: { listPath: "/links/qr/designs", hasLimit: false } },
  { key: "logo", option: "--logo <logo>", name: "logo", type: "file", required: false },
];
links
  .command(`qr-design-logo-store`)
  .description(`Upload the design's logo (PNG, JPEG, WebP or SVG, at most 512 KB).`)
  .option(`--design <design>`, `The id of the QR design. An unknown id is refused with 404 \`design_not_found\`.`)
  .option(`--logo <logo>`, ``)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { design, logo } = await promptForMissing(
          _options,
          qrDesignLogoStoreSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/links\/qr\/designs\/{design}\/logo".replace("{design}", encodeURIComponent(simpleValue(design, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (logo !== undefined) {
          _payload["logo"] = logo !== undefined ? await resolveFileParam(logo) : undefined;
        }
        const _headers: Record<string, string> = {
          "content-type": "multipart/form-data",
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
registerPromptSpecs(links.commands.at(-1)!, qrDesignLogoStoreSpecs, { method: "post" });
