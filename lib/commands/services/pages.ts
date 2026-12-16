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

export const pages = commandGroup("pages")
  .description(
    commandDescriptions["pages"] ??
      `The records this app stores, addressed by id and edited outside the visual editor: pages and their publish history, the menus a theme renders as navigation, the block templates a new page can start from, the library of block subtrees many pages share, the site-wide settings a theme renders every page with, the page each product or category renders as its template, and the one seeding call a theme install fires. A page here is its METADATA — title, slug, status, type — never its blocks; the blocks live in the editor group, because changing one is a mutation and not a field update. The vocabularies that name the permitted values of a status column are here too.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const libraryListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 24, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. A column this entity does not have, or any other shape, is refused with 400.", type: "string", required: false },
  { key: "bundles", option: "--bundles <bundles>", name: "bundles", description: "Comma-separated block types; an item matching any of them is returned. Note the plural — `?bundle=` (singular) is not read by this route and is ignored. Empty means no filter.", type: "string", required: false },
  { key: "text", option: "--text <text>", name: "text", description: "Case-insensitive substring search over the item label. Runs in the query, so `page.total` counts the matches. Empty means no search.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
pages
  .command(`library-list`)
  .description(`The pool an editor picks a reusable block from. A library item is ONE block subtree that many pages share BY REFERENCE — edit the item and every page using it changes — which is what separates it from a template, the other reusable thing here, which copies instead and is at \`GET /pages/templates\`. So the two filters are the two questions the picker asks: \`bundles\` narrows to the block types that fit the field being filled, \`text\` matches the label a person gave the item.`)
  .option(`--limit <limit>`, `Page size (default 24, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. A column this entity does not have, or any other shape, is refused with 400.`)
  .option(`--bundles <bundles>`, `Comma-separated block types; an item matching any of them is returned. Note the plural — \`?bundle=\` (singular) is not read by this route and is ignored. Empty means no filter.`)
  .option(`--text <text>`, `Case-insensitive substring search over the item label. Runs in the query, so \`page.total\` counts the matches. Empty means no search.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, bundles, text, filter } = await promptForMissing(
          _options,
          libraryListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/library";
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
        if (bundles !== undefined) {
          appendQuery(_query, "bundles", bundles, "form", true, false);
        }
        if (text !== undefined) {
          appendQuery(_query, "text", text, "form", true, false);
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
registerPromptSpecs(pages.commands.at(-1)!, libraryListSpecs, { method: "get" });
const libraryDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The library item id.", type: "string", required: true, resource: { listPath: "/pages/library", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`library-delete`)
  .description(`Retires a reusable block. It leaves the picker and every list, but the blocks pointing at it keep their \`library_item_id\` — the FK's \`set null\` belongs to a hard delete, and this writes a tombstone. Delivery then skips the expansion for a struck item rather than failing on it, so a page that used it falls back to the block content stored in its own published revision: nothing breaks, but the pages quietly stop tracking each other. Nothing here tells you which pages those are, so establish that before striking it.`)
  .option(`--id <id>`, `The library item id.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          libraryDeleteSpecs,
          _command,
        );
        await confirmDestructive(`pages library-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/library\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(pages.commands.at(-1)!, libraryDeleteSpecs, { method: "delete", destructive: true });
const libraryGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The library item id.", type: "string", required: true, resource: { listPath: "/pages/library", hasLimit: true } },
];
pages
  .command(`library-get`)
  .description(`The stored subtree behind one reusable block, so a picker can preview what dropping it into a page would produce. Because delivery expands the reference against THIS row at read time, what comes back is also what every page already using the item is currently rendering — which makes this the call to make before editing one.`)
  .option(`--id <id>`, `The library item id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          libraryGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/library\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(pages.commands.at(-1)!, libraryGetSpecs, { method: "get" });
const libraryUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The library item id.", type: "string", required: true, resource: { listPath: "/pages/library", hasLimit: true } },
  { key: "actor", option: "--actor <actor>", name: "_actor", description: "Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and `_actor` only lends a name to the same id; otherwise `_actor` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.", type: "object", required: false },
  { key: "bundle", option: "--bundle <bundle>", name: "bundle", description: "The block type this item instantiates. Changing it moves the item to a different part of the picker.", type: "string", required: false },
  { key: "label", option: "--label <label>", name: "label", description: "What the item is called in the picker.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "The item's own bag, replaced wholesale. This route is the only way to write it — the library item itself is made by the `make_reusable` editor step, which writes none — so an importer creates the item and then names it here.", type: "object", required: false },
  { key: "tree", option: "--tree <tree>", name: "tree", description: "A block and its whole subtree, serialized. Produced by the editor when a selection is made reusable or saved as a template, and instantiated back into real blocks when one is inserted.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`library-update`)
  .description(`The one write in this app whose blast radius is not a single page. Delivery expands a library reference against this row every time it serves, so replacing \`tree\` re-renders every page that points at the item — published ones included — without any of them being edited, republished or even touched. Nothing warns you first and no revision records it, because the pages did not change; the item did. Changing \`label\` or \`bundle\` only moves the item around the picker. Detaching one page from the item, so it keeps a copy of its own, is an editor mutation and not this route.`)
  .option(`--id <id>`, `The library item id.`)
  .option(`--actor <actor>`, `Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and \`_actor\` only lends a name to the same id; otherwise \`_actor\` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.`)
  .option(`--bundle <bundle>`, `The block type this item instantiates. Changing it moves the item to a different part of the picker.`)
  .option(`--label <label>`, `What the item is called in the picker.`)
  .option(`--metadata <metadata>`, `The item's own bag, replaced wholesale. This route is the only way to write it — the library item itself is made by the \`make_reusable\` editor step, which writes none — so an importer creates the item and then names it here.`)
  .option(`--tree <tree>`, `A block and its whole subtree, serialized. Produced by the editor when a selection is made reusable or saved as a template, and instantiated back into real blocks when one is inserted.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, actor, bundle, label, metadata, tree, idempotencyKey } = await promptForMissing(
          _options,
          libraryUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/library\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["_actor"] = resolveBodyParam(actor);
        }
        if (bundle !== undefined) {
          _payload["bundle"] = bundle;
        }
        if (label !== undefined) {
          _payload["label"] = label;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (tree !== undefined) {
          _payload["tree"] = resolveBodyParam(tree);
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
registerPromptSpecs(pages.commands.at(-1)!, libraryUpdateSpecs, { method: "put" });
const menusListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. A column this entity does not have, or any other shape, is refused with 400.", type: "string", required: false },
  { key: "site", option: "--site <site>", name: "site", description: "The site whose menus are listed: `shop` (the default) or `sales-portal`. Any other value is refused with 400.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
pages
  .command(`menus-list`)
  .description(`The management view of the menus a tenant keeps — \`main\`, \`footer\`, \`account\` and whatever else the theme asks for, each with the key it is looked up by. This route reads no filter at all — a \`?menu_key=\` is ignored, which the empty \`filter\` echo shows — so fetch a page and pick, or address one by id.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. A column this entity does not have, or any other shape, is refused with 400.`)
  .option(`--site <site>`, `The site whose menus are listed: \`shop\` (the default) or \`sales-portal\`. Any other value is refused with 400.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, site, filter } = await promptForMissing(
          _options,
          menusListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/menus";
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
        if (site !== undefined) {
          appendQuery(_query, "site", site, "form", true, false);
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
registerPromptSpecs(pages.commands.at(-1)!, menusListSpecs, { method: "get" });
const menusUpsertSpecs: PromptSpec[] = [
  { key: "label", option: "--label <label>", name: "label", description: "What this menu is called for the people who edit it. Required on a create; an update keeps the label it had when this is left out.", type: "string", required: true },
  { key: "menuKey", option: "--menu-key <menu-key>", name: "menuKey", description: "The stable slot the theme asks for this menu by. Idempotency is keyed on it: sending an existing key replaces that menu instead of creating a second one.", type: "string", required: true },
  { key: "actor", option: "--actor <actor>", name: "_actor", description: "Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and `_actor` only lends a name to the same id; otherwise `_actor` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.", type: "object", required: false },
  { key: "items", option: "--items <items>", name: "items", description: "The ordered navigation tree. Replaces the stored one completely. A menu of the `sales-portal` site takes typed items only: `{ type: \"builtin\", key, label?, hidden? }` for a screen the portal ships, `{ type: \"page\", pageId, label?, hidden? }` for a portal page, `{ type: \"link\", url, label, hidden? }` for an https address, each with an optional `id`, `icon` and one level of `children`. A label is a text or texts by language (`{ \"de\": \"Heute\", \"en\": \"Today\" }`).", type: "object", required: false },
  { key: "site", option: "--site <site>", name: "site", description: "The site the menu belongs to: `shop` (the default) or `sales-portal`. The key is unique per site.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`menus-upsert`)
  .description(`Writes a menu by its KEY rather than by its id, which is what makes theme seeding safe to repeat: a key the tenant already has has its label and items replaced in place, a key it does not have is created. \`items\` is replaced wholesale and never merged, so sending an empty list empties the navigation. One caveat worth reading before you rely on the idempotence: the key's uniqueness is this route's doing and not the database's — \`menu_key\` carries an index but no unique constraint — so a duplicate key created any other way leaves this route updating whichever row it finds first.`)
  .option(`--label <label>`, `What this menu is called for the people who edit it. Required on a create; an update keeps the label it had when this is left out.`)
  .option(`--menu-key <menu-key>`, `The stable slot the theme asks for this menu by. Idempotency is keyed on it: sending an existing key replaces that menu instead of creating a second one.`)
  .option(`--actor <actor>`, `Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and \`_actor\` only lends a name to the same id; otherwise \`_actor\` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.`)
  .option(`--items <items>`, `The ordered navigation tree. Replaces the stored one completely. A menu of the \`sales-portal\` site takes typed items only: \`{ type: "builtin", key, label?, hidden? }\` for a screen the portal ships, \`{ type: "page", pageId, label?, hidden? }\` for a portal page, \`{ type: "link", url, label, hidden? }\` for an https address, each with an optional \`id\`, \`icon\` and one level of \`children\`. A label is a text or texts by language (\`{ "de": "Heute", "en": "Today" }\`).`)
  .option(`--site <site>`, `The site the menu belongs to: \`shop\` (the default) or \`sales-portal\`. The key is unique per site.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { label, menuKey, actor, items, site, idempotencyKey } = await promptForMissing(
          _options,
          menusUpsertSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/menus";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["_actor"] = resolveBodyParam(actor);
        }
        if (items !== undefined) {
          _payload["items"] = resolveBodyParam(items);
        }
        if (label !== undefined) {
          _payload["label"] = label;
        }
        if (menuKey !== undefined) {
          _payload["menuKey"] = menuKey;
        }
        if (site !== undefined) {
          _payload["site"] = site;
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
registerPromptSpecs(pages.commands.at(-1)!, menusUpsertSpecs, { method: "post" });
const menusDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The menu row id.", type: "string", required: true, resource: { listPath: "/pages/menus", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`menus-delete`)
  .description(`Writes the tombstone. The menu drops out of the management list and out of \`GET /pages/delivery/menus\` in the same moment, so a theme that reads its key gets nothing back and renders nothing — there is no fallback and no error a storefront could act on. The key is free immediately, which means re-seeding the theme is the way back. Check what reads the key before striking it.`)
  .option(`--id <id>`, `The menu row id.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          menusDeleteSpecs,
          _command,
        );
        await confirmDestructive(`pages menus-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/menus\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(pages.commands.at(-1)!, menusDeleteSpecs, { method: "delete", destructive: true });
const menusGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The menu row id — not the menu key.", type: "string", required: true, resource: { listPath: "/pages/menus", hasLimit: true } },
];
pages
  .command(`menus-get`)
  .description(`One menu and its whole item tree — the ordered links a theme renders as its header, footer or account navigation. \`items\` is nested, not one level, so this is the entire navigation for that key in a single read. Addressed by ROW ID here; the key a theme knows it by is \`menu_key\` on the body, and the route that works by key is the upsert.`)
  .option(`--id <id>`, `The menu row id — not the menu key.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          menusGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/menus\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(pages.commands.at(-1)!, menusGetSpecs, { method: "get" });
const menusUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The menu row id.", type: "string", required: true, resource: { listPath: "/pages/menus", hasLimit: true } },
  { key: "actor", option: "--actor <actor>", name: "_actor", description: "Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and `_actor` only lends a name to the same id; otherwise `_actor` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.", type: "object", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "When the menu was created, as the read answered it. Dropped when it is the same instant, however it is spelled; any other is refused with 400 `read_only_field`.", type: "string", required: false },
  { key: "createdBy", option: "--created-by <created-by>", name: "created_by", description: "As the read answered it. Dropped when it repeats the record; any other value is refused with 400 `read_only_field` — it is who created the menu.", type: "string", required: false },
  { key: "deletedAt", option: "--deleted-at <deleted-at>", name: "deleted_at", description: "The tombstone, as the read answered it — `null` on a live menu, and dropped as such. A value is refused with 400 `read_only_field`: a menu goes to the trash through DELETE.", type: "string", required: false },
  { key: "idBody", option: "--id-body <id-body>", name: "id_body", description: "The menu id, as the read answered it. Dropped when it is the id in the path; any other id is refused with 400 `store_owned_field`.", type: "string", required: false },
  { key: "items", option: "--items <items>", name: "items", description: "The ordered navigation tree. Replaces the stored one completely.", type: "object", required: false },
  { key: "label", option: "--label <label>", name: "label", description: "What this menu is called for the people who edit it.", type: "string", required: false },
  { key: "menuKey", option: "--menu-key <menu-key>", name: "menu_key", description: "As the read answered it. Dropped when it repeats the record; any other value is refused with 400 `read_only_field` — the key is the handle a theme reads the menu by; the upsert by key is where a key is chosen.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "The menu's own bag, replaced wholesale; `null`, as the read answers a menu without one, clears it. This route is the only way to write it — the upsert reads `menuKey`, `label` and `items` and nothing else — so a caller that seeds a menu by key names its metadata here afterwards.", type: "object", required: false },
  { key: "purgeAt", option: "--purge-at <purge-at>", name: "purge_at", description: "As the read answered it. Dropped when it repeats the record; any other value is refused with 400 `read_only_field` — it is when a menu in the trash is deleted for good, set by the delete and the nightly purge.", type: "string", required: false },
  { key: "purgeBlockedReason", option: "--purge-blocked-reason <purge-blocked-reason>", name: "purge_blocked_reason", description: "As the read answered it. Dropped when it repeats the record; any other value is refused with 400 `read_only_field` — it is why the nightly purge could not delete a menu in the trash.", type: "string", required: false },
  { key: "site", option: "--site <site>", name: "site", description: "As the read answered it. Dropped when it repeats the record; any other value is refused with 400 `read_only_field` — a menu stays in the site it was created in.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "tenantId", option: "--tenant-id <tenant-id>", name: "tenant_id", description: "The tenant. A read no longer answers it; a body that still carries it has it dropped when it is the menu's own, and any other is refused with 400 `store_owned_field`.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "When the record last changed, as the read answered it. Always dropped: the change time is stamped by every write, and a cached read carries an older one.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`menus-update`)
  .description(`The same write as the upsert, for a caller that already holds the row id — use this when editing a menu a person picked from a list, and the upsert when reconciling a theme's defaults. \`menu_key\` is deliberately not editable here: the key is the handle every theme reads the menu by, so changing it would empty whatever is rendering that key without anything reporting an error. The menu as \`GET /pages/menus/{id}\` answered it may be sent back whole: \`menu_key\` and the other fields of the read are dropped when they repeat the record and refused with 400 when they say something else (\`store_owned_field\` for \`id\` and \`tenant_id\`, \`read_only_field\` for the rest), and a body that changes nothing is answered with the menu. Any other key is refused with 400 \`unknown_field\`.`)
  .option(`--id <id>`, `The menu row id.`)
  .option(`--actor <actor>`, `Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and \`_actor\` only lends a name to the same id; otherwise \`_actor\` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.`)
  .option(`--created-at <created-at>`, `When the menu was created, as the read answered it. Dropped when it is the same instant, however it is spelled; any other is refused with 400 \`read_only_field\`.`)
  .option(`--created-by <created-by>`, `As the read answered it. Dropped when it repeats the record; any other value is refused with 400 \`read_only_field\` — it is who created the menu.`)
  .option(`--deleted-at <deleted-at>`, `The tombstone, as the read answered it — \`null\` on a live menu, and dropped as such. A value is refused with 400 \`read_only_field\`: a menu goes to the trash through DELETE.`)
  .option(`--id-body <id-body>`, `The menu id, as the read answered it. Dropped when it is the id in the path; any other id is refused with 400 \`store_owned_field\`.`)
  .option(`--items <items>`, `The ordered navigation tree. Replaces the stored one completely.`)
  .option(`--label <label>`, `What this menu is called for the people who edit it.`)
  .option(`--menu-key <menu-key>`, `As the read answered it. Dropped when it repeats the record; any other value is refused with 400 \`read_only_field\` — the key is the handle a theme reads the menu by; the upsert by key is where a key is chosen.`)
  .option(`--metadata <metadata>`, `The menu's own bag, replaced wholesale; \`null\`, as the read answers a menu without one, clears it. This route is the only way to write it — the upsert reads \`menuKey\`, \`label\` and \`items\` and nothing else — so a caller that seeds a menu by key names its metadata here afterwards.`)
  .option(`--purge-at <purge-at>`, `As the read answered it. Dropped when it repeats the record; any other value is refused with 400 \`read_only_field\` — it is when a menu in the trash is deleted for good, set by the delete and the nightly purge.`)
  .option(`--purge-blocked-reason <purge-blocked-reason>`, `As the read answered it. Dropped when it repeats the record; any other value is refused with 400 \`read_only_field\` — it is why the nightly purge could not delete a menu in the trash.`)
  .option(`--site <site>`, `As the read answered it. Dropped when it repeats the record; any other value is refused with 400 \`read_only_field\` — a menu stays in the site it was created in.`)
  .option(`--tenant-id <tenant-id>`, `The tenant. A read no longer answers it; a body that still carries it has it dropped when it is the menu's own, and any other is refused with 400 \`store_owned_field\`.`)
  .option(`--updated-at <updated-at>`, `When the record last changed, as the read answered it. Always dropped: the change time is stamped by every write, and a cached read carries an older one.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, actor, createdAt, createdBy, deletedAt, idBody, items, label, menuKey, metadata, purgeAt, purgeBlockedReason, site, tenantId, updatedAt, idempotencyKey } = await promptForMissing(
          _options,
          menusUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/menus\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["_actor"] = resolveBodyParam(actor);
        }
        if (createdAt !== undefined) {
          _payload["created_at"] = createdAt;
        }
        if (createdBy !== undefined) {
          _payload["created_by"] = createdBy;
        }
        if (deletedAt !== undefined) {
          _payload["deleted_at"] = deletedAt;
        }
        if (idBody !== undefined) {
          _payload["id"] = idBody;
        }
        if (items !== undefined) {
          _payload["items"] = resolveBodyParam(items);
        }
        if (label !== undefined) {
          _payload["label"] = label;
        }
        if (menuKey !== undefined) {
          _payload["menu_key"] = menuKey;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (purgeAt !== undefined) {
          _payload["purge_at"] = purgeAt;
        }
        if (purgeBlockedReason !== undefined) {
          _payload["purge_blocked_reason"] = purgeBlockedReason;
        }
        if (site !== undefined) {
          _payload["site"] = site;
        }
        if (tenantId !== undefined) {
          _payload["tenant_id"] = tenantId;
        }
        if (updatedAt !== undefined) {
          _payload["updated_at"] = updatedAt;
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
registerPromptSpecs(pages.commands.at(-1)!, menusUpdateSpecs, { method: "put" });
const pagesListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. A column this entity does not have, or any other shape, is refused with 400.", type: "string", required: false },
  { key: "bundle", option: "--bundle <bundle>", name: "bundle", description: "Exact page type. The value set belongs to the active theme, so this app constrains it to a non-empty string and nothing more.", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", description: "Exact lifecycle status.", type: "string", required: false, enum: ["draft","published","archived"] },
  { key: "q", option: "--q <q>", name: "q", description: "Case-insensitive substring search over the page title and the slug: a page matches when either holds it. `%`, `_` and a backslash match themselves; an asterisk matches any one character, itself included. Runs in the query, so `page.total` counts the matches. Empty means no search.", type: "string", required: false },
  { key: "deleted", option: "--deleted <deleted>", name: "deleted", description: "Send `only` for the trash: soft-deleted pages instead of live ones, default order `deleted_at.desc`. Every other filter, the search and `order` apply as on the live list. Any other value is refused with 400.", type: "string", required: false, enum: ["only"] },
  { key: "site", option: "--site <site>", name: "site", description: "The site whose pages are listed: `shop` (the default) or `sales-portal`. Any other value is refused with 400.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
pages
  .command(`pages-list`)
  .description(`The EDITORIAL index — every live page of the tenant, whatever its status, newest change first. This is the list the Cockpit shows a person: drafts and archived pages are in it, and a row here says nothing about whether a visitor can see the page, because a published status without a published revision still delivers nothing. A storefront wants \`GET /pages/delivery/pages\` instead, which answers only what is actually servable. Soft-deleted pages are not returned unless \`?deleted=only\` asks for the trash instead: then ONLY soft-deleted pages come back, most recently deleted first, each carrying its \`deleted_at\`, and \`POST /pages/pages/{id}/restore\` brings one back. The two collections never mix in one answer.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. A column this entity does not have, or any other shape, is refused with 400.`)
  .option(`--bundle <bundle>`, `Exact page type. The value set belongs to the active theme, so this app constrains it to a non-empty string and nothing more.`)
  .option(`--status <status>`, `Exact lifecycle status.`)
  .option(`--q <q>`, `Case-insensitive substring search over the page title and the slug: a page matches when either holds it. \`%\`, \`_\` and a backslash match themselves; an asterisk matches any one character, itself included. Runs in the query, so \`page.total\` counts the matches. Empty means no search.`)
  .option(`--deleted <deleted>`, `Send \`only\` for the trash: soft-deleted pages instead of live ones, default order \`deleted_at.desc\`. Every other filter, the search and \`order\` apply as on the live list. Any other value is refused with 400.`)
  .option(`--site <site>`, `The site whose pages are listed: \`shop\` (the default) or \`sales-portal\`. Any other value is refused with 400.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, bundle, status, q, deleted, site, filter } = await promptForMissing(
          _options,
          pagesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/pages";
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
        if (bundle !== undefined) {
          appendQuery(_query, "bundle", bundle, "form", true, false);
        }
        if (status !== undefined) {
          appendQuery(_query, "status", status, "form", true, false);
        }
        if (q !== undefined) {
          appendQuery(_query, "q", q, "form", true, false);
        }
        if (deleted !== undefined) {
          appendQuery(_query, "deleted", deleted, "form", true, false);
        }
        if (site !== undefined) {
          appendQuery(_query, "site", site, "form", true, false);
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
registerPromptSpecs(pages.commands.at(-1)!, pagesListSpecs, { method: "get" });
const pagesCreateSpecs: PromptSpec[] = [
  { key: "title", option: "--title <title>", name: "title", description: "What the page is called, in its source language. Shown in the editorial list and searched by `?q=`.", type: "string", required: true },
  { key: "actor", option: "--actor <actor>", name: "_actor", description: "Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and `_actor` only lends a name to the same id; otherwise `_actor` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.", type: "object", required: false },
  { key: "bundle", option: "--bundle <bundle>", name: "bundle", description: "The page type. Omit to take the default_page_bundle setting.", type: "string", required: false },
  { key: "hostOptions", option: "--host-options <host-options>", name: "hostOptions", description: "Page-level blökkli display options as a flat `option key → value` map. Theme-defined; usually left out and set later from the editor.", type: "object", required: false },
  { key: "meta", option: "--meta <meta>", name: "meta", description: "The page's metadata bag (SEO and social fields). Stored and handed back untouched — this app reads no key of it, so the theme decides what goes in.", type: "object", required: false },
  { key: "route", option: "--route <route>", name: "route", description: "The storefront route the page is served at, when it is not served at its own slug — `/` for the home. Omit or send null for a page served at its slug. A path starting with `/`, without spaces, `?` or `#`; anything else is refused with 400.", type: "string", required: false },
  { key: "site", option: "--site <site>", name: "site", description: "The site the page belongs to: `shop` (the default) or `sales-portal`. Fixed from now on — slug and route are unique within it, and only its own delivery reads answer the page.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "slug", option: "--slug <slug>", name: "slug", description: "The path segment the storefront routes it under, without a leading slash. Unique per tenant among live pages; omit or send null for a page reached only by id. Nothing here derives one from the title.", type: "string", required: false },
  { key: "sourceLanguage", option: "--source-language <source-language>", name: "sourceLanguage", description: "The language you are authoring in, and the fallback for every later translation. Omit to take the default_source_language setting for the request market.", type: "string", required: false },
  { key: "templateId", option: "--template-id <template-id>", name: "templateId", description: "Start from a template instead of an empty page: its blocks become the page's blocks, with new ids, in the template's `field_name` (or `content` when it has none), and the page takes the template's `page_bundle` as its type. Nothing is published — the page starts at default_page_status like any other. `GET /pages/templates?page_bundle=` lists the templates for a type, and `is_page_default` marks the one to offer first. Omit or send null for an empty page — the starting point of the type is a suggestion for the dialog and is not applied by itself.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`pages-create`)
  .description(`Writes two rows, not one: the page itself and the translation row for its source language, so a page is never without the language it was authored in and \`GET /pages/delivery/page?slug=\` can match a localized URL from the first moment. Everything the caller leaves out comes from the tenant's settings, not from a literal in this app: \`bundle\` from default_page_bundle, \`sourceLanguage\` from default_source_language (resolved for the request's market), and the status of both the page and its source translation from default_page_status (draft | published).`)
  .option(`--title <title>`, `What the page is called, in its source language. Shown in the editorial list and searched by \`?q=\`.`)
  .option(`--actor <actor>`, `Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and \`_actor\` only lends a name to the same id; otherwise \`_actor\` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.`)
  .option(`--bundle <bundle>`, `The page type. Omit to take the default_page_bundle setting.`)
  .option(`--host-options <host-options>`, `Page-level blökkli display options as a flat \`option key → value\` map. Theme-defined; usually left out and set later from the editor.`)
  .option(`--meta <meta>`, `The page's metadata bag (SEO and social fields). Stored and handed back untouched — this app reads no key of it, so the theme decides what goes in.`)
  .option(`--route <route>`, `The storefront route the page is served at, when it is not served at its own slug — \`/\` for the home. Omit or send null for a page served at its slug. A path starting with \`/\`, without spaces, \`?\` or \`#\`; anything else is refused with 400.`)
  .option(`--site <site>`, `The site the page belongs to: \`shop\` (the default) or \`sales-portal\`. Fixed from now on — slug and route are unique within it, and only its own delivery reads answer the page.`)
  .option(`--slug <slug>`, `The path segment the storefront routes it under, without a leading slash. Unique per tenant among live pages; omit or send null for a page reached only by id. Nothing here derives one from the title.`)
  .option(`--source-language <source-language>`, `The language you are authoring in, and the fallback for every later translation. Omit to take the default_source_language setting for the request market.`)
  .option(`--template-id <template-id>`, `Start from a template instead of an empty page: its blocks become the page's blocks, with new ids, in the template's \`field_name\` (or \`content\` when it has none), and the page takes the template's \`page_bundle\` as its type. Nothing is published — the page starts at default_page_status like any other. \`GET /pages/templates?page_bundle=\` lists the templates for a type, and \`is_page_default\` marks the one to offer first. Omit or send null for an empty page — the starting point of the type is a suggestion for the dialog and is not applied by itself.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { title, actor, bundle, hostOptions, meta, route, site, slug, sourceLanguage, templateId, idempotencyKey } = await promptForMissing(
          _options,
          pagesCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/pages";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["_actor"] = resolveBodyParam(actor);
        }
        if (bundle !== undefined) {
          _payload["bundle"] = bundle;
        }
        if (hostOptions !== undefined) {
          _payload["hostOptions"] = resolveBodyParam(hostOptions);
        }
        if (meta !== undefined) {
          _payload["meta"] = resolveBodyParam(meta);
        }
        if (route !== undefined) {
          _payload["route"] = route;
        }
        if (site !== undefined) {
          _payload["site"] = site;
        }
        if (slug !== undefined) {
          _payload["slug"] = slug;
        }
        if (sourceLanguage !== undefined) {
          _payload["sourceLanguage"] = sourceLanguage;
        }
        if (templateId !== undefined) {
          _payload["templateId"] = templateId;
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
registerPromptSpecs(pages.commands.at(-1)!, pagesCreateSpecs, { method: "post" });
const pagesBundlesSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "deleted", option: "--deleted <deleted>", name: "deleted", description: "Send `only` for the types in the trash instead of the live pages. Any other value is refused with 400.", type: "string", required: false, enum: ["only"] },
  { key: "site", option: "--site <site>", name: "site", description: "The site whose page types are counted: `shop` (the default) or `sales-portal`. Any other value is refused with 400.", type: "string", required: false, enum: ["shop","sales-portal"] },
];
pages
  .command(`pages-bundles`)
  .description(`Every page type at least one live page has, with how many pages have it — what a type filter on the editorial list offers. The value set belongs to the active theme and is never published by this app, so this is the only place a client learns which types a tenant actually uses. A type whose last page was deleted is not listed. With \`?deleted=only\` the same answer is given over the trash. Sorted by type; \`bundle\` is the value \`GET /pages/pages?bundle=\` filters by.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--deleted <deleted>`, `Send \`only\` for the types in the trash instead of the live pages. Any other value is refused with 400.`)
  .option(`--site <site>`, `The site whose page types are counted: \`shop\` (the default) or \`sales-portal\`. Any other value is refused with 400.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, deleted, site } = await promptForMissing(
          _options,
          pagesBundlesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/pages\/bundles";
        const _query: QueryPair[] = [];
        if (limit !== undefined) {
          appendQuery(_query, "limit", limit, "form", true, false);
        }
        if (offset !== undefined) {
          appendQuery(_query, "offset", offset, "form", true, false);
        }
        if (deleted !== undefined) {
          appendQuery(_query, "deleted", deleted, "form", true, false);
        }
        if (site !== undefined) {
          appendQuery(_query, "site", site, "form", true, false);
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
registerPromptSpecs(pages.commands.at(-1)!, pagesBundlesSpecs, { method: "get" });
const pagesPublishSourceTranslationsSpecs: PromptSpec[] = [
  { key: "actor", option: "--actor <actor>", name: "_actor", description: "Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and `_actor` only lends a name to the same id; otherwise `_actor` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.", type: "object", required: false },
  { key: "dryRun", option: "--dry-run <dry-run>", name: "dry_run", description: "True (the default) answers what would change and writes nothing. False writes it.", type: "boolean", required: false, default: "true" },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`pages-publish-source-translations`)
  .description(`A one-off repair for pages published before version 1.0.1. A publish then kept the status the page's own language was created with, so \`GET /pages/delivery/pages\` listed a live page's source language as \`draft\` with no \`published_at\`. A publish now marks it published; this route does the same for every live, published page whose source language is not, and creates the entry where a page has none. No other language is touched and nothing is published. Each changed page has its \`updated_at\` stamped, so a reader of the delivery list with \`updated_since\` picks the change up. A dry run — the default — writes nothing and answers what a real run would change; a second real run finds nothing to change.`)
  .option(`--actor <actor>`, `Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and \`_actor\` only lends a name to the same id; otherwise \`_actor\` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.`)
  .option(
    `--dry-run [value]`,
    `True (the default) answers what would change and writes nothing. False writes it.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { actor, dryRun, idempotencyKey } = await promptForMissing(
          _options,
          pagesPublishSourceTranslationsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/pages\/publish-source-translations";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["_actor"] = resolveBodyParam(actor);
        }
        if (dryRun !== undefined) {
          _payload["dry_run"] = dryRun;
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
registerPromptSpecs(pages.commands.at(-1)!, pagesPublishSourceTranslationsSpecs, { method: "post" });
const pagesTrashEmptySpecs: PromptSpec[] = [
  { key: "actor", option: "--actor <actor>", name: "_actor", description: "Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and `_actor` only lends a name to the same id; otherwise `_actor` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`pages-trash-empty`)
  .description(`Deletes every page in the trash for good, longest deleted first and at most fifty per call. A page deleted for good takes everything that hangs off it — its translations, blocks, edit state and its log, revisions, comments and preview grants — and cannot be restored; each one is announced as \`page.deleted\`. Live pages are never touched. A page the data backend refuses to remove stays in the trash and is listed in \`blocked\` with the reason. POST again while \`more\` is true. The back office's right, never a buyer's.`)
  .option(`--actor <actor>`, `Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and \`_actor\` only lends a name to the same id; otherwise \`_actor\` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { actor, idempotencyKey } = await promptForMissing(
          _options,
          pagesTrashEmptySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/pages\/trash\/empty";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["_actor"] = resolveBodyParam(actor);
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
registerPromptSpecs(pages.commands.at(-1)!, pagesTrashEmptySpecs, { method: "post" });
const pagesDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The page id.", type: "string", required: true, resource: { listPath: "/pages/pages", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`pages-delete`)
  .description(`Writes a tombstone. The page leaves every list, every read and all delivery at once, and its slug is immediately free for another page — the unique index counts live rows only. Nothing is erased: the translations, blocks, edit state, revisions, comments and preview grants that hang off the page all keep their rows, because their \`on delete cascade\` belongs to a hard delete and this is not one. So a page comes back intact through \`POST /pages/pages/{id}/restore\`, and until then it is listed in the trash at \`GET /pages/pages?deleted=only\`; \`POST /pages/pages/{id}/purge\` or \`POST /pages/pages/trash/empty\` deletes it for good. Announced as \`page.trashed\`, with the page id as \`topic_id\`.`)
  .option(`--id <id>`, `The page id.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          pagesDeleteSpecs,
          _command,
        );
        await confirmDestructive(`pages pages-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/pages\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(pages.commands.at(-1)!, pagesDeleteSpecs, { method: "delete", destructive: true });
const pagesGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The page id.", type: "string", required: true, resource: { listPath: "/pages/pages", hasLimit: true } },
];
pages
  .command(`pages-get`)
  .description(`One page RECORD: what it is called, where it routes, what type it is, which revision is live. Not its content — the blocks are not on this row and no expansion here returns them. The editor reads them with \`GET /pages/editor/{page_id}/state\`, a renderer with \`GET /pages/delivery/page\`. A soft-deleted page answers 404 exactly like one that never existed, so this is also the check for whether an id is still good.`)
  .option(`--id <id>`, `The page id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          pagesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/pages\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(pages.commands.at(-1)!, pagesGetSpecs, { method: "get" });
const pagesUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The page id.", type: "string", required: true, resource: { listPath: "/pages/pages", hasLimit: true } },
  { key: "actor", option: "--actor <actor>", name: "_actor", description: "Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and `_actor` only lends a name to the same id; otherwise `_actor` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.", type: "object", required: false },
  { key: "analyzeIgnored", option: "--analyze-ignored [analyze-ignored...]", name: "analyze_ignored", description: "As the read answered it. Dropped when it repeats the record; any other value is refused with 400 `read_only_field` — ignored findings change through the editor's `set_ignored_analyze` step.", type: "array", required: false },
  { key: "bundle", option: "--bundle <bundle>", name: "bundle", description: "The page type. Changing it changes which template the theme renders.", type: "string", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "When the page was created, as the read answered it. Dropped when it is the same instant, however it is spelled; any other is refused with 400 `read_only_field`.", type: "string", required: false },
  { key: "createdBy", option: "--created-by <created-by>", name: "created_by", description: "As the read answered it. Dropped when it repeats the record; any other value is refused with 400 `read_only_field` — it is who created the page.", type: "string", required: false },
  { key: "deletedAt", option: "--deleted-at <deleted-at>", name: "deleted_at", description: "The tombstone, as the read answered it — `null` on a live page, and dropped as such. A value is refused with 400 `read_only_field`: a page goes to the trash through DELETE.", type: "string", required: false },
  { key: "hostOptions", option: "--host-options <host-options>", name: "host_options", description: "As the read answered it. Dropped when it repeats the record; any other value is refused with 400 `read_only_field` — display options change through the editor's `update_host_options` step.", type: "object", required: false },
  { key: "idBody", option: "--id-body <id-body>", name: "id_body", description: "The page id, as the read answered it. Dropped when it is the id in the path; any other id is refused with 400 `store_owned_field`.", type: "string", required: false },
  { key: "meta", option: "--meta <meta>", name: "meta", description: "The page's metadata bag. Replaced wholesale, not merged.", type: "object", required: false },
  { key: "publishedRevisionId", option: "--published-revision-id <published-revision-id>", name: "published_revision_id", description: "As the read answered it. Dropped when it repeats the record; any other value is refused with 400 `read_only_field` — only `POST /pages/editor/{page_id}/publish` moves the live revision.", type: "string", required: false },
  { key: "purgeAt", option: "--purge-at <purge-at>", name: "purge_at", description: "As the read answered it. Dropped when it repeats the record; any other value is refused with 400 `read_only_field` — it is when a page in the trash is deleted for good, set by the delete and the nightly purge.", type: "string", required: false },
  { key: "purgeBlockedReason", option: "--purge-blocked-reason <purge-blocked-reason>", name: "purge_blocked_reason", description: "As the read answered it. Dropped when it repeats the record; any other value is refused with 400 `read_only_field` — it is why the nightly purge could not delete a page in the trash.", type: "string", required: false },
  { key: "route", option: "--route <route>", name: "route", description: "The storefront route the page is served at — `/` makes it the home. A route another live page holds answers 409 naming that page; null or an empty string clears it, and the page is served at its slug again. A path starting with `/`, without spaces, `?` or `#`; anything else is refused with 400.", type: "string", required: false },
  { key: "searchText", option: "--search-text <search-text>", name: "search_text", description: "As the read answered it. Dropped when it repeats the record; any other value is refused with 400 `read_only_field` — the database computes it from the title and the slug.", type: "string", required: false },
  { key: "site", option: "--site <site>", name: "site", description: "As the read answered it. Dropped when it repeats the record; any other value is refused with 400 `read_only_field` — a page stays in the site it was created in.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "slug", option: "--slug <slug>", name: "slug", description: "The path segment the storefront routes it under. Sending a slug another live page holds answers 409; sending null makes the page unreachable by path.", type: "string", required: false },
  { key: "sourceLanguage", option: "--source-language <source-language>", name: "source_language", description: "As the read answered it. Dropped when it repeats the record; any other value is refused with 400 `read_only_field` — the language a page is authored in is chosen when it is created.", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", description: "The lifecycle status. `draft` and `archived` take a page off the storefront. `published` is refused unless the page already is published — only `POST /pages/editor/{page_id}/publish` makes a page published, because it writes the revision delivery serves.", type: "string", required: false, enum: ["draft","published","archived"] },
  { key: "tenantId", option: "--tenant-id <tenant-id>", name: "tenant_id", description: "The tenant. A read no longer answers it; a body that still carries it has it dropped when it is the page's own, and any other is refused with 400 `store_owned_field`.", type: "string", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "The page title in its source language.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "When the record last changed, as the read answered it. Always dropped: the change time is stamped by every write, and a cached read carries an older one.", type: "string", required: false },
  { key: "updatedBy", option: "--updated-by <updated-by>", name: "updated_by", description: "As the read answered it. Dropped when it repeats the record; any other value is refused with 400 `read_only_field` — it is stamped from the person acting.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`pages-update`)
  .description(`Corrects the page RECORD — the six fields an editor changes without opening the visual editor, which are \`title\`, \`slug\`, \`route\`, \`status\`, \`meta\` and \`bundle\`, and no others. The page as \`GET /pages/pages/{id}\` answered it may be sent back whole with some of those changed: every other field of the read is dropped when it repeats the record and refused with 400 when it says something else (\`store_owned_field\` for \`id\` and \`tenant_id\`, \`read_only_field\` for the rest, \`details.field\` naming it), and a body that changes nothing is answered with the record and writes nothing. A key that is neither one of the six nor a field of the read is refused with 400 (\`unknown_field\`, naming the keys) and nothing is written — only \`_actor\` and \`at\`, which every write may carry, are accepted besides. The block tree is unreachable from here by design: content moves only through the editor's mutation log, so a caller cannot half-edit a page behind the undo history's back. Two consequences worth knowing before you call it: a slug and a route are each unique among live pages, so claiming one that is held answers 409; and a page becomes published only through \`POST /pages/editor/{page_id}/publish\`, which writes the revision delivery serves — writing \`status: published\` here onto a page that is not published is refused with 400, while a published page may be sent the status it already has. Setting a published page back to draft announces \`page.unpublished\`, and archiving a page announces \`page.archived\`.`)
  .option(`--id <id>`, `The page id.`)
  .option(`--actor <actor>`, `Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and \`_actor\` only lends a name to the same id; otherwise \`_actor\` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.`)
  .option(`--analyze-ignored [analyze-ignored...]`, `As the read answered it. Dropped when it repeats the record; any other value is refused with 400 \`read_only_field\` — ignored findings change through the editor's \`set_ignored_analyze\` step.`)
  .option(`--bundle <bundle>`, `The page type. Changing it changes which template the theme renders.`)
  .option(`--created-at <created-at>`, `When the page was created, as the read answered it. Dropped when it is the same instant, however it is spelled; any other is refused with 400 \`read_only_field\`.`)
  .option(`--created-by <created-by>`, `As the read answered it. Dropped when it repeats the record; any other value is refused with 400 \`read_only_field\` — it is who created the page.`)
  .option(`--deleted-at <deleted-at>`, `The tombstone, as the read answered it — \`null\` on a live page, and dropped as such. A value is refused with 400 \`read_only_field\`: a page goes to the trash through DELETE.`)
  .option(`--host-options <host-options>`, `As the read answered it. Dropped when it repeats the record; any other value is refused with 400 \`read_only_field\` — display options change through the editor's \`update_host_options\` step.`)
  .option(`--id-body <id-body>`, `The page id, as the read answered it. Dropped when it is the id in the path; any other id is refused with 400 \`store_owned_field\`.`)
  .option(`--meta <meta>`, `The page's metadata bag. Replaced wholesale, not merged.`)
  .option(`--published-revision-id <published-revision-id>`, `As the read answered it. Dropped when it repeats the record; any other value is refused with 400 \`read_only_field\` — only \`POST /pages/editor/{page_id}/publish\` moves the live revision.`)
  .option(`--purge-at <purge-at>`, `As the read answered it. Dropped when it repeats the record; any other value is refused with 400 \`read_only_field\` — it is when a page in the trash is deleted for good, set by the delete and the nightly purge.`)
  .option(`--purge-blocked-reason <purge-blocked-reason>`, `As the read answered it. Dropped when it repeats the record; any other value is refused with 400 \`read_only_field\` — it is why the nightly purge could not delete a page in the trash.`)
  .option(`--route <route>`, `The storefront route the page is served at — \`/\` makes it the home. A route another live page holds answers 409 naming that page; null or an empty string clears it, and the page is served at its slug again. A path starting with \`/\`, without spaces, \`?\` or \`#\`; anything else is refused with 400.`)
  .option(`--search-text <search-text>`, `As the read answered it. Dropped when it repeats the record; any other value is refused with 400 \`read_only_field\` — the database computes it from the title and the slug.`)
  .option(`--site <site>`, `As the read answered it. Dropped when it repeats the record; any other value is refused with 400 \`read_only_field\` — a page stays in the site it was created in.`)
  .option(`--slug <slug>`, `The path segment the storefront routes it under. Sending a slug another live page holds answers 409; sending null makes the page unreachable by path.`)
  .option(`--source-language <source-language>`, `As the read answered it. Dropped when it repeats the record; any other value is refused with 400 \`read_only_field\` — the language a page is authored in is chosen when it is created.`)
  .option(`--status <status>`, `The lifecycle status. \`draft\` and \`archived\` take a page off the storefront. \`published\` is refused unless the page already is published — only \`POST /pages/editor/{page_id}/publish\` makes a page published, because it writes the revision delivery serves.`)
  .option(`--tenant-id <tenant-id>`, `The tenant. A read no longer answers it; a body that still carries it has it dropped when it is the page's own, and any other is refused with 400 \`store_owned_field\`.`)
  .option(`--title <title>`, `The page title in its source language.`)
  .option(`--updated-at <updated-at>`, `When the record last changed, as the read answered it. Always dropped: the change time is stamped by every write, and a cached read carries an older one.`)
  .option(`--updated-by <updated-by>`, `As the read answered it. Dropped when it repeats the record; any other value is refused with 400 \`read_only_field\` — it is stamped from the person acting.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, actor, analyzeIgnored, bundle, createdAt, createdBy, deletedAt, hostOptions, idBody, meta, publishedRevisionId, purgeAt, purgeBlockedReason, route, searchText, site, slug, sourceLanguage, status, tenantId, title, updatedAt, updatedBy, idempotencyKey } = await promptForMissing(
          _options,
          pagesUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/pages\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["_actor"] = resolveBodyParam(actor);
        }
        if (analyzeIgnored !== undefined) {
          _payload["analyze_ignored"] = analyzeIgnored;
        }
        if (bundle !== undefined) {
          _payload["bundle"] = bundle;
        }
        if (createdAt !== undefined) {
          _payload["created_at"] = createdAt;
        }
        if (createdBy !== undefined) {
          _payload["created_by"] = createdBy;
        }
        if (deletedAt !== undefined) {
          _payload["deleted_at"] = deletedAt;
        }
        if (hostOptions !== undefined) {
          _payload["host_options"] = resolveBodyParam(hostOptions);
        }
        if (idBody !== undefined) {
          _payload["id"] = idBody;
        }
        if (meta !== undefined) {
          _payload["meta"] = resolveBodyParam(meta);
        }
        if (publishedRevisionId !== undefined) {
          _payload["published_revision_id"] = publishedRevisionId;
        }
        if (purgeAt !== undefined) {
          _payload["purge_at"] = purgeAt;
        }
        if (purgeBlockedReason !== undefined) {
          _payload["purge_blocked_reason"] = purgeBlockedReason;
        }
        if (route !== undefined) {
          _payload["route"] = route;
        }
        if (searchText !== undefined) {
          _payload["search_text"] = searchText;
        }
        if (site !== undefined) {
          _payload["site"] = site;
        }
        if (slug !== undefined) {
          _payload["slug"] = slug;
        }
        if (sourceLanguage !== undefined) {
          _payload["source_language"] = sourceLanguage;
        }
        if (status !== undefined) {
          _payload["status"] = status;
        }
        if (tenantId !== undefined) {
          _payload["tenant_id"] = tenantId;
        }
        if (title !== undefined) {
          _payload["title"] = title;
        }
        if (updatedAt !== undefined) {
          _payload["updated_at"] = updatedAt;
        }
        if (updatedBy !== undefined) {
          _payload["updated_by"] = updatedBy;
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
registerPromptSpecs(pages.commands.at(-1)!, pagesUpdateSpecs, { method: "put" });
const pagesDuplicateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The page to copy.", type: "string", required: true, resource: { listPath: "/pages/pages", hasLimit: true } },
  { key: "actor", option: "--actor <actor>", name: "_actor", description: "Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and `_actor` only lends a name to the same id; otherwise `_actor` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.", type: "object", required: false },
  { key: "slug", option: "--slug <slug>", name: "slug", description: "The path segment to route the copy under. Omit or send null for none — the source's slug stays the source's. One another live page or a live page's translation holds answers 409.", type: "string", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "The copy's title in its source language. Omit for the source title plus `(Kopie)` / `(copy)`.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`pages-duplicate`)
  .description(`Creates a new page from what the source SHOWS: its blocks as they stand, which after a publish are the live tree, every language's title, its type, language, display options and metadata. An open draft on the source is not copied — it lives in the source's edit state, not in its blocks. Every block of the copy gets a new id, so editing the copy never touches the source, while a block that references a library item keeps referencing it. The copy is unpublished, has no revisions and no edit state, and starts at default_page_status. With an empty body (\`{}\`) its title is the source's plus a copy suffix in the source language and it has no slug, so it collides with nothing.`)
  .option(`--id <id>`, `The page to copy.`)
  .option(`--actor <actor>`, `Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and \`_actor\` only lends a name to the same id; otherwise \`_actor\` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.`)
  .option(`--slug <slug>`, `The path segment to route the copy under. Omit or send null for none — the source's slug stays the source's. One another live page or a live page's translation holds answers 409.`)
  .option(`--title <title>`, `The copy's title in its source language. Omit for the source title plus \`(Kopie)\` / \`(copy)\`.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, actor, slug, title, idempotencyKey } = await promptForMissing(
          _options,
          pagesDuplicateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/pages\/{id}\/duplicate".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["_actor"] = resolveBodyParam(actor);
        }
        if (slug !== undefined) {
          _payload["slug"] = slug;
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
registerPromptSpecs(pages.commands.at(-1)!, pagesDuplicateSpecs, { method: "post" });
const pagesPurgeSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The page in the trash, as `GET /pages/pages?deleted=only` lists it.", type: "string", required: true, resource: { listPath: "/pages/pages", hasLimit: true } },
  { key: "actor", option: "--actor <actor>", name: "_actor", description: "Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and `_actor` only lends a name to the same id; otherwise `_actor` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`pages-purge`)
  .description(`Deletes one page in the trash for good, with everything that hangs off it — its translations, blocks, edit state and its log, revisions, comments and preview grants. It cannot be restored afterwards, and it is announced as \`page.deleted\`. Only a page already in the trash: a live page is refused with 409, so destroying one always takes a DELETE first. The back office's right, never a buyer's.`)
  .option(`--id <id>`, `The page in the trash, as \`GET /pages/pages?deleted=only\` lists it.`)
  .option(`--actor <actor>`, `Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and \`_actor\` only lends a name to the same id; otherwise \`_actor\` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, actor, idempotencyKey } = await promptForMissing(
          _options,
          pagesPurgeSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/pages\/{id}\/purge".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["_actor"] = resolveBodyParam(actor);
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
registerPromptSpecs(pages.commands.at(-1)!, pagesPurgeSpecs, { method: "post" });
const pagesRestoreSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The deleted page, as the trash lists it.", type: "string", required: true, resource: { listPath: "/pages/pages", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`pages-restore`)
  .description(`Clears the tombstone, and that is the whole restore: a soft delete never touched the translations, blocks, edit state, revisions, comments or preview grants, so the page returns to every list, read and delivery exactly as it was, including its published revision. Only the slug and the route can have moved on — deleting freed both, so another live page may hold one now. Then the page stays in the trash and the call answers 409; free or change the other page's slug or route and restore again. A restore is announced as \`page.restored\`.`)
  .option(`--id <id>`, `The deleted page, as the trash lists it.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          pagesRestoreSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/pages\/{id}\/restore".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(pages.commands.at(-1)!, pagesRestoreSpecs, { method: "post" });
const pagesRevisionsSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The page whose history to read.", type: "string", required: true, resource: { listPath: "/pages/pages", hasLimit: true } },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. A column this entity does not have, or any other shape, is refused with 400.", type: "string", required: false },
  { key: "label", option: "--label <label>", name: "label", description: "Exact revision label — the name a publication was made under. An equality, not a search.", type: "string", required: false },
  { key: "createdBy", option: "--created-by <created-by>", name: "created_by", description: "Exact user id of whoever published.", type: "string", required: false },
  { key: "createdByName", option: "--created-by-name <created-by-name>", name: "created_by_name", description: "Exact display name recorded at publish time.", type: "string", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Exact publication timestamp, RFC 3339. Equality only — this data plane has no range operator, so walk the history with `order=created_at.desc` and `limit` instead.", type: "string", required: false },
];
pages
  .command(`pages-revisions`)
  .description(`One entry per publication, newest first, which is the order a history is read in and the one this route sorts by unless \`order\` says otherwise. The \`snapshot\` — the whole published page, in every language — is deliberately not in the index: it is page-sized, and nothing that renders a history needs it.`)
  .option(`--id <id>`, `The page whose history to read.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. A column this entity does not have, or any other shape, is refused with 400.`)
  .option(`--label <label>`, `Exact revision label — the name a publication was made under. An equality, not a search.`)
  .option(`--created-by <created-by>`, `Exact user id of whoever published.`)
  .option(`--created-by-name <created-by-name>`, `Exact display name recorded at publish time.`)
  .option(`--created-at <created-at>`, `Exact publication timestamp, RFC 3339. Equality only — this data plane has no range operator, so walk the history with \`order=created_at.desc\` and \`limit\` instead.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, limit, offset, order, label, createdBy, createdByName, createdAt } = await promptForMissing(
          _options,
          pagesRevisionsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/pages\/{id}\/revisions".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
        if (label !== undefined) {
          appendQuery(_query, "label", label, "form", true, false);
        }
        if (createdBy !== undefined) {
          appendQuery(_query, "created_by", createdBy, "form", true, false);
        }
        if (createdByName !== undefined) {
          appendQuery(_query, "created_by_name", createdByName, "form", true, false);
        }
        if (createdAt !== undefined) {
          appendQuery(_query, "created_at", createdAt, "form", true, false);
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
registerPromptSpecs(pages.commands.at(-1)!, pagesRevisionsSpecs, { method: "get" });
const popupsListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. A column this entity does not have, or any other shape, is refused with 400.", type: "string", required: false },
  { key: "campaignRef", option: "--campaign-ref <campaign-ref>", name: "campaign_ref", description: "Only the pop-ups one campaign claimed.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
pages
  .command(`popups-list`)
  .description(`The library items of the bundle \`popup\` — the Cockpit list, and the read the campaigns calendar makes for one campaign (\`?campaign_ref=\`). Never a soft-deleted one.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. A column this entity does not have, or any other shape, is refused with 400.`)
  .option(`--campaign-ref <campaign-ref>`, `Only the pop-ups one campaign claimed.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, campaignRef, filter } = await promptForMissing(
          _options,
          popupsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/popups";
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
        if (campaignRef !== undefined) {
          appendQuery(_query, "campaign_ref", campaignRef, "form", true, false);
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
registerPromptSpecs(pages.commands.at(-1)!, popupsListSpecs, { method: "get" });
const popupsCreateSpecs: PromptSpec[] = [
  { key: "label", option: "--label <label>", name: "label", description: "What the pop-up is called in the library.", type: "string", required: true },
  { key: "actor", option: "--actor <actor>", name: "_actor", description: "Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and `_actor` only lends a name to the same id; otherwise `_actor` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.", type: "object", required: false },
  { key: "campaignRef", option: "--campaign-ref <campaign-ref>", name: "campaign_ref", description: "The campaign it belongs to.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "The item's own bag, stored as given.", type: "object", required: false },
  { key: "popup", option: "--popup <popup>", name: "popup", description: "How a pop-up appears. Unknown keys are refused (400 `invalid_popup`).", type: "object", required: false },
  { key: "tree", option: "--tree <tree>", name: "tree", description: "The content as a block tree `{ bundle, props, props_i18n, children }`. Default an empty `popup` block.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`popups-create`)
  .description(`A pop-up is a library item of the bundle \`popup\`: \`tree\` is its content (edited like any library item), \`popup\` how it appears, \`campaign_ref\` the campaign it counts for. The settings are checked here; the storefront reads the live ones from \`GET /pages/delivery/popups\`.`)
  .option(`--label <label>`, `What the pop-up is called in the library.`)
  .option(`--actor <actor>`, `Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and \`_actor\` only lends a name to the same id; otherwise \`_actor\` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.`)
  .option(`--campaign-ref <campaign-ref>`, `The campaign it belongs to.`)
  .option(`--metadata <metadata>`, `The item's own bag, stored as given.`)
  .option(`--popup <popup>`, `How a pop-up appears. Unknown keys are refused (400 \`invalid_popup\`).`)
  .option(`--tree <tree>`, `The content as a block tree \`{ bundle, props, props_i18n, children }\`. Default an empty \`popup\` block.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { label, actor, campaignRef, metadata, popup, tree, idempotencyKey } = await promptForMissing(
          _options,
          popupsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/popups";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["_actor"] = resolveBodyParam(actor);
        }
        if (campaignRef !== undefined) {
          _payload["campaign_ref"] = campaignRef;
        }
        if (label !== undefined) {
          _payload["label"] = label;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (popup !== undefined) {
          _payload["popup"] = resolveBodyParam(popup);
        }
        if (tree !== undefined) {
          _payload["tree"] = resolveBodyParam(tree);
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
registerPromptSpecs(pages.commands.at(-1)!, popupsCreateSpecs, { method: "post" });
const popupsUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The pop-up (library item) id.", type: "string", required: true, resource: { listPath: "/pages/popups", hasLimit: true } },
  { key: "actor", option: "--actor <actor>", name: "_actor", description: "Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and `_actor` only lends a name to the same id; otherwise `_actor` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.", type: "object", required: false },
  { key: "campaignRef", option: "--campaign-ref <campaign-ref>", name: "campaign_ref", description: "Claim for a campaign, or null to release.", type: "string", required: false },
  { key: "label", option: "--label <label>", name: "label", description: "A new name.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Replace the bag.", type: "object", required: false },
  { key: "popup", option: "--popup <popup>", name: "popup", description: "What changes; merged over the stored settings and checked whole.", type: "object", required: false },
  { key: "tree", option: "--tree <tree>", name: "tree", description: "Replace the content.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`popups-update`)
  .description(`Partial update. \`popup\` is merged over what is stored and then checked whole, so a caller may send only what it changes; \`campaign_ref: null\` releases it from its campaign.`)
  .option(`--id <id>`, `The pop-up (library item) id.`)
  .option(`--actor <actor>`, `Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and \`_actor\` only lends a name to the same id; otherwise \`_actor\` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.`)
  .option(`--campaign-ref <campaign-ref>`, `Claim for a campaign, or null to release.`)
  .option(`--label <label>`, `A new name.`)
  .option(`--metadata <metadata>`, `Replace the bag.`)
  .option(`--popup <popup>`, `What changes; merged over the stored settings and checked whole.`)
  .option(`--tree <tree>`, `Replace the content.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, actor, campaignRef, label, metadata, popup, tree, idempotencyKey } = await promptForMissing(
          _options,
          popupsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/popups\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["_actor"] = resolveBodyParam(actor);
        }
        if (campaignRef !== undefined) {
          _payload["campaign_ref"] = campaignRef;
        }
        if (label !== undefined) {
          _payload["label"] = label;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (popup !== undefined) {
          _payload["popup"] = resolveBodyParam(popup);
        }
        if (tree !== undefined) {
          _payload["tree"] = resolveBodyParam(tree);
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
registerPromptSpecs(pages.commands.at(-1)!, popupsUpdateSpecs, { method: "put" });
const seedSpecs: PromptSpec[] = [
  { key: "actor", option: "--actor <actor>", name: "_actor", description: "Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and `_actor` only lends a name to the same id; otherwise `_actor` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.", type: "object", required: false },
  { key: "library", option: "--library <library>", name: "library", description: "The reusable blocks to create. Idempotent by label among live items. One without a label or without a block tree is reported under `skipped`.", type: "object", required: false },
  { key: "menus", option: "--menus <menus>", name: "menus", description: "The menus to create. One with no key or no label is reported under `skipped`.", type: "object", required: false },
  { key: "mode", option: "--mode <mode>", name: "mode", description: "`fill` (the default) adds what is missing and keeps everything that exists. `reset` replaces every section that is sent — pages, menus and library items go to the trash first, site settings are removed — and must be asked for by name.", type: "string", required: false, enum: ["fill","reset"] },
  { key: "pages", option: "--pages <pages>", name: "pages", description: "The pages to create. One that has no `slug` or no `title` is reported under `skipped` rather than refused, so one bad entry never loses the rest.", type: "object", required: false },
  { key: "settings", option: "--settings <settings>", name: "settings", description: "Site settings by key — the same values `PUT /pages/settings/site/{key}` stores. In fill only keys the tenant has not set are written; in reset every existing key is removed first. A key that is not a valid setting name, an empty value or one over 128 KiB is reported under `skipped`.", type: "object", required: false },
  { key: "site", option: "--site <site>", name: "site", description: "The site the pages, menus and settings are seeded into, and the only one a reset takes anything from: `shop` (the default) or `sales-portal`. Idempotency keys are per site. The library is shared and is seeded with the shop only.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`seed`)
  .description(`The target of a theme install: hand it the theme's default pages, menus, library items and site settings. In \`fill\` mode — the default — it creates whatever is missing and leaves everything else alone: idempotent by page \`slug\`, menu key, library item label and setting key, so re-running after a theme update adds only the new ones and never overwrites what an editor has since changed, and a setting the tenant has set keeps its value. In \`reset\` mode every section the body carries REPLACES the tenant's own content of that kind: the live pages, menus or library items are soft-deleted first, exactly as their delete does it — so they wait in the trash and can be restored — and the site settings are removed, then the section is seeded as in fill. A section the body leaves out is not touched in either mode, and nothing reaches beyond the calling tenant. A seeded page is published on the spot, immediately servable by delivery: the default_page_status setting deliberately does not apply, because a theme that activates with invisible pages looks broken.`)
  .option(`--actor <actor>`, `Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and \`_actor\` only lends a name to the same id; otherwise \`_actor\` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.`)
  .option(`--library <library>`, `The reusable blocks to create. Idempotent by label among live items. One without a label or without a block tree is reported under \`skipped\`.`)
  .option(`--menus <menus>`, `The menus to create. One with no key or no label is reported under \`skipped\`.`)
  .option(`--mode <mode>`, `\`fill\` (the default) adds what is missing and keeps everything that exists. \`reset\` replaces every section that is sent — pages, menus and library items go to the trash first, site settings are removed — and must be asked for by name.`)
  .option(`--pages <pages>`, `The pages to create. One that has no \`slug\` or no \`title\` is reported under \`skipped\` rather than refused, so one bad entry never loses the rest.`)
  .option(`--settings <settings>`, `Site settings by key — the same values \`PUT /pages/settings/site/{key}\` stores. In fill only keys the tenant has not set are written; in reset every existing key is removed first. A key that is not a valid setting name, an empty value or one over 128 KiB is reported under \`skipped\`.`)
  .option(`--site <site>`, `The site the pages, menus and settings are seeded into, and the only one a reset takes anything from: \`shop\` (the default) or \`sales-portal\`. Idempotency keys are per site. The library is shared and is seeded with the shop only.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { actor, library, menus, mode, pages, settings, site, idempotencyKey } = await promptForMissing(
          _options,
          seedSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/seed";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["_actor"] = resolveBodyParam(actor);
        }
        if (library !== undefined) {
          _payload["library"] = resolveBodyParam(library);
        }
        if (menus !== undefined) {
          _payload["menus"] = resolveBodyParam(menus);
        }
        if (mode !== undefined) {
          _payload["mode"] = mode;
        }
        if (pages !== undefined) {
          _payload["pages"] = resolveBodyParam(pages);
        }
        if (settings !== undefined) {
          _payload["settings"] = resolveBodyParam(settings);
        }
        if (site !== undefined) {
          _payload["site"] = site;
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
registerPromptSpecs(pages.commands.at(-1)!, seedSpecs, { method: "post" });
const settingsSiteListSpecs: PromptSpec[] = [
  { key: "site", option: "--site <site>", name: "site", description: "The site the setting belongs to: `shop` (the default) or `sales-portal`. Any other value is refused with 400.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
pages
  .command(`settings-site-list`)
  .description(`Every site setting the tenant has set, ordered by key — what a theme styles the whole storefront with: its appearance, its design tokens, its custom CSS. Not paged: a tenant holds a handful of keys, and this is the whole set in one read. A key nobody set is simply absent here; \`GET /pages/delivery/site-settings\` is the read that answers it as \`null\`.`)
  .option(`--site <site>`, `The site the setting belongs to: \`shop\` (the default) or \`sales-portal\`. Any other value is refused with 400.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { site, filter } = await promptForMissing(
          _options,
          settingsSiteListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/settings\/site";
        const _query: QueryPair[] = [];
        if (site !== undefined) {
          appendQuery(_query, "site", site, "form", true, false);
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
registerPromptSpecs(pages.commands.at(-1)!, settingsSiteListSpecs, { method: "get" });
const settingsSiteDeleteSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The setting key: a lower-case letter, then letters and digits, 64 characters at most. The storefront themes read `appearance`, `design` and `customCss`.", type: "string", required: true, resource: { listPath: "/pages/settings/site", hasLimit: false } },
  { key: "site", option: "--site <site>", name: "site", description: "The site the setting belongs to: `shop` (the default) or `sales-portal`. Any other value is refused with 400.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`settings-site-delete`)
  .description(`Takes the value away, so the key reads as unset again — absent from the list, \`null\` on delivery, which is where a theme falls back to its own default. Not a tombstone: there is nothing to restore, and setting the key again starts afresh.`)
  .option(`--key <key>`, `The setting key: a lower-case letter, then letters and digits, 64 characters at most. The storefront themes read \`appearance\`, \`design\` and \`customCss\`.`)
  .option(`--site <site>`, `The site the setting belongs to: \`shop\` (the default) or \`sales-portal\`. Any other value is refused with 400.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, site, idempotencyKey } = await promptForMissing(
          _options,
          settingsSiteDeleteSpecs,
          _command,
        );
        await confirmDestructive(`pages settings-site-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/settings\/site\/{key}".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
        if (site !== undefined) {
          appendQuery(_query, "site", site, "form", true, false);
        }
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
registerPromptSpecs(pages.commands.at(-1)!, settingsSiteDeleteSpecs, { method: "delete", destructive: true });
const settingsSiteGetSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The setting key: a lower-case letter, then letters and digits, 64 characters at most. The storefront themes read `appearance`, `design` and `customCss`.", type: "string", required: true, resource: { listPath: "/pages/settings/site", hasLimit: false } },
  { key: "site", option: "--site <site>", name: "site", description: "The site the setting belongs to: `shop` (the default) or `sales-portal`. Any other value is refused with 400.", type: "string", required: false, enum: ["shop","sales-portal"] },
];
pages
  .command(`settings-site-get`)
  .description(`One key, with who set it and when. A key the tenant never set answers 404 rather than an empty value, so an editor can tell "not set" from "set to nothing".`)
  .option(`--key <key>`, `The setting key: a lower-case letter, then letters and digits, 64 characters at most. The storefront themes read \`appearance\`, \`design\` and \`customCss\`.`)
  .option(`--site <site>`, `The site the setting belongs to: \`shop\` (the default) or \`sales-portal\`. Any other value is refused with 400.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, site } = await promptForMissing(
          _options,
          settingsSiteGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/settings\/site\/{key}".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
        if (site !== undefined) {
          appendQuery(_query, "site", site, "form", true, false);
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
registerPromptSpecs(pages.commands.at(-1)!, settingsSiteGetSpecs, { method: "get" });
const settingsSitePutSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The setting key: a lower-case letter, then letters and digits, 64 characters at most. The storefront themes read `appearance`, `design` and `customCss`.", type: "string", required: true, resource: { listPath: "/pages/settings/site", hasLimit: false } },
  { key: "value", option: "--value <value>", name: "value", description: "The value, as JSON. `appearance` and `design` hold objects, `customCss` a string; any other key holds whatever the theme reading it expects. Under `design`, `brand_profile` names a brand profile in Ledger, and `logo`, `favicon`, `primary` and `footer` (`phone`, `email`, `hours`) override it; null or absent follows. At most 128 KiB serialized.", type: "object", required: true },
  { key: "site", option: "--site <site>", name: "site", description: "The site the setting belongs to: `shop` (the default) or `sales-portal`. Any other value is refused with 400.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "actor", option: "--actor <actor>", name: "_actor", description: "Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and `_actor` only lends a name to the same id; otherwise `_actor` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`settings-site-put`)
  .description(`Stores the value under the key, creating the key or replacing its value — both answer 200 with the stored row, because after either call the key holds exactly what was sent. The value is replaced whole, never merged. A key of the tenant's own holds any JSON; the three keys every storefront theme reads are refused in another shape — \`appearance\` and \`design\` take an object, \`customCss\` a string. A tenant holds at most 200 keys, the most one read answers: a new key beyond them is refused with 409, while the keys already held can always be set again. It reaches every storefront of the tenant at once, through \`GET /pages/delivery/site-settings\`.`)
  .option(`--key <key>`, `The setting key: a lower-case letter, then letters and digits, 64 characters at most. The storefront themes read \`appearance\`, \`design\` and \`customCss\`.`)
  .option(`--value <value>`, `The value, as JSON. \`appearance\` and \`design\` hold objects, \`customCss\` a string; any other key holds whatever the theme reading it expects. Under \`design\`, \`brand_profile\` names a brand profile in Ledger, and \`logo\`, \`favicon\`, \`primary\` and \`footer\` (\`phone\`, \`email\`, \`hours\`) override it; null or absent follows. At most 128 KiB serialized.`)
  .option(`--site <site>`, `The site the setting belongs to: \`shop\` (the default) or \`sales-portal\`. Any other value is refused with 400.`)
  .option(`--actor <actor>`, `Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and \`_actor\` only lends a name to the same id; otherwise \`_actor\` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, value, site, actor, idempotencyKey } = await promptForMissing(
          _options,
          settingsSitePutSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/settings\/site\/{key}".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
        if (site !== undefined) {
          appendQuery(_query, "site", site, "form", true, false);
        }
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["_actor"] = resolveBodyParam(actor);
        }
        if (value !== undefined) {
          _payload["value"] = resolveLooseParam(value);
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
registerPromptSpecs(pages.commands.at(-1)!, settingsSitePutSpecs, { method: "put" });
const templateAssignmentsListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. A column this entity does not have, or any other shape, is refused with 400.", type: "string", required: false },
  { key: "resourceType", option: "--resource-type <resource-type>", name: "resource_type", description: "Exact record type — the assignments of every product, say.", type: "string", required: false },
  { key: "pageSlug", option: "--page-slug <page-slug>", name: "page_slug", description: "Exact page slug — which records render with this page.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
pages
  .command(`template-assignments-list`)
  .description(`Which records render with which page: one entry per product or category that has a page of its own as its template. Every other record renders with the theme's default template, so an absent record is not an error. Filter by \`resource_type\` for one kind of record, by \`page_slug\` for everything one page is the template of.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. A column this entity does not have, or any other shape, is refused with 400.`)
  .option(`--resource-type <resource-type>`, `Exact record type — the assignments of every product, say.`)
  .option(`--page-slug <page-slug>`, `Exact page slug — which records render with this page.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, resourceType, pageSlug, filter } = await promptForMissing(
          _options,
          templateAssignmentsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/template-assignments";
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
        if (resourceType !== undefined) {
          appendQuery(_query, "resource_type", resourceType, "form", true, false);
        }
        if (pageSlug !== undefined) {
          appendQuery(_query, "page_slug", pageSlug, "form", true, false);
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
registerPromptSpecs(pages.commands.at(-1)!, templateAssignmentsListSpecs, { method: "get" });
const templateAssignmentsDeleteSpecs: PromptSpec[] = [
  { key: "resourceType", option: "--resource-type <resource-type>", name: "resource_type", description: "The kind of record: `product`, `category`, … Lower case.", type: "string", required: true, resource: { listPath: "/pages/template-assignments", hasLimit: true } },
  { key: "resourceId", option: "--resource-id <resource-id>", name: "resource_id", description: "The record's id in the app that owns it. This app never looks it up.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`template-assignments-delete`)
  .description(`Takes the page away from the record, which then renders with the theme's default template again. The page itself is not touched. Not a tombstone: the assignment is gone, and assigning a page again starts afresh.`)
  .option(`--resource-type <resource-type>`, `The kind of record: \`product\`, \`category\`, … Lower case.`)
  .option(`--resource-id <resource-id>`, `The record's id in the app that owns it. This app never looks it up.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { resourceType, resourceId, idempotencyKey } = await promptForMissing(
          _options,
          templateAssignmentsDeleteSpecs,
          _command,
        );
        await confirmDestructive(`pages template-assignments-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/template-assignments\/{resource_type}\/{resource_id}".replace("{resource_type}", encodeURIComponent(simpleValue(resourceType, false, false))).replace("{resource_id}", encodeURIComponent(simpleValue(resourceId, false, false)));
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
registerPromptSpecs(pages.commands.at(-1)!, templateAssignmentsDeleteSpecs, { method: "delete", destructive: true });
const templateAssignmentsPutSpecs: PromptSpec[] = [
  { key: "resourceType", option: "--resource-type <resource-type>", name: "resource_type", description: "The kind of record: `product`, `category`, … Lower case.", type: "string", required: true, resource: { listPath: "/pages/template-assignments", hasLimit: true } },
  { key: "resourceId", option: "--resource-id <resource-id>", name: "resource_id", description: "The record's id in the app that owns it. This app never looks it up.", type: "string", required: true },
  { key: "pageSlug", option: "--page-slug <page-slug>", name: "pageSlug", description: "The slug of the page that renders as this record's template.", type: "string", required: true },
  { key: "actor", option: "--actor <actor>", name: "_actor", description: "Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and `_actor` only lends a name to the same id; otherwise `_actor` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`template-assignments-put`)
  .description(`Makes a page the template one record renders with, replacing any page assigned before — the record is the address, so a second PUT moves it rather than adding another. The page is named by its slug and has to be a live page when the call is made; it need not be published yet, but the storefront only uses it once it is. Answers 200 with the stored assignment either way.`)
  .option(`--resource-type <resource-type>`, `The kind of record: \`product\`, \`category\`, … Lower case.`)
  .option(`--resource-id <resource-id>`, `The record's id in the app that owns it. This app never looks it up.`)
  .option(`--page-slug <page-slug>`, `The slug of the page that renders as this record's template.`)
  .option(`--actor <actor>`, `Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and \`_actor\` only lends a name to the same id; otherwise \`_actor\` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { resourceType, resourceId, pageSlug, actor, idempotencyKey } = await promptForMissing(
          _options,
          templateAssignmentsPutSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/template-assignments\/{resource_type}\/{resource_id}".replace("{resource_type}", encodeURIComponent(simpleValue(resourceType, false, false))).replace("{resource_id}", encodeURIComponent(simpleValue(resourceId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["_actor"] = resolveBodyParam(actor);
        }
        if (pageSlug !== undefined) {
          _payload["pageSlug"] = pageSlug;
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
registerPromptSpecs(pages.commands.at(-1)!, templateAssignmentsPutSpecs, { method: "put" });
const templatesListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. A column this entity does not have, or any other shape, is refused with 400.", type: "string", required: false },
  { key: "id", option: "--id <id>", name: "id", description: "Exact template id.", type: "string", required: false },
  { key: "label", option: "--label <label>", name: "label", description: "Exact label. An equality, not a search — there is no substring search on this route.", type: "string", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "Exact description text. An equality, so it is the round-trip of the value a picker already showed, not a search.", type: "string", required: false },
  { key: "pageBundle", option: "--page-bundle <page-bundle>", name: "page_bundle", description: "Exact page type the template is offered on. A template offered everywhere has no page_bundle and is not returned by this filter.", type: "string", required: false },
  { key: "fieldName", option: "--field-name <field-name>", name: "field_name", description: "Exact field the template is offered in.", type: "string", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Whether the template is the page editor's block default: auto-applied when a block of its type is added. Says nothing about new pages.", type: "boolean", required: false },
  { key: "isPageDefault", option: "--is-page-default <is-page-default>", name: "is_page_default", description: "Whether the template is the starting point for new pages of its page_bundle. With `page_bundle`, it answers at most one template.", type: "boolean", required: false },
  { key: "createdBy", option: "--created-by <created-by>", name: "created_by", description: "Exact user id of whoever saved the template.", type: "string", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Exact creation timestamp, RFC 3339. Equality only — there is no range operator here, so walk the list with `order` instead.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "Exact last-change timestamp, RFC 3339. Equality only.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
pages
  .command(`templates-list`)
  .description(`The filters are the ones listed here and no others — any other query key is refused with 400 (\`unknown_filter\`), the blocks (\`tree\`) among them. Each is an exact match: \`?page_bundle=standard&field_name=content\` is how a picker asks for the templates offered in one place, and \`?page_bundle=standard&is_page_default=true\` is how a "new page" flow finds the one to suggest — at most one per type. \`?is_default=true\` lists the editor's block defaults, which are never a page's starting point.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. A column this entity does not have, or any other shape, is refused with 400.`)
  .option(`--id <id>`, `Exact template id.`)
  .option(`--label <label>`, `Exact label. An equality, not a search — there is no substring search on this route.`)
  .option(`--description <description>`, `Exact description text. An equality, so it is the round-trip of the value a picker already showed, not a search.`)
  .option(`--page-bundle <page-bundle>`, `Exact page type the template is offered on. A template offered everywhere has no page_bundle and is not returned by this filter.`)
  .option(`--field-name <field-name>`, `Exact field the template is offered in.`)
  .option(
    `--is-default [value]`,
    `Whether the template is the page editor's block default: auto-applied when a block of its type is added. Says nothing about new pages.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--is-page-default [value]`,
    `Whether the template is the starting point for new pages of its page_bundle. With \`page_bundle\`, it answers at most one template.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--created-by <created-by>`, `Exact user id of whoever saved the template.`)
  .option(`--created-at <created-at>`, `Exact creation timestamp, RFC 3339. Equality only — there is no range operator here, so walk the list with \`order\` instead.`)
  .option(`--updated-at <updated-at>`, `Exact last-change timestamp, RFC 3339. Equality only.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, id, label, description, pageBundle, fieldName, isDefault, isPageDefault, createdBy, createdAt, updatedAt, filter } = await promptForMissing(
          _options,
          templatesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/templates";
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
        if (label !== undefined) {
          appendQuery(_query, "label", label, "form", true, false);
        }
        if (description !== undefined) {
          appendQuery(_query, "description", description, "form", true, false);
        }
        if (pageBundle !== undefined) {
          appendQuery(_query, "page_bundle", pageBundle, "form", true, false);
        }
        if (fieldName !== undefined) {
          appendQuery(_query, "field_name", fieldName, "form", true, false);
        }
        if (isDefault !== undefined) {
          appendQuery(_query, "is_default", isDefault, "form", true, false);
        }
        if (isPageDefault !== undefined) {
          appendQuery(_query, "is_page_default", isPageDefault, "form", true, false);
        }
        if (createdBy !== undefined) {
          appendQuery(_query, "created_by", createdBy, "form", true, false);
        }
        if (createdAt !== undefined) {
          appendQuery(_query, "created_at", createdAt, "form", true, false);
        }
        if (updatedAt !== undefined) {
          appendQuery(_query, "updated_at", updatedAt, "form", true, false);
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
registerPromptSpecs(pages.commands.at(-1)!, templatesListSpecs, { method: "get" });
const templatesDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The template id.", type: "string", required: true, resource: { listPath: "/pages/templates", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`templates-delete`)
  .description(`Removes the template row outright. This is the one delete in the app that is not a tombstone — \`templates\` carries no \`deleted_at\` — so it cannot be undone and the id will not come back. Nothing else breaks by it: pages built from the template hold their own copy of the blocks and never referenced the row.`)
  .option(`--id <id>`, `The template id.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          templatesDeleteSpecs,
          _command,
        );
        await confirmDestructive(`pages templates-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/templates\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(pages.commands.at(-1)!, templatesDeleteSpecs, { method: "delete", destructive: true });
const templatesGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The template id.", type: "string", required: true, resource: { listPath: "/pages/templates", hasLimit: true } },
];
pages
  .command(`templates-get`)
  .description(`The blocks a page would START from if an editor picked this template — read it to preview the insert. A template is a COPY source, the opposite of a library item: nothing links back from the pages already built from it, so this tells you what future pages get and nothing about existing ones.`)
  .option(`--id <id>`, `The template id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          templatesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/templates\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(pages.commands.at(-1)!, templatesGetSpecs, { method: "get" });
const templatesPatchSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The template id.", type: "string", required: true, resource: { listPath: "/pages/templates", hasLimit: true } },
  { key: "actor", option: "--actor <actor>", name: "_actor", description: "Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and `_actor` only lends a name to the same id; otherwise `_actor` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.", type: "object", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "A sentence about when to reach for it, shown next to the label.", type: "string", required: false },
  { key: "fieldName", option: "--field-name <field-name>", name: "field_name", description: "The field this template is offered in. Null offers it in every field.", type: "string", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "The page editor's block default: auto-apply this template when a block of its type is added. Only for a single-block template; true on a template of several blocks answers 400.", type: "boolean", required: false },
  { key: "isPageDefault", option: "--is-page-default <is-page-default>", name: "is_page_default", description: "Make this template the starting point a \"new page\" dialog suggests for its `page_bundle`, or stop it being one. Null means false. Needs a `page_bundle`; a second starting point for the same type answers 409.", type: "boolean", required: false },
  { key: "label", option: "--label <label>", name: "label", description: "What the template is called in the picker.", type: "string", required: false },
  { key: "pageBundle", option: "--page-bundle <page-bundle>", name: "page_bundle", description: "The page type this template is offered on. Null offers it on every page type — refused while the template is the starting point of its type.", type: "string", required: false },
  { key: "tree", option: "--tree <tree>", name: "tree", description: "The blocks the template inserts, in order. Replaces the stored tree completely.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`templates-patch`)
  .description(`Edits what a future page will start from. Because templates copy rather than share, this reaches nothing that already exists — pages built from it keep the blocks they were handed, which is exactly the property that makes a template safe to edit and a library item dangerous. Two fields mark a template, and they mean different things: \`is_default\` is the page editor's block default (auto-applied when a block of its type is added, so only for a single-block template), and \`is_page_default\` is the starting point a "new page" dialog suggests for its \`page_bundle\`. A type has at most one starting point: naming a second answers 409 with the one in the way in \`details.existing\`, so unset it there first.`)
  .option(`--id <id>`, `The template id.`)
  .option(`--actor <actor>`, `Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and \`_actor\` only lends a name to the same id; otherwise \`_actor\` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.`)
  .option(`--description <description>`, `A sentence about when to reach for it, shown next to the label.`)
  .option(`--field-name <field-name>`, `The field this template is offered in. Null offers it in every field.`)
  .option(
    `--is-default [value]`,
    `The page editor's block default: auto-apply this template when a block of its type is added. Only for a single-block template; true on a template of several blocks answers 400.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--is-page-default [value]`,
    `Make this template the starting point a "new page" dialog suggests for its \`page_bundle\`, or stop it being one. Null means false. Needs a \`page_bundle\`; a second starting point for the same type answers 409.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--label <label>`, `What the template is called in the picker.`)
  .option(`--page-bundle <page-bundle>`, `The page type this template is offered on. Null offers it on every page type — refused while the template is the starting point of its type.`)
  .option(`--tree <tree>`, `The blocks the template inserts, in order. Replaces the stored tree completely.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, actor, description, fieldName, isDefault, isPageDefault, label, pageBundle, tree, idempotencyKey } = await promptForMissing(
          _options,
          templatesPatchSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/templates\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["_actor"] = resolveBodyParam(actor);
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (fieldName !== undefined) {
          _payload["field_name"] = fieldName;
        }
        if (isDefault !== undefined) {
          _payload["is_default"] = isDefault;
        }
        if (isPageDefault !== undefined) {
          _payload["is_page_default"] = isPageDefault;
        }
        if (label !== undefined) {
          _payload["label"] = label;
        }
        if (pageBundle !== undefined) {
          _payload["page_bundle"] = pageBundle;
        }
        if (tree !== undefined) {
          _payload["tree"] = resolveBodyParam(tree);
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (idempotencyKey !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKey, false, false);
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
registerPromptSpecs(pages.commands.at(-1)!, templatesPatchSpecs, { method: "patch" });
const templatesUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The template id.", type: "string", required: true, resource: { listPath: "/pages/templates", hasLimit: true } },
  { key: "actor", option: "--actor <actor>", name: "_actor", description: "Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and `_actor` only lends a name to the same id; otherwise `_actor` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.", type: "object", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "A sentence about when to reach for it, shown next to the label.", type: "string", required: false },
  { key: "fieldName", option: "--field-name <field-name>", name: "field_name", description: "The field this template is offered in. Null offers it in every field.", type: "string", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "The page editor's block default: auto-apply this template when a block of its type is added. Only for a single-block template; true on a template of several blocks answers 400.", type: "boolean", required: false },
  { key: "isPageDefault", option: "--is-page-default <is-page-default>", name: "is_page_default", description: "Make this template the starting point a \"new page\" dialog suggests for its `page_bundle`, or stop it being one. Null means false. Needs a `page_bundle`; a second starting point for the same type answers 409.", type: "boolean", required: false },
  { key: "label", option: "--label <label>", name: "label", description: "What the template is called in the picker.", type: "string", required: false },
  { key: "pageBundle", option: "--page-bundle <page-bundle>", name: "page_bundle", description: "The page type this template is offered on. Null offers it on every page type — refused while the template is the starting point of its type.", type: "string", required: false },
  { key: "tree", option: "--tree <tree>", name: "tree", description: "The blocks the template inserts, in order. Replaces the stored tree completely.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
pages
  .command(`templates-update`)
  .description(`Edits what a future page will start from. Because templates copy rather than share, this reaches nothing that already exists — pages built from it keep the blocks they were handed, which is exactly the property that makes a template safe to edit and a library item dangerous. Two fields mark a template, and they mean different things: \`is_default\` is the page editor's block default (auto-applied when a block of its type is added, so only for a single-block template), and \`is_page_default\` is the starting point a "new page" dialog suggests for its \`page_bundle\`. A type has at most one starting point: naming a second answers 409 with the one in the way in \`details.existing\`, so unset it there first.`)
  .option(`--id <id>`, `The template id.`)
  .option(`--actor <actor>`, `Optional. The person a server acts for, so steps, comments and edit states carry their name. Attribution, not a credential: when the gateway names the acting person, that person wins and \`_actor\` only lends a name to the same id; otherwise \`_actor\` names the actor; without either, the actor is the identity the call was made with. A caller that presents the person's own token names the same id as that token's subject, so reads, which have no body, resolve to the same person.`)
  .option(`--description <description>`, `A sentence about when to reach for it, shown next to the label.`)
  .option(`--field-name <field-name>`, `The field this template is offered in. Null offers it in every field.`)
  .option(
    `--is-default [value]`,
    `The page editor's block default: auto-apply this template when a block of its type is added. Only for a single-block template; true on a template of several blocks answers 400.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--is-page-default [value]`,
    `Make this template the starting point a "new page" dialog suggests for its \`page_bundle\`, or stop it being one. Null means false. Needs a \`page_bundle\`; a second starting point for the same type answers 409.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--label <label>`, `What the template is called in the picker.`)
  .option(`--page-bundle <page-bundle>`, `The page type this template is offered on. Null offers it on every page type — refused while the template is the starting point of its type.`)
  .option(`--tree <tree>`, `The blocks the template inserts, in order. Replaces the stored tree completely.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, actor, description, fieldName, isDefault, isPageDefault, label, pageBundle, tree, idempotencyKey } = await promptForMissing(
          _options,
          templatesUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/templates\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["_actor"] = resolveBodyParam(actor);
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (fieldName !== undefined) {
          _payload["field_name"] = fieldName;
        }
        if (isDefault !== undefined) {
          _payload["is_default"] = isDefault;
        }
        if (isPageDefault !== undefined) {
          _payload["is_page_default"] = isPageDefault;
        }
        if (label !== undefined) {
          _payload["label"] = label;
        }
        if (pageBundle !== undefined) {
          _payload["page_bundle"] = pageBundle;
        }
        if (tree !== undefined) {
          _payload["tree"] = resolveBodyParam(tree);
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
registerPromptSpecs(pages.commands.at(-1)!, templatesUpdateSpecs, { method: "put" });
const vocabulariesListSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
pages
  .command(`vocabularies-list`)
  .description(`Discovery for the vocabulary routes: the enums this app publishes, each with its name, its title and what it is for, and none of them unpacked — the permitted values are not on this route, only on the one that serves a single vocabulary. Names: edit-state-statuses, page-statuses, sites, translation-statuses. Fetch one with GET /pages/vocabularies/{name}; a client holding the qualified pair 'pages.<name>' builds that URL from the pair alone.`)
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
          vocabulariesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/vocabularies";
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
registerPromptSpecs(pages.commands.at(-1)!, vocabulariesListSpecs, { method: "get" });
const vocabulariesGetSpecs: PromptSpec[] = [
  { key: "name", option: "--name <name>", name: "name", description: "The vocabulary name — the part after the dot in the qualified id.", type: "string", required: true, enum: ["edit-state-statuses","page-statuses","sites","translation-statuses"], resource: { listPath: "/pages/vocabularies", hasLimit: false } },
];
pages
  .command(`vocabularies-get`)
  .description(`One vocabulary unpacked: every value the column permits, each with the title to show for it, the sentence explaining it and the badge tone to render it in — everything a select or a status pill needs, so nothing downstream keeps its own copy of the labels. The values are read out of the column's CHECK constraint, so the served set IS the enforced set and the two cannot drift — a value added to the constraint appears here even before anyone labels it, titled from its own key. Values come back in constraint order, which is the order a select should offer. 'closed' says the set is exhaustive, so a value outside it is stale data rather than a missing label. Names: edit-state-statuses, page-statuses, sites, translation-statuses.`)
  .option(`--name <name>`, `The vocabulary name — the part after the dot in the qualified id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { name } = await promptForMissing(
          _options,
          vocabulariesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/vocabularies\/{name}".replace("{name}", encodeURIComponent(simpleValue(name, false, false)));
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
registerPromptSpecs(pages.commands.at(-1)!, vocabulariesGetSpecs, { method: "get" });
