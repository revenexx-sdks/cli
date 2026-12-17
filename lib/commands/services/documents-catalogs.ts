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

export const documentsCatalogs = commandGroup("documents-catalogs")
  .description(
    commandDescriptions["documentsCatalogs"] ??
      `Printed catalogues a reader turns page by page in the shop. A catalogue has an address, a place in the portal, the days it is shown and who may see it: everybody, signed-in buyers or selected customer groups. Its file comes in versions; the merchant publishes one when its pages are ready.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const catalogProfilesListSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
documentsCatalogs
  .command(`catalog-profiles-list`)
  .description(`A profile says how a merchant prints article numbers, so they are found in a catalogue. \`### ### ##\` finds "088 345 00" and reads it as 08834500.`)
  .alias("documents-catalog-profiles-list")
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
          catalogProfilesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalog-profiles";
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, catalogProfilesListSpecs, { method: "get" });
const catalogProfilesCreateSpecs: PromptSpec[] = [
  { key: "patterns", option: "--patterns [patterns...]", name: "patterns", description: "How the numbers are printed, one pattern each: `#` is a digit, `@` a letter, everything else itself. After `=>` stands how the shop writes the number; without it the groups are joined. At least four places.", type: "array", required: true },
  { key: "title", option: "--title <title>", name: "title", description: "What the merchant calls the profile. Required.", type: "string", required: true },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "The profile for every catalogue that names none. One at most; the first profile becomes it.", type: "boolean", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
documentsCatalogs
  .command(`catalog-profiles-create`)
  .description(`A profile says how a merchant prints article numbers, so they are found in a catalogue. \`### ### ##\` finds "088 345 00" and reads it as 08834500.`)
  .alias("documents-catalog-profiles-create")
  .option(`--patterns [patterns...]`, `How the numbers are printed, one pattern each: \`#\` is a digit, \`@\` a letter, everything else itself. After \`=>\` stands how the shop writes the number; without it the groups are joined. At least four places.`)
  .option(`--title <title>`, `What the merchant calls the profile. Required.`)
  .option(
    `--is-default [value]`,
    `The profile for every catalogue that names none. One at most; the first profile becomes it.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { patterns, title, isDefault, idempotencyKey } = await promptForMissing(
          _options,
          catalogProfilesCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalog-profiles";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (isDefault !== undefined) {
          _payload["is_default"] = isDefault;
        }
        if (patterns !== undefined) {
          _payload["patterns"] = patterns;
        }
        if (title !== undefined) {
          _payload["title"] = title;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, catalogProfilesCreateSpecs, { method: "post" });
const catalogProfilesDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The profile to delete.", type: "string", required: true, resource: { listPath: "/documents/catalog-profiles", hasLimit: false } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
documentsCatalogs
  .command(`catalog-profiles-delete`)
  .description(`Deletes a profile no catalogue names.`)
  .alias("documents-catalog-profiles-delete")
  .option(`--id <id>`, `The profile to delete.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          catalogProfilesDeleteSpecs,
          _command,
        );
        await confirmDestructive(`documents-catalogs catalog-profiles-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalog-profiles\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, catalogProfilesDeleteSpecs, { method: "delete", destructive: true });
const catalogProfilesUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The profile to edit.", type: "string", required: true, resource: { listPath: "/documents/catalog-profiles", hasLimit: false } },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "The profile for every catalogue that names none. One at most; the first profile becomes it.", type: "boolean", required: false },
  { key: "patterns", option: "--patterns [patterns...]", name: "patterns", description: "How the numbers are printed, one pattern each: `#` is a digit, `@` a letter, everything else itself. After `=>` stands how the shop writes the number; without it the groups are joined. At least four places.", type: "array", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "What the merchant calls the profile. Required.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
documentsCatalogs
  .command(`catalog-profiles-update`)
  .description(`A profile says how a merchant prints article numbers, so they are found in a catalogue. \`### ### ##\` finds "088 345 00" and reads it as 08834500. Catalogues already searched keep their marks until they are searched again.`)
  .alias("documents-catalog-profiles-update")
  .option(`--id <id>`, `The profile to edit.`)
  .option(
    `--is-default [value]`,
    `The profile for every catalogue that names none. One at most; the first profile becomes it.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--patterns [patterns...]`, `How the numbers are printed, one pattern each: \`#\` is a digit, \`@\` a letter, everything else itself. After \`=>\` stands how the shop writes the number; without it the groups are joined. At least four places.`)
  .option(`--title <title>`, `What the merchant calls the profile. Required.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, isDefault, patterns, title, idempotencyKey } = await promptForMissing(
          _options,
          catalogProfilesUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalog-profiles\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (isDefault !== undefined) {
          _payload["is_default"] = isDefault;
        }
        if (patterns !== undefined) {
          _payload["patterns"] = patterns;
        }
        if (title !== undefined) {
          _payload["title"] = title;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, catalogProfilesUpdateSpecs, { method: "put" });
const listSpecs: PromptSpec[] = [
  { key: "slug", option: "--slug <slug>", name: "slug", description: "The catalogue at this address.", type: "string", required: false },
  { key: "section", option: "--section <section>", name: "section", description: "The catalogues of one part of the portal.", type: "string", required: false },
  { key: "audience", option: "--audience <audience>", name: "audience", description: "Ask to be answered as a storefront caller. A shop has to send it for a visitor who is not signed in, or it is answered as the merchant. It only ever narrows.", type: "string", required: false, enum: ["customer"] },
  { key: "trashed", option: "--trashed <trashed>", name: "trashed", description: "Whether the trash is in the answer. A storefront caller never sees it.", type: "string", required: false, enum: ["exclude","only","include"] },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200). A larger value is clamped rather than refused.", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0). Page with `page.total` and `page.hasMore`.", type: "integer", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
documentsCatalogs
  .command(`list`)
  .description(`A catalogue is a printed catalogue a reader turns page by page in the shop. It keeps its address while its file comes in versions. The list a portal shows, ordered by \`position\` and then by title. A STOREFRONT CALLER (one acting for a buyer, or one asking with \`?audience=customer\`) is answered only catalogues that are shown to them: active, inside their days, with a published version, and open to everybody, to signed-in buyers or to the buyer's customer group. Anything else is as absent as a catalogue that does not exist. They read \`id\`, \`title\`, \`slug\`, \`description\`, \`section\`, \`position\`, \`valid_from\`, \`valid_until\`, \`print_order_sku\` and \`current_version\`; the rest is the merchant's.`)
  .option(`--slug <slug>`, `The catalogue at this address.`)
  .option(`--section <section>`, `The catalogues of one part of the portal.`)
  .option(`--audience <audience>`, `Ask to be answered as a storefront caller. A shop has to send it for a visitor who is not signed in, or it is answered as the merchant. It only ever narrows.`)
  .option(`--trashed <trashed>`, `Whether the trash is in the answer. A storefront caller never sees it.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200). A larger value is clamped rather than refused.`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0). Page with \`page.total\` and \`page.hasMore\`.`, parseInteger)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { slug, section, audience, trashed, limit, offset, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalogs";
        const _query: QueryPair[] = [];
        if (slug !== undefined) {
          appendQuery(_query, "slug", slug, "form", true, false);
        }
        if (section !== undefined) {
          appendQuery(_query, "section", section, "form", true, false);
        }
        if (audience !== undefined) {
          appendQuery(_query, "audience", audience, "form", true, false);
        }
        if (trashed !== undefined) {
          appendQuery(_query, "trashed", trashed, "form", true, false);
        }
        if (limit !== undefined) {
          appendQuery(_query, "limit", limit, "form", true, false);
        }
        if (offset !== undefined) {
          appendQuery(_query, "offset", offset, "form", true, false);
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "title", option: "--title <title>", name: "title", description: "What a reader sees in the portal. Required.", type: "string", required: true },
  { key: "access", option: "--access <access>", name: "access", description: "Who may see it. `public`: everybody. `signed_in`: every buyer who is signed in. `groups`: signed-in buyers whose organization is in one of `customer_groups`. Defaults to 'public'.", type: "string", required: false, enum: ["public","signed_in","groups"] },
  { key: "active", option: "--active <active>", name: "active", description: "Whether the catalogue is shown at all. `false` takes it out of the shop whatever its dates and its access say. Defaults to `true`.", type: "boolean", required: false },
  { key: "customerGroups", option: "--customer-groups [customer-groups...]", name: "customer_groups", description: "The customer groups that see the catalogue, by the code the customers app keeps them under. Used only while `access` is `groups`, and then at least one is required.", type: "array", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "A sentence or two for the portal. Null when there is nothing to add.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Anything the merchant's own systems want to keep beside the row. Not read by this app and not filterable.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Order within the portal, lowest first. Defaults to 0.", type: "integer", required: false },
  { key: "printOrderSku", option: "--print-order-sku <print-order-sku>", name: "print_order_sku", description: "The article a reader orders to get the printed catalogue. Null when it is not handed out.", type: "string", required: false },
  { key: "profileId", option: "--profile-id <profile-id>", name: "profile_id", description: "How the numbers in this catalogue are printed, as a profile of GET /documents/catalog-profiles. Null for the default profile.", type: "string", required: false },
  { key: "section", option: "--section <section>", name: "section", description: "The part of the portal the catalogue stands in. Free text: catalogues with the same value stand together. Null for none.", type: "string", required: false },
  { key: "slug", option: "--slug <slug>", name: "slug", description: "The catalogue's address in the shop: lower-case letters, digits and single hyphens, unique per tenant. Made from the title when none is sent. It stays the same when a new version is published.", type: "string", required: false },
  { key: "validFrom", option: "--valid-from <valid-from>", name: "valid_from", description: "First day the catalogue is shown, inclusive. Null for no start.", type: "string", required: false },
  { key: "validUntil", option: "--valid-until <valid-until>", name: "valid_until", description: "Last day the catalogue is shown, inclusive. Null for no end.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
documentsCatalogs
  .command(`create`)
  .description(`A catalogue is a printed catalogue a reader turns page by page in the shop. It keeps its address while its file comes in versions. Creating one gives it its address and its place. It is shown once a version is published: add the file with POST /documents/catalogs/{id}/versions.`)
  .option(`--title <title>`, `What a reader sees in the portal. Required.`)
  .option(`--access <access>`, `Who may see it. \`public\`: everybody. \`signed_in\`: every buyer who is signed in. \`groups\`: signed-in buyers whose organization is in one of \`customer_groups\`. Defaults to 'public'.`)
  .option(
    `--active [value]`,
    `Whether the catalogue is shown at all. \`false\` takes it out of the shop whatever its dates and its access say. Defaults to \`true\`.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--customer-groups [customer-groups...]`, `The customer groups that see the catalogue, by the code the customers app keeps them under. Used only while \`access\` is \`groups\`, and then at least one is required.`)
  .option(`--description <description>`, `A sentence or two for the portal. Null when there is nothing to add.`)
  .option(`--metadata <metadata>`, `Anything the merchant's own systems want to keep beside the row. Not read by this app and not filterable.`)
  .option(`--position <position>`, `Order within the portal, lowest first. Defaults to 0.`, parseInteger)
  .option(`--print-order-sku <print-order-sku>`, `The article a reader orders to get the printed catalogue. Null when it is not handed out.`)
  .option(`--profile-id <profile-id>`, `How the numbers in this catalogue are printed, as a profile of GET /documents/catalog-profiles. Null for the default profile.`)
  .option(`--section <section>`, `The part of the portal the catalogue stands in. Free text: catalogues with the same value stand together. Null for none.`)
  .option(`--slug <slug>`, `The catalogue's address in the shop: lower-case letters, digits and single hyphens, unique per tenant. Made from the title when none is sent. It stays the same when a new version is published.`)
  .option(`--valid-from <valid-from>`, `First day the catalogue is shown, inclusive. Null for no start.`)
  .option(`--valid-until <valid-until>`, `Last day the catalogue is shown, inclusive. Null for no end.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { title, access, active, customerGroups, description, metadata, position, printOrderSku, profileId, section, slug, validFrom, validUntil, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalogs";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (access !== undefined) {
          _payload["access"] = access;
        }
        if (active !== undefined) {
          _payload["active"] = active;
        }
        if (customerGroups !== undefined) {
          _payload["customer_groups"] = customerGroups;
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (printOrderSku !== undefined) {
          _payload["print_order_sku"] = printOrderSku;
        }
        if (profileId !== undefined) {
          _payload["profile_id"] = profileId;
        }
        if (section !== undefined) {
          _payload["section"] = section;
        }
        if (slug !== undefined) {
          _payload["slug"] = slug;
        }
        if (title !== undefined) {
          _payload["title"] = title;
        }
        if (validFrom !== undefined) {
          _payload["valid_from"] = validFrom;
        }
        if (validUntil !== undefined) {
          _payload["valid_until"] = validUntil;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, createSpecs, { method: "post" });
const bySkuSpecs: PromptSpec[] = [
  { key: "sku", option: "--sku <sku>", name: "sku", description: "The article number, as the shop writes it.", type: "string", required: true },
  { key: "audience", option: "--audience <audience>", name: "audience", description: "Ask to be answered as a storefront caller. A shop has to send it for a visitor who is not signed in, or it is answered as the merchant. It only ever narrows.", type: "string", required: false, enum: ["customer"] },
];
documentsCatalogs
  .command(`by-sku`)
  .description(`For the page of a product: which catalogues show it, and on which pages. Looks at published versions only. A STOREFRONT CALLER (one acting for a buyer, or one asking with \`?audience=customer\`) is answered only catalogues that are shown to them: active, inside their days, with a published version, and open to everybody, to signed-in buyers or to the buyer's customer group. Anything else is as absent as a catalogue that does not exist. They read \`id\`, \`title\`, \`slug\`, \`description\`, \`section\`, \`position\`, \`valid_from\`, \`valid_until\`, \`print_order_sku\` and \`current_version\`; the rest is the merchant's.`)
  .option(`--sku <sku>`, `The article number, as the shop writes it.`)
  .option(`--audience <audience>`, `Ask to be answered as a storefront caller. A shop has to send it for a visitor who is not signed in, or it is answered as the merchant. It only ever narrows.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { sku, audience } = await promptForMissing(
          _options,
          bySkuSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalogs\/by-sku\/{sku}".replace("{sku}", encodeURIComponent(simpleValue(sku, false, false)));
        const _query: QueryPair[] = [];
        if (audience !== undefined) {
          appendQuery(_query, "audience", audience, "form", true, false);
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, bySkuSpecs, { method: "get" });
const emptyTrashSpecs: PromptSpec[] = [
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
documentsCatalogs
  .command(`empty-trash`)
  .description(`Removes every catalogue in the trash for good, with its versions.`)
  .option(`--body <body>`, `Request body`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        // The global --data is the documented body flag: let it satisfy the
        // required --body before promptForMissing() asks for it.
        if (cliConfig.data !== undefined) {
          (_options as Record<string, unknown>)["body"] ??= cliConfig.data;
        }
        const { body, idempotencyKey } = await promptForMissing(
          _options,
          emptyTrashSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalogs\/trash\/empty";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (body !== undefined || cliConfig.data !== undefined) {
          Object.assign(_payload, resolveBodyParam(body ?? cliConfig.data));
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, emptyTrashSpecs, { method: "post" });
const purgeSpecs: PromptSpec[] = [
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
documentsCatalogs
  .command(`purge`)
  .description(`What the nightly schedule runs, callable by hand.`)
  .option(`--body <body>`, `Request body`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        // The global --data is the documented body flag: let it satisfy the
        // required --body before promptForMissing() asks for it.
        if (cliConfig.data !== undefined) {
          (_options as Record<string, unknown>)["body"] ??= cliConfig.data;
        }
        const { body, idempotencyKey } = await promptForMissing(
          _options,
          purgeSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalogs\/trash\/purge";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (body !== undefined || cliConfig.data !== undefined) {
          Object.assign(_payload, resolveBodyParam(body ?? cliConfig.data));
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, purgeSpecs, { method: "post" });
const deleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The catalogue.", type: "string", required: true, resource: { listPath: "/documents/catalogs", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
documentsCatalogs
  .command(`delete`)
  .description(`A live catalogue goes into the trash and out of the shop, and its files are made private. Deleting it once more removes it and its versions for good. The PDFs stay in storage.`)
  .option(`--id <id>`, `The catalogue.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          deleteSpecs,
          _command,
        );
        await confirmDestructive(`documents-catalogs delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalogs\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, deleteSpecs, { method: "delete", destructive: true });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The catalogue to read.", type: "string", required: true, resource: { listPath: "/documents/catalogs", hasLimit: true } },
  { key: "audience", option: "--audience <audience>", name: "audience", description: "Ask to be answered as a storefront caller. A shop has to send it for a visitor who is not signed in, or it is answered as the merchant. It only ever narrows.", type: "string", required: false, enum: ["customer"] },
];
documentsCatalogs
  .command(`get`)
  .description(`A catalogue is a printed catalogue a reader turns page by page in the shop. It keeps its address while its file comes in versions. A STOREFRONT CALLER (one acting for a buyer, or one asking with \`?audience=customer\`) is answered only catalogues that are shown to them: active, inside their days, with a published version, and open to everybody, to signed-in buyers or to the buyer's customer group. Anything else is as absent as a catalogue that does not exist. They read \`id\`, \`title\`, \`slug\`, \`description\`, \`section\`, \`position\`, \`valid_from\`, \`valid_until\`, \`print_order_sku\` and \`current_version\`; the rest is the merchant's.`)
  .option(`--id <id>`, `The catalogue to read.`)
  .option(`--audience <audience>`, `Ask to be answered as a storefront caller. A shop has to send it for a visitor who is not signed in, or it is answered as the merchant. It only ever narrows.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, audience } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalogs\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        if (audience !== undefined) {
          appendQuery(_query, "audience", audience, "form", true, false);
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The catalogue to edit.", type: "string", required: true, resource: { listPath: "/documents/catalogs", hasLimit: true } },
  { key: "access", option: "--access <access>", name: "access", description: "Who may see it. `public`: everybody. `signed_in`: every buyer who is signed in. `groups`: signed-in buyers whose organization is in one of `customer_groups`. Defaults to 'public'.", type: "string", required: false, enum: ["public","signed_in","groups"] },
  { key: "active", option: "--active <active>", name: "active", description: "Whether the catalogue is shown at all. `false` takes it out of the shop whatever its dates and its access say. Defaults to `true`.", type: "boolean", required: false },
  { key: "customerGroups", option: "--customer-groups [customer-groups...]", name: "customer_groups", description: "The customer groups that see the catalogue, by the code the customers app keeps them under. Used only while `access` is `groups`, and then at least one is required.", type: "array", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "A sentence or two for the portal. Null when there is nothing to add.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Anything the merchant's own systems want to keep beside the row. Not read by this app and not filterable.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Order within the portal, lowest first. Defaults to 0.", type: "integer", required: false },
  { key: "printOrderSku", option: "--print-order-sku <print-order-sku>", name: "print_order_sku", description: "The article a reader orders to get the printed catalogue. Null when it is not handed out.", type: "string", required: false },
  { key: "profileId", option: "--profile-id <profile-id>", name: "profile_id", description: "How the numbers in this catalogue are printed, as a profile of GET /documents/catalog-profiles. Null for the default profile.", type: "string", required: false },
  { key: "section", option: "--section <section>", name: "section", description: "The part of the portal the catalogue stands in. Free text: catalogues with the same value stand together. Null for none.", type: "string", required: false },
  { key: "slug", option: "--slug <slug>", name: "slug", description: "The catalogue's address in the shop: lower-case letters, digits and single hyphens, unique per tenant. Made from the title when none is sent. It stays the same when a new version is published.", type: "string", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "What a reader sees in the portal. Required.", type: "string", required: false },
  { key: "validFrom", option: "--valid-from <valid-from>", name: "valid_from", description: "First day the catalogue is shown, inclusive. Null for no start.", type: "string", required: false },
  { key: "validUntil", option: "--valid-until <valid-until>", name: "valid_until", description: "Last day the catalogue is shown, inclusive. Null for no end.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
documentsCatalogs
  .command(`update`)
  .description(`A catalogue is a printed catalogue a reader turns page by page in the shop. It keeps its address while its file comes in versions. A partial update. When the catalogue stops being open to everybody, its files are made private before anything is saved, so an address handed out earlier stops working. Copies a cache already holds can outlive that for a while.`)
  .option(`--id <id>`, `The catalogue to edit.`)
  .option(`--access <access>`, `Who may see it. \`public\`: everybody. \`signed_in\`: every buyer who is signed in. \`groups\`: signed-in buyers whose organization is in one of \`customer_groups\`. Defaults to 'public'.`)
  .option(
    `--active [value]`,
    `Whether the catalogue is shown at all. \`false\` takes it out of the shop whatever its dates and its access say. Defaults to \`true\`.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--customer-groups [customer-groups...]`, `The customer groups that see the catalogue, by the code the customers app keeps them under. Used only while \`access\` is \`groups\`, and then at least one is required.`)
  .option(`--description <description>`, `A sentence or two for the portal. Null when there is nothing to add.`)
  .option(`--metadata <metadata>`, `Anything the merchant's own systems want to keep beside the row. Not read by this app and not filterable.`)
  .option(`--position <position>`, `Order within the portal, lowest first. Defaults to 0.`, parseInteger)
  .option(`--print-order-sku <print-order-sku>`, `The article a reader orders to get the printed catalogue. Null when it is not handed out.`)
  .option(`--profile-id <profile-id>`, `How the numbers in this catalogue are printed, as a profile of GET /documents/catalog-profiles. Null for the default profile.`)
  .option(`--section <section>`, `The part of the portal the catalogue stands in. Free text: catalogues with the same value stand together. Null for none.`)
  .option(`--slug <slug>`, `The catalogue's address in the shop: lower-case letters, digits and single hyphens, unique per tenant. Made from the title when none is sent. It stays the same when a new version is published.`)
  .option(`--title <title>`, `What a reader sees in the portal. Required.`)
  .option(`--valid-from <valid-from>`, `First day the catalogue is shown, inclusive. Null for no start.`)
  .option(`--valid-until <valid-until>`, `Last day the catalogue is shown, inclusive. Null for no end.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, access, active, customerGroups, description, metadata, position, printOrderSku, profileId, section, slug, title, validFrom, validUntil, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalogs\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (access !== undefined) {
          _payload["access"] = access;
        }
        if (active !== undefined) {
          _payload["active"] = active;
        }
        if (customerGroups !== undefined) {
          _payload["customer_groups"] = customerGroups;
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (printOrderSku !== undefined) {
          _payload["print_order_sku"] = printOrderSku;
        }
        if (profileId !== undefined) {
          _payload["profile_id"] = profileId;
        }
        if (section !== undefined) {
          _payload["section"] = section;
        }
        if (slug !== undefined) {
          _payload["slug"] = slug;
        }
        if (title !== undefined) {
          _payload["title"] = title;
        }
        if (validFrom !== undefined) {
          _payload["valid_from"] = validFrom;
        }
        if (validUntil !== undefined) {
          _payload["valid_until"] = validUntil;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, updateSpecs, { method: "put" });
const linkSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The catalogue to read.", type: "string", required: true, resource: { listPath: "/documents/catalogs", hasLimit: true } },
  { key: "audience", option: "--audience <audience>", name: "audience", description: "Ask to be answered as a storefront caller. A shop has to send it for a visitor who is not signed in, or it is answered as the merchant. It only ever narrows.", type: "string", required: false, enum: ["customer"] },
  { key: "versionId", option: "--version-id <version-id>", name: "version_id", description: "A version other than the published one, to look at before publishing. Operators only.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
documentsCatalogs
  .command(`link`)
  .description(`The address of the published version, for the \`src\` of a viewer. A catalogue open to everybody has a lasting address every reader shares. Any other has a signed one that works for an hour; ask again when it ran out. A STOREFRONT CALLER (one acting for a buyer, or one asking with \`?audience=customer\`) is answered only catalogues that are shown to them: active, inside their days, with a published version, and open to everybody, to signed-in buyers or to the buyer's customer group. Anything else is as absent as a catalogue that does not exist. They read \`id\`, \`title\`, \`slug\`, \`description\`, \`section\`, \`position\`, \`valid_from\`, \`valid_until\`, \`print_order_sku\` and \`current_version\`; the rest is the merchant's.`)
  .option(`--id <id>`, `The catalogue to read.`)
  .option(`--audience <audience>`, `Ask to be answered as a storefront caller. A shop has to send it for a visitor who is not signed in, or it is answered as the merchant. It only ever narrows.`)
  .option(`--version-id <version-id>`, `A version other than the published one, to look at before publishing. Operators only.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, audience, versionId, idempotencyKey } = await promptForMissing(
          _options,
          linkSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalogs\/{id}\/link".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        if (audience !== undefined) {
          appendQuery(_query, "audience", audience, "form", true, false);
        }
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (versionId !== undefined) {
          _payload["version_id"] = versionId;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, linkSpecs, { method: "post" });
const marksSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The catalogue to read.", type: "string", required: true, resource: { listPath: "/documents/catalogs", hasLimit: true } },
  { key: "pages", option: "--pages <pages>", name: "pages", description: "The pages to read, as `50`, `50-53` or `50,51,60`. At most 50.", type: "string", required: true },
  { key: "audience", option: "--audience <audience>", name: "audience", description: "Ask to be answered as a storefront caller. A shop has to send it for a visitor who is not signed in, or it is answered as the merchant. It only ever narrows.", type: "string", required: false, enum: ["customer"] },
];
documentsCatalogs
  .command(`marks`)
  .description(`What a viewer draws over the pages of the published version: the article numbers a product carries, with their place. A STOREFRONT CALLER (one acting for a buyer, or one asking with \`?audience=customer\`) is answered only catalogues that are shown to them: active, inside their days, with a published version, and open to everybody, to signed-in buyers or to the buyer's customer group. Anything else is as absent as a catalogue that does not exist. They read \`id\`, \`title\`, \`slug\`, \`description\`, \`section\`, \`position\`, \`valid_from\`, \`valid_until\`, \`print_order_sku\` and \`current_version\`; the rest is the merchant's.`)
  .option(`--id <id>`, `The catalogue to read.`)
  .option(`--pages <pages>`, `The pages to read, as \`50\`, \`50-53\` or \`50,51,60\`. At most 50.`)
  .option(`--audience <audience>`, `Ask to be answered as a storefront caller. A shop has to send it for a visitor who is not signed in, or it is answered as the merchant. It only ever narrows.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, pages, audience } = await promptForMissing(
          _options,
          marksSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalogs\/{id}\/marks".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        if (pages !== undefined) {
          appendQuery(_query, "pages", pages, "form", true, false);
        }
        if (audience !== undefined) {
          appendQuery(_query, "audience", audience, "form", true, false);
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, marksSpecs, { method: "get" });
const restoreSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The catalogue.", type: "string", required: true, resource: { listPath: "/documents/catalogs", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
documentsCatalogs
  .command(`restore`)
  .description(`The catalogue is back as it was, published version included.`)
  .option(`--id <id>`, `The catalogue.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          restoreSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalogs\/{id}\/restore".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, restoreSpecs, { method: "post" });
const catalogVersionsListSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The catalogue.", type: "string", required: true, resource: { listPath: "/documents/catalogs", hasLimit: true } },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
documentsCatalogs
  .command(`catalog-versions-list`)
  .description(`Every file of one catalogue, the newest first, with the progress of the one being rendered. For the merchant: a storefront caller is answered 404 and reads \`current_version\` on the catalogue instead.`)
  .alias("documents-catalog-versions-list")
  .option(`--id <id>`, `The catalogue.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, filter } = await promptForMissing(
          _options,
          catalogVersionsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalogs\/{id}\/versions".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, catalogVersionsListSpecs, { method: "get" });
const catalogVersionsCreateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The catalogue the file belongs to.", type: "string", required: true, resource: { listPath: "/documents/catalogs", hasLimit: true } },
  { key: "storageAssetId", option: "--storage-asset-id <storage-asset-id>", name: "storage_asset_id", description: "The PDF in this tenant's storage, as the `ast_…` id the upload answered.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
documentsCatalogs
  .command(`catalog-versions-create`)
  .description(`Upload the PDF to storage first (\`POST /v1/storage/uploads\` for a large one) and send its id. The file is made private and its pages are rendered, which takes minutes for a large catalogue. What is shown does not change until the new version is published.`)
  .alias("documents-catalog-versions-create")
  .option(`--id <id>`, `The catalogue the file belongs to.`)
  .option(`--storage-asset-id <storage-asset-id>`, `The PDF in this tenant's storage, as the \`ast_…\` id the upload answered.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, storageAssetId, idempotencyKey } = await promptForMissing(
          _options,
          catalogVersionsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalogs\/{id}\/versions".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (storageAssetId !== undefined) {
          _payload["storage_asset_id"] = storageAssetId;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, catalogVersionsCreateSpecs, { method: "post" });
const catalogPagesListSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The catalogue.", type: "string", required: true, resource: { listPath: "/documents/catalogs", hasLimit: true } },
  { key: "versionId", option: "--version-id <version-id>", name: "version_id", description: "The version.", type: "string", required: true, resource: { listPath: "/documents/catalogs/{id}/versions", hasLimit: false } },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
documentsCatalogs
  .command(`catalog-pages-list`)
  .description(`One entry per page that was searched, to find the pages that need a look.`)
  .alias("documents-catalog-pages-list")
  .option(`--id <id>`, `The catalogue.`)
  .option(`--version-id <version-id>`, `The version.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, versionId, filter } = await promptForMissing(
          _options,
          catalogPagesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalogs\/{id}\/versions\/{version_id}\/pages".replace("{id}", encodeURIComponent(simpleValue(id, false, false))).replace("{version_id}", encodeURIComponent(simpleValue(versionId, false, false)));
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, catalogPagesListSpecs, { method: "get" });
const catalogPagesGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The catalogue.", type: "string", required: true, resource: { listPath: "/documents/catalogs", hasLimit: true } },
  { key: "versionId", option: "--version-id <version-id>", name: "version_id", description: "The version.", type: "string", required: true, resource: { listPath: "/documents/catalogs/{id}/versions", hasLimit: false } },
  { key: "page", option: "--page <page>", name: "page", description: "The page, counted from 1.", type: "integer", required: true, resource: { listPath: "/documents/catalogs/{id}/versions/{version_id}/pages", hasLimit: false } },
];
documentsCatalogs
  .command(`catalog-pages-get`)
  .description(`For the merchant, unknown numbers included. A page without marks answers an empty list.`)
  .alias("documents-catalog-pages-get")
  .option(`--id <id>`, `The catalogue.`)
  .option(`--version-id <version-id>`, `The version.`)
  .option(`--page <page>`, `The page, counted from 1.`, parseInteger)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, versionId, page } = await promptForMissing(
          _options,
          catalogPagesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalogs\/{id}\/versions\/{version_id}\/pages\/{page}".replace("{id}", encodeURIComponent(simpleValue(id, false, false))).replace("{version_id}", encodeURIComponent(simpleValue(versionId, false, false))).replace("{page}", encodeURIComponent(simpleValue(page, false, false)));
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, catalogPagesGetSpecs, { method: "get" });
const catalogPagesUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The catalogue.", type: "string", required: true, resource: { listPath: "/documents/catalogs", hasLimit: true } },
  { key: "versionId", option: "--version-id <version-id>", name: "version_id", description: "The version.", type: "string", required: true, resource: { listPath: "/documents/catalogs/{id}/versions", hasLimit: false } },
  { key: "page", option: "--page <page>", name: "page", description: "The page, counted from 1.", type: "integer", required: true, resource: { listPath: "/documents/catalogs/{id}/versions/{version_id}/pages", hasLimit: false } },
  { key: "marks", option: "--marks <marks>", name: "marks", description: "Every mark the page should have.", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
documentsCatalogs
  .command(`catalog-pages-update`)
  .description(`Send every mark the page should have. One that is left out is removed, one without a known \`id\` is added, and one that changed counts as both. On a published version readers see the correction at once.`)
  .alias("documents-catalog-pages-update")
  .option(`--id <id>`, `The catalogue.`)
  .option(`--version-id <version-id>`, `The version.`)
  .option(`--page <page>`, `The page, counted from 1.`, parseInteger)
  .option(`--marks <marks>`, `Every mark the page should have.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, versionId, page, marks, idempotencyKey } = await promptForMissing(
          _options,
          catalogPagesUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalogs\/{id}\/versions\/{version_id}\/pages\/{page}".replace("{id}", encodeURIComponent(simpleValue(id, false, false))).replace("{version_id}", encodeURIComponent(simpleValue(versionId, false, false))).replace("{page}", encodeURIComponent(simpleValue(page, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (marks !== undefined) {
          _payload["marks"] = resolveBodyParam(marks);
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, catalogPagesUpdateSpecs, { method: "put" });
const catalogVersionsPublishSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The catalogue.", type: "string", required: true, resource: { listPath: "/documents/catalogs", hasLimit: true } },
  { key: "versionId", option: "--version-id <version-id>", name: "version_id", description: "The version to show.", type: "string", required: true, resource: { listPath: "/documents/catalogs/{id}/versions", hasLimit: false } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
documentsCatalogs
  .command(`catalog-versions-publish`)
  .description(`From now on the catalogue shows this version, at the address it has always had. An older version can be published again.`)
  .alias("documents-catalog-versions-publish")
  .option(`--id <id>`, `The catalogue.`)
  .option(`--version-id <version-id>`, `The version to show.`)
  .option(`--body <body>`, `Request body`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        // The global --data is the documented body flag: let it satisfy the
        // required --body before promptForMissing() asks for it.
        if (cliConfig.data !== undefined) {
          (_options as Record<string, unknown>)["body"] ??= cliConfig.data;
        }
        const { id, versionId, body, idempotencyKey } = await promptForMissing(
          _options,
          catalogVersionsPublishSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalogs\/{id}\/versions\/{version_id}\/publish".replace("{id}", encodeURIComponent(simpleValue(id, false, false))).replace("{version_id}", encodeURIComponent(simpleValue(versionId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (body !== undefined || cliConfig.data !== undefined) {
          Object.assign(_payload, resolveBodyParam(body ?? cliConfig.data));
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, catalogVersionsPublishSpecs, { method: "post" });
const catalogVersionsRecognizeSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The catalogue.", type: "string", required: true, resource: { listPath: "/documents/catalogs", hasLimit: true } },
  { key: "versionId", option: "--version-id <version-id>", name: "version_id", description: "The version.", type: "string", required: true, resource: { listPath: "/documents/catalogs/{id}/versions", hasLimit: false } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
documentsCatalogs
  .command(`catalog-versions-recognize`)
  .description(`Runs by itself when the pages of a new file are ready. Call it after a profile changed or products were added. The marks shown now stay until the new search is done. Corrections stay: a mark a person added is kept, one a person removed does not come back.`)
  .alias("documents-catalog-versions-recognize")
  .option(`--id <id>`, `The catalogue.`)
  .option(`--version-id <version-id>`, `The version.`)
  .option(`--body <body>`, `Request body`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        // The global --data is the documented body flag: let it satisfy the
        // required --body before promptForMissing() asks for it.
        if (cliConfig.data !== undefined) {
          (_options as Record<string, unknown>)["body"] ??= cliConfig.data;
        }
        const { id, versionId, body, idempotencyKey } = await promptForMissing(
          _options,
          catalogVersionsRecognizeSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/documents\/catalogs\/{id}\/versions\/{version_id}\/recognize".replace("{id}", encodeURIComponent(simpleValue(id, false, false))).replace("{version_id}", encodeURIComponent(simpleValue(versionId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (body !== undefined || cliConfig.data !== undefined) {
          Object.assign(_payload, resolveBodyParam(body ?? cliConfig.data));
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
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
registerPromptSpecs(documentsCatalogs.commands.at(-1)!, catalogVersionsRecognizeSpecs, { method: "post" });
