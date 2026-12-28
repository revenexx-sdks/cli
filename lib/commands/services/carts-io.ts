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

export const cartsIo = commandGroup("carts-io")
  .description(
    commandDescriptions["cartsIo"] ??
      `Moving carts in and out as JSON, CSV or Excel — the bulk data plane, which a storefront checkout never touches. An import/export profile (Baseline-IO-compatible) declares which direction it runs in, whether it carries whole carts or bare lines, the format, how the external columns are named, and what an import does with the lines a target cart already has; six templates ship with the app and are seeded idempotently by name. The two routes that actually move data are here as well: export one cart through an export profile or ad hoc, and import a payload into a new cart or an existing one. A profile only ever runs in the direction it declares — handing an import profile to the export route is a 400.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const exportAllSpecs: PromptSpec[] = [
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "Only the carts this contact owns.", type: "string", required: false },
  { key: "createdFrom", option: "--created-from <created-from>", name: "created_from", description: "Only carts opened at or after this ISO date or timestamp.", type: "string", required: false },
  { key: "createdTo", option: "--created-to <created-to>", name: "created_to", description: "Only carts opened at or before this ISO date or timestamp. A bare date includes the whole day.", type: "string", required: false },
  { key: "cursor", option: "--cursor <cursor>", name: "cursor", description: "The `next_cursor` the previous page answered. Omit it for the first page.", type: "string", required: false },
  { key: "format", option: "--format <format>", name: "format", description: "Format when no profile_id is sent. Default 'json'.", type: "string", required: false, enum: ["json","csv","xlsx"] },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Carts scanned per call. Default 50.", type: "integer", required: false },
  { key: "market", option: "--market <market>", name: "market", description: "Only carts assigned to this market, by its code (case does not matter). A cart in no market is left out.", type: "string", required: false },
  { key: "profileId", option: "--profile-id <profile-id>", name: "profile_id", description: "The export profile every cart runs through — one of the ids `GET /carts/io/profiles?direction=export&active=true` lists, the same profile carts.export takes. Omit it for the canonical shape in `format`.", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", description: "Only carts in these states — one status, an array, or a comma-separated list. An unknown status is a 400.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
cartsIo
  .command(`export-all`)
  .description(`Renders every cart a filter selects, through one export profile, a page at a time. Each cart's document is exactly what carts.export answers for it through the same profile — as JSON \`{carts: [{cart, items}, …]}\`, every element importable on its own through carts.import; as CSV the lines of every cart under one header, each row led by \`cart_id\`. Owner, status, a creation-date range and a market narrow the selection; \`filter\` echoes what was applied. The call never answers "all": it scans at most \`limit\` carts in id order and hands back \`next_cursor\` until the scan is through. Because the end of the date range and the market are held against each scanned cart, a page can carry fewer carts than \`limit\`, even none, and still have a next one — keep calling until \`next_cursor\` is null. Nothing is stored and nothing about any cart changes.`)
  .alias("carts-export-all")
  .option(`--contact-id <contact-id>`, `Only the carts this contact owns.`)
  .option(`--created-from <created-from>`, `Only carts opened at or after this ISO date or timestamp.`)
  .option(`--created-to <created-to>`, `Only carts opened at or before this ISO date or timestamp. A bare date includes the whole day.`)
  .option(`--cursor <cursor>`, `The \`next_cursor\` the previous page answered. Omit it for the first page.`)
  .option(`--format <format>`, `Format when no profile_id is sent. Default 'json'.`)
  .option(`--limit <limit>`, `Carts scanned per call. Default 50.`, parseInteger)
  .option(`--market <market>`, `Only carts assigned to this market, by its code (case does not matter). A cart in no market is left out.`)
  .option(`--profile-id <profile-id>`, `The export profile every cart runs through — one of the ids \`GET /carts/io/profiles?direction=export&active=true\` lists, the same profile carts.export takes. Omit it for the canonical shape in \`format\`.`)
  .option(`--status <status>`, `Only carts in these states — one status, an array, or a comma-separated list. An unknown status is a 400.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { contactId, createdFrom, createdTo, cursor, format, limit, market, profileId, status, idempotencyKey } = await promptForMissing(
          _options,
          exportAllSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/carts\/export";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (createdFrom !== undefined) {
          _payload["created_from"] = createdFrom;
        }
        if (createdTo !== undefined) {
          _payload["created_to"] = createdTo;
        }
        if (cursor !== undefined) {
          _payload["cursor"] = cursor;
        }
        if (format !== undefined) {
          _payload["format"] = format;
        }
        if (limit !== undefined) {
          _payload["limit"] = limit;
        }
        if (market !== undefined) {
          _payload["market"] = market;
        }
        if (profileId !== undefined) {
          _payload["profile_id"] = profileId;
        }
        if (status !== undefined) {
          _payload["status"] = resolveLooseParam(status);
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
registerPromptSpecs(cartsIo.commands.at(-1)!, exportAllSpecs, { method: "post" });
const importSpecs: PromptSpec[] = [
  { key: "sessionKey", option: "--session-key <session-key>", name: "session_key", description: "For a call acting for a contact: the session key of a cart owned by no contact — a guest's, or a punchout visit's pSid. Such a cart answers 404 to a buyer who does not present its key. A contact's cart is never reached by a key. Ignored on a call acting for no contact.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "Owner of the cart this import creates. Ignored when target_cart_id is sent.", type: "string", required: false },
  { key: "csvRows", option: "--csv-rows <csv-rows>", name: "csv", description: "The CSV rows, when that is easier than putting them in `payload`. First line is the header, and its names are the ones the profile's mapping expects (the bundled quick-order template reads sku, name, quantity, unit_price). Numbers are coerced; a JSON column survives as a JSON string.", type: "string", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "Name for the cart this import creates. A name in the payload's own `cart` block wins over it; without either the cart is called 'Imported cart'.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The owner's company, stored on the cart this import creates. Optional. Ignored when target_cart_id is sent. A call acting for a contact that names none is filled in with that contact's own, if it has one. From a buyer's app, naming another is a 400.", type: "string", required: false },
  { key: "payload", option: "--payload <payload>", name: "payload", description: "The import itself. As an object: `{ \"cart\": { name, status, currency, channel_id, metadata }, \"items\": [ … ] }` — the same document carts.export produces, so an export round-trips. As a string: that document as raw JSON, or CSV rows when the profile is a csv one. A line with neither `name` nor `sku` is dropped, and a payload that leaves no line at all is a 400.", type: "object", required: false },
  { key: "profileId", option: "--profile-id <profile-id>", name: "profile_id", description: "The import profile to run — one of the ids `GET /carts/io/profiles?direction=import&active=true` lists. Omit it for an ad-hoc import: the payload is then read in the canonical shape, and as CSV if `csv` is what carried it.", type: "string", required: false },
  { key: "sessionKeyBody", option: "--session-key-body <session-key-body>", name: "session_key_body", description: "Guest owner of the cart this import creates — the storefront's own session key. Ignored when target_cart_id is sent.", type: "string", required: false },
  { key: "targetCartId", option: "--target-cart-id <target-cart-id>", name: "target_cart_id", description: "An existing ACTIVE cart to import into. The lines are added to it (merging identical product lines), unless the profile says `apply_mode: replace`, which clears it first. Without this a new cart is created and an owner is required.", type: "string", required: false },
  { key: "xlsx", option: "--xlsx <xlsx>", name: "xlsx", description: "An Excel workbook (.xlsx), base64-encoded — read when the profile is an xlsx one, or ad hoc when no profile is named. The first sheet is read: its first non-empty row is the header, named as the profile's mapping expects (the bundled template reads sku, name, quantity, unit_price); empty rows are skipped, number cells stay numbers and date cells become ISO dates. A file that is not an .xlsx workbook, or cannot be opened, is a 400 `invalid_xlsx`.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
cartsIo
  .command(`import`)
  .description(`Reads a payload of lines into a cart — the bulk-order path a buyer pastes a spreadsheet into. With \`target_cart_id\` the lines land in that cart, which must be active, and the profile's \`apply_mode\` decides what happens to the lines already there: 'replace' clears them first, 'insert' and 'append' both add. Without a target a new cart is created, and an OWNER is then required — \`contact_id\` or \`session_key\` — because a cart with neither cannot exist; the new cart belongs to the market \`X-Revenexx-Market\` names, as carts.create decides it. \`profile_id\` names an IMPORT profile; without one the payload is read ad hoc, as Excel when \`xlsx\` is present, as CSV when \`csv\` is present and as JSON otherwise. The lines fold into identical product lines exactly as carts.items.create does, so \`imported_lines\` counts the lines READ and the cart may have gained fewer rows than that. A payload that parses to no line at all is a 400 rather than a quiet no-op. An import by a BUYER'S APP is priced as a whole before a line is cleared or a cart is opened, one line per article, and taken whole or not at all; the document's \`channel_id\` is not read.`)
  .alias("carts-import")
  .option(`--session-key <session-key>`, `For a call acting for a contact: the session key of a cart owned by no contact — a guest's, or a punchout visit's pSid. Such a cart answers 404 to a buyer who does not present its key. A contact's cart is never reached by a key. Ignored on a call acting for no contact.`)
  .option(`--contact-id <contact-id>`, `Owner of the cart this import creates. Ignored when target_cart_id is sent.`)
  .option(`--csv-rows <csv-rows>`, `The CSV rows, when that is easier than putting them in \`payload\`. First line is the header, and its names are the ones the profile's mapping expects (the bundled quick-order template reads sku, name, quantity, unit_price). Numbers are coerced; a JSON column survives as a JSON string.`)
  .option(`--name <name>`, `Name for the cart this import creates. A name in the payload's own \`cart\` block wins over it; without either the cart is called 'Imported cart'.`)
  .option(`--organization-id <organization-id>`, `The owner's company, stored on the cart this import creates. Optional. Ignored when target_cart_id is sent. A call acting for a contact that names none is filled in with that contact's own, if it has one. From a buyer's app, naming another is a 400.`)
  .option(`--payload <payload>`, `The import itself. As an object: \`{ "cart": { name, status, currency, channel_id, metadata }, "items": [ … ] }\` — the same document carts.export produces, so an export round-trips. As a string: that document as raw JSON, or CSV rows when the profile is a csv one. A line with neither \`name\` nor \`sku\` is dropped, and a payload that leaves no line at all is a 400.`)
  .option(`--profile-id <profile-id>`, `The import profile to run — one of the ids \`GET /carts/io/profiles?direction=import&active=true\` lists. Omit it for an ad-hoc import: the payload is then read in the canonical shape, and as CSV if \`csv\` is what carried it.`)
  .option(`--session-key-body <session-key-body>`, `Guest owner of the cart this import creates — the storefront's own session key. Ignored when target_cart_id is sent.`)
  .option(`--target-cart-id <target-cart-id>`, `An existing ACTIVE cart to import into. The lines are added to it (merging identical product lines), unless the profile says \`apply_mode: replace\`, which clears it first. Without this a new cart is created and an owner is required.`)
  .option(`--xlsx <xlsx>`, `An Excel workbook (.xlsx), base64-encoded — read when the profile is an xlsx one, or ad hoc when no profile is named. The first sheet is read: its first non-empty row is the header, named as the profile's mapping expects (the bundled template reads sku, name, quantity, unit_price); empty rows are skipped, number cells stay numbers and date cells become ISO dates. A file that is not an .xlsx workbook, or cannot be opened, is a 400 \`invalid_xlsx\`.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { sessionKey, contactId, csvRows, name, organizationId, payload, profileId, sessionKeyBody, targetCartId, xlsx, idempotencyKey } = await promptForMissing(
          _options,
          importSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/carts\/import";
        const _query: QueryPair[] = [];
        if (sessionKey !== undefined) {
          appendQuery(_query, "session_key", sessionKey, "form", true, false);
        }
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (csvRows !== undefined) {
          _payload["csv"] = csvRows;
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (payload !== undefined) {
          _payload["payload"] = resolveLooseParam(payload);
        }
        if (profileId !== undefined) {
          _payload["profile_id"] = profileId;
        }
        if (sessionKeyBody !== undefined) {
          _payload["session_key"] = sessionKeyBody;
        }
        if (targetCartId !== undefined) {
          _payload["target_cart_id"] = targetCartId;
        }
        if (xlsx !== undefined) {
          _payload["xlsx"] = xlsx;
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
registerPromptSpecs(cartsIo.commands.at(-1)!, importSpecs, { method: "post" });
const fieldsSpecs: PromptSpec[] = [
  { key: "entity", option: "--entity <entity>", name: "entity", description: "The profile's entity. Default 'carts'.", type: "string", required: false, enum: ["carts","cart_items"] },
  { key: "role", option: "--role <role>", name: "role", description: "'column' (default) for every mappable field, 'key' for the match keys only.", type: "string", required: false, enum: ["column","key"] },
];
cartsIo
  .command(`fields`)
  .description(`The fields an import/export profile's column mapping can name, for one entity — what a mapping editor offers as \`mapping.columns[].from\` instead of a free text box, each with its name and a label to show. A line profile (\`entity=cart_items\`) maps the line fields; a whole-cart profile (\`entity=carts\`, the default) maps the cart's own fields and its lines', because one mapping renames both. \`role=key\` answers only the fields a line is recognised by — the candidates for \`mapping.keys\`. The answer is the same for every tenant and changes only with the app.`)
  .option(`--entity <entity>`, `The profile's entity. Default 'carts'.`)
  .option(`--role <role>`, `'column' (default) for every mappable field, 'key' for the match keys only.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { entity, role } = await promptForMissing(
          _options,
          fieldsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/carts\/io\/fields";
        const _query: QueryPair[] = [];
        if (entity !== undefined) {
          appendQuery(_query, "entity", entity, "form", true, false);
        }
        if (role !== undefined) {
          appendQuery(_query, "role", role, "form", true, false);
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
registerPromptSpecs(cartsIo.commands.at(-1)!, fieldsSpecs, { method: "get" });
const profilesListSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "One profile, in list form.", type: "string", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "Exact profile name — how the bundled templates are addressed, since they are identified by name.", type: "string", required: false },
  { key: "direction", option: "--direction <direction>", name: "direction", description: "Import or export profiles. `?direction=export` is how a client offers exactly the profiles carts.export will accept — the other half is a 400.", type: "string", required: false, enum: ["import","export"] },
  { key: "entity", option: "--entity <entity>", name: "entity", description: "Profiles that carry whole carts, or profiles that carry lines.", type: "string", required: false, enum: ["carts","cart_items"] },
  { key: "format", option: "--format <format>", name: "format", description: "JSON, CSV or Excel (xlsx) profiles.", type: "string", required: false, enum: ["json","csv","xlsx"] },
  { key: "applyMode", option: "--apply-mode <apply-mode>", name: "apply_mode", description: "Profiles that replace a target cart's lines, as against those that add to them.", type: "string", required: false, enum: ["insert","append","replace"] },
  { key: "isTemplate", option: "--is-template <is-template>", name: "is_template", description: "The six bundled templates, or everything a merchant wrote.", type: "boolean", required: false },
  { key: "active", option: "--active <active>", name: "active", description: "Active or switched-off profiles. `?active=true` is what a picker lists, so a switched-off profile is not offered.", type: "boolean", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Exact instant, not a range.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "Exact instant, not a range.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. Anything else is refused with 400.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
cartsIo
  .command(`profiles-list`)
  .description(`The filters are what make this list usable: \`?direction=export\` is how a client offers the profiles that carts.export will accept, \`?is_template=true\` separates the six bundled templates from what a merchant wrote, and \`?active=true\` leaves out what a merchant switched off — a picker sends both \`direction\` and \`active\`. An unknown column is dropped rather than refused — \`filter\` echoes what was understood.`)
  .option(`--id <id>`, `One profile, in list form.`)
  .option(`--name <name>`, `Exact profile name — how the bundled templates are addressed, since they are identified by name.`)
  .option(`--direction <direction>`, `Import or export profiles. \`?direction=export\` is how a client offers exactly the profiles carts.export will accept — the other half is a 400.`)
  .option(`--entity <entity>`, `Profiles that carry whole carts, or profiles that carry lines.`)
  .option(`--format <format>`, `JSON, CSV or Excel (xlsx) profiles.`)
  .option(`--apply-mode <apply-mode>`, `Profiles that replace a target cart's lines, as against those that add to them.`)
  .option(
    `--is-template [value]`,
    `The six bundled templates, or everything a merchant wrote.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--active [value]`,
    `Active or switched-off profiles. \`?active=true\` is what a picker lists, so a switched-off profile is not offered.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--created-at <created-at>`, `Exact instant, not a range.`)
  .option(`--updated-at <updated-at>`, `Exact instant, not a range.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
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
        const { id, name, direction, entity, format, applyMode, isTemplate, active, createdAt, updatedAt, limit, offset, order, filter } = await promptForMissing(
          _options,
          profilesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/carts\/io\/profiles";
        const _query: QueryPair[] = [];
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (name !== undefined) {
          appendQuery(_query, "name", name, "form", true, false);
        }
        if (direction !== undefined) {
          appendQuery(_query, "direction", direction, "form", true, false);
        }
        if (entity !== undefined) {
          appendQuery(_query, "entity", entity, "form", true, false);
        }
        if (format !== undefined) {
          appendQuery(_query, "format", format, "form", true, false);
        }
        if (applyMode !== undefined) {
          appendQuery(_query, "apply_mode", applyMode, "form", true, false);
        }
        if (isTemplate !== undefined) {
          appendQuery(_query, "is_template", isTemplate, "form", true, false);
        }
        if (active !== undefined) {
          appendQuery(_query, "active", active, "form", true, false);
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
registerPromptSpecs(cartsIo.commands.at(-1)!, profilesListSpecs, { method: "get" });
const profilesCreateSpecs: PromptSpec[] = [
  { key: "direction", option: "--direction <direction>", name: "direction", description: "Which way this profile runs. A profile only ever runs in the direction it declares: handing an import profile to carts.export is a 400, and the other way round.", type: "string", required: true, enum: ["import","export"] },
  { key: "name", option: "--name <name>", name: "name", description: "What a merchant picks this profile by. Unique within the tenant — reusing a name is a 409.", type: "string", required: true },
  { key: "active", option: "--active <active>", name: "active", description: "Whether this profile is offered and runs. Default true. False switches it off: the pickers leave it out and a run through it is a 422 'profile_inactive'. A bundled template can be switched off too.", type: "boolean", required: false },
  { key: "applyMode", option: "--apply-mode <apply-mode>", name: "apply_mode", description: "What an import does with the lines the target cart already has: 'replace' clears them first, 'insert' and 'append' both add and behave identically today. Read only when the import names a target_cart_id. Default 'insert'.", type: "string", required: false, enum: ["insert","append","replace"] },
  { key: "entity", option: "--entity <entity>", name: "entity", description: "What the profile carries: whole carts (the `{cart, items}` document) or bare cart lines. Default 'carts'.", type: "string", required: false, enum: ["carts","cart_items"] },
  { key: "format", option: "--format <format>", name: "format", description: "The wire format. 'json' is the canonical, re-importable document; 'csv' and 'xlsx' (an Excel workbook, base64 in the JSON body) are the spreadsheet forms, and only line fields survive them. Default 'json'.", type: "string", required: false, enum: ["json","csv","xlsx"] },
  { key: "isTemplate", option: "--is-template <is-template>", name: "is_template", description: "One of the bundled templates. Set by carts.io.profiles.defaults; a profile a merchant writes is not one.", type: "boolean", required: false },
  { key: "mapping", option: "--mapping <mapping>", name: "mapping", description: "Baseline-IO-compatible column mapping. An empty object (or null) is identity: the full canonical shape, every field under its own name.", type: "object", required: false },
  { key: "options", option: "--options <options>", name: "options", description: "Free-form options carried with the profile. The six bundled templates put one human sentence under `description` and nothing else; no other key is read by this app, so anything a merchant needs alongside a profile can live here.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
cartsIo
  .command(`profiles-create`)
  .description(`Defines a new import/export profile. Two fields are required and have no default — \`name\`, which must be unique within the tenant, and \`direction\`, which fixes the one way this profile will ever run. Everything else defaults to the common case: whole carts, JSON, \`apply_mode\` 'insert', not a template. The uniqueness of the name is a unique index rather than a check in this app, so a reused name is a 409 no matter which route wrote the other one, including the six bundled templates. The shape is Baseline-IO-compatible, so a mapping written for another app's import reads the same way here. Creating a profile does not move any data: carts.export and carts.import are what execute one, and each refuses a profile pointed the wrong way.`)
  .option(`--direction <direction>`, `Which way this profile runs. A profile only ever runs in the direction it declares: handing an import profile to carts.export is a 400, and the other way round.`)
  .option(`--name <name>`, `What a merchant picks this profile by. Unique within the tenant — reusing a name is a 409.`)
  .option(
    `--active [value]`,
    `Whether this profile is offered and runs. Default true. False switches it off: the pickers leave it out and a run through it is a 422 'profile_inactive'. A bundled template can be switched off too.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--apply-mode <apply-mode>`, `What an import does with the lines the target cart already has: 'replace' clears them first, 'insert' and 'append' both add and behave identically today. Read only when the import names a target_cart_id. Default 'insert'.`)
  .option(`--entity <entity>`, `What the profile carries: whole carts (the \`{cart, items}\` document) or bare cart lines. Default 'carts'.`)
  .option(`--format <format>`, `The wire format. 'json' is the canonical, re-importable document; 'csv' and 'xlsx' (an Excel workbook, base64 in the JSON body) are the spreadsheet forms, and only line fields survive them. Default 'json'.`)
  .option(
    `--is-template [value]`,
    `One of the bundled templates. Set by carts.io.profiles.defaults; a profile a merchant writes is not one.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--mapping <mapping>`, `Baseline-IO-compatible column mapping. An empty object (or null) is identity: the full canonical shape, every field under its own name.`)
  .option(`--options <options>`, `Free-form options carried with the profile. The six bundled templates put one human sentence under \`description\` and nothing else; no other key is read by this app, so anything a merchant needs alongside a profile can live here.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { direction, name, active, applyMode, entity, format, isTemplate, mapping, options, idempotencyKey } = await promptForMissing(
          _options,
          profilesCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/carts\/io\/profiles";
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
        if (applyMode !== undefined) {
          _payload["apply_mode"] = applyMode;
        }
        if (direction !== undefined) {
          _payload["direction"] = direction;
        }
        if (entity !== undefined) {
          _payload["entity"] = entity;
        }
        if (format !== undefined) {
          _payload["format"] = format;
        }
        if (isTemplate !== undefined) {
          _payload["is_template"] = isTemplate;
        }
        if (mapping !== undefined) {
          _payload["mapping"] = resolveBodyParam(mapping);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (options !== undefined) {
          _payload["options"] = resolveBodyParam(options);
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
registerPromptSpecs(cartsIo.commands.at(-1)!, profilesCreateSpecs, { method: "post" });
const profilesDefaultsSpecs: PromptSpec[] = [
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
cartsIo
  .command(`profiles-defaults`)
  .description(`Seeds the 6 bundled templates and reports which of them it had to create — the call that gives a fresh tenant something to export through before anybody has written a profile. Idempotent and matched by NAME, so a second call answers with everything under 'existing' and writes nothing, and a template a merchant has edited is left exactly as they left it rather than reset. It also runs by itself on app.installed; call it by hand where that event cannot be relied on, and after deleting a template to get it back.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { idempotencyKey } = await promptForMissing(
          _options,
          profilesDefaultsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/carts\/io\/profiles\/defaults";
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
registerPromptSpecs(cartsIo.commands.at(-1)!, profilesDefaultsSpecs, { method: "post" });
const profilesDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The import/export profile, by its id — one of the ids `GET /carts/io/profiles` lists.", type: "string", required: true, resource: { listPath: "/carts/io/profiles", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
cartsIo
  .command(`profiles-delete`)
  .description(`Removes a profile. Nothing in this app points at one — no cart and no line stores the profile it was imported through — so no foreign key holds the delete up and nothing is orphaned by it; what breaks is the caller still holding that \`profile_id\`, which answers 404 on its next run. Deleting one of the six bundled templates is not permanent either: the next carts.io.profiles.defaults, and the next install of this app, seeds it again by name, in the shape it ships with rather than the shape a merchant had edited it into.`)
  .option(`--id <id>`, `The import/export profile, by its id — one of the ids \`GET /carts/io/profiles\` lists.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          profilesDeleteSpecs,
          _command,
        );
        await confirmDestructive(`carts-io profiles-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/carts\/io\/profiles\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(cartsIo.commands.at(-1)!, profilesDeleteSpecs, { method: "delete", destructive: true });
const profilesGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The import/export profile, by its id — one of the ids `GET /carts/io/profiles` lists.", type: "string", required: true, resource: { listPath: "/carts/io/profiles", hasLimit: true } },
];
cartsIo
  .command(`profiles-get`)
  .description(`One profile by id — the id carts.export and carts.import name in \`profile_id\`. Read it to see what a run will do before starting one: \`direction\`, because a profile only ever runs the way it declares; \`entity\`, whole carts or bare lines; \`format\`, where json round-trips and csv and xlsx carry line fields only; \`mapping\`, what the external columns are called; and \`apply_mode\`, which decides what an import does with the lines a target cart already has. \`is_template\` says whether this is one of the six the app ships with or something a merchant wrote, and \`active\` whether it runs at all. Reading a profile runs nothing and changes nothing.`)
  .option(`--id <id>`, `The import/export profile, by its id — one of the ids \`GET /carts/io/profiles\` lists.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          profilesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/carts\/io\/profiles\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(cartsIo.commands.at(-1)!, profilesGetSpecs, { method: "get" });
const profilesUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The import/export profile, by its id — one of the ids `GET /carts/io/profiles` lists.", type: "string", required: true, resource: { listPath: "/carts/io/profiles", hasLimit: true } },
  { key: "active", option: "--active <active>", name: "active", description: "Whether this profile is offered and runs. Default true. False switches it off: the pickers leave it out and a run through it is a 422 'profile_inactive'. A bundled template can be switched off too.", type: "boolean", required: false },
  { key: "applyMode", option: "--apply-mode <apply-mode>", name: "apply_mode", description: "What an import does with the lines the target cart already has: 'replace' clears them first, 'insert' and 'append' both add and behave identically today. Read only when the import names a target_cart_id. Default 'insert'.", type: "string", required: false, enum: ["insert","append","replace"] },
  { key: "direction", option: "--direction <direction>", name: "direction", description: "Which way this profile runs. A profile only ever runs in the direction it declares: handing an import profile to carts.export is a 400, and the other way round.", type: "string", required: false, enum: ["import","export"] },
  { key: "entity", option: "--entity <entity>", name: "entity", description: "What the profile carries: whole carts (the `{cart, items}` document) or bare cart lines. Default 'carts'.", type: "string", required: false, enum: ["carts","cart_items"] },
  { key: "format", option: "--format <format>", name: "format", description: "The wire format. 'json' is the canonical, re-importable document; 'csv' and 'xlsx' (an Excel workbook, base64 in the JSON body) are the spreadsheet forms, and only line fields survive them. Default 'json'.", type: "string", required: false, enum: ["json","csv","xlsx"] },
  { key: "isTemplate", option: "--is-template <is-template>", name: "is_template", description: "One of the bundled templates. Set by carts.io.profiles.defaults; a profile a merchant writes is not one.", type: "boolean", required: false },
  { key: "mapping", option: "--mapping <mapping>", name: "mapping", description: "Baseline-IO-compatible column mapping. An empty object (or null) is identity: the full canonical shape, every field under its own name.", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "What a merchant picks this profile by. Unique within the tenant — reusing a name is a 409.", type: "string", required: false },
  { key: "options", option: "--options <options>", name: "options", description: "Free-form options carried with the profile. The six bundled templates put one human sentence under `description` and nothing else; no other key is read by this app, so anything a merchant needs alongside a profile can live here.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
cartsIo
  .command(`profiles-update`)
  .description(`Edits a profile in place, the six bundled templates included — seeding matches on name and never rewrites what it finds, so an edit made here survives every later call to carts.io.profiles.defaults and every reinstall of the app. The name stays unique in the tenant, so renaming onto another profile's name is a 409, and a payload carrying no updatable field answers 400 rather than storing nothing quietly. Runs that already happened are unaffected: a profile is read at the moment carts.export or carts.import executes and nothing is kept pointing back at it, so changing a mapping changes the next run and no earlier one. \`active: false\` switches a profile off, a bundled template as much as one a merchant wrote: it is no longer offered and a run through it is refused, until it is switched back on.`)
  .option(`--id <id>`, `The import/export profile, by its id — one of the ids \`GET /carts/io/profiles\` lists.`)
  .option(
    `--active [value]`,
    `Whether this profile is offered and runs. Default true. False switches it off: the pickers leave it out and a run through it is a 422 'profile_inactive'. A bundled template can be switched off too.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--apply-mode <apply-mode>`, `What an import does with the lines the target cart already has: 'replace' clears them first, 'insert' and 'append' both add and behave identically today. Read only when the import names a target_cart_id. Default 'insert'.`)
  .option(`--direction <direction>`, `Which way this profile runs. A profile only ever runs in the direction it declares: handing an import profile to carts.export is a 400, and the other way round.`)
  .option(`--entity <entity>`, `What the profile carries: whole carts (the \`{cart, items}\` document) or bare cart lines. Default 'carts'.`)
  .option(`--format <format>`, `The wire format. 'json' is the canonical, re-importable document; 'csv' and 'xlsx' (an Excel workbook, base64 in the JSON body) are the spreadsheet forms, and only line fields survive them. Default 'json'.`)
  .option(
    `--is-template [value]`,
    `One of the bundled templates. Set by carts.io.profiles.defaults; a profile a merchant writes is not one.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--mapping <mapping>`, `Baseline-IO-compatible column mapping. An empty object (or null) is identity: the full canonical shape, every field under its own name.`)
  .option(`--name <name>`, `What a merchant picks this profile by. Unique within the tenant — reusing a name is a 409.`)
  .option(`--options <options>`, `Free-form options carried with the profile. The six bundled templates put one human sentence under \`description\` and nothing else; no other key is read by this app, so anything a merchant needs alongside a profile can live here.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, applyMode, direction, entity, format, isTemplate, mapping, name, options, idempotencyKey } = await promptForMissing(
          _options,
          profilesUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/carts\/io\/profiles\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
        if (applyMode !== undefined) {
          _payload["apply_mode"] = applyMode;
        }
        if (direction !== undefined) {
          _payload["direction"] = direction;
        }
        if (entity !== undefined) {
          _payload["entity"] = entity;
        }
        if (format !== undefined) {
          _payload["format"] = format;
        }
        if (isTemplate !== undefined) {
          _payload["is_template"] = isTemplate;
        }
        if (mapping !== undefined) {
          _payload["mapping"] = resolveBodyParam(mapping);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (options !== undefined) {
          _payload["options"] = resolveBodyParam(options);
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
registerPromptSpecs(cartsIo.commands.at(-1)!, profilesUpdateSpecs, { method: "put" });
const profilesCopySpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The import/export profile, by its id — one of the ids `GET /carts/io/profiles` lists.", type: "string", required: true, resource: { listPath: "/carts/io/profiles", hasLimit: true } },
  { key: "name", option: "--name <name>", name: "name", description: "The name the copy is stored under. Unique within the tenant, so it cannot be the source's own name or any other profile's.", type: "string", required: true },
  { key: "parts", option: "--parts [parts...]", name: "parts", description: "Accepted for the Cockpit's copy dialog, which always sends it. A profile is copied whole.", type: "array", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
cartsIo
  .command(`profiles-copy`)
  .description(`Creates a new profile from an existing one under a new \`name\` — how a merchant changes one of the bundled templates without touching the template itself. The copy takes the source's \`direction\`, \`entity\`, \`format\`, \`apply_mode\`, \`mapping\`, \`options\` and \`active\`, and is never a template, whatever the source was. The name is unique within the tenant, so a missing name is a 400 and one another profile holds is a 409; neither writes anything. The source is left as it was, and the copy starts without a market assignment.`)
  .option(`--id <id>`, `The import/export profile, by its id — one of the ids \`GET /carts/io/profiles\` lists.`)
  .option(`--name <name>`, `The name the copy is stored under. Unique within the tenant, so it cannot be the source's own name or any other profile's.`)
  .option(`--parts [parts...]`, `Accepted for the Cockpit's copy dialog, which always sends it. A profile is copied whole.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, name, parts, idempotencyKey } = await promptForMissing(
          _options,
          profilesCopySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/carts\/io\/profiles\/{id}\/copy".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (parts !== undefined) {
          _payload["parts"] = parts;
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
registerPromptSpecs(cartsIo.commands.at(-1)!, profilesCopySpecs, { method: "post" });
const exportSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The cart, by its id — the `id` every cart answer carries. A uuid: the data plane casts the segment, so a code or a slug is refused before the cart is looked up.", type: "string", required: true },
  { key: "sessionKey", option: "--session-key <session-key>", name: "session_key", description: "For a call acting for a contact: the session key of a cart owned by no contact — a guest's, or a punchout visit's pSid. Such a cart answers 404 to a buyer who does not present its key. A contact's cart is never reached by a key. Ignored on a call acting for no contact.", type: "string", required: false },
  { key: "format", option: "--format <format>", name: "format", description: "Format of an ad-hoc export, read only when no profile_id is sent. 'json' returns the whole `{cart, items}` document, 'csv' the lines alone, 'xlsx' the lines as an Excel workbook (base64). Default 'json'.", type: "string", required: false, enum: ["json","csv","xlsx"] },
  { key: "profileId", option: "--profile-id <profile-id>", name: "profile_id", description: "The export profile to run — one of the ids `GET /carts/io/profiles?direction=export&active=true` lists. Omit it for an ad-hoc export in the canonical shape, which is what `format` is for.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
cartsIo
  .command(`export`)
  .description(`Renders one cart as a document somebody can take away. With \`profile_id\` the named EXPORT profile decides the format, the entity and the column names; handing it an import profile is a 400, because a profile only runs the way it declares. Without one the call runs ad hoc — JSON, unless \`format: 'csv'\` says otherwise. The JSON form is \`{cart: {…}, items: […]}\` and is exactly what carts.import takes back, so an export round-trips; the CSV form is the lines only, header first, and drops everything that lives on the cart rather than on a line. Nothing is stored and nothing about the cart changes — \`filename\` is a suggestion for a browser download, not a file this app keeps — and a cart of any status can be exported, including one already ordered.`)
  .alias("carts-export")
  .option(`--id <id>`, `The cart, by its id — the \`id\` every cart answer carries. A uuid: the data plane casts the segment, so a code or a slug is refused before the cart is looked up.`)
  .option(`--session-key <session-key>`, `For a call acting for a contact: the session key of a cart owned by no contact — a guest's, or a punchout visit's pSid. Such a cart answers 404 to a buyer who does not present its key. A contact's cart is never reached by a key. Ignored on a call acting for no contact.`)
  .option(`--format <format>`, `Format of an ad-hoc export, read only when no profile_id is sent. 'json' returns the whole \`{cart, items}\` document, 'csv' the lines alone, 'xlsx' the lines as an Excel workbook (base64). Default 'json'.`)
  .option(`--profile-id <profile-id>`, `The export profile to run — one of the ids \`GET /carts/io/profiles?direction=export&active=true\` lists. Omit it for an ad-hoc export in the canonical shape, which is what \`format\` is for.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, sessionKey, format, profileId, idempotencyKey } = await promptForMissing(
          _options,
          exportSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/carts\/{id}\/export".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        if (sessionKey !== undefined) {
          appendQuery(_query, "session_key", sessionKey, "form", true, false);
        }
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (format !== undefined) {
          _payload["format"] = format;
        }
        if (profileId !== undefined) {
          _payload["profile_id"] = profileId;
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
registerPromptSpecs(cartsIo.commands.at(-1)!, exportSpecs, { method: "post" });
