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

export const salesRepsRights = commandGroup("sales-reps-rights")
  .description(
    commandDescriptions["salesRepsRights"] ??
      `What a sales user may do (ADR-0148). A sales user holds several ROLES; each role grants permission keys of the platform's ledger, reaches as far as its data scope — the customers the person carries (\`own\`), their team's (\`team\`) or all (\`all\`) — and states limits such as the highest discount. Four roles are built in: Read-only, Field sales (10 % discount), Inside sales (every customer, 15 %) and Sales management (the team, no limit of its own: the central limit applies). A tenant changes, copies, switches off and adds roles, and groups sales users into TEAMS — at most one per person. The gateway asks this app on every call which keys, scope and limits a person holds, and which customers their \`own\` or \`team\` scope covers; apps never ask this app themselves.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const principalHoldersSpecs: PromptSpec[] = [
  { key: "permission", option: "--permission <permission>", name: "permission", description: "The permission key, e.g. `revenexx.quotes.release`.", type: "string", required: true },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The customer, as the customers app knows the organization.", type: "string", required: true },
];
salesRepsRights
  .command(`principal-holders`)
  .description(`The active sales users who hold one permission key, through an active role, with a data scope that covers one customer: \`all\`, or \`own\` when they carry the customer themselves, or \`team\` when they or a member of their team carry it (only their own without a team). An app asks it to find whom to tell when something about a customer needs a person with that right; the quotes app asks it for \`revenexx.quotes.release\`, to tell the people who may release a discount on a quote of that customer. A key in its old name, before it carried its vendor and app, means its new name. Sales users are not let in: the capability does not list \`rep\`, so the gateway refuses one before this app runs. Unpaged: a tenant has a handful of people per right and customer.`)
  .alias("sales-reps-principal-holders")
  .option(`--permission <permission>`, `The permission key, e.g. \`revenexx.quotes.release\`.`)
  .option(`--organization-id <organization-id>`, `The customer, as the customers app knows the organization.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { permission, organizationId } = await promptForMissing(
          _options,
          principalHoldersSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/principal\/holders";
        const _query: QueryPair[] = [];
        if (permission !== undefined) {
          appendQuery(_query, "permission", permission, "form", true, false);
        }
        if (organizationId !== undefined) {
          appendQuery(_query, "organization_id", organizationId, "form", true, false);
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
registerPromptSpecs(salesRepsRights.commands.at(-1)!, principalHoldersSpecs, { method: "get" });
const principalMembershipSpecs: PromptSpec[] = [
  { key: "dimension", option: "--dimension <dimension>", name: "dimension", description: "What to list: `customers` or `owners`. Any other dimension is answered 422.", type: "string", required: true },
  { key: "repCode", option: "--rep-code <rep-code>", name: "rep_code", description: "The sales user the gateway resolved.", type: "string", required: true },
  { key: "scope", option: "--scope <scope>", name: "scope", description: "The scope to resolve. `all` needs no membership.", type: "string", required: true, enum: ["own","team"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsRights
  .command(`principal-membership`)
  .description(`The capability the API gateway calls for \`GET /v1/scope/{dimension}\` (\`provides_roles.membership\`, ADR-0148 §24a), and keeps the answer for 30 seconds. Apps never call it. Sent \`{rep_code, dimension, scope}\`, it answers \`{ids}\`: for \`customers\` the organization ids the person carries (\`own\`) or every member of their team carries (\`team\`; only their own without a team), for \`owners\` the principal references \`rep:<code>\` of the person or of their team's members.`)
  .alias("sales-reps-principal-membership")
  .option(`--dimension <dimension>`, `What to list: \`customers\` or \`owners\`. Any other dimension is answered 422.`)
  .option(`--rep-code <rep-code>`, `The sales user the gateway resolved.`)
  .option(`--scope <scope>`, `The scope to resolve. \`all\` needs no membership.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { dimension, repCode, scope, idempotencyKey } = await promptForMissing(
          _options,
          principalMembershipSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/principal\/membership";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (dimension !== undefined) {
          _payload["dimension"] = dimension;
        }
        if (repCode !== undefined) {
          _payload["rep_code"] = repCode;
        }
        if (scope !== undefined) {
          _payload["scope"] = scope;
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
registerPromptSpecs(salesRepsRights.commands.at(-1)!, principalMembershipSpecs, { method: "post" });
const rolesListSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Filter to rows whose `id` is exactly this value. The row's own id, generated by the database. A caller never sends one — it reads one back and puts it in the path of every later call.", type: "string", required: false },
  { key: "key", option: "--key <key>", name: "key", description: "Filter to rows whose `key` is exactly this value. The role as STORED, and what a sales user's `roles` list carries. Lowercase letters, digits, '-' and '_', starting with a letter. FIXED once created: every sales user holding the role stores it, so an edit sending another key is refused with 400 `key_immutable` — copy the role under a new key instead. The four built-in roles are `read_only`, `field_sales`, `inside_sales` and `sales_management`.", type: "string", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "Filter to rows whose `title` is exactly this value. What this role is called, as an administrator reads it when giving it. At least one character; the per-language forms are in `labels`.", type: "string", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "Filter to rows whose `description` is exactly this value. What this role may do, in one sentence, as an administrator reads it under the choice.", type: "string", required: false },
  { key: "scope", option: "--scope <scope>", name: "scope", description: "Filter to rows whose `scope` is exactly this value. How far this role's keys reach: `own` — the customers the person carries; `team` — the customers every member of the person's team carries (only their own when they have no team); `all` — every customer. It is an attribute of the role, never a key, and it is evaluated per key: a person holding two roles reaches, for each key, as far as the widest role granting it.", type: "string", required: false, enum: ["own","team","all"] },
  { key: "active", option: "--active <active>", name: "active", description: "Filter to rows whose `active` is exactly this value. False when the tenant switched this role off: it then grants nothing to anybody holding it, and it is not given anew (409 `role_inactive`). Whoever holds it keeps the code in their list, so switching it back on restores their rights. True by default.", type: "boolean", required: false },
  { key: "isSystem", option: "--is-system <is-system>", name: "is_system", description: "Filter to rows whose `is_system` is exactly this value. True for one of the four roles this app ships. Such a role is changed like any other but not deleted — it is switched off instead, because the next upgrade would seed it again. Never written.", type: "boolean", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Filter to rows whose `position` is exactly this value. Where this role sits in the order a list offers the roles, ascending. Presentation only.", type: "integer", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Exact equality — this API has no range filter. To bound a period, sort with `order` and page. When the row was created. Server-set: it is in no request body, and a value sent for it is ignored.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "Exact equality — this API has no range filter. To bound a period, sort with `order` and page. When the row was last written. Server-set — every route that changes this row stamps it.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200). A larger value is clamped rather than refused.", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0). Page with `page.total` and `page.hasMore`.", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc' — a bare column sorts ascending. The column has to be one this entity has; anything else is refused with 400.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
salesRepsRights
  .command(`roles-list`)
  .description(`A role is a set of rights a tenant gives its sales users: the permission keys it grants, how far they reach (\`own\`, \`team\` or \`all\`) and the limits it states. A sales user holds several roles, and the union is what they may do. Four are built in — \`read_only\`, \`field_sales\`, \`inside_sales\`, \`sales_management\` — and a sales user's record stores the keys. The rows, filterable and paged. A tenant that was never seeded reads an empty list here; the seed runs on install and upgrade, on POST /sales-reps/roles/defaults, and whenever a sales user's rights are read.`)
  .alias("sales-reps-roles-list")
  .option(`--id <id>`, `Filter to rows whose \`id\` is exactly this value. The row's own id, generated by the database. A caller never sends one — it reads one back and puts it in the path of every later call.`)
  .option(`--key <key>`, `Filter to rows whose \`key\` is exactly this value. The role as STORED, and what a sales user's \`roles\` list carries. Lowercase letters, digits, '-' and '_', starting with a letter. FIXED once created: every sales user holding the role stores it, so an edit sending another key is refused with 400 \`key_immutable\` — copy the role under a new key instead. The four built-in roles are \`read_only\`, \`field_sales\`, \`inside_sales\` and \`sales_management\`.`)
  .option(`--title <title>`, `Filter to rows whose \`title\` is exactly this value. What this role is called, as an administrator reads it when giving it. At least one character; the per-language forms are in \`labels\`.`)
  .option(`--description <description>`, `Filter to rows whose \`description\` is exactly this value. What this role may do, in one sentence, as an administrator reads it under the choice.`)
  .option(`--scope <scope>`, `Filter to rows whose \`scope\` is exactly this value. How far this role's keys reach: \`own\` — the customers the person carries; \`team\` — the customers every member of the person's team carries (only their own when they have no team); \`all\` — every customer. It is an attribute of the role, never a key, and it is evaluated per key: a person holding two roles reaches, for each key, as far as the widest role granting it.`)
  .option(
    `--active [value]`,
    `Filter to rows whose \`active\` is exactly this value. False when the tenant switched this role off: it then grants nothing to anybody holding it, and it is not given anew (409 \`role_inactive\`). Whoever holds it keeps the code in their list, so switching it back on restores their rights. True by default.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--is-system [value]`,
    `Filter to rows whose \`is_system\` is exactly this value. True for one of the four roles this app ships. Such a role is changed like any other but not deleted — it is switched off instead, because the next upgrade would seed it again. Never written.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--position <position>`, `Filter to rows whose \`position\` is exactly this value. Where this role sits in the order a list offers the roles, ascending. Presentation only.`, parseInteger)
  .option(`--created-at <created-at>`, `Exact equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the row was created. Server-set: it is in no request body, and a value sent for it is ignored.`)
  .option(`--updated-at <updated-at>`, `Exact equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the row was last written. Server-set — every route that changes this row stamps it.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200). A larger value is clamped rather than refused.`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0). Page with \`page.total\` and \`page.hasMore\`.`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc' — a bare column sorts ascending. The column has to be one this entity has; anything else is refused with 400.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, key, title, description, scope, active, isSystem, position, createdAt, updatedAt, limit, offset, order, filter } = await promptForMissing(
          _options,
          rolesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/roles";
        const _query: QueryPair[] = [];
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (key !== undefined) {
          appendQuery(_query, "key", key, "form", true, false);
        }
        if (title !== undefined) {
          appendQuery(_query, "title", title, "form", true, false);
        }
        if (description !== undefined) {
          appendQuery(_query, "description", description, "form", true, false);
        }
        if (scope !== undefined) {
          appendQuery(_query, "scope", scope, "form", true, false);
        }
        if (active !== undefined) {
          appendQuery(_query, "active", active, "form", true, false);
        }
        if (isSystem !== undefined) {
          appendQuery(_query, "is_system", isSystem, "form", true, false);
        }
        if (position !== undefined) {
          appendQuery(_query, "position", position, "form", true, false);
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
registerPromptSpecs(salesRepsRights.commands.at(-1)!, rolesListSpecs, { method: "get" });
const rolesCreateSpecs: PromptSpec[] = [
  { key: "title", option: "--title <title>", name: "title", description: "What this role is called, as an administrator reads it when giving it. At least one character; the per-language forms are in `labels`.", type: "string", required: true },
  { key: "active", option: "--active <active>", name: "active", description: "False when the tenant switched this role off: it then grants nothing to anybody holding it, and it is not given anew (409 `role_inactive`). Whoever holds it keeps the code in their list, so switching it back on restores their rights. True by default. Defaults to true.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "What this role may do, in one sentence, as an administrator reads it under the choice.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "The description per language tag, on the same rule as `labels`.", type: "object", required: false },
  { key: "key", option: "--key <key>", name: "key", description: "The role as STORED, and what a sales user's `roles` list carries. Lowercase letters, digits, '-' and '_', starting with a letter. FIXED once created: every sales user holding the role stores it, so an edit sending another key is refused with 400 `key_immutable` — copy the role under a new key instead. The four built-in roles are `read_only`, `field_sales`, `inside_sales` and `sales_management`. Left out on a create, it is made from the title.", type: "string", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "The title per language tag. Answered, and NOT a query parameter — see the note on `metadata`.", type: "object", required: false },
  { key: "limits", option: "--limits <limits>", name: "limits", description: "The named numbers this role states, limit name to number. At the start the only limit is `discount_percent`, the highest discount in percent a holder may give without a release. A role that states none leaves the limit to the person's other roles; when none of them states one, the app enforcing it (quotes) applies its central limit alone. The central limit always caps a role's. Answered, and NOT a query parameter. A null value, or null for the whole object, states no limit.", type: "object", required: false },
  { key: "permissions", option: "--permissions [permissions...]", name: "permissions", description: "The permission keys this role grants, as the platform's ledger names them (`revenexx.orders.read`, `revenexx.sales_reps.act_for_buyer`), kept as rows of `role_permissions` — the shape the Cockpit role editor reads. Each key is defined once by the app that enforces it; this app checks only the shape of a key, because the ledger is the platform's. A key written in its old name, without vendor and app (`orders.read`), is stored in its new name. A key that does not apply to sales users is dropped by the gateway before any app sees it. Sent, it replaces the whole set; defaults to none.", type: "array", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where this role sits in the order a list offers the roles, ascending. Presentation only. Defaults to 0.", type: "integer", required: false },
  { key: "scope", option: "--scope <scope>", name: "scope", description: "How far this role's keys reach: `own` — the customers the person carries; `team` — the customers every member of the person's team carries (only their own when they have no team); `all` — every customer. It is an attribute of the role, never a key, and it is evaluated per key: a person holding two roles reaches, for each key, as far as the widest role granting it. Defaults to own.", type: "string", required: false, enum: ["own","team","all"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsRights
  .command(`roles-create`)
  .description(`A role is a set of rights a tenant gives its sales users: the permission keys it grants, how far they reach (\`own\`, \`team\` or \`all\`) and the limits it states. A sales user holds several roles, and the union is what they may do. Four are built in — \`read_only\`, \`field_sales\`, \`inside_sales\`, \`sales_management\` — and a sales user's record stores the keys. \`title\` is owed; the key is made from it when left out. A new role grants nothing until it is given keys, and nobody holds it until a sales user's \`roles\` names it.`)
  .alias("sales-reps-roles-create")
  .option(`--title <title>`, `What this role is called, as an administrator reads it when giving it. At least one character; the per-language forms are in \`labels\`.`)
  .option(
    `--active [value]`,
    `False when the tenant switched this role off: it then grants nothing to anybody holding it, and it is not given anew (409 \`role_inactive\`). Whoever holds it keeps the code in their list, so switching it back on restores their rights. True by default. Defaults to true.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `What this role may do, in one sentence, as an administrator reads it under the choice.`)
  .option(`--descriptions <descriptions>`, `The description per language tag, on the same rule as \`labels\`.`)
  .option(`--key <key>`, `The role as STORED, and what a sales user's \`roles\` list carries. Lowercase letters, digits, '-' and '_', starting with a letter. FIXED once created: every sales user holding the role stores it, so an edit sending another key is refused with 400 \`key_immutable\` — copy the role under a new key instead. The four built-in roles are \`read_only\`, \`field_sales\`, \`inside_sales\` and \`sales_management\`. Left out on a create, it is made from the title.`)
  .option(`--labels <labels>`, `The title per language tag. Answered, and NOT a query parameter — see the note on \`metadata\`.`)
  .option(`--limits <limits>`, `The named numbers this role states, limit name to number. At the start the only limit is \`discount_percent\`, the highest discount in percent a holder may give without a release. A role that states none leaves the limit to the person's other roles; when none of them states one, the app enforcing it (quotes) applies its central limit alone. The central limit always caps a role's. Answered, and NOT a query parameter. A null value, or null for the whole object, states no limit.`)
  .option(`--permissions [permissions...]`, `The permission keys this role grants, as the platform's ledger names them (\`revenexx.orders.read\`, \`revenexx.sales_reps.act_for_buyer\`), kept as rows of \`role_permissions\` — the shape the Cockpit role editor reads. Each key is defined once by the app that enforces it; this app checks only the shape of a key, because the ledger is the platform's. A key written in its old name, without vendor and app (\`orders.read\`), is stored in its new name. A key that does not apply to sales users is dropped by the gateway before any app sees it. Sent, it replaces the whole set; defaults to none.`)
  .option(`--position <position>`, `Where this role sits in the order a list offers the roles, ascending. Presentation only. Defaults to 0.`, parseInteger)
  .option(`--scope <scope>`, `How far this role's keys reach: \`own\` — the customers the person carries; \`team\` — the customers every member of the person's team carries (only their own when they have no team); \`all\` — every customer. It is an attribute of the role, never a key, and it is evaluated per key: a person holding two roles reaches, for each key, as far as the widest role granting it. Defaults to own.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { title, active, description, descriptions, key, labels, limits, permissions, position, scope, idempotencyKey } = await promptForMissing(
          _options,
          rolesCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/roles";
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
        if (key !== undefined) {
          _payload["key"] = key;
        }
        if (labels !== undefined) {
          _payload["labels"] = resolveBodyParam(labels);
        }
        if (limits !== undefined) {
          _payload["limits"] = resolveBodyParam(limits);
        }
        if (permissions !== undefined) {
          _payload["permissions"] = permissions;
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (scope !== undefined) {
          _payload["scope"] = scope;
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
registerPromptSpecs(salesRepsRights.commands.at(-1)!, rolesCreateSpecs, { method: "post" });
const rolesDefaultsSpecs: PromptSpec[] = [
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsRights
  .command(`roles-defaults`)
  .description(`Puts Read-only, Field sales, Inside sales and Sales management into a tenant that does not have them, and leaves the scope, limits and title of every one it does alone — idempotent by key. First it moves roles that still hold permission keys in their old names (without vendor and app) to the new names, and gives every built-in role the catalogue keys it lacks, on every call: a built-in role always holds at least its catalogue keys, so a catalogue key a tenant took from one comes back, and a tenant withholds a key with a role of its own. It never takes a key away and never touches a tenant's own role. The install and upgrade announcements run the same.`)
  .alias("sales-reps-roles-defaults")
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
          rolesDefaultsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/roles\/defaults";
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
registerPromptSpecs(salesRepsRights.commands.at(-1)!, rolesDefaultsSpecs, { method: "post" });
const rolesDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id of the role to remove.", type: "string", required: true, resource: { listPath: "/sales-reps/roles", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsRights
  .command(`roles-delete`)
  .description(`A role is a set of rights a tenant gives its sales users: the permission keys it grants, how far they reach (\`own\`, \`team\` or \`all\`) and the limits it states. A sales user holds several roles, and the union is what they may do. Four are built in — \`read_only\`, \`field_sales\`, \`inside_sales\`, \`sales_management\` — and a sales user's record stores the keys. Refused for a built-in role, which is switched off instead (the next upgrade would seed it again), and for a role a sales user still holds, whose list would then name nothing.`)
  .alias("sales-reps-roles-delete")
  .option(`--id <id>`, `The row id of the role to remove.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          rolesDeleteSpecs,
          _command,
        );
        await confirmDestructive(`sales-reps-rights roles-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/roles\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(salesRepsRights.commands.at(-1)!, rolesDeleteSpecs, { method: "delete", destructive: true });
const rolesGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id of the role.", type: "string", required: true, resource: { listPath: "/sales-reps/roles", hasLimit: true } },
];
salesRepsRights
  .command(`roles-get`)
  .description(`A role is a set of rights a tenant gives its sales users: the permission keys it grants, how far they reach (\`own\`, \`team\` or \`all\`) and the limits it states. A sales user holds several roles, and the union is what they may do. Four are built in — \`read_only\`, \`field_sales\`, \`inside_sales\`, \`sales_management\` — and a sales user's record stores the keys. One role by its row id. A caller holding a key filters the list with \`?key=\`.`)
  .alias("sales-reps-roles-get")
  .option(`--id <id>`, `The row id of the role.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          rolesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/roles\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(salesRepsRights.commands.at(-1)!, rolesGetSpecs, { method: "get" });
const rolesUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id of the role to change.", type: "string", required: true, resource: { listPath: "/sales-reps/roles", hasLimit: true } },
  { key: "active", option: "--active <active>", name: "active", description: "False when the tenant switched this role off: it then grants nothing to anybody holding it, and it is not given anew (409 `role_inactive`). Whoever holds it keeps the code in their list, so switching it back on restores their rights. True by default. Defaults to true.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "What this role may do, in one sentence, as an administrator reads it under the choice.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "The description per language tag, on the same rule as `labels`.", type: "object", required: false },
  { key: "key", option: "--key <key>", name: "key", description: "The role as STORED, and what a sales user's `roles` list carries. Lowercase letters, digits, '-' and '_', starting with a letter. FIXED once created: every sales user holding the role stores it, so an edit sending another key is refused with 400 `key_immutable` — copy the role under a new key instead. The four built-in roles are `read_only`, `field_sales`, `inside_sales` and `sales_management`. Left out on a create, it is made from the title.", type: "string", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "The title per language tag. Answered, and NOT a query parameter — see the note on `metadata`.", type: "object", required: false },
  { key: "limits", option: "--limits <limits>", name: "limits", description: "The named numbers this role states, limit name to number. At the start the only limit is `discount_percent`, the highest discount in percent a holder may give without a release. A role that states none leaves the limit to the person's other roles; when none of them states one, the app enforcing it (quotes) applies its central limit alone. The central limit always caps a role's. Answered, and NOT a query parameter. A null value, or null for the whole object, states no limit.", type: "object", required: false },
  { key: "permissions", option: "--permissions [permissions...]", name: "permissions", description: "The permission keys this role grants, as the platform's ledger names them (`revenexx.orders.read`, `revenexx.sales_reps.act_for_buyer`), kept as rows of `role_permissions` — the shape the Cockpit role editor reads. Each key is defined once by the app that enforces it; this app checks only the shape of a key, because the ledger is the platform's. A key written in its old name, without vendor and app (`orders.read`), is stored in its new name. A key that does not apply to sales users is dropped by the gateway before any app sees it. Sent, it replaces the whole set; defaults to none.", type: "array", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where this role sits in the order a list offers the roles, ascending. Presentation only. Defaults to 0.", type: "integer", required: false },
  { key: "scope", option: "--scope <scope>", name: "scope", description: "How far this role's keys reach: `own` — the customers the person carries; `team` — the customers every member of the person's team carries (only their own when they have no team); `all` — every customer. It is an attribute of the role, never a key, and it is evaluated per key: a person holding two roles reaches, for each key, as far as the widest role granting it. Defaults to own.", type: "string", required: false, enum: ["own","team","all"] },
  { key: "title", option: "--title <title>", name: "title", description: "What this role is called, as an administrator reads it when giving it. At least one character; the per-language forms are in `labels`.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsRights
  .command(`roles-update`)
  .description(`A role is a set of rights a tenant gives its sales users: the permission keys it grants, how far they reach (\`own\`, \`team\` or \`all\`) and the limits it states. A sales user holds several roles, and the union is what they may do. Four are built in — \`read_only\`, \`field_sales\`, \`inside_sales\`, \`sales_management\` — and a sales user's record stores the keys. A partial update. A change of keys, scope or limits reaches every sales user holding the role within 30 seconds, without a new sign-in, because the gateway asks on every call. A built-in role is changed like any other. \`active: false\` switches the role off: it then grants nothing, and is not given anew. The key is fixed. \`permissions\`, when sent, replaces the whole key set.`)
  .alias("sales-reps-roles-update")
  .option(`--id <id>`, `The row id of the role to change.`)
  .option(
    `--active [value]`,
    `False when the tenant switched this role off: it then grants nothing to anybody holding it, and it is not given anew (409 \`role_inactive\`). Whoever holds it keeps the code in their list, so switching it back on restores their rights. True by default. Defaults to true.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `What this role may do, in one sentence, as an administrator reads it under the choice.`)
  .option(`--descriptions <descriptions>`, `The description per language tag, on the same rule as \`labels\`.`)
  .option(`--key <key>`, `The role as STORED, and what a sales user's \`roles\` list carries. Lowercase letters, digits, '-' and '_', starting with a letter. FIXED once created: every sales user holding the role stores it, so an edit sending another key is refused with 400 \`key_immutable\` — copy the role under a new key instead. The four built-in roles are \`read_only\`, \`field_sales\`, \`inside_sales\` and \`sales_management\`. Left out on a create, it is made from the title.`)
  .option(`--labels <labels>`, `The title per language tag. Answered, and NOT a query parameter — see the note on \`metadata\`.`)
  .option(`--limits <limits>`, `The named numbers this role states, limit name to number. At the start the only limit is \`discount_percent\`, the highest discount in percent a holder may give without a release. A role that states none leaves the limit to the person's other roles; when none of them states one, the app enforcing it (quotes) applies its central limit alone. The central limit always caps a role's. Answered, and NOT a query parameter. A null value, or null for the whole object, states no limit.`)
  .option(`--permissions [permissions...]`, `The permission keys this role grants, as the platform's ledger names them (\`revenexx.orders.read\`, \`revenexx.sales_reps.act_for_buyer\`), kept as rows of \`role_permissions\` — the shape the Cockpit role editor reads. Each key is defined once by the app that enforces it; this app checks only the shape of a key, because the ledger is the platform's. A key written in its old name, without vendor and app (\`orders.read\`), is stored in its new name. A key that does not apply to sales users is dropped by the gateway before any app sees it. Sent, it replaces the whole set; defaults to none.`)
  .option(`--position <position>`, `Where this role sits in the order a list offers the roles, ascending. Presentation only. Defaults to 0.`, parseInteger)
  .option(`--scope <scope>`, `How far this role's keys reach: \`own\` — the customers the person carries; \`team\` — the customers every member of the person's team carries (only their own when they have no team); \`all\` — every customer. It is an attribute of the role, never a key, and it is evaluated per key: a person holding two roles reaches, for each key, as far as the widest role granting it. Defaults to own.`)
  .option(`--title <title>`, `What this role is called, as an administrator reads it when giving it. At least one character; the per-language forms are in \`labels\`.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, description, descriptions, key, labels, limits, permissions, position, scope, title, idempotencyKey } = await promptForMissing(
          _options,
          rolesUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/roles\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
        if (key !== undefined) {
          _payload["key"] = key;
        }
        if (labels !== undefined) {
          _payload["labels"] = resolveBodyParam(labels);
        }
        if (limits !== undefined) {
          _payload["limits"] = resolveBodyParam(limits);
        }
        if (permissions !== undefined) {
          _payload["permissions"] = permissions;
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (scope !== undefined) {
          _payload["scope"] = scope;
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
registerPromptSpecs(salesRepsRights.commands.at(-1)!, rolesUpdateSpecs, { method: "put" });
const rolesCopySpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id of the role to copy.", type: "string", required: true, resource: { listPath: "/sales-reps/roles", hasLimit: true } },
  { key: "title", option: "--title <title>", name: "title", description: "What this role is called, as an administrator reads it when giving it. At least one character; the per-language forms are in `labels`.", type: "string", required: true },
  { key: "key", option: "--key <key>", name: "key", description: "The role as STORED, and what a sales user's `roles` list carries. Lowercase letters, digits, '-' and '_', starting with a letter. FIXED once created: every sales user holding the role stores it, so an edit sending another key is refused with 400 `key_immutable` — copy the role under a new key instead. The four built-in roles are `read_only`, `field_sales`, `inside_sales` and `sales_management`. Left out, it is made from the title.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsRights
  .command(`roles-copy`)
  .description(`A role is a set of rights a tenant gives its sales users: the permission keys it grants, how far they reach (\`own\`, \`team\` or \`all\`) and the limits it states. A sales user holds several roles, and the union is what they may do. Four are built in — \`read_only\`, \`field_sales\`, \`inside_sales\`, \`sales_management\` — and a sales user's record stores the keys. The new role starts with the keys, scope and limits of this one, active and not built in, under the title sent and a key made from it (or the one sent).`)
  .alias("sales-reps-roles-copy")
  .option(`--id <id>`, `The row id of the role to copy.`)
  .option(`--title <title>`, `What this role is called, as an administrator reads it when giving it. At least one character; the per-language forms are in \`labels\`.`)
  .option(`--key <key>`, `The role as STORED, and what a sales user's \`roles\` list carries. Lowercase letters, digits, '-' and '_', starting with a letter. FIXED once created: every sales user holding the role stores it, so an edit sending another key is refused with 400 \`key_immutable\` — copy the role under a new key instead. The four built-in roles are \`read_only\`, \`field_sales\`, \`inside_sales\` and \`sales_management\`. Left out, it is made from the title.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, title, key, idempotencyKey } = await promptForMissing(
          _options,
          rolesCopySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/roles\/{id}\/copy".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(salesRepsRights.commands.at(-1)!, rolesCopySpecs, { method: "post" });
const rolesPermissionsSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id of the role.", type: "string", required: true, resource: { listPath: "/sales-reps/roles", hasLimit: true } },
  { key: "permissions", option: "--permissions [permissions...]", name: "permissions", description: "The permission keys this role grants, as the platform's ledger names them (`revenexx.orders.read`, `revenexx.sales_reps.act_for_buyer`), kept as rows of `role_permissions` — the shape the Cockpit role editor reads. Each key is defined once by the app that enforces it; this app checks only the shape of a key, because the ledger is the platform's. A key written in its old name, without vendor and app (`orders.read`), is stored in its new name. A key that does not apply to sales users is dropped by the gateway before any app sees it.", type: "array", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsRights
  .command(`roles-permissions`)
  .description(`A role is a set of rights a tenant gives its sales users: the permission keys it grants, how far they reach (\`own\`, \`team\` or \`all\`) and the limits it states. A sales user holds several roles, and the union is what they may do. Four are built in — \`read_only\`, \`field_sales\`, \`inside_sales\`, \`sales_management\` — and a sales user's record stores the keys. The save of the Cockpit role editor, in the shape the customers app set for its roles: \`{ permissions }\` is the whole set, so a key left out is taken away. It reaches every holder within 30 seconds, without a new sign-in. The keys are kept as rows of \`role_permissions\`, which the editor reads.`)
  .alias("sales-reps-roles-permissions")
  .option(`--id <id>`, `The row id of the role.`)
  .option(`--permissions [permissions...]`, `The permission keys this role grants, as the platform's ledger names them (\`revenexx.orders.read\`, \`revenexx.sales_reps.act_for_buyer\`), kept as rows of \`role_permissions\` — the shape the Cockpit role editor reads. Each key is defined once by the app that enforces it; this app checks only the shape of a key, because the ledger is the platform's. A key written in its old name, without vendor and app (\`orders.read\`), is stored in its new name. A key that does not apply to sales users is dropped by the gateway before any app sees it.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, permissions, idempotencyKey } = await promptForMissing(
          _options,
          rolesPermissionsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/roles\/{id}\/permissions".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (permissions !== undefined) {
          _payload["permissions"] = permissions;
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
registerPromptSpecs(salesRepsRights.commands.at(-1)!, rolesPermissionsSpecs, { method: "put" });
const teamsListSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Filter to rows whose `id` is exactly this value. The row's own id, generated by the database. A caller never sends one — it reads one back and puts it in the path of every later call.", type: "string", required: false },
  { key: "code", option: "--code <code>", name: "code", description: "Filter to rows whose `code` is exactly this value. The team as STORED, and what a member's `team_code` carries. Letters, digits, '.', '-' and '_', starting with a letter or a digit. Fixed once created, because every member's record stores it.", type: "string", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "Filter to rows whose `name` is exactly this value. What the team is called, as a list shows it. At least one character.", type: "string", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "Filter to rows whose `description` is exactly this value. What the team is, in a sentence. Optional.", type: "string", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Exact equality — this API has no range filter. To bound a period, sort with `order` and page. When the row was created. Server-set: it is in no request body, and a value sent for it is ignored.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "Exact equality — this API has no range filter. To bound a period, sort with `order` and page. When the row was last written. Server-set — every route that changes this row stamps it.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200). A larger value is clamped rather than refused.", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0). Page with `page.total` and `page.hasMore`.", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc' — a bare column sorts ascending. The column has to be one this entity has; anything else is refused with 400.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
salesRepsRights
  .command(`teams-list`)
  .description(`A team groups sales users: a sales user belongs to at most one (\`team_code\` on their record), and the scope \`team\` reaches the customers every member carries. The members are the sales users whose \`team_code\` names the team: GET /sales-reps/reps?team_code=….`)
  .alias("sales-reps-teams-list")
  .option(`--id <id>`, `Filter to rows whose \`id\` is exactly this value. The row's own id, generated by the database. A caller never sends one — it reads one back and puts it in the path of every later call.`)
  .option(`--code <code>`, `Filter to rows whose \`code\` is exactly this value. The team as STORED, and what a member's \`team_code\` carries. Letters, digits, '.', '-' and '_', starting with a letter or a digit. Fixed once created, because every member's record stores it.`)
  .option(`--name <name>`, `Filter to rows whose \`name\` is exactly this value. What the team is called, as a list shows it. At least one character.`)
  .option(`--description <description>`, `Filter to rows whose \`description\` is exactly this value. What the team is, in a sentence. Optional.`)
  .option(`--created-at <created-at>`, `Exact equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the row was created. Server-set: it is in no request body, and a value sent for it is ignored.`)
  .option(`--updated-at <updated-at>`, `Exact equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the row was last written. Server-set — every route that changes this row stamps it.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200). A larger value is clamped rather than refused.`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0). Page with \`page.total\` and \`page.hasMore\`.`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc' — a bare column sorts ascending. The column has to be one this entity has; anything else is refused with 400.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, code, name, description, createdAt, updatedAt, limit, offset, order, filter } = await promptForMissing(
          _options,
          teamsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/teams";
        const _query: QueryPair[] = [];
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (code !== undefined) {
          appendQuery(_query, "code", code, "form", true, false);
        }
        if (name !== undefined) {
          appendQuery(_query, "name", name, "form", true, false);
        }
        if (description !== undefined) {
          appendQuery(_query, "description", description, "form", true, false);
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
registerPromptSpecs(salesRepsRights.commands.at(-1)!, teamsListSpecs, { method: "get" });
const teamsCreateSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", description: "The team as STORED, and what a member's `team_code` carries. Letters, digits, '.', '-' and '_', starting with a letter or a digit. Fixed once created, because every member's record stores it.", type: "string", required: true },
  { key: "name", option: "--name <name>", name: "name", description: "What the team is called, as a list shows it. At least one character.", type: "string", required: true },
  { key: "description", option: "--description <description>", name: "description", description: "What the team is, in a sentence. Optional.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsRights
  .command(`teams-create`)
  .description(`A team groups sales users: a sales user belongs to at most one (\`team_code\` on their record), and the scope \`team\` reaches the customers every member carries. \`code\` and \`name\` are owed; the code is fixed once created.`)
  .alias("sales-reps-teams-create")
  .option(`--code <code>`, `The team as STORED, and what a member's \`team_code\` carries. Letters, digits, '.', '-' and '_', starting with a letter or a digit. Fixed once created, because every member's record stores it.`)
  .option(`--name <name>`, `What the team is called, as a list shows it. At least one character.`)
  .option(`--description <description>`, `What the team is, in a sentence. Optional.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, name, description, idempotencyKey } = await promptForMissing(
          _options,
          teamsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/teams";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (name !== undefined) {
          _payload["name"] = name;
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
registerPromptSpecs(salesRepsRights.commands.at(-1)!, teamsCreateSpecs, { method: "post" });
const teamsDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id of the team.", type: "string", required: true, resource: { listPath: "/sales-reps/teams", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsRights
  .command(`teams-delete`)
  .description(`A team groups sales users: a sales user belongs to at most one (\`team_code\` on their record), and the scope \`team\` reaches the customers every member carries. Refused while a sales user still belongs to it: move them to another team, or to none, first.`)
  .alias("sales-reps-teams-delete")
  .option(`--id <id>`, `The row id of the team.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          teamsDeleteSpecs,
          _command,
        );
        await confirmDestructive(`sales-reps-rights teams-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/teams\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(salesRepsRights.commands.at(-1)!, teamsDeleteSpecs, { method: "delete", destructive: true });
const teamsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id of the team.", type: "string", required: true, resource: { listPath: "/sales-reps/teams", hasLimit: true } },
];
salesRepsRights
  .command(`teams-get`)
  .description(`A team groups sales users: a sales user belongs to at most one (\`team_code\` on their record), and the scope \`team\` reaches the customers every member carries.`)
  .alias("sales-reps-teams-get")
  .option(`--id <id>`, `The row id of the team.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          teamsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/teams\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(salesRepsRights.commands.at(-1)!, teamsGetSpecs, { method: "get" });
const teamsUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id of the team.", type: "string", required: true, resource: { listPath: "/sales-reps/teams", hasLimit: true } },
  { key: "code", option: "--code <code>", name: "code", description: "The team as STORED, and what a member's `team_code` carries. Letters, digits, '.', '-' and '_', starting with a letter or a digit. Fixed once created, because every member's record stores it. May be sent only unchanged.", type: "string", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "What the team is, in a sentence. Optional.", type: "string", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "What the team is called, as a list shows it. At least one character.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsRights
  .command(`teams-update`)
  .description(`A team groups sales users: a sales user belongs to at most one (\`team_code\` on their record), and the scope \`team\` reaches the customers every member carries. A partial update of \`name\` and \`description\`. The code is fixed.`)
  .alias("sales-reps-teams-update")
  .option(`--id <id>`, `The row id of the team.`)
  .option(`--code <code>`, `The team as STORED, and what a member's \`team_code\` carries. Letters, digits, '.', '-' and '_', starting with a letter or a digit. Fixed once created, because every member's record stores it. May be sent only unchanged.`)
  .option(`--description <description>`, `What the team is, in a sentence. Optional.`)
  .option(`--name <name>`, `What the team is called, as a list shows it. At least one character.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, code, description, name, idempotencyKey } = await promptForMissing(
          _options,
          teamsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/teams\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (name !== undefined) {
          _payload["name"] = name;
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
registerPromptSpecs(salesRepsRights.commands.at(-1)!, teamsUpdateSpecs, { method: "put" });
