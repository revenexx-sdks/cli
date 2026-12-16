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

export const customersSegments = commandGroup("customers-segments")
  .description(
    commandDescriptions["customersSegments"] ??
      `Named groups of ORGANIZATIONS — never of people — built by hand, by rule, or both at once, plus the memberships that record which of the two a company came in by. The rule language is the one product categories use, evaluated over organization columns and settings AND over order behaviour (revenue, order count, average order value, days since the last order) read from this app's own metrics projection, because the orders app may not be joined. Rules are materialized rather than live: preview one before storing it, then recompute one segment or every segment that carries rules.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const segmentMembersListSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Filter to rows whose `id` is exactly this value. Primary key of the membership row.", type: "string", required: false },
  { key: "segmentId", option: "--segment-id <segment-id>", name: "segment_id", description: "Filter to one segment — its members.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "Filter to one company — the segments it belongs to. The same route answers both questions.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "Filter to rows whose `contact_id` is exactly this value. The member person, in a contact segment. Null in an organization segment.", type: "string", required: false },
  { key: "source", option: "--source <source>", name: "source", description: "Filter by how the membership came about. `manual` is the hand-picked set a recompute will never touch, `sync` the set an import from the owning system wrote, and `rule` the only one a recompute rewrites.", type: "string", required: false, enum: ["manual","rule","sync"] },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the organization joined the segment.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. Anything else is refused with 400.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
customersSegments
  .command(`segment-members-list`)
  .description(`One organization inside one segment, plus the record of how it got there: \`source: "manual"\` for a company somebody put in, \`source: "rule"\` for one the rule engine matched. That distinction is what lets a recompute rewrite its own rows and leave every hand-picked one alone. The membership rows themselves — the answer to "which companies are in this segment" (\`segment_id\`) and to "which segments is this company in" (\`organization_id\`). Paged with \`limit\`/\`offset\`/\`order\`.`)
  .alias("customers-segment-members-list")
  .option(`--id <id>`, `Filter to rows whose \`id\` is exactly this value. Primary key of the membership row.`)
  .option(`--segment-id <segment-id>`, `Filter to one segment — its members.`)
  .option(`--organization-id <organization-id>`, `Filter to one company — the segments it belongs to. The same route answers both questions.`)
  .option(`--contact-id <contact-id>`, `Filter to rows whose \`contact_id\` is exactly this value. The member person, in a contact segment. Null in an organization segment.`)
  .option(`--source <source>`, `Filter by how the membership came about. \`manual\` is the hand-picked set a recompute will never touch, \`sync\` the set an import from the owning system wrote, and \`rule\` the only one a recompute rewrites.`)
  .option(`--created-at <created-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the organization joined the segment.`)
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
        const { id, segmentId, organizationId, contactId, source, createdAt, limit, offset, order, filter } = await promptForMissing(
          _options,
          segmentMembersListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/segment_members";
        const _query: QueryPair[] = [];
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (segmentId !== undefined) {
          appendQuery(_query, "segment_id", segmentId, "form", true, false);
        }
        if (organizationId !== undefined) {
          appendQuery(_query, "organization_id", organizationId, "form", true, false);
        }
        if (contactId !== undefined) {
          appendQuery(_query, "contact_id", contactId, "form", true, false);
        }
        if (source !== undefined) {
          appendQuery(_query, "source", source, "form", true, false);
        }
        if (createdAt !== undefined) {
          appendQuery(_query, "created_at", createdAt, "form", true, false);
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
registerPromptSpecs(customersSegments.commands.at(-1)!, segmentMembersListSpecs, { method: "get" });
const segmentMembersCreateSpecs: PromptSpec[] = [
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The member company. Segments group companies, never people — a person is reached through their organization.", type: "string", required: true },
  { key: "segmentId", option: "--segment-id <segment-id>", name: "segment_id", description: "The segment.", type: "string", required: true },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "When the organization joined the segment. Accepted on create only from a call naming no acting contact — an operator, an import, an ERP carrying a record over with its original date. A buyer sending it, or any update changing it, is a 400 `server_owned_field`.", type: "string", required: false },
  { key: "source", option: "--source <source>", name: "source", description: "How this membership came about: 'manual' is hand-picked, 'rule' was materialized by a recompute, 'sync' was written by an import from the system that owns the grouping — an ERP customer discount or price group arrives as a segment membership rather than as a column on the company. The distinction is load-bearing — a recompute only ever inserts and deletes 'rule' rows, so a hand-picked member and an imported one both survive every rule change. Default 'manual'. Send 'sync' from an import so the next recompute of the segment leaves the row alone; 'rule' rows are the recompute's own and it deletes the ones that stopped matching.", type: "string", required: false, enum: ["manual","rule","sync"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersSegments
  .command(`segment-members-create`)
  .description(`One organization inside one segment, plus the record of how it got there: \`source: "manual"\` for a company somebody put in, \`source: "rule"\` for one the rule engine matched. That distinction is what lets a recompute rewrite its own rows and leave every hand-picked one alone. Adds a company to a segment BY HAND. The row is \`source: "manual"\`, which is what protects it: a rule recompute rewrites the rule-derived rows of that segment and never touches this one. A create cannot omit \`segment_id\` and \`organization_id\`; everything else is optional or defaulted by the database. Two rows of this tenant may not share the combination of \`segment_id\` + \`organization_id\` (while contact_id IS NULL) or the combination of \`segment_id\` + \`contact_id\` (while contact_id IS NOT NULL).`)
  .alias("customers-segment-members-create")
  .option(`--organization-id <organization-id>`, `The member company. Segments group companies, never people — a person is reached through their organization.`)
  .option(`--segment-id <segment-id>`, `The segment.`)
  .option(`--created-at <created-at>`, `When the organization joined the segment. Accepted on create only from a call naming no acting contact — an operator, an import, an ERP carrying a record over with its original date. A buyer sending it, or any update changing it, is a 400 \`server_owned_field\`.`)
  .option(`--source <source>`, `How this membership came about: 'manual' is hand-picked, 'rule' was materialized by a recompute, 'sync' was written by an import from the system that owns the grouping — an ERP customer discount or price group arrives as a segment membership rather than as a column on the company. The distinction is load-bearing — a recompute only ever inserts and deletes 'rule' rows, so a hand-picked member and an imported one both survive every rule change. Default 'manual'. Send 'sync' from an import so the next recompute of the segment leaves the row alone; 'rule' rows are the recompute's own and it deletes the ones that stopped matching.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { organizationId, segmentId, createdAt, source, idempotencyKey } = await promptForMissing(
          _options,
          segmentMembersCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/segment_members";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (createdAt !== undefined) {
          _payload["created_at"] = createdAt;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (segmentId !== undefined) {
          _payload["segment_id"] = segmentId;
        }
        if (source !== undefined) {
          _payload["source"] = source;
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
registerPromptSpecs(customersSegments.commands.at(-1)!, segmentMembersCreateSpecs, { method: "post" });
const segmentMembersDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The segment membership to delete.", type: "string", required: true, resource: { listPath: "/customers/segment_members", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersSegments
  .command(`segment-members-delete`)
  .description(`One organization inside one segment, plus the record of how it got there: \`source: "manual"\` for a company somebody put in, \`source: "rule"\` for one the rule engine matched. That distinction is what lets a recompute rewrite its own rows and leave every hand-picked one alone. Takes the company out of the segment. If the segment carries rules and the company still matches them, the next recompute puts it back; remove it from the rule, not from the list. Nothing else in this app points at it, so nothing else goes with it.`)
  .alias("customers-segment-members-delete")
  .option(`--id <id>`, `The segment membership to delete.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          segmentMembersDeleteSpecs,
          _command,
        );
        await confirmDestructive(`customers-segments segment-members-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/segment_members\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersSegments.commands.at(-1)!, segmentMembersDeleteSpecs, { method: "delete", destructive: true });
const segmentMembersGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The segment membership to read.", type: "string", required: true, resource: { listPath: "/customers/segment_members", hasLimit: true } },
];
customersSegments
  .command(`segment-members-get`)
  .description(`One organization inside one segment, plus the record of how it got there: \`source: "manual"\` for a company somebody put in, \`source: "rule"\` for one the rule engine matched. That distinction is what lets a recompute rewrite its own rows and leave every hand-picked one alone. One membership row by id, with the \`source\` that says how it came about.`)
  .alias("customers-segment-members-get")
  .option(`--id <id>`, `The segment membership to read.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          segmentMembersGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/segment_members\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersSegments.commands.at(-1)!, segmentMembersGetSpecs, { method: "get" });
const segmentMembersUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The segment membership to update.", type: "string", required: true, resource: { listPath: "/customers/segment_members", hasLimit: true } },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The member company. Segments group companies, never people — a person is reached through their organization.", type: "string", required: false },
  { key: "segmentId", option: "--segment-id <segment-id>", name: "segment_id", description: "The segment.", type: "string", required: false },
  { key: "source", option: "--source <source>", name: "source", description: "How this membership came about: 'manual' is hand-picked, 'rule' was materialized by a recompute, 'sync' was written by an import from the system that owns the grouping — an ERP customer discount or price group arrives as a segment membership rather than as a column on the company. The distinction is load-bearing — a recompute only ever inserts and deletes 'rule' rows, so a hand-picked member and an imported one both survive every rule change. Default 'manual'. Send 'sync' from an import so the next recompute of the segment leaves the row alone; 'rule' rows are the recompute's own and it deletes the ones that stopped matching.", type: "string", required: false, enum: ["manual","rule","sync"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersSegments
  .command(`segment-members-update`)
  .description(`One organization inside one segment, plus the record of how it got there: \`source: "manual"\` for a company somebody put in, \`source: "rule"\` for one the rule engine matched. That distinction is what lets a recompute rewrite its own rows and leave every hand-picked one alone. A partial update. In practice there is little to change — a membership is a pair of ids — so this exists for the \`source\` correction rather than as the normal path. Two rows of this tenant may not share the combination of \`segment_id\` + \`organization_id\` (while contact_id IS NULL) or the combination of \`segment_id\` + \`contact_id\` (while contact_id IS NOT NULL).`)
  .alias("customers-segment-members-update")
  .option(`--id <id>`, `The segment membership to update.`)
  .option(`--organization-id <organization-id>`, `The member company. Segments group companies, never people — a person is reached through their organization.`)
  .option(`--segment-id <segment-id>`, `The segment.`)
  .option(`--source <source>`, `How this membership came about: 'manual' is hand-picked, 'rule' was materialized by a recompute, 'sync' was written by an import from the system that owns the grouping — an ERP customer discount or price group arrives as a segment membership rather than as a column on the company. The distinction is load-bearing — a recompute only ever inserts and deletes 'rule' rows, so a hand-picked member and an imported one both survive every rule change. Default 'manual'. Send 'sync' from an import so the next recompute of the segment leaves the row alone; 'rule' rows are the recompute's own and it deletes the ones that stopped matching.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, organizationId, segmentId, source, idempotencyKey } = await promptForMissing(
          _options,
          segmentMembersUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/segment_members\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (segmentId !== undefined) {
          _payload["segment_id"] = segmentId;
        }
        if (source !== undefined) {
          _payload["source"] = source;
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
registerPromptSpecs(customersSegments.commands.at(-1)!, segmentMembersUpdateSpecs, { method: "put" });
const listSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Filter to rows whose `id` is exactly this value. Primary key of the segment.", type: "string", required: false },
  { key: "code", option: "--code <code>", name: "code", description: "Filter by exact segment code.", type: "string", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Filter to rows whose `position` is exactly this value. Sort order in the cockpit, ascending. Ties fall back to insertion order.", type: "integer", required: false },
  { key: "active", option: "--active <active>", name: "active", description: "Filter to rows whose `active` is exactly this value. False when the merchant retired the segment. Its memberships stay exactly as they are and it still applies wherever it is named; it is only no longer offered as a choice, and its rules are not recomputed — neither by the schedule nor by hand — until it is active again. `?active=true` is the list of segments a picker should offer.", type: "boolean", required: false },
  { key: "ruleMatch", option: "--rule-match <rule-match>", name: "rule_match", description: "Filter to rows whose `rule_match` is exactly this value. How the conditions combine: 'all' (default) is AND, 'any' is OR. Null means the same as 'all'.", type: "string", required: false, enum: ["all","any"] },
  { key: "memberType", option: "--member-type <member-type>", name: "member_type", description: "Filter to rows whose `member_type` is exactly this value. What the segment holds: 'organization' (companies, the default) or 'contact' (people, each row naming their company too). Fixed once the segment has members.", type: "string", required: false, enum: ["organization","contact"] },
  { key: "rulesComputedAt", option: "--rules-computed-at <rules-computed-at>", name: "rules_computed_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the rule last finished a COMPLETE recompute. Null after a rule change, and while a chunked recompute is still running — so it doubles as \"are the rule memberships trustworthy right now?\".", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "Filter to rows whose `external_id` is exactly this value. The key this group has in the system that owns it — an ERP price group, discount group or bonus group arrives as a segment, and this is what it was called there. Unique per tenant where set.", type: "string", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When this row was last confirmed against its source. What a delta run asks for changes since, and what tells an operator that a feed has gone quiet — a row edited in the Cockpit does not touch it, because it says when the SOURCE was last seen, not when the row changed. Null for a row no source owns.", type: "string", required: false },
  { key: "deletedAt", option: "--deleted-at <deleted-at>", name: "deleted_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When this segment was moved to the trash, or null while it is live. A segment in the trash is left out of every list unless `trashed` asks for it, so it stops applying: its memberships stay but act nowhere, its rules are not recomputed, and its code stays reserved. A second DELETE or the daily purge deletes it for good.", type: "string", required: false },
  { key: "deletedBy", option: "--deleted-by <deleted-by>", name: "deleted_by", description: "Filter to rows whose `deleted_by` is exactly this value. Who moved it to the trash, as the platform named them — an email, or `system`. Null while it is live.", type: "string", required: false },
  { key: "deletedById", option: "--deleted-by-id <deleted-by-id>", name: "deleted_by_id", description: "Filter to rows whose `deleted_by_id` is exactly this value. The platform subject of whoever moved it to the trash. Kept beside the name so the person can be pseudonymised later without losing who acted. Null while it is live, and for the system.", type: "string", required: false },
  { key: "trashBatch", option: "--trash-batch <trash-batch>", name: "trash_batch", description: "Filter to rows whose `trash_batch` is exactly this value. The trash action this record went with. An organization and the contacts it took along share one; a restore brings back exactly the records that carry it.", type: "string", required: false },
  { key: "purgeAt", option: "--purge-at <purge-at>", name: "purge_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the daily purge deletes it for good unless it is restored first: `deleted_at` plus the tenant's trash retention (30 days unless the tenant says otherwise). Null while it is live, and while the tenant has switched the automatic purge off.", type: "string", required: false },
  { key: "purgeBlockedReason", option: "--purge-blocked-reason <purge-blocked-reason>", name: "purge_blocked_reason", description: "Filter to rows whose `purge_blocked_reason` is exactly this value. Why the purge could not delete it for good — an active price list or promotion that still names its code, or a check nobody answered. Null when nothing stopped it. Cleared by a restore.", type: "string", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the segment was created.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When any column of this row last changed.", type: "string", required: false },
  { key: "trashed", option: "--trashed <trashed>", name: "trashed", description: "Whether the trash is part of the answer. `exclude` (the default) leaves records in the trash out, `only` answers the trash itself, `include` both. A call acting for a buyer is always `exclude`.", type: "string", required: false, enum: ["exclude","only","include"] },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. Anything else is refused with 400.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
customersSegments
  .command(`list`)
  .description(`A segment is a named group of ORGANIZATIONS — never of people — built by hand, by rule, or both at once. It is what a price list, a campaign or a shipping option is pointed at when the answer is "these customers, not those". Every segment this tenant keeps, with its stored rules. Any column filters and the page is \`limit\`/\`offset\`/\`order\`. Which companies are actually IN one is \`segment_members\`, because the rule half is materialized rather than evaluated on read.`)
  .option(`--id <id>`, `Filter to rows whose \`id\` is exactly this value. Primary key of the segment.`)
  .option(`--code <code>`, `Filter by exact segment code.`)
  .option(`--position <position>`, `Filter to rows whose \`position\` is exactly this value. Sort order in the cockpit, ascending. Ties fall back to insertion order.`, parseInteger)
  .option(
    `--active [value]`,
    `Filter to rows whose \`active\` is exactly this value. False when the merchant retired the segment. Its memberships stay exactly as they are and it still applies wherever it is named; it is only no longer offered as a choice, and its rules are not recomputed — neither by the schedule nor by hand — until it is active again. \`?active=true\` is the list of segments a picker should offer.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--rule-match <rule-match>`, `Filter to rows whose \`rule_match\` is exactly this value. How the conditions combine: 'all' (default) is AND, 'any' is OR. Null means the same as 'all'.`)
  .option(`--member-type <member-type>`, `Filter to rows whose \`member_type\` is exactly this value. What the segment holds: 'organization' (companies, the default) or 'contact' (people, each row naming their company too). Fixed once the segment has members.`)
  .option(`--rules-computed-at <rules-computed-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the rule last finished a COMPLETE recompute. Null after a rule change, and while a chunked recompute is still running — so it doubles as "are the rule memberships trustworthy right now?".`)
  .option(`--external-id <external-id>`, `Filter to rows whose \`external_id\` is exactly this value. The key this group has in the system that owns it — an ERP price group, discount group or bonus group arrives as a segment, and this is what it was called there. Unique per tenant where set.`)
  .option(`--source-synced-at <source-synced-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When this row was last confirmed against its source. What a delta run asks for changes since, and what tells an operator that a feed has gone quiet — a row edited in the Cockpit does not touch it, because it says when the SOURCE was last seen, not when the row changed. Null for a row no source owns.`)
  .option(`--deleted-at <deleted-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When this segment was moved to the trash, or null while it is live. A segment in the trash is left out of every list unless \`trashed\` asks for it, so it stops applying: its memberships stay but act nowhere, its rules are not recomputed, and its code stays reserved. A second DELETE or the daily purge deletes it for good.`)
  .option(`--deleted-by <deleted-by>`, `Filter to rows whose \`deleted_by\` is exactly this value. Who moved it to the trash, as the platform named them — an email, or \`system\`. Null while it is live.`)
  .option(`--deleted-by-id <deleted-by-id>`, `Filter to rows whose \`deleted_by_id\` is exactly this value. The platform subject of whoever moved it to the trash. Kept beside the name so the person can be pseudonymised later without losing who acted. Null while it is live, and for the system.`)
  .option(`--trash-batch <trash-batch>`, `Filter to rows whose \`trash_batch\` is exactly this value. The trash action this record went with. An organization and the contacts it took along share one; a restore brings back exactly the records that carry it.`)
  .option(`--purge-at <purge-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the daily purge deletes it for good unless it is restored first: \`deleted_at\` plus the tenant's trash retention (30 days unless the tenant says otherwise). Null while it is live, and while the tenant has switched the automatic purge off.`)
  .option(`--purge-blocked-reason <purge-blocked-reason>`, `Filter to rows whose \`purge_blocked_reason\` is exactly this value. Why the purge could not delete it for good — an active price list or promotion that still names its code, or a check nobody answered. Null when nothing stopped it. Cleared by a restore.`)
  .option(`--created-at <created-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the segment was created.`)
  .option(`--updated-at <updated-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When any column of this row last changed.`)
  .option(`--trashed <trashed>`, `Whether the trash is part of the answer. \`exclude\` (the default) leaves records in the trash out, \`only\` answers the trash itself, \`include\` both. A call acting for a buyer is always \`exclude\`.`)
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
        const { id, code, position, active, ruleMatch, memberType, rulesComputedAt, externalId, sourceSyncedAt, deletedAt, deletedBy, deletedById, trashBatch, purgeAt, purgeBlockedReason, createdAt, updatedAt, trashed, limit, offset, order, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/segments";
        const _query: QueryPair[] = [];
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (code !== undefined) {
          appendQuery(_query, "code", code, "form", true, false);
        }
        if (position !== undefined) {
          appendQuery(_query, "position", position, "form", true, false);
        }
        if (active !== undefined) {
          appendQuery(_query, "active", active, "form", true, false);
        }
        if (ruleMatch !== undefined) {
          appendQuery(_query, "rule_match", ruleMatch, "form", true, false);
        }
        if (memberType !== undefined) {
          appendQuery(_query, "member_type", memberType, "form", true, false);
        }
        if (rulesComputedAt !== undefined) {
          appendQuery(_query, "rules_computed_at", rulesComputedAt, "form", true, false);
        }
        if (externalId !== undefined) {
          appendQuery(_query, "external_id", externalId, "form", true, false);
        }
        if (sourceSyncedAt !== undefined) {
          appendQuery(_query, "source_synced_at", sourceSyncedAt, "form", true, false);
        }
        if (deletedAt !== undefined) {
          appendQuery(_query, "deleted_at", deletedAt, "form", true, false);
        }
        if (deletedBy !== undefined) {
          appendQuery(_query, "deleted_by", deletedBy, "form", true, false);
        }
        if (deletedById !== undefined) {
          appendQuery(_query, "deleted_by_id", deletedById, "form", true, false);
        }
        if (trashBatch !== undefined) {
          appendQuery(_query, "trash_batch", trashBatch, "form", true, false);
        }
        if (purgeAt !== undefined) {
          appendQuery(_query, "purge_at", purgeAt, "form", true, false);
        }
        if (purgeBlockedReason !== undefined) {
          appendQuery(_query, "purge_blocked_reason", purgeBlockedReason, "form", true, false);
        }
        if (createdAt !== undefined) {
          appendQuery(_query, "created_at", createdAt, "form", true, false);
        }
        if (updatedAt !== undefined) {
          appendQuery(_query, "updated_at", updatedAt, "form", true, false);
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
registerPromptSpecs(customersSegments.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "active", option: "--active <active>", name: "active", description: "False when the merchant retired the segment. Its memberships stay exactly as they are and it still applies wherever it is named; it is only no longer offered as a choice, and its rules are not recomputed — neither by the schedule nor by hand — until it is active again. `?active=true` is the list of segments a picker should offer. Default true.", type: "boolean", required: false },
  { key: "code", option: "--code <code>", name: "code", description: "Stable identifier, unique per tenant — what other apps and integrations name the segment by. Free text, but lowercase with underscores is the convention every seeded vocabulary follows.", type: "string", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "When the segment was created. Accepted on create only from a call naming no acting contact — an operator, an import, an ERP carrying a record over with its original date. A buyer sending it, or any update changing it, is a 400 `server_owned_field`.", type: "string", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized display names keyed by language tag. Null means nobody translated it and a client falls back to showing the code.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Sort order in the cockpit, ascending. Ties fall back to insertion order. Default 0.", type: "integer", required: false },
  { key: "ruleMatch", option: "--rule-match <rule-match>", name: "rule_match", description: "How the conditions combine: 'all' (default) is AND, 'any' is OR. Null means the same as 'all'.", type: "string", required: false, enum: ["all","any"] },
  { key: "rules", option: "--rules <rules>", name: "rules", description: "The selector that decides membership, stored verbatim. Null means the segment is manual-only. The same rule language product categories use, evaluated over organization columns, `setting:<key>` entries and the organization_metrics projection — so 'no order in 365 days' is expressible without joining the orders app. Null makes the segment manual-only. Changing it does not move a single membership — run the recompute.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersSegments
  .command(`create`)
  .description(`A segment is a named group of ORGANIZATIONS — never of people — built by hand, by rule, or both at once. It is what a price list, a campaign or a shipping option is pointed at when the answer is "these customers, not those". Creates the group. Rules are optional: leave them out for a hand-picked list, or store a rule document and let the recompute keep the membership up to date. The \`code\` is what other apps point at, so pick it deliberately. \`code\` is the only field a create cannot omit; everything else is optional or defaulted by the database. Two rows of this tenant may not share \`code\` or \`external_id\` (while external_id IS NOT NULL).`)
  .option(
    `--active [value]`,
    `False when the merchant retired the segment. Its memberships stay exactly as they are and it still applies wherever it is named; it is only no longer offered as a choice, and its rules are not recomputed — neither by the schedule nor by hand — until it is active again. \`?active=true\` is the list of segments a picker should offer. Default true.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--code <code>`, `Stable identifier, unique per tenant — what other apps and integrations name the segment by. Free text, but lowercase with underscores is the convention every seeded vocabulary follows.`)
  .option(`--created-at <created-at>`, `When the segment was created. Accepted on create only from a call naming no acting contact — an operator, an import, an ERP carrying a record over with its original date. A buyer sending it, or any update changing it, is a 400 \`server_owned_field\`.`)
  .option(`--labels <labels>`, `Localized display names keyed by language tag. Null means nobody translated it and a client falls back to showing the code.`)
  .option(`--position <position>`, `Sort order in the cockpit, ascending. Ties fall back to insertion order. Default 0.`, parseInteger)
  .option(`--rule-match <rule-match>`, `How the conditions combine: 'all' (default) is AND, 'any' is OR. Null means the same as 'all'.`)
  .option(`--rules <rules>`, `The selector that decides membership, stored verbatim. Null means the segment is manual-only. The same rule language product categories use, evaluated over organization columns, \`setting:<key>\` entries and the organization_metrics projection — so 'no order in 365 days' is expressible without joining the orders app. Null makes the segment manual-only. Changing it does not move a single membership — run the recompute.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { active, code, createdAt, labels, position, ruleMatch, rules, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/segments";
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
        if (createdAt !== undefined) {
          _payload["created_at"] = createdAt;
        }
        if (labels !== undefined) {
          _payload["labels"] = resolveBodyParam(labels);
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (ruleMatch !== undefined) {
          _payload["rule_match"] = ruleMatch;
        }
        if (rules !== undefined) {
          _payload["rules"] = resolveBodyParam(rules);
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
registerPromptSpecs(customersSegments.commands.at(-1)!, createSpecs, { method: "post" });
const rulesRecomputeAllSpecs: PromptSpec[] = [
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersSegments
  .command(`rules-recompute-all`)
  .description(`Same sync as the single-segment recompute, applied to every segment with non-null rules. A failing segment is reported in its result entry instead of aborting the run. The run shares one budget: a segment that does not fit reports done:false (or skipped:true) and keeps rules_computed_at null, so the next call resumes it from its own data. Repeat until the top-level done is true.`)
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
          rulesRecomputeAllSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/segments\/rules\/recompute-all";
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
registerPromptSpecs(customersSegments.commands.at(-1)!, rulesRecomputeAllSpecs, { method: "post" });
const trashEmptySpecs: PromptSpec[] = [
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersSegments
  .command(`trash-empty`)
  .description(`Deletes every segment in the trash for good, oldest first and at most fifty per call, each checked on its own exactly like a second DELETE. A segment an active price list or promotion still names stays in the trash and is listed with the reason; the rest go. POST again while \`more\` is true. An administrator's right, never a buyer's.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { idempotencyKey } = await promptForMissing(
          _options,
          trashEmptySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/segments\/trash\/empty";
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
registerPromptSpecs(customersSegments.commands.at(-1)!, trashEmptySpecs, { method: "post" });
const deleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The segment to delete.", type: "string", required: true, resource: { listPath: "/customers/segments", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersSegments
  .command(`delete`)
  .description(`A segment is a named group of ORGANIZATIONS — never of people — built by hand, by rule, or both at once. It is what a price list, a campaign or a shipping option is pointed at when the answer is "these customers, not those". The first DELETE moves the segment to the trash. Nothing is refused there: its memberships stay but stop applying, its rules are no longer recomputed, its market assignment stays, and its \`code\` stays reserved, so a restore loses nothing. The answer warns, with counts, about the members, and about the price lists and promotions that name the code. A second DELETE on a segment already in the trash deletes it for good, with its memberships — refused while an ACTIVE price list or an ACTIVE promotion still names its code. An app that does not answer blocks too; an app the tenant has not installed blocks nothing. The daily purge runs the same delete once the tenant's trash retention has run out.`)
  .option(`--id <id>`, `The segment to delete.`)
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
        await confirmDestructive(`customers-segments delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/segments\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersSegments.commands.at(-1)!, deleteSpecs, { method: "delete", destructive: true });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The segment to read.", type: "string", required: true, resource: { listPath: "/customers/segments", hasLimit: true } },
];
customersSegments
  .command(`get`)
  .description(`A segment is a named group of ORGANIZATIONS — never of people — built by hand, by rule, or both at once. It is what a price list, a campaign or a shipping option is pointed at when the answer is "these customers, not those". One segment by id, including the rule document it carries. A segment with no rules is hand-picked and completely valid.`)
  .option(`--id <id>`, `The segment to read.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/segments\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersSegments.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The segment to update.", type: "string", required: true, resource: { listPath: "/customers/segments", hasLimit: true } },
  { key: "active", option: "--active <active>", name: "active", description: "False when the merchant retired the segment. Its memberships stay exactly as they are and it still applies wherever it is named; it is only no longer offered as a choice, and its rules are not recomputed — neither by the schedule nor by hand — until it is active again. `?active=true` is the list of segments a picker should offer. Default true.", type: "boolean", required: false },
  { key: "code", option: "--code <code>", name: "code", description: "Stable identifier, unique per tenant — what other apps and integrations name the segment by. Free text, but lowercase with underscores is the convention every seeded vocabulary follows.", type: "string", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized display names keyed by language tag. Null means nobody translated it and a client falls back to showing the code.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Sort order in the cockpit, ascending. Ties fall back to insertion order. Default 0.", type: "integer", required: false },
  { key: "ruleMatch", option: "--rule-match <rule-match>", name: "rule_match", description: "How the conditions combine: 'all' (default) is AND, 'any' is OR. Null means the same as 'all'.", type: "string", required: false, enum: ["all","any"] },
  { key: "rules", option: "--rules <rules>", name: "rules", description: "The selector that decides membership, stored verbatim. Null means the segment is manual-only. The same rule language product categories use, evaluated over organization columns, `setting:<key>` entries and the organization_metrics projection — so 'no order in 365 days' is expressible without joining the orders app. Null makes the segment manual-only. Changing it does not move a single membership — run the recompute.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersSegments
  .command(`update`)
  .description(`A segment is a named group of ORGANIZATIONS — never of people — built by hand, by rule, or both at once. It is what a price list, a campaign or a shipping option is pointed at when the answer is "these customers, not those". A partial update — send only what changes. Editing the rules does NOT re-evaluate them: that is \`POST /customers/segments/{segment_id}/rules/recompute\`, so a half-typed rule never silently empties a live segment. Two rows of this tenant may not share \`code\` or \`external_id\` (while external_id IS NOT NULL).`)
  .option(`--id <id>`, `The segment to update.`)
  .option(
    `--active [value]`,
    `False when the merchant retired the segment. Its memberships stay exactly as they are and it still applies wherever it is named; it is only no longer offered as a choice, and its rules are not recomputed — neither by the schedule nor by hand — until it is active again. \`?active=true\` is the list of segments a picker should offer. Default true.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--code <code>`, `Stable identifier, unique per tenant — what other apps and integrations name the segment by. Free text, but lowercase with underscores is the convention every seeded vocabulary follows.`)
  .option(`--labels <labels>`, `Localized display names keyed by language tag. Null means nobody translated it and a client falls back to showing the code.`)
  .option(`--position <position>`, `Sort order in the cockpit, ascending. Ties fall back to insertion order. Default 0.`, parseInteger)
  .option(`--rule-match <rule-match>`, `How the conditions combine: 'all' (default) is AND, 'any' is OR. Null means the same as 'all'.`)
  .option(`--rules <rules>`, `The selector that decides membership, stored verbatim. Null means the segment is manual-only. The same rule language product categories use, evaluated over organization columns, \`setting:<key>\` entries and the organization_metrics projection — so 'no order in 365 days' is expressible without joining the orders app. Null makes the segment manual-only. Changing it does not move a single membership — run the recompute.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, code, labels, position, ruleMatch, rules, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/segments\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
        if (labels !== undefined) {
          _payload["labels"] = resolveBodyParam(labels);
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (ruleMatch !== undefined) {
          _payload["rule_match"] = ruleMatch;
        }
        if (rules !== undefined) {
          _payload["rules"] = resolveBodyParam(rules);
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
registerPromptSpecs(customersSegments.commands.at(-1)!, updateSpecs, { method: "put" });
const restoreSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The segment to restore.", type: "string", required: true, resource: { listPath: "/customers/segments", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersSegments
  .command(`restore`)
  .description(`Brings a segment back from the trash. Its memberships, its market assignment and every price list or promotion naming its code apply again as they did, because nothing was changed when it went. Needs the same right as the delete.`)
  .option(`--id <id>`, `The segment to restore.`)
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
        const _apiPath = "\/customers\/segments\/{id}\/restore".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersSegments.commands.at(-1)!, restoreSpecs, { method: "post" });
const rulesPreviewSpecs: PromptSpec[] = [
  { key: "segmentId", option: "--segment-id <segment-id>", name: "segment_id", description: "The segment the preview is filed under. Its stored rules are NOT read — the rule comes from the body — but it has to exist.", type: "string", required: true, resource: { listPath: "/customers/segments", hasLimit: true } },
  { key: "conditions", option: "--conditions <conditions>", name: "conditions", description: "The conditions, combined by `rule_match`. At least one, at most 25.", type: "object", required: true },
  { key: "ruleMatch", option: "--rule-match <rule-match>", name: "rule_match", description: "How the conditions combine. Default 'all'.", type: "string", required: false, enum: ["all","any"] },
  { key: "target", option: "--target <target>", name: "target", description: "Only 'organizations' is supported; any other value is rejected. A segment groups COMPANIES — the people are reached through them.", type: "string", required: false, enum: ["organizations"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersSegments
  .command(`rules-preview`)
  .description(`A dry run: it answers how many organizations the rule would select, with a handful of them by name, and writes nothing at all. Evaluates the rule document in the REQUEST BODY (not the stored segments.rules), so the cockpit can preview an unsaved rule. Costs a single count query for the common single-query rule; 'any' rules and rules repeating a column are combined in the app and capped at 5000 ids, in which case 'capped' is true and 'count' is a LOWER bound. Membership is never touched.`)
  .option(`--segment-id <segment-id>`, `The segment the preview is filed under. Its stored rules are NOT read — the rule comes from the body — but it has to exist.`)
  .option(`--conditions <conditions>`, `The conditions, combined by \`rule_match\`. At least one, at most 25.`)
  .option(`--rule-match <rule-match>`, `How the conditions combine. Default 'all'.`)
  .option(`--target <target>`, `Only 'organizations' is supported; any other value is rejected. A segment groups COMPANIES — the people are reached through them.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { segmentId, conditions, ruleMatch, target, idempotencyKey } = await promptForMissing(
          _options,
          rulesPreviewSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/segments\/{segment_id}\/rules\/preview".replace("{segment_id}", encodeURIComponent(simpleValue(segmentId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (conditions !== undefined) {
          _payload["conditions"] = resolveBodyParam(conditions);
        }
        if (ruleMatch !== undefined) {
          _payload["rule_match"] = ruleMatch;
        }
        if (target !== undefined) {
          _payload["target"] = target;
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
registerPromptSpecs(customersSegments.commands.at(-1)!, rulesPreviewSpecs, { method: "post" });
const rulesRecomputeSpecs: PromptSpec[] = [
  { key: "segmentId", option: "--segment-id <segment-id>", name: "segment_id", description: "The segment whose stored rules are evaluated.", type: "string", required: true, resource: { listPath: "/customers/segments", hasLimit: true } },
  { key: "cursor", option: "--cursor <cursor>", name: "cursor", description: "Continuation token from a previous response — the id of the last organization the pass touched. Omit to resume or start automatically; pass null to force a restart from the beginning.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersSegments
  .command(`rules-recompute`)
  .description(`Evaluates segments.rules (NOT the request body), then inserts the newly matching organizations as source='rule' rows and deletes the rule rows that no longer match. Manual (source='manual') memberships are never inserted, deleted or shadowed. Bounded by a wall-clock budget below the gateway's upstream timeout: when 'done' is false, POST again with the returned 'cursor' until it is true. added/removed/processed count THIS call only. Omitting 'cursor' resumes an unfinished pass and starts a fresh one after a completed pass; an explicit null always restarts. segments.rules_computed_at is stamped only when the pass completes.`)
  .option(`--segment-id <segment-id>`, `The segment whose stored rules are evaluated.`)
  .option(`--cursor <cursor>`, `Continuation token from a previous response — the id of the last organization the pass touched. Omit to resume or start automatically; pass null to force a restart from the beginning.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { segmentId, cursor, idempotencyKey } = await promptForMissing(
          _options,
          rulesRecomputeSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/segments\/{segment_id}\/rules\/recompute".replace("{segment_id}", encodeURIComponent(simpleValue(segmentId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (cursor !== undefined) {
          _payload["cursor"] = cursor;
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
registerPromptSpecs(customersSegments.commands.at(-1)!, rulesRecomputeSpecs, { method: "post" });
