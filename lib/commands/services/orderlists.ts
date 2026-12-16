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

export const orderlists = commandGroup("orderlists")
  .description(
    commandDescriptions["orderlists"] ??
      `Commerce Studio Order Lists App — saved, reusable position collections (shopping & label lists) that turn back into a cart in one call. A list is owned by a contact and can be shared across the organization (shared; read-only unless the tenant makes shared lists team-editable). Whole positions are stored: article (product_id/sku), quantity, unit, price, tax rate, cost center, position texts and custom SKU. GET /orderlists returns the owner's own lists union the organization's shared lists; positions are managed as a nested items resource (list / add / bulk-replace / update / remove). POST /orderlists/{id}/cart hands the positions to the carts app at the price the prices app quotes now; the order is placed through the normal checkout. Both collections answer the platform envelope { items, page, filter } with limit/offset/order.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const listSpecs: PromptSpec[] = [
  { key: "ownerId", option: "--owner-id <owner-id>", name: "owner_id", description: "Exact-match filter on `owner_id`. Every list one contact owns. Ignored when the gateway resolved an acting contact — the scope is then that contact and a query parameter cannot widen it.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "Exact-match filter on `organization_id`. The SHARED lists of one organization. Combined with `owner_id` this is a union, not an intersection: own lists ∪ that organization's shared ones.", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "Filter by list kind — a `code` from GET /orderlists/kinds. A code this tenant does not keep is a 400 naming the ones it does, so this is the one filter here that can fail.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "Exact-match filter on `external_id`. The list one foreign system owns, by the id that system knows it by — how a migration finds the list it wrote last run instead of leaving the buyer a second copy. Unique per tenant, so this answers at most one list. It NARROWS the caller's scope like every other filter here: a buyer still sees only their own lists and their organisation's shared ones.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200). A larger value is clamped rather than refused.", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0). Page with `page.total` and `page.hasMore`.", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. Anything else is refused with 400.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
orderlists
  .command(`list`)
  .description(`What a caller may see is a UNION, not an intersection: the lists this contact owns, plus the lists their organization shares — \`owner_id = X OR (organization_id = Y AND shared)\`. A list that satisfies both sides is merged by id and counted once. Where the gateway resolved an acting contact, that contact and their organization ARE the scope and neither \`owner_id\` nor \`organization_id\` in the query can widen it; without a resolved principal — a back-office caller holding the tenant key — the two are read from the query, and a call that names neither sees every list the tenant keeps. Three filters are read in all — \`owner_id\`, \`organization_id\`, \`kind\` — and any OTHER query key is ignored rather than refused, which is what the \`filter\` echo makes visible: a key that is missing there was not applied. When only one side of the predicate is in play the database pages the rows and reports the true total; when both are, each side is read separately and bounded at a thousand rows, merged, and paged after the merge, so \`total\` is the size of the merged set rather than a database count. The default sort is \`updated_at.desc\`, which is why adding a position moves its list to the front of the page. Every row carries \`item_count\`. Without it the only way to render a per-list badge was to read the positions of every list on the page — thousands of rows to draw twenty numbers. The count is bounded the way the page is: at most 200 lists, each capped by the tenant's max_items_per_list. A SALES USER (holding revenexx.orderlists.read) reads every list, private or shared, of the customers in that key's data scope; \`owner_id\` and \`organization_id\` are plain filters inside it, never a union, and a customer outside the scope answers an empty page.`)
  .option(`--owner-id <owner-id>`, `Exact-match filter on \`owner_id\`. Every list one contact owns. Ignored when the gateway resolved an acting contact — the scope is then that contact and a query parameter cannot widen it.`)
  .option(`--organization-id <organization-id>`, `Exact-match filter on \`organization_id\`. The SHARED lists of one organization. Combined with \`owner_id\` this is a union, not an intersection: own lists ∪ that organization's shared ones.`)
  .option(`--kind <kind>`, `Filter by list kind — a \`code\` from GET /orderlists/kinds. A code this tenant does not keep is a 400 naming the ones it does, so this is the one filter here that can fail.`)
  .option(`--external-id <external-id>`, `Exact-match filter on \`external_id\`. The list one foreign system owns, by the id that system knows it by — how a migration finds the list it wrote last run instead of leaving the buyer a second copy. Unique per tenant, so this answers at most one list. It NARROWS the caller's scope like every other filter here: a buyer still sees only their own lists and their organisation's shared ones.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200). A larger value is clamped rather than refused.`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0). Page with \`page.total\` and \`page.hasMore\`.`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. Anything else is refused with 400.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { ownerId, organizationId, kind, externalId, limit, offset, order, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists";
        const _query: QueryPair[] = [];
        if (ownerId !== undefined) {
          appendQuery(_query, "owner_id", ownerId, "form", true, false);
        }
        if (organizationId !== undefined) {
          appendQuery(_query, "organization_id", organizationId, "form", true, false);
        }
        if (kind !== undefined) {
          appendQuery(_query, "kind", kind, "form", true, false);
        }
        if (externalId !== undefined) {
          appendQuery(_query, "external_id", externalId, "form", true, false);
        }
        if (limit !== undefined) {
          appendQuery(_query, "limit", limit, "form", true, false);
        }
        if (offset !== undefined) {
          appendQuery(_query, "offset", offset, "form", true, false);
        }
        if (order !== undefined) {
          appendQuery(_query, "order", order, "form", true, false);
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
registerPromptSpecs(orderlists.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "name", option: "--name <name>", name: "name", description: "What the buyer calls this list. Free text, at least one character, and not unique: two contacts may both keep a \"Weekly office supplies\". It is also the name a NEW cart gets when POST /orderlists/{id}/cart creates one.", type: "string", required: true },
  { key: "ownerId", option: "--owner-id <owner-id>", name: "owner_id", description: "The contact who owns the list. Ownership IS the authorization here: a caller the gateway resolved to a contact sees their own lists plus their organization's shared ones, and may write only their own — unless `shared_lists_editable` opens a shared list to the whole owning organization. Set once at create; no route moves a list to another owner.", type: "string", required: true },
  { key: "ownerName", option: "--owner-name <owner-name>", name: "owner_name", description: "The owner's display name as it stood when the list was created — a snapshot, so renaming the contact does not rewrite it. Carried so a shared list can say whose it is without a call to the contacts app.", type: "string", required: true },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The id this list has in the system that OWNS it — the saved list as the shop this tenant migrated from numbered it. Unique per tenant where it is set, so a re-run of the migration updates the list it wrote last time instead of leaving the buyer two of them. Null for a list created here, which is every list a buyer has ever made in this shop.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this list, keyed by system name — a second shop it was carried through, a procurement platform that mirrors it. Answered on read and carrying no query parameter of its own — a jsonb field is compared as a WHOLE document, so a filter over part of one is refused. Look the list up by `external_id` and read this off the answer.", type: "object", required: false },
  { key: "items", option: "--items <items>", name: "items", description: "Optional initial positions. Every one is validated — and article-checked where `reject_unknown_articles` is on — BEFORE the list row is written, so a rejected position never leaves an empty list behind.", type: "object", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "List kind — the `code` of one of the tenant's own kinds (GET /orderlists/kinds); defaults to the flagged one, or the market's 'default_kind' setting.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form data the tenant keeps on the list — an ERP requisition number, a department, whatever an integration needs to recognise the list again. Never read by this app, and never merged: a write replaces the whole document.", type: "object", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The organization the sharing is scoped to. Null means the list can only ever be the owner's own: `shared` is meaningless without it, because there is no set of people to share with. It is also the buying organization the cart conversion asks the prices app to price for when no acting contact is asserted.", type: "string", required: false },
  { key: "shared", option: "--shared <shared>", name: "shared", description: "Whether the OWNING ORGANIZATION may see this list. False — the default — keeps it private to `owner_id`, and a foreign private list answers 404 rather than 403, so an outsider learns nothing from the difference. True lets every contact of `organization_id` READ it, and write it only where the tenant turned on the `shared_lists_editable` setting. A list with no `organization_id` shares with nobody however this is set.", type: "boolean", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said about this row, kept as it said it: `{\"system\": …, \"etag\": …, \"raw\": {…}}`. The `etag` is what a write-back has to send back in `If-Match`, and there is nowhere else to keep it between two runs. `raw` holds the source fields this app does not model, so an edit here does not silently throw them away.", type: "object", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this row was last confirmed against its source. A delta run asks the source for what changed since it, and an operator reads it to see that a feed has gone quiet. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`create`)
  .description(`Three fields are required, and they are exactly the columns the database will not fill in: \`name\`, \`owner_id\` and \`owner_name\`. Everything else has an answer already — \`kind\` resolves to the caller's value (which must be a kind the tenant keeps: an unknown one is a 400, never a silent fall-back), else the market's \`default_kind\` setting, else the kind the tenant flagged; \`shared\` is false; \`organization_id\` is null, which makes \`shared\` meaningless because there is then nobody to share with. Nothing about a list is unique: one owner may keep two lists with the same name, and the same article may appear in as many lists as the buyer wants. The list may be created empty or pre-filled in the same call: an optional \`items\` array is written as the list's positions with the row, so a twenty-line list is one request rather than a create followed by twenty adds, and the array order is the position order. Those initial \`items\` are normalized and article-checked BEFORE the list row is written, and both caps are checked first as well — the tenant's \`max_items_per_list\` against the array, and its \`max_lists_per_owner\` against what this contact already keeps — so a rejected position never leaves an empty list behind and a contact at their limit is refused before anything is inserted. The owner is set once — no route moves a list to another contact. With an acting contact (a storefront buyer) the list is theirs: \`owner_id\` must name that contact and \`organization_id\`, when sent, their organization — anything else is a 400, so a storefront cannot file a list under a colleague or share it into a foreign organization — and the organization is always the acting contact's. A back-office caller asserts no person and names both itself. A SALES USER (holding revenexx.orderlists.manage) creates a list for a buyer: \`organization_id\` is required (400 \`organization_required\`) and must be a customer in that key's data scope (404 otherwise), \`owner_id\` must be a contact of that customer as the customers app holds it (400 \`owner_not_in_organization\`; 502 when customers cannot answer), \`owner_name\` is the name customers gives the contact, and the provenance fields are refused. The answer's \`created_by\` says who made the list.`)
  .option(`--name <name>`, `What the buyer calls this list. Free text, at least one character, and not unique: two contacts may both keep a "Weekly office supplies". It is also the name a NEW cart gets when POST /orderlists/{id}/cart creates one.`)
  .option(`--owner-id <owner-id>`, `The contact who owns the list. Ownership IS the authorization here: a caller the gateway resolved to a contact sees their own lists plus their organization's shared ones, and may write only their own — unless \`shared_lists_editable\` opens a shared list to the whole owning organization. Set once at create; no route moves a list to another owner.`)
  .option(`--owner-name <owner-name>`, `The owner's display name as it stood when the list was created — a snapshot, so renaming the contact does not rewrite it. Carried so a shared list can say whose it is without a call to the contacts app.`)
  .option(`--external-id <external-id>`, `The id this list has in the system that OWNS it — the saved list as the shop this tenant migrated from numbered it. Unique per tenant where it is set, so a re-run of the migration updates the list it wrote last time instead of leaving the buyer two of them. Null for a list created here, which is every list a buyer has ever made in this shop.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this list, keyed by system name — a second shop it was carried through, a procurement platform that mirrors it. Answered on read and carrying no query parameter of its own — a jsonb field is compared as a WHOLE document, so a filter over part of one is refused. Look the list up by \`external_id\` and read this off the answer.`)
  .option(`--items <items>`, `Optional initial positions. Every one is validated — and article-checked where \`reject_unknown_articles\` is on — BEFORE the list row is written, so a rejected position never leaves an empty list behind.`)
  .option(`--kind <kind>`, `List kind — the \`code\` of one of the tenant's own kinds (GET /orderlists/kinds); defaults to the flagged one, or the market's 'default_kind' setting.`)
  .option(`--metadata <metadata>`, `Free-form data the tenant keeps on the list — an ERP requisition number, a department, whatever an integration needs to recognise the list again. Never read by this app, and never merged: a write replaces the whole document.`)
  .option(`--organization-id <organization-id>`, `The organization the sharing is scoped to. Null means the list can only ever be the owner's own: \`shared\` is meaningless without it, because there is no set of people to share with. It is also the buying organization the cart conversion asks the prices app to price for when no acting contact is asserted.`)
  .option(
    `--shared [value]`,
    `Whether the OWNING ORGANIZATION may see this list. False — the default — keeps it private to \`owner_id\`, and a foreign private list answers 404 rather than 403, so an outsider learns nothing from the difference. True lets every contact of \`organization_id\` READ it, and write it only where the tenant turned on the \`shared_lists_editable\` setting. A list with no \`organization_id\` shares with nobody however this is set.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--source-data <source-data>`, `What the source said about this row, kept as it said it: \`{"system": …, "etag": …, "raw": {…}}\`. The \`etag\` is what a write-back has to send back in \`If-Match\`, and there is nowhere else to keep it between two runs. \`raw\` holds the source fields this app does not model, so an edit here does not silently throw them away.`)
  .option(`--source-synced-at <source-synced-at>`, `When this row was last confirmed against its source. A delta run asks the source for what changed since it, and an operator reads it to see that a feed has gone quiet. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { name, ownerId, ownerName, externalId, externalRefs, items, kind, metadata, organizationId, shared, sourceData, sourceSyncedAt, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (items !== undefined) {
          _payload["items"] = resolveBodyParam(items);
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (ownerId !== undefined) {
          _payload["owner_id"] = ownerId;
        }
        if (ownerName !== undefined) {
          _payload["owner_name"] = ownerName;
        }
        if (shared !== undefined) {
          _payload["shared"] = shared;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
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
registerPromptSpecs(orderlists.commands.at(-1)!, createSpecs, { method: "post" });
const backfillOwnerNamesSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Lists to read in this call.", type: "integer", required: false, default: "200" },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Where to start in creation order — the previous call's `next_offset`.", type: "integer", required: false, default: "0" },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`backfill-owner-names`)
  .description(`Lists created before 4.1.0 may carry the owner's e-mail address as \`owner_name\`, which every list and detail screen shows as the owner. This walks the tenant's lists one page per call, in creation order, and renames a list to its owner's first and last name when its stored name is exactly that contact's address (trimmed, case-insensitive) and the customers app (customers.contacts.get, once per owner per call) knows a name. Any other name is left alone, an \`@\` in it included; a contact without a name keeps the address; an owner the customers app cannot answer for is counted in \`failed\` and left for the next run. Renaming a row does not move it in the walk, so call again with \`next_offset\` until it is null; a second pass renames nothing. Back office only: a call with an acting contact is a 403. Only \`owner_name\` is written.`)
  .option(`--limit <limit>`, `Lists to read in this call.`, parseInteger)
  .option(`--offset <offset>`, `Where to start in creation order — the previous call's \`next_offset\`.`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, idempotencyKey } = await promptForMissing(
          _options,
          backfillOwnerNamesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/backfill-owner-names";
        const _query: QueryPair[] = [];
        if (limit !== undefined) {
          appendQuery(_query, "limit", limit, "form", true, false);
        }
        if (offset !== undefined) {
          appendQuery(_query, "offset", offset, "form", true, false);
        }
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
registerPromptSpecs(orderlists.commands.at(-1)!, backfillOwnerNamesSpecs, { method: "post" });
const defaultsSpecs: PromptSpec[] = [
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`defaults`)
  .description(`Seeds the two kinds a fresh tenant starts with — \`shopping\` and \`label\` — and gives \`shopping\` the default flag. Idempotent by code: \`created\` names the kinds this call wrote, \`existing\` the ones that were already there and were left exactly as the tenant keeps them, renamed, retoned and reordered included. On a settled tenant \`created\` is empty. It is rarely the call you need — the \`app.installed\` event runs the same seed, and the first read of GET /orderlists/kinds on an empty table seeds before it answers. It never removes a kind and never restores one a merchant deleted.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { idempotencyKey } = await promptForMissing(
          _options,
          defaultsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/defaults";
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
registerPromptSpecs(orderlists.commands.at(-1)!, defaultsSpecs, { method: "post" });
const itemCreateSpecs: PromptSpec[] = [
  { key: "listId", option: "--list-id <list-id>", name: "list_id", description: "The list the position joins. The caller must be allowed to change it.", type: "string", required: true },
  { key: "name", option: "--name <name>", name: "name", description: "The article name AS IT WAS when the position was saved. A snapshot on purpose: the list is the buyer's own record, so a renamed or withdrawn article still reads the way they wrote it down.", type: "string", required: true },
  { key: "categorySlug", option: "--category-slug <category-slug>", name: "category_slug", description: "The catalogue category the article sat in when the position was saved, as a slug. Kept so a long list can be grouped the way the shop groups it without a call to the catalogue.", type: "string", required: false },
  { key: "costCenterId", option: "--cost-center-id <cost-center-id>", name: "cost_center_id", description: "The cost centre this position books to, as the tenant's ERP names it. Free text and not our enum. A cart line has no column for it, so the cart conversion carries it in the line snapshot.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "The ISO 4217 code `price` is in, upper case. Named by the caller, or — when a position with a price names none — the currency the prices app quotes in for the request (the market's, else the tenant's default), asked once per write; EUR when the prices app cannot be asked or the position has no price. Informational like `price`: the cart conversion takes its own `currency`.", type: "string", required: false },
  { key: "customSku", option: "--custom-sku <custom-sku>", name: "custom_sku", description: "The buyer's OWN article number for this article — what their purchasing system calls it, which is rarely what the shop calls it. Free text, and the field a B2B buyer searches their own lists by.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The id this position has in the system that OWNS it — the line as the shop this tenant migrated from numbered it, usually the old list id and the line number. Unique per tenant where it is set. It is what makes a re-run of the migration update the line rather than append a second one, which on a list of two hundred positions is the difference between a correction and a mess.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this position, keyed by system name. Answered on read and carrying no query parameter of its own — a jsonb field is compared as a WHOLE document, so a filter over part of one is refused. Look the position up by `external_id` and read this off the answer.", type: "object", required: false },
  { key: "image", option: "--image <image>", name: "image", description: "The article image at the time the position was saved, as a URL or a path — a snapshot like `name`, and nothing here refreshes it. It rides into the cart line's snapshot, because a cart line has no column for it.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form data the tenant keeps on the position. Never read by this app; it is never copied into a cart line. A write replaces the whole document rather than merging into it.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Sort order within the list, ascending — the order the positions collection returns by default and the order the cart conversion hands the lines over in. Neither dense nor unique: an add with no `position` of its own takes the list's current position COUNT, so removing a position from the middle and adding another leaves two rows sharing a number. A bulk replace assigns the array index the same way, so it renumbers only the positions it is not given explicitly.", type: "integer", required: false },
  { key: "positionTexts", option: "--position-texts <position-texts>", name: "position_texts", description: "Per-position notes the buyer wrote — an engraving, a delivery instruction, a reference for the picker. An ARRAY OF STRINGS, one entry per line; a single string is accepted on a write and stored as a one-line array, anything else is a 400. The cart conversion carries the array in the line snapshot.", type: "object", required: false },
  { key: "price", option: "--price <price>", name: "price", description: "The price when saved — what the buyer saw when they saved the position, in whatever way the catalogue quoted it. Informational only and never binding: the cart conversion prices every line through the prices app at the current price, and carries this one in the line snapshot as `saved_price`. A line the prices app cannot price is left out rather than sent at this price.", type: "number", required: false },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "The catalogue product this position stands for. One of `product_id` / `sku` must be set (the database enforces it); this is the identity the products app answers to, and the one `reject_unknown_articles` and the cart conversion check against.", type: "string", required: false },
  { key: "quantity", option: "--quantity <quantity>", name: "quantity", description: "How much of the article the list holds. Greater than zero — the database refuses the rest — and fractional to three decimals, because a B2B position may be 2.5 metres or 0.75 kilos.", type: "number", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", description: "The article number as the catalogue knows it — the alternative identity to `product_id`, and the one an ERP integration usually joins on.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said about this row, kept as it said it: `{\"system\": …, \"etag\": …, \"raw\": {…}}`. The `etag` is what a write-back has to send back in `If-Match`, and there is nowhere else to keep it between two runs. `raw` holds the source fields this app does not model, so an edit here does not silently throw them away.", type: "object", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this row was last confirmed against its source. A delta run asks the source for what changed since it, and an operator reads it to see that a feed has gone quiet. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed.", type: "string", required: false },
  { key: "subcategorySlug", option: "--subcategory-slug <subcategory-slug>", name: "subcategory_slug", description: "The catalogue subcategory, as a slug. Same purpose as `category_slug`, one level down.", type: "string", required: false },
  { key: "taxRate", option: "--tax-rate <tax-rate>", name: "tax_rate", description: "The VAT rate that applied when the position was saved, as a PERCENT (19 = 19 %). Four decimals so a rate like 8.25 % survives; carts and orders document the same field the same way. Informational like `price`: the cart line always takes the rate the prices app quotes, and carries this one in its snapshot as `saved_tax_rate`; where the prices app cannot tax the call, the conversion is refused rather than falling back to it.", type: "number", required: false },
  { key: "unit", option: "--unit <unit>", name: "unit", description: "The unit `quantity` counts in, in the tenant's own words. Deliberately open text and deliberately NOT a vocabulary: a B2B catalogue units in pieces, metres, kilos, rolls and pallets, and any closed list published here would be a guess.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`item-create`)
  .description(`The add of POST /orderlists/{list_id}/items for a caller that names the list in the body rather than the path. Everything else is that route: the owner rule, the tenant's \`max_items_per_list\`, the article check where \`reject_unknown_articles\` is on, the next free position, the touched list.`)
  .option(`--list-id <list-id>`, `The list the position joins. The caller must be allowed to change it.`)
  .option(`--name <name>`, `The article name AS IT WAS when the position was saved. A snapshot on purpose: the list is the buyer's own record, so a renamed or withdrawn article still reads the way they wrote it down.`)
  .option(`--category-slug <category-slug>`, `The catalogue category the article sat in when the position was saved, as a slug. Kept so a long list can be grouped the way the shop groups it without a call to the catalogue.`)
  .option(`--cost-center-id <cost-center-id>`, `The cost centre this position books to, as the tenant's ERP names it. Free text and not our enum. A cart line has no column for it, so the cart conversion carries it in the line snapshot.`)
  .option(`--currency <currency>`, `The ISO 4217 code \`price\` is in, upper case. Named by the caller, or — when a position with a price names none — the currency the prices app quotes in for the request (the market's, else the tenant's default), asked once per write; EUR when the prices app cannot be asked or the position has no price. Informational like \`price\`: the cart conversion takes its own \`currency\`.`)
  .option(`--custom-sku <custom-sku>`, `The buyer's OWN article number for this article — what their purchasing system calls it, which is rarely what the shop calls it. Free text, and the field a B2B buyer searches their own lists by.`)
  .option(`--external-id <external-id>`, `The id this position has in the system that OWNS it — the line as the shop this tenant migrated from numbered it, usually the old list id and the line number. Unique per tenant where it is set. It is what makes a re-run of the migration update the line rather than append a second one, which on a list of two hundred positions is the difference between a correction and a mess.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this position, keyed by system name. Answered on read and carrying no query parameter of its own — a jsonb field is compared as a WHOLE document, so a filter over part of one is refused. Look the position up by \`external_id\` and read this off the answer.`)
  .option(`--image <image>`, `The article image at the time the position was saved, as a URL or a path — a snapshot like \`name\`, and nothing here refreshes it. It rides into the cart line's snapshot, because a cart line has no column for it.`)
  .option(`--metadata <metadata>`, `Free-form data the tenant keeps on the position. Never read by this app; it is never copied into a cart line. A write replaces the whole document rather than merging into it.`)
  .option(`--position <position>`, `Sort order within the list, ascending — the order the positions collection returns by default and the order the cart conversion hands the lines over in. Neither dense nor unique: an add with no \`position\` of its own takes the list's current position COUNT, so removing a position from the middle and adding another leaves two rows sharing a number. A bulk replace assigns the array index the same way, so it renumbers only the positions it is not given explicitly.`, parseInteger)
  .option(`--position-texts <position-texts>`, `Per-position notes the buyer wrote — an engraving, a delivery instruction, a reference for the picker. An ARRAY OF STRINGS, one entry per line; a single string is accepted on a write and stored as a one-line array, anything else is a 400. The cart conversion carries the array in the line snapshot.`)
  .option(`--price <price>`, `The price when saved — what the buyer saw when they saved the position, in whatever way the catalogue quoted it. Informational only and never binding: the cart conversion prices every line through the prices app at the current price, and carries this one in the line snapshot as \`saved_price\`. A line the prices app cannot price is left out rather than sent at this price.`, parseNumber)
  .option(`--product-id <product-id>`, `The catalogue product this position stands for. One of \`product_id\` / \`sku\` must be set (the database enforces it); this is the identity the products app answers to, and the one \`reject_unknown_articles\` and the cart conversion check against.`)
  .option(`--quantity <quantity>`, `How much of the article the list holds. Greater than zero — the database refuses the rest — and fractional to three decimals, because a B2B position may be 2.5 metres or 0.75 kilos.`, parseNumber)
  .option(`--sku <sku>`, `The article number as the catalogue knows it — the alternative identity to \`product_id\`, and the one an ERP integration usually joins on.`)
  .option(`--source-data <source-data>`, `What the source said about this row, kept as it said it: \`{"system": …, "etag": …, "raw": {…}}\`. The \`etag\` is what a write-back has to send back in \`If-Match\`, and there is nowhere else to keep it between two runs. \`raw\` holds the source fields this app does not model, so an edit here does not silently throw them away.`)
  .option(`--source-synced-at <source-synced-at>`, `When this row was last confirmed against its source. A delta run asks the source for what changed since it, and an operator reads it to see that a feed has gone quiet. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed.`)
  .option(`--subcategory-slug <subcategory-slug>`, `The catalogue subcategory, as a slug. Same purpose as \`category_slug\`, one level down.`)
  .option(`--tax-rate <tax-rate>`, `The VAT rate that applied when the position was saved, as a PERCENT (19 = 19 %). Four decimals so a rate like 8.25 % survives; carts and orders document the same field the same way. Informational like \`price\`: the cart line always takes the rate the prices app quotes, and carries this one in its snapshot as \`saved_tax_rate\`; where the prices app cannot tax the call, the conversion is refused rather than falling back to it.`, parseNumber)
  .option(`--unit <unit>`, `The unit \`quantity\` counts in, in the tenant's own words. Deliberately open text and deliberately NOT a vocabulary: a B2B catalogue units in pieces, metres, kilos, rolls and pallets, and any closed list published here would be a guess.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { listId, name, categorySlug, costCenterId, currency, customSku, externalId, externalRefs, image, metadata, position, positionTexts, price, productId, quantity, sku, sourceData, sourceSyncedAt, subcategorySlug, taxRate, unit, idempotencyKey } = await promptForMissing(
          _options,
          itemCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/items";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (categorySlug !== undefined) {
          _payload["category_slug"] = categorySlug;
        }
        if (costCenterId !== undefined) {
          _payload["cost_center_id"] = costCenterId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (customSku !== undefined) {
          _payload["custom_sku"] = customSku;
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (image !== undefined) {
          _payload["image"] = image;
        }
        if (listId !== undefined) {
          _payload["list_id"] = listId;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (positionTexts !== undefined) {
          _payload["position_texts"] = resolveLooseParam(positionTexts);
        }
        if (price !== undefined) {
          _payload["price"] = price;
        }
        if (productId !== undefined) {
          _payload["product_id"] = productId;
        }
        if (quantity !== undefined) {
          _payload["quantity"] = quantity;
        }
        if (sku !== undefined) {
          _payload["sku"] = sku;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (subcategorySlug !== undefined) {
          _payload["subcategory_slug"] = subcategorySlug;
        }
        if (taxRate !== undefined) {
          _payload["tax_rate"] = taxRate;
        }
        if (unit !== undefined) {
          _payload["unit"] = unit;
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
registerPromptSpecs(orderlists.commands.at(-1)!, itemCreateSpecs, { method: "post" });
const itemDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The position, by its own id. Its list is the one it was saved to; a position on a list the caller may not read answers 404.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`item-delete`)
  .description(`The removal of DELETE /orderlists/{list_id}/items/{id}, addressed by the position alone, for a caller that holds the position and not its list — a delete dialog, a rollback. The owner rule of the list the position is on applies exactly as under the list, the list is touched, and nothing else goes with the position.`)
  .option(`--id <id>`, `The position, by its own id. Its list is the one it was saved to; a position on a list the caller may not read answers 404.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          itemDeleteSpecs,
          _command,
        );
        await confirmDestructive(`orderlists item-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/items\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(orderlists.commands.at(-1)!, itemDeleteSpecs, { method: "delete", destructive: true });
const itemUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The position, by its own id. Its list is the one it was saved to; a position on a list the caller may not read answers 404.", type: "string", required: true },
  { key: "categorySlug", option: "--category-slug <category-slug>", name: "category_slug", description: "The catalogue category the article sat in when the position was saved, as a slug. Kept so a long list can be grouped the way the shop groups it without a call to the catalogue.", type: "string", required: false },
  { key: "costCenterId", option: "--cost-center-id <cost-center-id>", name: "cost_center_id", description: "The cost centre this position books to, as the tenant's ERP names it. Free text and not our enum. A cart line has no column for it, so the cart conversion carries it in the line snapshot.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "The ISO 4217 code `price` is in, upper case. Named by the caller, or — when a position with a price names none — the currency the prices app quotes in for the request (the market's, else the tenant's default), asked once per write; EUR when the prices app cannot be asked or the position has no price. Informational like `price`: the cart conversion takes its own `currency`.", type: "string", required: false },
  { key: "customSku", option: "--custom-sku <custom-sku>", name: "custom_sku", description: "The buyer's OWN article number for this article — what their purchasing system calls it, which is rarely what the shop calls it. Free text, and the field a B2B buyer searches their own lists by.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The id this position has in the system that OWNS it — the line as the shop this tenant migrated from numbered it, usually the old list id and the line number. Unique per tenant where it is set. It is what makes a re-run of the migration update the line rather than append a second one, which on a list of two hundred positions is the difference between a correction and a mess.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this position, keyed by system name. Answered on read and carrying no query parameter of its own — a jsonb field is compared as a WHOLE document, so a filter over part of one is refused. Look the position up by `external_id` and read this off the answer.", type: "object", required: false },
  { key: "image", option: "--image <image>", name: "image", description: "The article image at the time the position was saved, as a URL or a path — a snapshot like `name`, and nothing here refreshes it. It rides into the cart line's snapshot, because a cart line has no column for it.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form data the tenant keeps on the position. Never read by this app; it is never copied into a cart line. A write replaces the whole document rather than merging into it.", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "The article name AS IT WAS when the position was saved. A snapshot on purpose: the list is the buyer's own record, so a renamed or withdrawn article still reads the way they wrote it down.", type: "string", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Sort order within the list, ascending — the order the positions collection returns by default and the order the cart conversion hands the lines over in. Neither dense nor unique: an add with no `position` of its own takes the list's current position COUNT, so removing a position from the middle and adding another leaves two rows sharing a number. A bulk replace assigns the array index the same way, so it renumbers only the positions it is not given explicitly.", type: "integer", required: false },
  { key: "positionTexts", option: "--position-texts <position-texts>", name: "position_texts", description: "Per-position notes the buyer wrote — an engraving, a delivery instruction, a reference for the picker. An ARRAY OF STRINGS, one entry per line; a single string is accepted on a write and stored as a one-line array, anything else is a 400. The cart conversion carries the array in the line snapshot.", type: "object", required: false },
  { key: "price", option: "--price <price>", name: "price", description: "The price when saved — what the buyer saw when they saved the position, in whatever way the catalogue quoted it. Informational only and never binding: the cart conversion prices every line through the prices app at the current price, and carries this one in the line snapshot as `saved_price`. A line the prices app cannot price is left out rather than sent at this price.", type: "number", required: false },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "The catalogue product this position stands for. One of `product_id` / `sku` must be set (the database enforces it); this is the identity the products app answers to, and the one `reject_unknown_articles` and the cart conversion check against.", type: "string", required: false },
  { key: "quantity", option: "--quantity <quantity>", name: "quantity", description: "How much of the article the list holds. Greater than zero — the database refuses the rest — and fractional to three decimals, because a B2B position may be 2.5 metres or 0.75 kilos.", type: "number", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", description: "The article number as the catalogue knows it — the alternative identity to `product_id`, and the one an ERP integration usually joins on.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said about this row, kept as it said it: `{\"system\": …, \"etag\": …, \"raw\": {…}}`. The `etag` is what a write-back has to send back in `If-Match`, and there is nowhere else to keep it between two runs. `raw` holds the source fields this app does not model, so an edit here does not silently throw them away.", type: "object", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this row was last confirmed against its source. A delta run asks the source for what changed since it, and an operator reads it to see that a feed has gone quiet. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed.", type: "string", required: false },
  { key: "subcategorySlug", option: "--subcategory-slug <subcategory-slug>", name: "subcategory_slug", description: "The catalogue subcategory, as a slug. Same purpose as `category_slug`, one level down.", type: "string", required: false },
  { key: "taxRate", option: "--tax-rate <tax-rate>", name: "tax_rate", description: "The VAT rate that applied when the position was saved, as a PERCENT (19 = 19 %). Four decimals so a rate like 8.25 % survives; carts and orders document the same field the same way. Informational like `price`: the cart line always takes the rate the prices app quotes, and carries this one in its snapshot as `saved_tax_rate`; where the prices app cannot tax the call, the conversion is refused rather than falling back to it.", type: "number", required: false },
  { key: "unit", option: "--unit <unit>", name: "unit", description: "The unit `quantity` counts in, in the tenant's own words. Deliberately open text and deliberately NOT a vocabulary: a B2B catalogue units in pieces, metres, kilos, rolls and pallets, and any closed list published here would be a guess.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`item-update`)
  .description(`The partial update of PUT /orderlists/{list_id}/items/{id}, addressed by the position alone. The list is the stored one: \`list_id\` may be echoed as stored, and naming another list is a 400 (\`item_list_fixed\`) — a position is added to the other list and removed here instead. An edit form's echo of the row (\`id\`, the times, the read-only columns) is accepted; only the columns a position update writes are taken from it.`)
  .option(`--id <id>`, `The position, by its own id. Its list is the one it was saved to; a position on a list the caller may not read answers 404.`)
  .option(`--category-slug <category-slug>`, `The catalogue category the article sat in when the position was saved, as a slug. Kept so a long list can be grouped the way the shop groups it without a call to the catalogue.`)
  .option(`--cost-center-id <cost-center-id>`, `The cost centre this position books to, as the tenant's ERP names it. Free text and not our enum. A cart line has no column for it, so the cart conversion carries it in the line snapshot.`)
  .option(`--currency <currency>`, `The ISO 4217 code \`price\` is in, upper case. Named by the caller, or — when a position with a price names none — the currency the prices app quotes in for the request (the market's, else the tenant's default), asked once per write; EUR when the prices app cannot be asked or the position has no price. Informational like \`price\`: the cart conversion takes its own \`currency\`.`)
  .option(`--custom-sku <custom-sku>`, `The buyer's OWN article number for this article — what their purchasing system calls it, which is rarely what the shop calls it. Free text, and the field a B2B buyer searches their own lists by.`)
  .option(`--external-id <external-id>`, `The id this position has in the system that OWNS it — the line as the shop this tenant migrated from numbered it, usually the old list id and the line number. Unique per tenant where it is set. It is what makes a re-run of the migration update the line rather than append a second one, which on a list of two hundred positions is the difference between a correction and a mess.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this position, keyed by system name. Answered on read and carrying no query parameter of its own — a jsonb field is compared as a WHOLE document, so a filter over part of one is refused. Look the position up by \`external_id\` and read this off the answer.`)
  .option(`--image <image>`, `The article image at the time the position was saved, as a URL or a path — a snapshot like \`name\`, and nothing here refreshes it. It rides into the cart line's snapshot, because a cart line has no column for it.`)
  .option(`--metadata <metadata>`, `Free-form data the tenant keeps on the position. Never read by this app; it is never copied into a cart line. A write replaces the whole document rather than merging into it.`)
  .option(`--name <name>`, `The article name AS IT WAS when the position was saved. A snapshot on purpose: the list is the buyer's own record, so a renamed or withdrawn article still reads the way they wrote it down.`)
  .option(`--position <position>`, `Sort order within the list, ascending — the order the positions collection returns by default and the order the cart conversion hands the lines over in. Neither dense nor unique: an add with no \`position\` of its own takes the list's current position COUNT, so removing a position from the middle and adding another leaves two rows sharing a number. A bulk replace assigns the array index the same way, so it renumbers only the positions it is not given explicitly.`, parseInteger)
  .option(`--position-texts <position-texts>`, `Per-position notes the buyer wrote — an engraving, a delivery instruction, a reference for the picker. An ARRAY OF STRINGS, one entry per line; a single string is accepted on a write and stored as a one-line array, anything else is a 400. The cart conversion carries the array in the line snapshot.`)
  .option(`--price <price>`, `The price when saved — what the buyer saw when they saved the position, in whatever way the catalogue quoted it. Informational only and never binding: the cart conversion prices every line through the prices app at the current price, and carries this one in the line snapshot as \`saved_price\`. A line the prices app cannot price is left out rather than sent at this price.`, parseNumber)
  .option(`--product-id <product-id>`, `The catalogue product this position stands for. One of \`product_id\` / \`sku\` must be set (the database enforces it); this is the identity the products app answers to, and the one \`reject_unknown_articles\` and the cart conversion check against.`)
  .option(`--quantity <quantity>`, `How much of the article the list holds. Greater than zero — the database refuses the rest — and fractional to three decimals, because a B2B position may be 2.5 metres or 0.75 kilos.`, parseNumber)
  .option(`--sku <sku>`, `The article number as the catalogue knows it — the alternative identity to \`product_id\`, and the one an ERP integration usually joins on.`)
  .option(`--source-data <source-data>`, `What the source said about this row, kept as it said it: \`{"system": …, "etag": …, "raw": {…}}\`. The \`etag\` is what a write-back has to send back in \`If-Match\`, and there is nowhere else to keep it between two runs. \`raw\` holds the source fields this app does not model, so an edit here does not silently throw them away.`)
  .option(`--source-synced-at <source-synced-at>`, `When this row was last confirmed against its source. A delta run asks the source for what changed since it, and an operator reads it to see that a feed has gone quiet. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed.`)
  .option(`--subcategory-slug <subcategory-slug>`, `The catalogue subcategory, as a slug. Same purpose as \`category_slug\`, one level down.`)
  .option(`--tax-rate <tax-rate>`, `The VAT rate that applied when the position was saved, as a PERCENT (19 = 19 %). Four decimals so a rate like 8.25 % survives; carts and orders document the same field the same way. Informational like \`price\`: the cart line always takes the rate the prices app quotes, and carries this one in its snapshot as \`saved_tax_rate\`; where the prices app cannot tax the call, the conversion is refused rather than falling back to it.`, parseNumber)
  .option(`--unit <unit>`, `The unit \`quantity\` counts in, in the tenant's own words. Deliberately open text and deliberately NOT a vocabulary: a B2B catalogue units in pieces, metres, kilos, rolls and pallets, and any closed list published here would be a guess.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, categorySlug, costCenterId, currency, customSku, externalId, externalRefs, image, metadata, name, position, positionTexts, price, productId, quantity, sku, sourceData, sourceSyncedAt, subcategorySlug, taxRate, unit, idempotencyKey } = await promptForMissing(
          _options,
          itemUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/items\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (categorySlug !== undefined) {
          _payload["category_slug"] = categorySlug;
        }
        if (costCenterId !== undefined) {
          _payload["cost_center_id"] = costCenterId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (customSku !== undefined) {
          _payload["custom_sku"] = customSku;
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (image !== undefined) {
          _payload["image"] = image;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (positionTexts !== undefined) {
          _payload["position_texts"] = resolveLooseParam(positionTexts);
        }
        if (price !== undefined) {
          _payload["price"] = price;
        }
        if (productId !== undefined) {
          _payload["product_id"] = productId;
        }
        if (quantity !== undefined) {
          _payload["quantity"] = quantity;
        }
        if (sku !== undefined) {
          _payload["sku"] = sku;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (subcategorySlug !== undefined) {
          _payload["subcategory_slug"] = subcategorySlug;
        }
        if (taxRate !== undefined) {
          _payload["tax_rate"] = taxRate;
        }
        if (unit !== undefined) {
          _payload["unit"] = unit;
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
registerPromptSpecs(orderlists.commands.at(-1)!, itemUpdateSpecs, { method: "put" });
const kindsListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200). A larger value is clamped rather than refused.", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "active", option: "--active <active>", name: "active", description: "`true` answers only the kinds a new list may take — what a picker offers; `false` only the kinds a merchant retired. Omitted, every kind is answered, active or not. Anything other than true or false is a 400.", type: "boolean", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
orderlists
  .command(`kinds-list`)
  .description(`What a saved list may be FOR — the tenant's own taxonomy, and the set every \`kind\` on a list is drawn from. This used to be a CHECK constraint, which meant a merchant who keeps reagent lists or sample lists needed a release of this app to say so — and the app never branched on the value, it only checked membership. The set is the tenant's rows now. Reading this route on a tenant that has none seeds them, so it never answers an empty set on a fresh install and a client may treat the first read as the install step it no longer has to make. Rows come back in \`position\` order, ascending, which is the order a select should offer them in, and each carries the \`is_default\` flag that decides what a create with no \`kind\` falls back to. Its one filter is \`active\`: omitted, every kind is answered, the retired ones included, so a screen rendering a list's stored kind finds it; \`?active=true\` is what a picker for a new list reads. Besides it, \`limit\` and \`offset\` are the only query keys it reads, and any other is ignored rather than refused — which is also why this collection answers no \`filter\` echo. The \`code\` on each row, not the \`id\`, is what \`lists.kind\` stores and what \`?kind=\` on GET /orderlists matches. A SALES USER reads it with revenexx.orderlists.read.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200). A larger value is clamped rather than refused.`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(
    `--active [value]`,
    `\`true\` answers only the kinds a new list may take — what a picker offers; \`false\` only the kinds a merchant retired. Omitted, every kind is answered, active or not. Anything other than true or false is a 400.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, active, filter } = await promptForMissing(
          _options,
          kindsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/kinds";
        const _query: QueryPair[] = [];
        if (limit !== undefined) {
          appendQuery(_query, "limit", limit, "form", true, false);
        }
        if (offset !== undefined) {
          appendQuery(_query, "offset", offset, "form", true, false);
        }
        if (active !== undefined) {
          appendQuery(_query, "active", active, "form", true, false);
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
registerPromptSpecs(orderlists.commands.at(-1)!, kindsListSpecs, { method: "get" });
const kindsCreateSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", description: "What `lists.kind` will store. Lowercased on the way in and immutable afterwards — a merchant who wants a different code creates a new kind and moves the lists over.", type: "string", required: true },
  { key: "title", option: "--title <title>", name: "title", description: "What a person reads. `labels` adds the localized forms on top; this one is the fallback.", type: "string", required: true },
  { key: "active", option: "--active <active>", name: "active", description: "Whether a new list may take this kind. Omitted means true.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "What this kind is for, in one sentence — the line a select shows under the title.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "Localized descriptions, keyed by language tag.", type: "object", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Promote this kind; the previous default is demoted. Refused with 409 together with `active: false`.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized titles, keyed by language tag.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where the kind sits in a select, ascending. Omitted means 0, which puts it first among the unpositioned.", type: "integer", required: false },
  { key: "tone", option: "--tone <tone>", name: "tone", description: "Semantic badge colour. The client owns what each tone looks like; omitted means `neutral`.", type: "string", required: false, enum: ["neutral","info","success","warning","danger"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`kinds-create`)
  .description(`Adds a kind to the tenant's own taxonomy — reagent lists, sample lists, whatever a merchant sorts their saved lists by — without a release of this app, because nothing here branches on the value. \`code\` and \`title\` are required, and they are exactly the two columns of \`list_kinds\` the database will not fill in. The code is lowercased on the way in and immutable afterwards: renaming it would orphan every list carrying it, since a list stores the code and not the id. \`is_default: true\` promotes the new kind and demotes whoever held the flag. Creating a kind changes no existing list.`)
  .option(`--code <code>`, `What \`lists.kind\` will store. Lowercased on the way in and immutable afterwards — a merchant who wants a different code creates a new kind and moves the lists over.`)
  .option(`--title <title>`, `What a person reads. \`labels\` adds the localized forms on top; this one is the fallback.`)
  .option(
    `--active [value]`,
    `Whether a new list may take this kind. Omitted means true.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `What this kind is for, in one sentence — the line a select shows under the title.`)
  .option(`--descriptions <descriptions>`, `Localized descriptions, keyed by language tag.`)
  .option(
    `--is-default [value]`,
    `Promote this kind; the previous default is demoted. Refused with 409 together with \`active: false\`.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Localized titles, keyed by language tag.`)
  .option(`--position <position>`, `Where the kind sits in a select, ascending. Omitted means 0, which puts it first among the unpositioned.`, parseInteger)
  .option(`--tone <tone>`, `Semantic badge colour. The client owns what each tone looks like; omitted means \`neutral\`.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, title, active, description, descriptions, isDefault, labels, position, tone, idempotencyKey } = await promptForMissing(
          _options,
          kindsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/kinds";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (active !== undefined) {
          _payload["active"] = active;
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (descriptions !== undefined) {
          _payload["descriptions"] = resolveBodyParam(descriptions);
        }
        if (isDefault !== undefined) {
          _payload["is_default"] = isDefault;
        }
        if (labels !== undefined) {
          _payload["labels"] = resolveBodyParam(labels);
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (title !== undefined) {
          _payload["title"] = title;
        }
        if (tone !== undefined) {
          _payload["tone"] = tone;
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
registerPromptSpecs(orderlists.commands.at(-1)!, kindsCreateSpecs, { method: "post" });
const kindsDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The list kind, by id.", type: "string", required: true, resource: { listPath: "/orderlists/kinds", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`kinds-delete`)
  .description(`There is no foreign key behind \`lists.kind\` — it is a plain text column holding a code, and nothing in the database points at \`list_kinds\` — so this route's own 409 is the whole of the referential integrity. It reads whether any list still carries the code and refuses if one does, and refuses again when this is the last kind left, because a list must have one. Nothing cascades and no list is rewritten. Two gaps the guard leaves: it is a read followed by a delete with no lock between them, so a list written with the code in that window survives it; and the market-scoped \`default_kind\` SETTING is neither consulted nor cleared, so deleting the kind it names leaves the setting pointing at nothing while creates fall through to whichever kind holds the default flag. A list that does end up naming a code nothing defines is not broken, only stranded: it is still returned by GET /orderlists and GET /orderlists/{id} carrying the bare code, the vocabulary no longer offers that value so a UI renders the code itself, \`?kind=\` refuses it with a 400 naming the codes that remain, and the way back is PUT /orderlists/{id} with a kind the tenant keeps. Deleting the flag-holder hands the flag to the first remaining kind. The answer is \`{deleted, id}\`, like every other delete here.`)
  .option(`--id <id>`, `The list kind, by id.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          kindsDeleteSpecs,
          _command,
        );
        await confirmDestructive(`orderlists kinds-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/kinds\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(orderlists.commands.at(-1)!, kindsDeleteSpecs, { method: "delete", destructive: true });
const kindsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The list kind, by id.", type: "string", required: true, resource: { listPath: "/orderlists/kinds", hasLimit: true } },
];
orderlists
  .command(`kinds-get`)
  .description(`One kind, by the id this route takes. The \`code\` is the OTHER identity and the one that matters to the data: \`lists.kind\` stores the code and never this id, so a list is joined to its kind by code while every /orderlists/kinds/{id} route is addressed by uuid. A fresh tenant starts with two — \`shopping\` and \`label\`, seeded on install — and everything beyond them is the merchant's own. A kind seeded before 0.15.0 may hold a serialized locale map in \`title\` and \`description\` where plain text belongs; those rows were left as they stand, because repairing them is a data change.`)
  .option(`--id <id>`, `The list kind, by id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          kindsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/kinds\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(orderlists.commands.at(-1)!, kindsGetSpecs, { method: "get" });
const kindsUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The list kind, by id.", type: "string", required: true, resource: { listPath: "/orderlists/kinds", hasLimit: true } },
  { key: "active", option: "--active <active>", name: "active", description: "False retires the kind from new lists; the lists that carry it keep it. The default kind cannot be deactivated.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "What this kind is for, in one sentence. Explicit null clears it.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "Localized descriptions, keyed by language tag. Replaces the whole map rather than merging into it.", type: "object", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "True promotes this kind and demotes the previous default — the same move POST /orderlists/kinds/{id}/make-default makes on its own. False is accepted only on a kind that is not the default: the flag moves by promoting another kind.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized titles, keyed by language tag. Replaces the whole map rather than merging into it.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where the kind sits in a select, ascending.", type: "integer", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "What a person reads. A blank title is a 400 — a kind with no words is unreadable in every UI.", type: "string", required: false },
  { key: "tone", option: "--tone <tone>", name: "tone", description: "Semantic badge colour. The client owns what each tone looks like.", type: "string", required: false, enum: ["neutral","info","success","warning","danger"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`kinds-update`)
  .description(`Everything a kind has except its code: the title a person reads, the sentence underneath it, the localized forms of both, the badge tone, and where it sits in a select. The code is not among them and cannot be reached from here at all: sending a different one is a 400 rather than a silent no-op, because \`lists.kind\` stores the code and a rename would orphan every list that carries it with no foreign key to stop it. So a rename is never how a list comes to name a code nothing defines — only a delete can do that. Renaming the TITLE touches no list, for the same reason. A blank title, an unknown tone and a body that changes nothing are 400s; an explicit null clears the description; \`labels\` and \`descriptions\` replace the whole map rather than merging into it. \`is_default: true\` makes the same move POST /orderlists/kinds/{id}/make-default makes on its own. A system kind is editable like any other.`)
  .option(`--id <id>`, `The list kind, by id.`)
  .option(
    `--active [value]`,
    `False retires the kind from new lists; the lists that carry it keep it. The default kind cannot be deactivated.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `What this kind is for, in one sentence. Explicit null clears it.`)
  .option(`--descriptions <descriptions>`, `Localized descriptions, keyed by language tag. Replaces the whole map rather than merging into it.`)
  .option(
    `--is-default [value]`,
    `True promotes this kind and demotes the previous default — the same move POST /orderlists/kinds/{id}/make-default makes on its own. False is accepted only on a kind that is not the default: the flag moves by promoting another kind.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Localized titles, keyed by language tag. Replaces the whole map rather than merging into it.`)
  .option(`--position <position>`, `Where the kind sits in a select, ascending.`, parseInteger)
  .option(`--title <title>`, `What a person reads. A blank title is a 400 — a kind with no words is unreadable in every UI.`)
  .option(`--tone <tone>`, `Semantic badge colour. The client owns what each tone looks like.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, description, descriptions, isDefault, labels, position, title, tone, idempotencyKey } = await promptForMissing(
          _options,
          kindsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/kinds\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (active !== undefined) {
          _payload["active"] = active;
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (descriptions !== undefined) {
          _payload["descriptions"] = resolveBodyParam(descriptions);
        }
        if (isDefault !== undefined) {
          _payload["is_default"] = isDefault;
        }
        if (labels !== undefined) {
          _payload["labels"] = resolveBodyParam(labels);
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (title !== undefined) {
          _payload["title"] = title;
        }
        if (tone !== undefined) {
          _payload["tone"] = tone;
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
registerPromptSpecs(orderlists.commands.at(-1)!, kindsUpdateSpecs, { method: "put" });
const kindsMakeDefaultSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The list kind, by id.", type: "string", required: true, resource: { listPath: "/orderlists/kinds", hasLimit: true } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`kinds-make-default`)
  .description(`One call MOVES the flag: the kind in the path is promoted and whoever held the flag before is demoted in the same request, because the flag is a single answer and not a per-row opinion. It is what a list created without a kind falls back to, so two defaults leave the result to row order and none leaves it to whatever sorts first — which is exactly why promotion and demotion cannot be two calls a client makes in sequence. PUT with is_default already moved it, but only as a side effect of an edit, and a client promoting and then demoting by hand produces those two broken states whenever one of the pair does not land. Every kind the tenant keeps is walked, and only the rows whose flag is wrong are written — the new default if it was not already set, the old one if it was — so the call costs at most two writes and repeating it costs none, which makes it safe to retry. The kind's other fields are untouched and no existing list is rewritten: lists that already name a kind keep it, since the flag decides only what a FUTURE create with no \`kind\` resolves to. The market-scoped \`default_kind\` setting still wins where it is set; this flag is the tenant-wide answer underneath it.`)
  .option(`--id <id>`, `The list kind, by id.`)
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
        const { id, body, idempotencyKey } = await promptForMissing(
          _options,
          kindsMakeDefaultSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/kinds\/{id}\/make-default".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(orderlists.commands.at(-1)!, kindsMakeDefaultSpecs, { method: "post" });
const preferencesGetSpecs: PromptSpec[] = [
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The contact whose switch this is. An acting contact may name only themselves.", type: "string", required: true },
];
orderlists
  .command(`preferences-get`)
  .description(`Whether this contact wants the daily mail naming the products on their order lists that went on promotion. A contact who never set it has it off: nobody is enrolled by default. An acting contact (a storefront buyer) reaches only their own switch; another contact's answers 404. The mail also needs the tenant's own switch (\`promotion_alerts_enabled\`) and a confirmed marketing subscription, asked when it is sent.`)
  .option(`--contact-id <contact-id>`, `The contact whose switch this is. An acting contact may name only themselves.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { contactId } = await promptForMissing(
          _options,
          preferencesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/preferences\/{contact_id}".replace("{contact_id}", encodeURIComponent(simpleValue(contactId, false, false)));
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
registerPromptSpecs(orderlists.commands.at(-1)!, preferencesGetSpecs, { method: "get" });
const preferencesUpdateSpecs: PromptSpec[] = [
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The contact whose switch this is. An acting contact may name only themselves.", type: "string", required: true },
  { key: "promotionAlerts", option: "--promotion-alerts <promotion-alerts>", name: "promotion_alerts", description: "True to get the daily mail about products on my lists that went on promotion, false to stop it.", type: "boolean", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`preferences-update`)
  .description(`The buyer's own consent to the promotion notice, set from their account. On, the daily notice may mail them about products on their own order lists that went on promotion; off, it never does. Setting the value it already has changes nothing and keeps \`promotion_alerts_changed_at\`. An acting contact reaches only their own switch; the back office may set anyone's.`)
  .option(`--contact-id <contact-id>`, `The contact whose switch this is. An acting contact may name only themselves.`)
  .option(`--promotion-alerts <promotion-alerts>`, `True to get the daily mail about products on my lists that went on promotion, false to stop it.`, parseBool)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { contactId, promotionAlerts, idempotencyKey } = await promptForMissing(
          _options,
          preferencesUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/preferences\/{contact_id}".replace("{contact_id}", encodeURIComponent(simpleValue(contactId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (promotionAlerts !== undefined) {
          _payload["promotion_alerts"] = promotionAlerts;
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
registerPromptSpecs(orderlists.commands.at(-1)!, preferencesUpdateSpecs, { method: "put" });
const promotionDigestRunSpecs: PromptSpec[] = [
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`promotion-digest-run`)
  .description(`What the \`promotion-digest\` schedule does every morning at 06:00 UTC, started by hand from the back office. The promotions recorded since the last notice (from the promotions app's \`promotion.updated\` event, for promotions that run and that every shopper can get, decided only once promotions has synced them) are matched against the positions on every list, and promotions is asked again right before sending (promotions.evaluation.products); what it no longer runs for the product is withdrawn. Each list owner who switched the notice on gets one marketing mail through the mail service, under the tenant's \`promotion_alert_template\` or, left empty, the notice the app ships (template \`orderlists-promotion-alert\`, German and English, declared in the manifest's \`messages\`), only when marketing-consents allows a send of \`promotion_alert_subscription_type\` to them now. A buyer gets at most one notice a day and each product of a promotion once; a second run the same day mails nobody twice. A promotion that ended before the run is not mailed. Without the tenant's switch nothing happens. A buyer whose mail could not be handed over (another app unreachable), a wrong subscription type or template setting (or the shipped notice not yet in the tenant's templates), and a run that ran out of time (\`complete: false\`) keep the products for the next run. Back office only: a call with an acting contact is a 403.`)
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
          promotionDigestRunSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/promotion-digest";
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
registerPromptSpecs(orderlists.commands.at(-1)!, promotionDigestRunSpecs, { method: "post" });
const vocabulariesListSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
orderlists
  .command(`vocabularies-list`)
  .description(`Discovery for the vocabulary routes, and nothing more: every enum this app publishes, each as a name plus the words a person reads for it — its title and its description — and never the values, which are one call further down at GET /orderlists/vocabularies/{name}. It exists so that a client holding a qualified pair like 'orderlists.kinds' can build that URL from the pair alone and keep no copy of an enum of its own. Names: digest-statuses, kinds. The split is deliberate rather than an economy: the set of NAMES is fixed by a release of this app, so a client may cache this answer for as long as it caches the contract, while the values under 'kinds' are the tenant's own rows and change without a release — which is why this route says nothing about them and why a UI building a select must make the second call rather than read the values off here. Title and description come back either as a plain string or as a locale map keyed by language tag, so a client reads the tag it wants and falls back to \`en\` — the same shape every localized field in this app carries.`)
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
        const _apiPath = "\/orderlists\/vocabularies";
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
registerPromptSpecs(orderlists.commands.at(-1)!, vocabulariesListSpecs, { method: "get" });
const vocabulariesGetSpecs: PromptSpec[] = [
  { key: "name", option: "--name <name>", name: "name", description: "The vocabulary name — the part after the dot in the qualified id.", type: "string", required: true, enum: ["digest-statuses","kinds"], resource: { listPath: "/orderlists/vocabularies", hasLimit: false } },
];
orderlists
  .command(`vocabularies-get`)
  .description(`One named enum with every value it permits, and enough about each value to render it without a second source: the \`key\` the database stores and enforces, the title and the description a person reads, and the semantic badge \`tone\` a UI colours it with — which is why no client needs a colour map of its own, and why the Cockpit's hand-kept one could go. A value that names no tone of its own inherits the vocabulary's \`default_tone\`, so the field is never empty. 'kinds' is table-backed: the tenant's own rows ARE the value set, so a value they added appears here without a release of this app, and each value carries its \`labels\`, \`descriptions\` and the \`is_default\` flag besides. Values come back in \`position\` order, which is the order a select should offer. 'closed' says the set is exhaustive at this moment, so a value outside it is stale data rather than a missing label — what changed with the move to a table is WHO may extend it, not whether the set is closed. \`source\` says which: 'schema' where a CHECK constraint owns the values, 'table' where the tenant's rows do. Names: digest-statuses, kinds.`)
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
        const _apiPath = "\/orderlists\/vocabularies\/{name}".replace("{name}", encodeURIComponent(simpleValue(name, false, false)));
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
registerPromptSpecs(orderlists.commands.at(-1)!, vocabulariesGetSpecs, { method: "get" });
const deleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order list, by id.", type: "string", required: true, resource: { listPath: "/orderlists", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`delete`)
  .description(`Takes every position with it, in the database: \`items.list_id\` is the app's only foreign key and it is ON DELETE CASCADE, and the handler removes the positions explicitly first besides. Nothing survives the list, there is no soft delete and no undo — and the answer carries no count, so read the list (or its \`item_count\`) BEFORE the call if you need to know how much went. What it does NOT take is what the list has already produced: a cart line built by the cart conversion (or an order position built by the order route removed in 0.23.0) carries \`order_list_id\`, \`order_list_name\` and \`order_list_item_id\` in its snapshot, and those are jsonb values inside another app rather than foreign keys — ADR-0055 forbids a cross-app FK, so nothing cascades there and nothing is nulled. The cart and the order are unharmed, because every position was copied as a snapshot rather than referenced; the provenance link is what dangles, permanently.`)
  .option(`--id <id>`, `The order list, by id.`)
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
        await confirmDestructive(`orderlists delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(orderlists.commands.at(-1)!, deleteSpecs, { method: "delete", destructive: true });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order list, by id.", type: "string", required: true, resource: { listPath: "/orderlists", hasLimit: true } },
];
orderlists
  .command(`get`)
  .description(`The whole list in one call: the row plus every position inline, in \`position\` order, up to a thousand of them. The nested positions collection exists to CHANGE the positions, not to page them, so this is the read a detail view makes. Reading is wider than writing here — an acting contact sees their own lists and their organization's shared ones, and a list that is neither answers 404 rather than 403, so an outsider learns nothing from the difference. A SALES USER (holding revenexx.orderlists.read) reads any list of a customer in that key's data scope, private ones included; any other list is a 404.`)
  .option(`--id <id>`, `The order list, by id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(orderlists.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order list, by id.", type: "string", required: true, resource: { listPath: "/orderlists", hasLimit: true } },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The id this list has in the system that OWNS it — the saved list as the shop this tenant migrated from numbered it. Unique per tenant where it is set, so a re-run of the migration updates the list it wrote last time instead of leaving the buyer two of them. Null for a list created here, which is every list a buyer has ever made in this shop.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this list, keyed by system name — a second shop it was carried through, a procurement platform that mirrors it. Answered on read and carrying no query parameter of its own — a jsonb field is compared as a WHOLE document, so a filter over part of one is refused. Look the list up by `external_id` and read this off the answer.", type: "object", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "List kind — the `code` of one of the tenant's own kinds (GET /orderlists/kinds); defaults to the flagged one, or the market's 'default_kind' setting.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form data the tenant keeps on the list — an ERP requisition number, a department, whatever an integration needs to recognise the list again. Never read by this app, and never merged: a write replaces the whole document.", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "What the buyer calls this list. Free text, at least one character, and not unique: two contacts may both keep a \"Weekly office supplies\". It is also the name a NEW cart gets when POST /orderlists/{id}/cart creates one.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The organization the sharing is scoped to. Null means the list can only ever be the owner's own: `shared` is meaningless without it, because there is no set of people to share with. It is also the buying organization the cart conversion asks the prices app to price for when no acting contact is asserted.", type: "string", required: false },
  { key: "ownerId", option: "--owner-id <owner-id>", name: "owner_id", description: "The contact who owns the list. Ownership IS the authorization here: a caller the gateway resolved to a contact sees their own lists plus their organization's shared ones, and may write only their own — unless `shared_lists_editable` opens a shared list to the whole owning organization. Set once at create; no route moves a list to another owner.", type: "string", required: false },
  { key: "shared", option: "--shared <shared>", name: "shared", description: "Whether the OWNING ORGANIZATION may see this list. False — the default — keeps it private to `owner_id`, and a foreign private list answers 404 rather than 403, so an outsider learns nothing from the difference. True lets every contact of `organization_id` READ it, and write it only where the tenant turned on the `shared_lists_editable` setting. A list with no `organization_id` shares with nobody however this is set.", type: "boolean", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said about this row, kept as it said it: `{\"system\": …, \"etag\": …, \"raw\": {…}}`. The `etag` is what a write-back has to send back in `If-Match`, and there is nowhere else to keep it between two runs. `raw` holds the source fields this app does not model, so an edit here does not silently throw them away.", type: "object", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this row was last confirmed against its source. A delta run asks the source for what changed since it, and an operator reads it to see that a feed has gone quiet. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`update`)
  .description(`Rename, share or reclassify — the whole of what a list says about itself, plus \`metadata\`. Positions go through the items routes. \`owner_id\` and \`organization_id\` are fixed at create: sending the value the list has is accepted as no change, any other value is a 400. A \`kind\` this tenant does not keep is a 400, as on the create and the collection filter. An empty body, a field of the wrong type, and a body that names no field this route changes are all 400s rather than a no-op that only moves \`updated_at\`.`)
  .option(`--id <id>`, `The order list, by id.`)
  .option(`--external-id <external-id>`, `The id this list has in the system that OWNS it — the saved list as the shop this tenant migrated from numbered it. Unique per tenant where it is set, so a re-run of the migration updates the list it wrote last time instead of leaving the buyer two of them. Null for a list created here, which is every list a buyer has ever made in this shop.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this list, keyed by system name — a second shop it was carried through, a procurement platform that mirrors it. Answered on read and carrying no query parameter of its own — a jsonb field is compared as a WHOLE document, so a filter over part of one is refused. Look the list up by \`external_id\` and read this off the answer.`)
  .option(`--kind <kind>`, `List kind — the \`code\` of one of the tenant's own kinds (GET /orderlists/kinds); defaults to the flagged one, or the market's 'default_kind' setting.`)
  .option(`--metadata <metadata>`, `Free-form data the tenant keeps on the list — an ERP requisition number, a department, whatever an integration needs to recognise the list again. Never read by this app, and never merged: a write replaces the whole document.`)
  .option(`--name <name>`, `What the buyer calls this list. Free text, at least one character, and not unique: two contacts may both keep a "Weekly office supplies". It is also the name a NEW cart gets when POST /orderlists/{id}/cart creates one.`)
  .option(`--organization-id <organization-id>`, `The organization the sharing is scoped to. Null means the list can only ever be the owner's own: \`shared\` is meaningless without it, because there is no set of people to share with. It is also the buying organization the cart conversion asks the prices app to price for when no acting contact is asserted.`)
  .option(`--owner-id <owner-id>`, `The contact who owns the list. Ownership IS the authorization here: a caller the gateway resolved to a contact sees their own lists plus their organization's shared ones, and may write only their own — unless \`shared_lists_editable\` opens a shared list to the whole owning organization. Set once at create; no route moves a list to another owner.`)
  .option(
    `--shared [value]`,
    `Whether the OWNING ORGANIZATION may see this list. False — the default — keeps it private to \`owner_id\`, and a foreign private list answers 404 rather than 403, so an outsider learns nothing from the difference. True lets every contact of \`organization_id\` READ it, and write it only where the tenant turned on the \`shared_lists_editable\` setting. A list with no \`organization_id\` shares with nobody however this is set.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--source-data <source-data>`, `What the source said about this row, kept as it said it: \`{"system": …, "etag": …, "raw": {…}}\`. The \`etag\` is what a write-back has to send back in \`If-Match\`, and there is nowhere else to keep it between two runs. \`raw\` holds the source fields this app does not model, so an edit here does not silently throw them away.`)
  .option(`--source-synced-at <source-synced-at>`, `When this row was last confirmed against its source. A delta run asks the source for what changed since it, and an operator reads it to see that a feed has gone quiet. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, externalId, externalRefs, kind, metadata, name, organizationId, ownerId, shared, sourceData, sourceSyncedAt, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (ownerId !== undefined) {
          _payload["owner_id"] = ownerId;
        }
        if (shared !== undefined) {
          _payload["shared"] = shared;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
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
registerPromptSpecs(orderlists.commands.at(-1)!, updateSpecs, { method: "put" });
const toCartSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order list, by id.", type: "string", required: true, resource: { listPath: "/orderlists", hasLimit: true } },
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "Add to this existing cart. Omit to create one for the acting contact (from the back office: for the list owner). Whose cart this id names is not checked here — that is the carts app's rule to enforce.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "ISO 4217 code for the cart and its lines, and the currency the prices app is asked to price in — only price lists in it count. Omit to let the carts and prices apps apply the market default.", type: "string", required: false },
  { key: "market", option: "--market <market>", name: "market", description: "The market CODE (markets.code) this conversion is for, sent as `X-Revenexx-Market` to the prices app (which prices and taxes in it) and to every carts call (a new cart is assigned to that market and opens in its currency). It wins over the caller's own market header; omit it to forward that header as is. A back office with several markets names one here, because without a market such a tenant's prices cannot be taxed and the call is refused. Matched case-insensitively and forwarded lower-cased.", type: "string", required: false },
  { key: "mode", option: "--mode <mode>", name: "mode", description: "'append' adds the positions (the carts app merges a line by product and price, so quantities accumulate); 'replace' makes the list the cart's entire contents. Defaults to the tenant's 'cart_merge_mode' setting.", type: "string", required: false, enum: ["append","replace"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`to-cart`)
  .description(`The reason a buyer keeps a list at all: every position of the list goes into a cart in one call. The cart is either one the caller names or one this call makes. Sending 'cart_id' adds to that existing cart — whose cart it is, is the carts app's rule, not checked here; omitting it creates a cart named after the list for the BUYER. With an acting contact (a storefront buyer) that is the acting contact — a colleague converting a shared list gets the cart, not the list's owner — and it becomes their current cart, because a cart the buyer cannot see is not 'added to cart'; without one (a back-office caller) the cart is the list owner's and is not made current, so staff never displace the cart the customer is working in. Which of the two happened is not left to be inferred: \`cart_created\` says so and \`cart_id\` names the cart either way. 'append' (the default, tenant-configurable through \`cart_merge_mode\`) lets the carts app merge each line by product and price so quantities accumulate, and is sent one line at a time precisely because that merge happens on add; 'replace' makes the list the cart's whole contents in one call. Every line is priced NOW: the positions go to the prices app first (one prices.resolve call per 200 positions, for the acting contact or else the list's owner and organization, in \`currency\` when given), and each line carries the unit price and tax rate it quotes — always the current ones. When the prices app cannot tax the call (\`tax.resolved: false\`: several markets and none named, an unknown market, no markets or tax classes set up) the conversion is refused before any cart write, never sent at the saved rate or without one (which the carts app reads as 0 %). Name the market with \`market\` where the caller has no market header; it is sent to the prices app and to every carts call, so the cart sits in the market its lines were priced for. The price a position was saved with is informational and rides in the snapshot as \`saved_price\`, never as the line's price: a line the prices app cannot price (on request) is left out and named in \`skipped\` with reason \`no_current_price\` — or, when \`on_missing_article\` is 'fail', the call is refused. A prices app that fails is a 502, never a silent fall-back to the saved price. What the cart has no column for — cost centre, custom SKU, position texts — rides in each line's snapshot together with the list it came from. The list itself is never touched: it is read, not emptied, so the same list converts again next month. There is no direct list → order route: the cart goes through the normal checkout, where approval and the cost-centre budget apply. Cross-app: prices.resolve, carts.create, carts.items.create, carts.items.replace.`)
  .option(`--id <id>`, `The order list, by id.`)
  .option(`--cart-id <cart-id>`, `Add to this existing cart. Omit to create one for the acting contact (from the back office: for the list owner). Whose cart this id names is not checked here — that is the carts app's rule to enforce.`)
  .option(`--currency <currency>`, `ISO 4217 code for the cart and its lines, and the currency the prices app is asked to price in — only price lists in it count. Omit to let the carts and prices apps apply the market default.`)
  .option(`--market <market>`, `The market CODE (markets.code) this conversion is for, sent as \`X-Revenexx-Market\` to the prices app (which prices and taxes in it) and to every carts call (a new cart is assigned to that market and opens in its currency). It wins over the caller's own market header; omit it to forward that header as is. A back office with several markets names one here, because without a market such a tenant's prices cannot be taxed and the call is refused. Matched case-insensitively and forwarded lower-cased.`)
  .option(`--mode <mode>`, `'append' adds the positions (the carts app merges a line by product and price, so quantities accumulate); 'replace' makes the list the cart's entire contents. Defaults to the tenant's 'cart_merge_mode' setting.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, cartId, currency, market, mode, idempotencyKey } = await promptForMissing(
          _options,
          toCartSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/{id}\/cart".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (cartId !== undefined) {
          _payload["cart_id"] = cartId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (market !== undefined) {
          _payload["market"] = market;
        }
        if (mode !== undefined) {
          _payload["mode"] = mode;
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
registerPromptSpecs(orderlists.commands.at(-1)!, toCartSpecs, { method: "post" });
const transferOwnerSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order list, by id.", type: "string", required: true, resource: { listPath: "/orderlists", hasLimit: true } },
  { key: "ownerId", option: "--owner-id <owner-id>", name: "owner_id", description: "The contact who keeps the list from now on. A contact of the list's organization.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`transfer-owner`)
  .description(`The buyer who kept a list has left, and the list is still how the company orders: this hands it to another contact of the same organization, with its positions, kind and sharing exactly as they were. Back office only — a buyer can neither give a list away nor take a colleague's, so a call with an acting contact is a 403. The new owner has to be a contact the customers app knows and, when the list belongs to an organization, one of that organization's contacts; only the customers app can say either, so this route asks it (customers.contacts.get) and refuses when it cannot be asked rather than moving a list out of the account it is shared in. The stored owner name follows the new owner. Naming the owner the list already has changes nothing and answers the list. The tenant's \`max_lists_per_owner\` applies to the new owner as it does on a create. This is the only way a list changes owner: PUT /orderlists/{id} refuses \`owner_id\`.`)
  .option(`--id <id>`, `The order list, by id.`)
  .option(`--owner-id <owner-id>`, `The contact who keeps the list from now on. A contact of the list's organization.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, ownerId, idempotencyKey } = await promptForMissing(
          _options,
          transferOwnerSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/{id}\/transfer-owner".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (ownerId !== undefined) {
          _payload["owner_id"] = ownerId;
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
registerPromptSpecs(orderlists.commands.at(-1)!, transferOwnerSpecs, { method: "post" });
const itemsListSpecs: PromptSpec[] = [
  { key: "listId", option: "--list-id <list-id>", name: "list_id", description: "The list the position belongs to. An id no list in this tenant has — or one the caller may not read — answers 404.", type: "string", required: true, resource: { listPath: "/orderlists", hasLimit: true } },
  { key: "id", option: "--id <id>", name: "id", description: "Exact-match filter on `id`. The position's own id — the same row GET /orderlists/{list_id}/items/{id} answers, reached through the collection.", type: "string", required: false },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "Exact-match filter on `product_id`. Every position for one catalogue product.", type: "string", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", description: "Exact-match filter on `sku`. One article number as the catalogue knows it.", type: "string", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "Exact-match filter on `name`. The saved article name, matched EXACTLY and case-sensitively — this is equality, not a search.", type: "string", required: false },
  { key: "image", option: "--image <image>", name: "image", description: "Exact-match filter on `image`. The snapshotted image URL. Exact match, so this is a reconciliation tool rather than something a person types.", type: "string", required: false },
  { key: "quantity", option: "--quantity <quantity>", name: "quantity", description: "Exact-match filter on `quantity`. An exact quantity, which is a needle-in-a-haystack filter — there is no range filter on this collection.", type: "number", required: false },
  { key: "unit", option: "--unit <unit>", name: "unit", description: "Exact-match filter on `unit`. One unit, in the tenant's own words. Open text, so the value must match what was written.", type: "string", required: false },
  { key: "price", option: "--price <price>", name: "price", description: "Exact-match filter on `price`. An exact snapshotted unit price. Equality on a decimal, so it finds the rows written at exactly this price and nothing near it.", type: "number", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "Exact-match filter on `currency`. An exact ISO 4217 code, upper case, as stored.", type: "string", required: false },
  { key: "taxRate", option: "--tax-rate <tax-rate>", name: "tax_rate", description: "Exact-match filter on `tax_rate`. An exact VAT rate as a percent (19 = 19 %).", type: "number", required: false },
  { key: "costCenterId", option: "--cost-center-id <cost-center-id>", name: "cost_center_id", description: "Exact-match filter on `cost_center_id`. Every position booked to one cost centre, as the tenant's ERP names it. The filter a controller uses to see what a department has saved up.", type: "string", required: false },
  { key: "positionTexts", option: "--position-texts <position-texts>", name: "position_texts", description: "Exact-match filter on `position_texts`. The whole notes ARRAY, serialized as JSON — equality on the document, not a search inside it.", type: "string", required: false },
  { key: "customSku", option: "--custom-sku <custom-sku>", name: "custom_sku", description: "Exact-match filter on `custom_sku`. The buyer's own article number. The lookup a B2B buyer actually performs: their purchasing system knows this number and not the shop's.", type: "string", required: false },
  { key: "categorySlug", option: "--category-slug <category-slug>", name: "category_slug", description: "Exact-match filter on `category_slug`. One catalogue category, as a slug.", type: "string", required: false },
  { key: "subcategorySlug", option: "--subcategory-slug <subcategory-slug>", name: "subcategory_slug", description: "Exact-match filter on `subcategory_slug`. One catalogue subcategory, as a slug.", type: "string", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Exact-match filter on `position`. The exact sort position within the list.", type: "integer", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Exact-match filter on `metadata`. The WHOLE metadata document, serialized as JSON — equality, not a key lookup and not a containment query.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "Exact-match filter on `external_id`. The position one foreign system owns, by the id that system knows it by — how a migration finds the line it wrote last run instead of appending a second one. Unique per tenant, so this answers at most one position.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Exact-match filter on `external_refs`. The WHOLE map of other systems, serialized as JSON — equality on the document, not a lookup of one system's key. Look the position up by `external_id` and read this off the answer instead.", type: "string", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "Exact-match filter on `source_synced_at`. The exact instant a position was last confirmed against its source. An equality on a microsecond, which nobody holds — the question a delta run asks is a range, and this collection has none. Sort with `order=source_synced_at.desc` instead.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "Exact-match filter on `source_data`. The WHOLE document the source delivered, serialized as JSON — equality, and therefore a reconciliation tool rather than something anybody types.", type: "string", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Exact-match filter on `created_at`. The exact creation timestamp. There is no range filter here; sort with `order=created_at.desc` instead.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "Exact-match filter on `updated_at`. The exact timestamp of the last change.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200). A larger value is clamped rather than refused.", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0). Page with `page.total` and `page.hasMore`.", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. Anything else is refused with 400.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
orderlists
  .command(`items-list`)
  .description(`Every column of a position is an exact-match filter — eighteen of them, which is the whole row — and they combine as AND. \`list_id\` is not among them: it comes from the path and overwrites anything the query says. The list must be one the caller may READ — a colleague's private list answers 404 here exactly as it does on GET /orderlists/{id}, so an acting contact cannot reach its positions through this collection. The default sort is \`position.asc\`, and \`position\` is neither dense nor unique: removing a position leaves its number behind while the next add takes the list's current COUNT, so a delete from the middle followed by an add produces two rows sharing a number and the tie falls to whatever the database returns first. Sort by \`created_at\` where the order has to be unambiguous. A SALES USER (holding revenexx.orderlists.read) reads the positions of any list of a customer in that key's data scope; any other list is a 404.`)
  .option(`--list-id <list-id>`, `The list the position belongs to. An id no list in this tenant has — or one the caller may not read — answers 404.`)
  .option(`--id <id>`, `Exact-match filter on \`id\`. The position's own id — the same row GET /orderlists/{list_id}/items/{id} answers, reached through the collection.`)
  .option(`--product-id <product-id>`, `Exact-match filter on \`product_id\`. Every position for one catalogue product.`)
  .option(`--sku <sku>`, `Exact-match filter on \`sku\`. One article number as the catalogue knows it.`)
  .option(`--name <name>`, `Exact-match filter on \`name\`. The saved article name, matched EXACTLY and case-sensitively — this is equality, not a search.`)
  .option(`--image <image>`, `Exact-match filter on \`image\`. The snapshotted image URL. Exact match, so this is a reconciliation tool rather than something a person types.`)
  .option(`--quantity <quantity>`, `Exact-match filter on \`quantity\`. An exact quantity, which is a needle-in-a-haystack filter — there is no range filter on this collection.`, parseNumber)
  .option(`--unit <unit>`, `Exact-match filter on \`unit\`. One unit, in the tenant's own words. Open text, so the value must match what was written.`)
  .option(`--price <price>`, `Exact-match filter on \`price\`. An exact snapshotted unit price. Equality on a decimal, so it finds the rows written at exactly this price and nothing near it.`, parseNumber)
  .option(`--currency <currency>`, `Exact-match filter on \`currency\`. An exact ISO 4217 code, upper case, as stored.`)
  .option(`--tax-rate <tax-rate>`, `Exact-match filter on \`tax_rate\`. An exact VAT rate as a percent (19 = 19 %).`, parseNumber)
  .option(`--cost-center-id <cost-center-id>`, `Exact-match filter on \`cost_center_id\`. Every position booked to one cost centre, as the tenant's ERP names it. The filter a controller uses to see what a department has saved up.`)
  .option(`--position-texts <position-texts>`, `Exact-match filter on \`position_texts\`. The whole notes ARRAY, serialized as JSON — equality on the document, not a search inside it.`)
  .option(`--custom-sku <custom-sku>`, `Exact-match filter on \`custom_sku\`. The buyer's own article number. The lookup a B2B buyer actually performs: their purchasing system knows this number and not the shop's.`)
  .option(`--category-slug <category-slug>`, `Exact-match filter on \`category_slug\`. One catalogue category, as a slug.`)
  .option(`--subcategory-slug <subcategory-slug>`, `Exact-match filter on \`subcategory_slug\`. One catalogue subcategory, as a slug.`)
  .option(`--position <position>`, `Exact-match filter on \`position\`. The exact sort position within the list.`, parseInteger)
  .option(`--metadata <metadata>`, `Exact-match filter on \`metadata\`. The WHOLE metadata document, serialized as JSON — equality, not a key lookup and not a containment query.`)
  .option(`--external-id <external-id>`, `Exact-match filter on \`external_id\`. The position one foreign system owns, by the id that system knows it by — how a migration finds the line it wrote last run instead of appending a second one. Unique per tenant, so this answers at most one position.`)
  .option(`--external-refs <external-refs>`, `Exact-match filter on \`external_refs\`. The WHOLE map of other systems, serialized as JSON — equality on the document, not a lookup of one system's key. Look the position up by \`external_id\` and read this off the answer instead.`)
  .option(`--source-synced-at <source-synced-at>`, `Exact-match filter on \`source_synced_at\`. The exact instant a position was last confirmed against its source. An equality on a microsecond, which nobody holds — the question a delta run asks is a range, and this collection has none. Sort with \`order=source_synced_at.desc\` instead.`)
  .option(`--source-data <source-data>`, `Exact-match filter on \`source_data\`. The WHOLE document the source delivered, serialized as JSON — equality, and therefore a reconciliation tool rather than something anybody types.`)
  .option(`--created-at <created-at>`, `Exact-match filter on \`created_at\`. The exact creation timestamp. There is no range filter here; sort with \`order=created_at.desc\` instead.`)
  .option(`--updated-at <updated-at>`, `Exact-match filter on \`updated_at\`. The exact timestamp of the last change.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200). A larger value is clamped rather than refused.`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0). Page with \`page.total\` and \`page.hasMore\`.`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. Anything else is refused with 400.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { listId, id, productId, sku, name, image, quantity, unit, price, currency, taxRate, costCenterId, positionTexts, customSku, categorySlug, subcategorySlug, position, metadata, externalId, externalRefs, sourceSyncedAt, sourceData, createdAt, updatedAt, limit, offset, order, filter } = await promptForMissing(
          _options,
          itemsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/{list_id}\/items".replace("{list_id}", encodeURIComponent(simpleValue(listId, false, false)));
        const _query: QueryPair[] = [];
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (productId !== undefined) {
          appendQuery(_query, "product_id", productId, "form", true, false);
        }
        if (sku !== undefined) {
          appendQuery(_query, "sku", sku, "form", true, false);
        }
        if (name !== undefined) {
          appendQuery(_query, "name", name, "form", true, false);
        }
        if (image !== undefined) {
          appendQuery(_query, "image", image, "form", true, false);
        }
        if (quantity !== undefined) {
          appendQuery(_query, "quantity", quantity, "form", true, false);
        }
        if (unit !== undefined) {
          appendQuery(_query, "unit", unit, "form", true, false);
        }
        if (price !== undefined) {
          appendQuery(_query, "price", price, "form", true, false);
        }
        if (currency !== undefined) {
          appendQuery(_query, "currency", currency, "form", true, false);
        }
        if (taxRate !== undefined) {
          appendQuery(_query, "tax_rate", taxRate, "form", true, false);
        }
        if (costCenterId !== undefined) {
          appendQuery(_query, "cost_center_id", costCenterId, "form", true, false);
        }
        if (positionTexts !== undefined) {
          appendQuery(_query, "position_texts", positionTexts, "form", true, false);
        }
        if (customSku !== undefined) {
          appendQuery(_query, "custom_sku", customSku, "form", true, false);
        }
        if (categorySlug !== undefined) {
          appendQuery(_query, "category_slug", categorySlug, "form", true, false);
        }
        if (subcategorySlug !== undefined) {
          appendQuery(_query, "subcategory_slug", subcategorySlug, "form", true, false);
        }
        if (position !== undefined) {
          appendQuery(_query, "position", position, "form", true, false);
        }
        if (metadata !== undefined) {
          appendQuery(_query, "metadata", metadata, "form", true, false);
        }
        if (externalId !== undefined) {
          appendQuery(_query, "external_id", externalId, "form", true, false);
        }
        if (externalRefs !== undefined) {
          appendQuery(_query, "external_refs", externalRefs, "form", true, false);
        }
        if (sourceSyncedAt !== undefined) {
          appendQuery(_query, "source_synced_at", sourceSyncedAt, "form", true, false);
        }
        if (sourceData !== undefined) {
          appendQuery(_query, "source_data", sourceData, "form", true, false);
        }
        if (createdAt !== undefined) {
          appendQuery(_query, "created_at", createdAt, "form", true, false);
        }
        if (updatedAt !== undefined) {
          appendQuery(_query, "updated_at", updatedAt, "form", true, false);
        }
        if (limit !== undefined) {
          appendQuery(_query, "limit", limit, "form", true, false);
        }
        if (offset !== undefined) {
          appendQuery(_query, "offset", offset, "form", true, false);
        }
        if (order !== undefined) {
          appendQuery(_query, "order", order, "form", true, false);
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
registerPromptSpecs(orderlists.commands.at(-1)!, itemsListSpecs, { method: "get" });
const itemsCreateSpecs: PromptSpec[] = [
  { key: "listId", option: "--list-id <list-id>", name: "list_id", description: "The list the position belongs to. An id no list in this tenant has — or one the caller may not read — answers 404.", type: "string", required: true, resource: { listPath: "/orderlists", hasLimit: true } },
  { key: "name", option: "--name <name>", name: "name", description: "The article name AS IT WAS when the position was saved. A snapshot on purpose: the list is the buyer's own record, so a renamed or withdrawn article still reads the way they wrote it down.", type: "string", required: true },
  { key: "categorySlug", option: "--category-slug <category-slug>", name: "category_slug", description: "The catalogue category the article sat in when the position was saved, as a slug. Kept so a long list can be grouped the way the shop groups it without a call to the catalogue.", type: "string", required: false },
  { key: "costCenterId", option: "--cost-center-id <cost-center-id>", name: "cost_center_id", description: "The cost centre this position books to, as the tenant's ERP names it. Free text and not our enum. A cart line has no column for it, so the cart conversion carries it in the line snapshot.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "The ISO 4217 code `price` is in, upper case. Named by the caller, or — when a position with a price names none — the currency the prices app quotes in for the request (the market's, else the tenant's default), asked once per write; EUR when the prices app cannot be asked or the position has no price. Informational like `price`: the cart conversion takes its own `currency`.", type: "string", required: false },
  { key: "customSku", option: "--custom-sku <custom-sku>", name: "custom_sku", description: "The buyer's OWN article number for this article — what their purchasing system calls it, which is rarely what the shop calls it. Free text, and the field a B2B buyer searches their own lists by.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The id this position has in the system that OWNS it — the line as the shop this tenant migrated from numbered it, usually the old list id and the line number. Unique per tenant where it is set. It is what makes a re-run of the migration update the line rather than append a second one, which on a list of two hundred positions is the difference between a correction and a mess.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this position, keyed by system name. Answered on read and carrying no query parameter of its own — a jsonb field is compared as a WHOLE document, so a filter over part of one is refused. Look the position up by `external_id` and read this off the answer.", type: "object", required: false },
  { key: "image", option: "--image <image>", name: "image", description: "The article image at the time the position was saved, as a URL or a path — a snapshot like `name`, and nothing here refreshes it. It rides into the cart line's snapshot, because a cart line has no column for it.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form data the tenant keeps on the position. Never read by this app; it is never copied into a cart line. A write replaces the whole document rather than merging into it.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Sort order within the list, ascending — the order the positions collection returns by default and the order the cart conversion hands the lines over in. Neither dense nor unique: an add with no `position` of its own takes the list's current position COUNT, so removing a position from the middle and adding another leaves two rows sharing a number. A bulk replace assigns the array index the same way, so it renumbers only the positions it is not given explicitly.", type: "integer", required: false },
  { key: "positionTexts", option: "--position-texts <position-texts>", name: "position_texts", description: "Per-position notes the buyer wrote — an engraving, a delivery instruction, a reference for the picker. An ARRAY OF STRINGS, one entry per line; a single string is accepted on a write and stored as a one-line array, anything else is a 400. The cart conversion carries the array in the line snapshot.", type: "object", required: false },
  { key: "price", option: "--price <price>", name: "price", description: "The price when saved — what the buyer saw when they saved the position, in whatever way the catalogue quoted it. Informational only and never binding: the cart conversion prices every line through the prices app at the current price, and carries this one in the line snapshot as `saved_price`. A line the prices app cannot price is left out rather than sent at this price.", type: "number", required: false },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "The catalogue product this position stands for. One of `product_id` / `sku` must be set (the database enforces it); this is the identity the products app answers to, and the one `reject_unknown_articles` and the cart conversion check against.", type: "string", required: false },
  { key: "quantity", option: "--quantity <quantity>", name: "quantity", description: "How much of the article the list holds. Greater than zero — the database refuses the rest — and fractional to three decimals, because a B2B position may be 2.5 metres or 0.75 kilos.", type: "number", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", description: "The article number as the catalogue knows it — the alternative identity to `product_id`, and the one an ERP integration usually joins on.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said about this row, kept as it said it: `{\"system\": …, \"etag\": …, \"raw\": {…}}`. The `etag` is what a write-back has to send back in `If-Match`, and there is nowhere else to keep it between two runs. `raw` holds the source fields this app does not model, so an edit here does not silently throw them away.", type: "object", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this row was last confirmed against its source. A delta run asks the source for what changed since it, and an operator reads it to see that a feed has gone quiet. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed.", type: "string", required: false },
  { key: "subcategorySlug", option: "--subcategory-slug <subcategory-slug>", name: "subcategory_slug", description: "The catalogue subcategory, as a slug. Same purpose as `category_slug`, one level down.", type: "string", required: false },
  { key: "taxRate", option: "--tax-rate <tax-rate>", name: "tax_rate", description: "The VAT rate that applied when the position was saved, as a PERCENT (19 = 19 %). Four decimals so a rate like 8.25 % survives; carts and orders document the same field the same way. Informational like `price`: the cart line always takes the rate the prices app quotes, and carries this one in its snapshot as `saved_tax_rate`; where the prices app cannot tax the call, the conversion is refused rather than falling back to it.", type: "number", required: false },
  { key: "unit", option: "--unit <unit>", name: "unit", description: "The unit `quantity` counts in, in the tenant's own words. Deliberately open text and deliberately NOT a vocabulary: a B2B catalogue units in pieces, metres, kilos, rolls and pallets, and any closed list published here would be a guess.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`items-create`)
  .description(`A position is a whole saved line, not a pointer at a product. \`name\` is required and one of \`product_id\` / \`sku\` must be set — the two things the database itself insists on — and everything else is a snapshot of what the buyer saw. Nothing here deduplicates: adding the same article twice makes two positions, because it is the CART that merges lines by product and price, not the list. The new row takes the list's current position COUNT unless the payload names a \`position\` of its own, so it collides with an existing number whenever an earlier position was deleted from the middle. The list's \`updated_at\` is touched, which is what the default sort of GET /orderlists reads. A SALES USER (holding revenexx.orderlists.manage) adds to any list of a customer in that key's data scope; any other list is a 404.`)
  .option(`--list-id <list-id>`, `The list the position belongs to. An id no list in this tenant has — or one the caller may not read — answers 404.`)
  .option(`--name <name>`, `The article name AS IT WAS when the position was saved. A snapshot on purpose: the list is the buyer's own record, so a renamed or withdrawn article still reads the way they wrote it down.`)
  .option(`--category-slug <category-slug>`, `The catalogue category the article sat in when the position was saved, as a slug. Kept so a long list can be grouped the way the shop groups it without a call to the catalogue.`)
  .option(`--cost-center-id <cost-center-id>`, `The cost centre this position books to, as the tenant's ERP names it. Free text and not our enum. A cart line has no column for it, so the cart conversion carries it in the line snapshot.`)
  .option(`--currency <currency>`, `The ISO 4217 code \`price\` is in, upper case. Named by the caller, or — when a position with a price names none — the currency the prices app quotes in for the request (the market's, else the tenant's default), asked once per write; EUR when the prices app cannot be asked or the position has no price. Informational like \`price\`: the cart conversion takes its own \`currency\`.`)
  .option(`--custom-sku <custom-sku>`, `The buyer's OWN article number for this article — what their purchasing system calls it, which is rarely what the shop calls it. Free text, and the field a B2B buyer searches their own lists by.`)
  .option(`--external-id <external-id>`, `The id this position has in the system that OWNS it — the line as the shop this tenant migrated from numbered it, usually the old list id and the line number. Unique per tenant where it is set. It is what makes a re-run of the migration update the line rather than append a second one, which on a list of two hundred positions is the difference between a correction and a mess.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this position, keyed by system name. Answered on read and carrying no query parameter of its own — a jsonb field is compared as a WHOLE document, so a filter over part of one is refused. Look the position up by \`external_id\` and read this off the answer.`)
  .option(`--image <image>`, `The article image at the time the position was saved, as a URL or a path — a snapshot like \`name\`, and nothing here refreshes it. It rides into the cart line's snapshot, because a cart line has no column for it.`)
  .option(`--metadata <metadata>`, `Free-form data the tenant keeps on the position. Never read by this app; it is never copied into a cart line. A write replaces the whole document rather than merging into it.`)
  .option(`--position <position>`, `Sort order within the list, ascending — the order the positions collection returns by default and the order the cart conversion hands the lines over in. Neither dense nor unique: an add with no \`position\` of its own takes the list's current position COUNT, so removing a position from the middle and adding another leaves two rows sharing a number. A bulk replace assigns the array index the same way, so it renumbers only the positions it is not given explicitly.`, parseInteger)
  .option(`--position-texts <position-texts>`, `Per-position notes the buyer wrote — an engraving, a delivery instruction, a reference for the picker. An ARRAY OF STRINGS, one entry per line; a single string is accepted on a write and stored as a one-line array, anything else is a 400. The cart conversion carries the array in the line snapshot.`)
  .option(`--price <price>`, `The price when saved — what the buyer saw when they saved the position, in whatever way the catalogue quoted it. Informational only and never binding: the cart conversion prices every line through the prices app at the current price, and carries this one in the line snapshot as \`saved_price\`. A line the prices app cannot price is left out rather than sent at this price.`, parseNumber)
  .option(`--product-id <product-id>`, `The catalogue product this position stands for. One of \`product_id\` / \`sku\` must be set (the database enforces it); this is the identity the products app answers to, and the one \`reject_unknown_articles\` and the cart conversion check against.`)
  .option(`--quantity <quantity>`, `How much of the article the list holds. Greater than zero — the database refuses the rest — and fractional to three decimals, because a B2B position may be 2.5 metres or 0.75 kilos.`, parseNumber)
  .option(`--sku <sku>`, `The article number as the catalogue knows it — the alternative identity to \`product_id\`, and the one an ERP integration usually joins on.`)
  .option(`--source-data <source-data>`, `What the source said about this row, kept as it said it: \`{"system": …, "etag": …, "raw": {…}}\`. The \`etag\` is what a write-back has to send back in \`If-Match\`, and there is nowhere else to keep it between two runs. \`raw\` holds the source fields this app does not model, so an edit here does not silently throw them away.`)
  .option(`--source-synced-at <source-synced-at>`, `When this row was last confirmed against its source. A delta run asks the source for what changed since it, and an operator reads it to see that a feed has gone quiet. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed.`)
  .option(`--subcategory-slug <subcategory-slug>`, `The catalogue subcategory, as a slug. Same purpose as \`category_slug\`, one level down.`)
  .option(`--tax-rate <tax-rate>`, `The VAT rate that applied when the position was saved, as a PERCENT (19 = 19 %). Four decimals so a rate like 8.25 % survives; carts and orders document the same field the same way. Informational like \`price\`: the cart line always takes the rate the prices app quotes, and carries this one in its snapshot as \`saved_tax_rate\`; where the prices app cannot tax the call, the conversion is refused rather than falling back to it.`, parseNumber)
  .option(`--unit <unit>`, `The unit \`quantity\` counts in, in the tenant's own words. Deliberately open text and deliberately NOT a vocabulary: a B2B catalogue units in pieces, metres, kilos, rolls and pallets, and any closed list published here would be a guess.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { listId, name, categorySlug, costCenterId, currency, customSku, externalId, externalRefs, image, metadata, position, positionTexts, price, productId, quantity, sku, sourceData, sourceSyncedAt, subcategorySlug, taxRate, unit, idempotencyKey } = await promptForMissing(
          _options,
          itemsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/{list_id}\/items".replace("{list_id}", encodeURIComponent(simpleValue(listId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (categorySlug !== undefined) {
          _payload["category_slug"] = categorySlug;
        }
        if (costCenterId !== undefined) {
          _payload["cost_center_id"] = costCenterId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (customSku !== undefined) {
          _payload["custom_sku"] = customSku;
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (image !== undefined) {
          _payload["image"] = image;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (positionTexts !== undefined) {
          _payload["position_texts"] = resolveLooseParam(positionTexts);
        }
        if (price !== undefined) {
          _payload["price"] = price;
        }
        if (productId !== undefined) {
          _payload["product_id"] = productId;
        }
        if (quantity !== undefined) {
          _payload["quantity"] = quantity;
        }
        if (sku !== undefined) {
          _payload["sku"] = sku;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (subcategorySlug !== undefined) {
          _payload["subcategory_slug"] = subcategorySlug;
        }
        if (taxRate !== undefined) {
          _payload["tax_rate"] = taxRate;
        }
        if (unit !== undefined) {
          _payload["unit"] = unit;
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
registerPromptSpecs(orderlists.commands.at(-1)!, itemsCreateSpecs, { method: "post" });
const itemsReplaceSpecs: PromptSpec[] = [
  { key: "listId", option: "--list-id <list-id>", name: "list_id", description: "The list the position belongs to. An id no list in this tenant has — or one the caller may not read — answers 404.", type: "string", required: true, resource: { listPath: "/orderlists", hasLimit: true } },
  { key: "items", option: "--items <items>", name: "items", description: "The new full set of positions, in the order they should carry. An empty array empties the list. Every existing position is deleted and rewritten, so ids are NOT preserved. The array order is the DEFAULT and not an override: an entry that names no `position` takes its index, one that names its own keeps it — so a replace does not by itself renumber the list from zero.", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`items-replace`)
  .description(`Set semantics: what you send becomes the list's positions and everything else is deleted. Ids are NOT preserved — every row is dropped and rewritten, so a client holding position ids must re-read them — and an empty array empties the list. Both guards run before the first delete, so an oversized or unknown-article replace answers 400 with the list still holding exactly what it held. It is not a renumbering call: an entry that names no \`position\` takes its array index, one that names its own keeps it, so the array order is the default rather than an override. Writing is narrower than reading: the owner may always replace, and anyone else only when the list is shared with their own organization AND the tenant turned \`shared_lists_editable\` on — otherwise a caller who can READ the list through the sharing rule is answered 403 here. The delete-then-insert is not wrapped in a transaction of its own, so a client should treat a failed replace as a list of unknown contents and re-read it rather than retry blind. The answer is the whole new set in the same paged envelope every other collection uses, with \`limit\`, \`offset\` and \`total\` describing exactly what was written; the list's \`updated_at\` is touched, which moves it to the front of the default GET /orderlists page.`)
  .option(`--list-id <list-id>`, `The list the position belongs to. An id no list in this tenant has — or one the caller may not read — answers 404.`)
  .option(`--items <items>`, `The new full set of positions, in the order they should carry. An empty array empties the list. Every existing position is deleted and rewritten, so ids are NOT preserved. The array order is the DEFAULT and not an override: an entry that names no \`position\` takes its index, one that names its own keeps it — so a replace does not by itself renumber the list from zero.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { listId, items, idempotencyKey } = await promptForMissing(
          _options,
          itemsReplaceSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/{list_id}\/items".replace("{list_id}", encodeURIComponent(simpleValue(listId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (items !== undefined) {
          _payload["items"] = resolveBodyParam(items);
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
registerPromptSpecs(orderlists.commands.at(-1)!, itemsReplaceSpecs, { method: "put" });
const itemsDeleteSpecs: PromptSpec[] = [
  { key: "listId", option: "--list-id <list-id>", name: "list_id", description: "The list the position belongs to. An id no list in this tenant has — or one the caller may not read — answers 404.", type: "string", required: true, resource: { listPath: "/orderlists", hasLimit: true } },
  { key: "id", option: "--id <id>", name: "id", description: "The position, by id. A position that belongs to another list answers 404.", type: "string", required: true, resource: { listPath: "/orderlists/{list_id}/items", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`items-delete`)
  .description(`Removes one saved line and takes nothing with it — no foreign key in this app points at a position. What it leaves behind is the gap: every remaining row keeps the number it had, and the next add takes the list's COUNT as its \`position\`, so a removal from the middle sets up a later collision. A bulk replace is the only call that rewrites the sequence. Outside this app, a cart line or order position built from this row still carries \`order_list_item_id\` in its snapshot — a jsonb value, not a reference — so it is simply left naming a row that is gone. The list's \`updated_at\` is touched.`)
  .option(`--list-id <list-id>`, `The list the position belongs to. An id no list in this tenant has — or one the caller may not read — answers 404.`)
  .option(`--id <id>`, `The position, by id. A position that belongs to another list answers 404.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { listId, id, idempotencyKey } = await promptForMissing(
          _options,
          itemsDeleteSpecs,
          _command,
        );
        await confirmDestructive(`orderlists items-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/{list_id}\/items\/{id}".replace("{list_id}", encodeURIComponent(simpleValue(listId, false, false))).replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(orderlists.commands.at(-1)!, itemsDeleteSpecs, { method: "delete", destructive: true });
const itemsGetSpecs: PromptSpec[] = [
  { key: "listId", option: "--list-id <list-id>", name: "list_id", description: "The list the position belongs to. An id no list in this tenant has — or one the caller may not read — answers 404.", type: "string", required: true, resource: { listPath: "/orderlists", hasLimit: true } },
  { key: "id", option: "--id <id>", name: "id", description: "The position, by id. A position that belongs to another list answers 404.", type: "string", required: true, resource: { listPath: "/orderlists/{list_id}/items", hasLimit: true } },
];
orderlists
  .command(`items-get`)
  .description(`One saved line by its own id, in exactly the shape the collection returns — there is nothing here the collection does not already give you, so this is the read for a client that holds a position id and nothing else. The list in the path is enforced rather than decorative: a position that belongs to a different list answers 404 rather than the row, which is what stops an id lifting a position out of a list the caller may not read. An unknown or unreadable list is a 404 before the position is looked at.`)
  .option(`--list-id <list-id>`, `The list the position belongs to. An id no list in this tenant has — or one the caller may not read — answers 404.`)
  .option(`--id <id>`, `The position, by id. A position that belongs to another list answers 404.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { listId, id } = await promptForMissing(
          _options,
          itemsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/{list_id}\/items\/{id}".replace("{list_id}", encodeURIComponent(simpleValue(listId, false, false))).replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(orderlists.commands.at(-1)!, itemsGetSpecs, { method: "get" });
const itemsUpdateSpecs: PromptSpec[] = [
  { key: "listId", option: "--list-id <list-id>", name: "list_id", description: "The list the position belongs to. An id no list in this tenant has — or one the caller may not read — answers 404.", type: "string", required: true, resource: { listPath: "/orderlists", hasLimit: true } },
  { key: "id", option: "--id <id>", name: "id", description: "The position, by id. A position that belongs to another list answers 404.", type: "string", required: true, resource: { listPath: "/orderlists/{list_id}/items", hasLimit: true } },
  { key: "categorySlug", option: "--category-slug <category-slug>", name: "category_slug", description: "The catalogue category the article sat in when the position was saved, as a slug. Kept so a long list can be grouped the way the shop groups it without a call to the catalogue.", type: "string", required: false },
  { key: "costCenterId", option: "--cost-center-id <cost-center-id>", name: "cost_center_id", description: "The cost centre this position books to, as the tenant's ERP names it. Free text and not our enum. A cart line has no column for it, so the cart conversion carries it in the line snapshot.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "The ISO 4217 code `price` is in, upper case. Named by the caller, or — when a position with a price names none — the currency the prices app quotes in for the request (the market's, else the tenant's default), asked once per write; EUR when the prices app cannot be asked or the position has no price. Informational like `price`: the cart conversion takes its own `currency`.", type: "string", required: false },
  { key: "customSku", option: "--custom-sku <custom-sku>", name: "custom_sku", description: "The buyer's OWN article number for this article — what their purchasing system calls it, which is rarely what the shop calls it. Free text, and the field a B2B buyer searches their own lists by.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The id this position has in the system that OWNS it — the line as the shop this tenant migrated from numbered it, usually the old list id and the line number. Unique per tenant where it is set. It is what makes a re-run of the migration update the line rather than append a second one, which on a list of two hundred positions is the difference between a correction and a mess.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this position, keyed by system name. Answered on read and carrying no query parameter of its own — a jsonb field is compared as a WHOLE document, so a filter over part of one is refused. Look the position up by `external_id` and read this off the answer.", type: "object", required: false },
  { key: "image", option: "--image <image>", name: "image", description: "The article image at the time the position was saved, as a URL or a path — a snapshot like `name`, and nothing here refreshes it. It rides into the cart line's snapshot, because a cart line has no column for it.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form data the tenant keeps on the position. Never read by this app; it is never copied into a cart line. A write replaces the whole document rather than merging into it.", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "The article name AS IT WAS when the position was saved. A snapshot on purpose: the list is the buyer's own record, so a renamed or withdrawn article still reads the way they wrote it down.", type: "string", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Sort order within the list, ascending — the order the positions collection returns by default and the order the cart conversion hands the lines over in. Neither dense nor unique: an add with no `position` of its own takes the list's current position COUNT, so removing a position from the middle and adding another leaves two rows sharing a number. A bulk replace assigns the array index the same way, so it renumbers only the positions it is not given explicitly.", type: "integer", required: false },
  { key: "positionTexts", option: "--position-texts <position-texts>", name: "position_texts", description: "Per-position notes the buyer wrote — an engraving, a delivery instruction, a reference for the picker. An ARRAY OF STRINGS, one entry per line; a single string is accepted on a write and stored as a one-line array, anything else is a 400. The cart conversion carries the array in the line snapshot.", type: "object", required: false },
  { key: "price", option: "--price <price>", name: "price", description: "The price when saved — what the buyer saw when they saved the position, in whatever way the catalogue quoted it. Informational only and never binding: the cart conversion prices every line through the prices app at the current price, and carries this one in the line snapshot as `saved_price`. A line the prices app cannot price is left out rather than sent at this price.", type: "number", required: false },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "The catalogue product this position stands for. One of `product_id` / `sku` must be set (the database enforces it); this is the identity the products app answers to, and the one `reject_unknown_articles` and the cart conversion check against.", type: "string", required: false },
  { key: "quantity", option: "--quantity <quantity>", name: "quantity", description: "How much of the article the list holds. Greater than zero — the database refuses the rest — and fractional to three decimals, because a B2B position may be 2.5 metres or 0.75 kilos.", type: "number", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", description: "The article number as the catalogue knows it — the alternative identity to `product_id`, and the one an ERP integration usually joins on.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said about this row, kept as it said it: `{\"system\": …, \"etag\": …, \"raw\": {…}}`. The `etag` is what a write-back has to send back in `If-Match`, and there is nowhere else to keep it between two runs. `raw` holds the source fields this app does not model, so an edit here does not silently throw them away.", type: "object", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this row was last confirmed against its source. A delta run asks the source for what changed since it, and an operator reads it to see that a feed has gone quiet. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed.", type: "string", required: false },
  { key: "subcategorySlug", option: "--subcategory-slug <subcategory-slug>", name: "subcategory_slug", description: "The catalogue subcategory, as a slug. Same purpose as `category_slug`, one level down.", type: "string", required: false },
  { key: "taxRate", option: "--tax-rate <tax-rate>", name: "tax_rate", description: "The VAT rate that applied when the position was saved, as a PERCENT (19 = 19 %). Four decimals so a rate like 8.25 % survives; carts and orders document the same field the same way. Informational like `price`: the cart line always takes the rate the prices app quotes, and carries this one in its snapshot as `saved_tax_rate`; where the prices app cannot tax the call, the conversion is refused rather than falling back to it.", type: "number", required: false },
  { key: "unit", option: "--unit <unit>", name: "unit", description: "The unit `quantity` counts in, in the tenant's own words. Deliberately open text and deliberately NOT a vocabulary: a B2B catalogue units in pieces, metres, kilos, rolls and pallets, and any closed list published here would be a guess.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orderlists
  .command(`items-update`)
  .description(`A partial update: omitted fields keep the value they have, and an explicit null is the only way to clear one. \`quantity\` is re-checked (> 0), and where \`reject_unknown_articles\` is on the article is checked only when the change names another one — a new \`sku\` or \`product_id\` — against the row as it will stand. A change that keeps the article (a quantity, a note) passes even when the catalogue no longer knows it, so a discontinued line can still be corrected; the create, the replace and an import check every position they write. \`position\` is set, not shifted: writing 3 puts this row at 3 and moves nothing else, which is the other way two positions come to share a number. The list's \`updated_at\` is touched.`)
  .option(`--list-id <list-id>`, `The list the position belongs to. An id no list in this tenant has — or one the caller may not read — answers 404.`)
  .option(`--id <id>`, `The position, by id. A position that belongs to another list answers 404.`)
  .option(`--category-slug <category-slug>`, `The catalogue category the article sat in when the position was saved, as a slug. Kept so a long list can be grouped the way the shop groups it without a call to the catalogue.`)
  .option(`--cost-center-id <cost-center-id>`, `The cost centre this position books to, as the tenant's ERP names it. Free text and not our enum. A cart line has no column for it, so the cart conversion carries it in the line snapshot.`)
  .option(`--currency <currency>`, `The ISO 4217 code \`price\` is in, upper case. Named by the caller, or — when a position with a price names none — the currency the prices app quotes in for the request (the market's, else the tenant's default), asked once per write; EUR when the prices app cannot be asked or the position has no price. Informational like \`price\`: the cart conversion takes its own \`currency\`.`)
  .option(`--custom-sku <custom-sku>`, `The buyer's OWN article number for this article — what their purchasing system calls it, which is rarely what the shop calls it. Free text, and the field a B2B buyer searches their own lists by.`)
  .option(`--external-id <external-id>`, `The id this position has in the system that OWNS it — the line as the shop this tenant migrated from numbered it, usually the old list id and the line number. Unique per tenant where it is set. It is what makes a re-run of the migration update the line rather than append a second one, which on a list of two hundred positions is the difference between a correction and a mess.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this position, keyed by system name. Answered on read and carrying no query parameter of its own — a jsonb field is compared as a WHOLE document, so a filter over part of one is refused. Look the position up by \`external_id\` and read this off the answer.`)
  .option(`--image <image>`, `The article image at the time the position was saved, as a URL or a path — a snapshot like \`name\`, and nothing here refreshes it. It rides into the cart line's snapshot, because a cart line has no column for it.`)
  .option(`--metadata <metadata>`, `Free-form data the tenant keeps on the position. Never read by this app; it is never copied into a cart line. A write replaces the whole document rather than merging into it.`)
  .option(`--name <name>`, `The article name AS IT WAS when the position was saved. A snapshot on purpose: the list is the buyer's own record, so a renamed or withdrawn article still reads the way they wrote it down.`)
  .option(`--position <position>`, `Sort order within the list, ascending — the order the positions collection returns by default and the order the cart conversion hands the lines over in. Neither dense nor unique: an add with no \`position\` of its own takes the list's current position COUNT, so removing a position from the middle and adding another leaves two rows sharing a number. A bulk replace assigns the array index the same way, so it renumbers only the positions it is not given explicitly.`, parseInteger)
  .option(`--position-texts <position-texts>`, `Per-position notes the buyer wrote — an engraving, a delivery instruction, a reference for the picker. An ARRAY OF STRINGS, one entry per line; a single string is accepted on a write and stored as a one-line array, anything else is a 400. The cart conversion carries the array in the line snapshot.`)
  .option(`--price <price>`, `The price when saved — what the buyer saw when they saved the position, in whatever way the catalogue quoted it. Informational only and never binding: the cart conversion prices every line through the prices app at the current price, and carries this one in the line snapshot as \`saved_price\`. A line the prices app cannot price is left out rather than sent at this price.`, parseNumber)
  .option(`--product-id <product-id>`, `The catalogue product this position stands for. One of \`product_id\` / \`sku\` must be set (the database enforces it); this is the identity the products app answers to, and the one \`reject_unknown_articles\` and the cart conversion check against.`)
  .option(`--quantity <quantity>`, `How much of the article the list holds. Greater than zero — the database refuses the rest — and fractional to three decimals, because a B2B position may be 2.5 metres or 0.75 kilos.`, parseNumber)
  .option(`--sku <sku>`, `The article number as the catalogue knows it — the alternative identity to \`product_id\`, and the one an ERP integration usually joins on.`)
  .option(`--source-data <source-data>`, `What the source said about this row, kept as it said it: \`{"system": …, "etag": …, "raw": {…}}\`. The \`etag\` is what a write-back has to send back in \`If-Match\`, and there is nowhere else to keep it between two runs. \`raw\` holds the source fields this app does not model, so an edit here does not silently throw them away.`)
  .option(`--source-synced-at <source-synced-at>`, `When this row was last confirmed against its source. A delta run asks the source for what changed since it, and an operator reads it to see that a feed has gone quiet. An edit made HERE does not touch it — it records when the source was last seen, not when the row changed.`)
  .option(`--subcategory-slug <subcategory-slug>`, `The catalogue subcategory, as a slug. Same purpose as \`category_slug\`, one level down.`)
  .option(`--tax-rate <tax-rate>`, `The VAT rate that applied when the position was saved, as a PERCENT (19 = 19 %). Four decimals so a rate like 8.25 % survives; carts and orders document the same field the same way. Informational like \`price\`: the cart line always takes the rate the prices app quotes, and carries this one in its snapshot as \`saved_tax_rate\`; where the prices app cannot tax the call, the conversion is refused rather than falling back to it.`, parseNumber)
  .option(`--unit <unit>`, `The unit \`quantity\` counts in, in the tenant's own words. Deliberately open text and deliberately NOT a vocabulary: a B2B catalogue units in pieces, metres, kilos, rolls and pallets, and any closed list published here would be a guess.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { listId, id, categorySlug, costCenterId, currency, customSku, externalId, externalRefs, image, metadata, name, position, positionTexts, price, productId, quantity, sku, sourceData, sourceSyncedAt, subcategorySlug, taxRate, unit, idempotencyKey } = await promptForMissing(
          _options,
          itemsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orderlists\/{list_id}\/items\/{id}".replace("{list_id}", encodeURIComponent(simpleValue(listId, false, false))).replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (categorySlug !== undefined) {
          _payload["category_slug"] = categorySlug;
        }
        if (costCenterId !== undefined) {
          _payload["cost_center_id"] = costCenterId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (customSku !== undefined) {
          _payload["custom_sku"] = customSku;
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (image !== undefined) {
          _payload["image"] = image;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (positionTexts !== undefined) {
          _payload["position_texts"] = resolveLooseParam(positionTexts);
        }
        if (price !== undefined) {
          _payload["price"] = price;
        }
        if (productId !== undefined) {
          _payload["product_id"] = productId;
        }
        if (quantity !== undefined) {
          _payload["quantity"] = quantity;
        }
        if (sku !== undefined) {
          _payload["sku"] = sku;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (subcategorySlug !== undefined) {
          _payload["subcategory_slug"] = subcategorySlug;
        }
        if (taxRate !== undefined) {
          _payload["tax_rate"] = taxRate;
        }
        if (unit !== undefined) {
          _payload["unit"] = unit;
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
registerPromptSpecs(orderlists.commands.at(-1)!, itemsUpdateSpecs, { method: "put" });
