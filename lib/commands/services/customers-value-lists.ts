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

export const customersValueLists = commandGroup("customers-value-lists")
  .description(
    commandDescriptions["customersValueLists"] ??
      `The value sets a merchant owns, and the fixed ones they do not. Payment terms, address types, lifecycle stages and activity types were CHECK constraints until a wholesaler wanted net 45 and a pipeline step of their own — they are the tenant's ROWS now, so adding one is a call rather than a release of this app, and the document recipient types joined them as the fifth. Alongside them the vocabularies: the enums this app really does fix (status, registration status, membership source, shipping advice), published with the titles, descriptions and badge tones a client needs to render a value it has never seen. Plus the one call that seeds a fresh tenant with every set.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const addressTypesListSpecs: PromptSpec[] = [
  { key: "active", option: "--active <active>", name: "active", description: "true answers only the values still on offer (what a picker lists), false only the retired ones. Left out, every value comes back — a read never hides a retired value unless asked.", type: "boolean", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
customersValueLists
  .command(`address-types-list`)
  .description(`What an address is used for. Billing and shipping are what a checkout needs; a works entrance or a central accounts office is the tenant's own. A fresh install is seeded with billing, shipping, and the set seeds on first read too, so the page is never empty and \`addresses.type\` always has a value it may carry. The whole set comes back in one page in the tenant's own order — this route takes no limit/offset/order, so \`page\` describes the full set. Retired values are included; \`?active=true\` answers only the values on offer, \`?active=false\` only the retired ones. No other filter is taken.`)
  .alias("customers-address-types-list")
  .option(
    `--active [value]`,
    `true answers only the values still on offer (what a picker lists), false only the retired ones. Left out, every value comes back — a read never hides a retired value unless asked.`,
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
        const { active, filter } = await promptForMissing(
          _options,
          addressTypesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/address-types";
        const _query: QueryPair[] = [];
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, addressTypesListSpecs, { method: "get" });
const addressTypesCreateSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", description: "What `addresses.type` will store. Lowercase, starting with a letter; immutable afterwards.", type: "string", required: true },
  { key: "title", option: "--title <title>", name: "title", description: "The fallback name shown when no locale matches.", type: "string", required: true },
  { key: "active", option: "--active <active>", name: "active", description: "Whether pickers offer this value. Default true. An inactive value cannot be created as the default.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "One line of help for whoever picks this value.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "Localized descriptions, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `description`.", type: "object", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Promote this value; the previous default is demoted in the same call.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized titles, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `title`.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where it sits in the set, ascending. Default 0.", type: "integer", required: false },
  { key: "tone", option: "--tone <tone>", name: "tone", description: "Semantic badge colour.", type: "string", required: false, enum: ["neutral","info","success","warning","danger"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`address-types-create`)
  .description(`Extends this tenant's address types set with a value of their own — the whole reason these four stopped being CHECK constraints. What an address is used for. Billing and shipping are what a checkout needs; a works entrance or a central accounts office is the tenant's own. The code is lowercase and becomes what \`addresses.type\` stores; it cannot be changed afterwards, because every record carrying it would be orphaned.`)
  .alias("customers-address-types-create")
  .option(`--code <code>`, `What \`addresses.type\` will store. Lowercase, starting with a letter; immutable afterwards.`)
  .option(`--title <title>`, `The fallback name shown when no locale matches.`)
  .option(
    `--active [value]`,
    `Whether pickers offer this value. Default true. An inactive value cannot be created as the default.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `One line of help for whoever picks this value.`)
  .option(`--descriptions <descriptions>`, `Localized descriptions, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`description\`.`)
  .option(
    `--is-default [value]`,
    `Promote this value; the previous default is demoted in the same call.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Localized titles, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`title\`.`)
  .option(`--position <position>`, `Where it sits in the set, ascending. Default 0.`, parseInteger)
  .option(`--tone <tone>`, `Semantic badge colour.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, title, active, description, descriptions, isDefault, labels, position, tone, idempotencyKey } = await promptForMissing(
          _options,
          addressTypesCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/address-types";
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, addressTypesCreateSpecs, { method: "post" });
const addressTypesDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The address type to remove.", type: "string", required: true, resource: { listPath: "/customers/address-types", hasLimit: false } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`address-types-delete`)
  .description(`Takes a value out of the address types set. There is no foreign key behind \`addresses.type\` — one added to a table that starts empty fails the migration of every existing tenant — so this route IS the integrity: it refuses while any record still carries the code, and it refuses to empty the set. Retiring a value that is in use is therefore a two-step job: move the records onto another value first, then remove it.`)
  .alias("customers-address-types-delete")
  .option(`--id <id>`, `The address type to remove.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          addressTypesDeleteSpecs,
          _command,
        );
        await confirmDestructive(`customers-value-lists address-types-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/address-types\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, addressTypesDeleteSpecs, { method: "delete", destructive: true });
const addressTypesGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The address type to read. Note that records store the CODE, not this id.", type: "string", required: true, resource: { listPath: "/customers/address-types", hasLimit: false } },
];
customersValueLists
  .command(`address-types-get`)
  .description(`One value of the address types set, by its id — its code, its fallback title, the per-language \`labels\` an operator reads and the badge \`tone\` a client renders it with. What an address is used for. Billing and shipping are what a checkout needs; a works entrance or a central accounts office is the tenant's own. Reading one value is the rare path: \`GET /customers/address-types\` answers the whole set in a single page, which is what a select needs.`)
  .alias("customers-address-types-get")
  .option(`--id <id>`, `The address type to read. Note that records store the CODE, not this id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          addressTypesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/address-types\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, addressTypesGetSpecs, { method: "get" });
const addressTypesUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The address type to edit.", type: "string", required: true, resource: { listPath: "/customers/address-types", hasLimit: false } },
  { key: "active", option: "--active <active>", name: "active", description: "False retires the value: records that carry it keep it, pickers stop offering it. Refused on the default — make another entry the default first.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "One line of help for whoever picks this value.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "Localized descriptions, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `description`.", type: "object", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Promote this value; the previous default is demoted. Refused for an inactive value.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized titles, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `title`.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where it sits in the set, ascending.", type: "integer", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "The fallback name shown when no locale matches.", type: "string", required: false },
  { key: "tone", option: "--tone <tone>", name: "tone", description: "Semantic badge colour.", type: "string", required: false, enum: ["neutral","info","success","warning","danger"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`address-types-update`)
  .description(`Everything about a value except the value itself: its titles, its help text, its badge tone, its \`position\` in the select, and which one of the set is the default. The \`code\` is immutable, so no record carrying it is ever orphaned by an edit here — a merchant who retitles \`shipping\` to wording of their own changes what people READ and nothing about what \`addresses.type\` stores. Seeded values (\`is_system\`) are renameable like any other, and re-seeding leaves the rename alone.`)
  .alias("customers-address-types-update")
  .option(`--id <id>`, `The address type to edit.`)
  .option(
    `--active [value]`,
    `False retires the value: records that carry it keep it, pickers stop offering it. Refused on the default — make another entry the default first.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `One line of help for whoever picks this value.`)
  .option(`--descriptions <descriptions>`, `Localized descriptions, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`description\`.`)
  .option(
    `--is-default [value]`,
    `Promote this value; the previous default is demoted. Refused for an inactive value.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Localized titles, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`title\`.`)
  .option(`--position <position>`, `Where it sits in the set, ascending.`, parseInteger)
  .option(`--title <title>`, `The fallback name shown when no locale matches.`)
  .option(`--tone <tone>`, `Semantic badge colour.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, description, descriptions, isDefault, labels, position, title, tone, idempotencyKey } = await promptForMissing(
          _options,
          addressTypesUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/address-types\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, addressTypesUpdateSpecs, { method: "put" });
const contactEventKindsListSpecs: PromptSpec[] = [
  { key: "active", option: "--active <active>", name: "active", description: "true answers only the values still on offer (what a picker lists), false only the retired ones. Left out, every value comes back — a read never hides a retired value unless asked.", type: "boolean", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
customersValueLists
  .command(`contact-event-kinds-list`)
  .description(`What kind of entry lands on a customer timeline. 'system' is the app's own decision trail and a caller may not file one, whatever the set says. A fresh install is seeded with system, note, call, email, meeting, visit, task, and the set seeds on first read too, so the page is never empty and \`contact_events.kind\` always has a value it may carry. The whole set comes back in one page in the tenant's own order — this route takes no limit/offset/order, so \`page\` describes the full set. Retired values are included; \`?active=true\` answers only the values on offer, \`?active=false\` only the retired ones. No other filter is taken.`)
  .alias("customers-contact-event-kinds-list")
  .option(
    `--active [value]`,
    `true answers only the values still on offer (what a picker lists), false only the retired ones. Left out, every value comes back — a read never hides a retired value unless asked.`,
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
        const { active, filter } = await promptForMissing(
          _options,
          contactEventKindsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contact-event-kinds";
        const _query: QueryPair[] = [];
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, contactEventKindsListSpecs, { method: "get" });
const contactEventKindsCreateSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", description: "What `contact_events.kind` will store. Lowercase, starting with a letter; immutable afterwards.", type: "string", required: true },
  { key: "title", option: "--title <title>", name: "title", description: "The fallback name shown when no locale matches.", type: "string", required: true },
  { key: "active", option: "--active <active>", name: "active", description: "Whether pickers offer this value. Default true. An inactive value cannot be created as the default.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "One line of help for whoever picks this value.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "Localized descriptions, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `description`.", type: "object", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Promote this value; the previous default is demoted in the same call.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized titles, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `title`.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where it sits in the set, ascending. Default 0.", type: "integer", required: false },
  { key: "tone", option: "--tone <tone>", name: "tone", description: "Semantic badge colour.", type: "string", required: false, enum: ["neutral","info","success","warning","danger"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`contact-event-kinds-create`)
  .description(`Extends this tenant's activity types set with a value of their own — the whole reason these four stopped being CHECK constraints. What kind of entry lands on a customer timeline. 'system' is the app's own decision trail and a caller may not file one, whatever the set says. The code is lowercase and becomes what \`contact_events.kind\` stores; it cannot be changed afterwards, because every record carrying it would be orphaned.`)
  .alias("customers-contact-event-kinds-create")
  .option(`--code <code>`, `What \`contact_events.kind\` will store. Lowercase, starting with a letter; immutable afterwards.`)
  .option(`--title <title>`, `The fallback name shown when no locale matches.`)
  .option(
    `--active [value]`,
    `Whether pickers offer this value. Default true. An inactive value cannot be created as the default.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `One line of help for whoever picks this value.`)
  .option(`--descriptions <descriptions>`, `Localized descriptions, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`description\`.`)
  .option(
    `--is-default [value]`,
    `Promote this value; the previous default is demoted in the same call.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Localized titles, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`title\`.`)
  .option(`--position <position>`, `Where it sits in the set, ascending. Default 0.`, parseInteger)
  .option(`--tone <tone>`, `Semantic badge colour.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, title, active, description, descriptions, isDefault, labels, position, tone, idempotencyKey } = await promptForMissing(
          _options,
          contactEventKindsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contact-event-kinds";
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, contactEventKindsCreateSpecs, { method: "post" });
const contactEventKindsDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The activity type to remove.", type: "string", required: true, resource: { listPath: "/customers/contact-event-kinds", hasLimit: false } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`contact-event-kinds-delete`)
  .description(`Takes a value out of the activity types set. There is no foreign key behind \`contact_events.kind\` — one added to a table that starts empty fails the migration of every existing tenant — so this route IS the integrity: it refuses while any record still carries the code, and it refuses to empty the set. Retiring a value that is in use is therefore a two-step job: move the records onto another value first, then remove it.`)
  .alias("customers-contact-event-kinds-delete")
  .option(`--id <id>`, `The activity type to remove.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          contactEventKindsDeleteSpecs,
          _command,
        );
        await confirmDestructive(`customers-value-lists contact-event-kinds-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contact-event-kinds\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, contactEventKindsDeleteSpecs, { method: "delete", destructive: true });
const contactEventKindsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The activity type to read. Note that records store the CODE, not this id.", type: "string", required: true, resource: { listPath: "/customers/contact-event-kinds", hasLimit: false } },
];
customersValueLists
  .command(`contact-event-kinds-get`)
  .description(`One value of the activity types set, by its id — its code, its fallback title, the per-language \`labels\` an operator reads and the badge \`tone\` a client renders it with. What kind of entry lands on a customer timeline. 'system' is the app's own decision trail and a caller may not file one, whatever the set says. Reading one value is the rare path: \`GET /customers/contact-event-kinds\` answers the whole set in a single page, which is what a select needs.`)
  .alias("customers-contact-event-kinds-get")
  .option(`--id <id>`, `The activity type to read. Note that records store the CODE, not this id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          contactEventKindsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contact-event-kinds\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, contactEventKindsGetSpecs, { method: "get" });
const contactEventKindsUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The activity type to edit.", type: "string", required: true, resource: { listPath: "/customers/contact-event-kinds", hasLimit: false } },
  { key: "active", option: "--active <active>", name: "active", description: "False retires the value: records that carry it keep it, pickers stop offering it. Refused on the default — make another entry the default first.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "One line of help for whoever picks this value.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "Localized descriptions, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `description`.", type: "object", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Promote this value; the previous default is demoted. Refused for an inactive value.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized titles, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `title`.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where it sits in the set, ascending.", type: "integer", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "The fallback name shown when no locale matches.", type: "string", required: false },
  { key: "tone", option: "--tone <tone>", name: "tone", description: "Semantic badge colour.", type: "string", required: false, enum: ["neutral","info","success","warning","danger"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`contact-event-kinds-update`)
  .description(`Everything about a value except the value itself: its titles, its help text, its badge tone, its \`position\` in the select, and which one of the set is the default. The \`code\` is immutable, so no record carrying it is ever orphaned by an edit here — a merchant who retitles \`call\` to wording of their own changes what people READ and nothing about what \`contact_events.kind\` stores. Seeded values (\`is_system\`) are renameable like any other, and re-seeding leaves the rename alone.`)
  .alias("customers-contact-event-kinds-update")
  .option(`--id <id>`, `The activity type to edit.`)
  .option(
    `--active [value]`,
    `False retires the value: records that carry it keep it, pickers stop offering it. Refused on the default — make another entry the default first.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `One line of help for whoever picks this value.`)
  .option(`--descriptions <descriptions>`, `Localized descriptions, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`description\`.`)
  .option(
    `--is-default [value]`,
    `Promote this value; the previous default is demoted. Refused for an inactive value.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Localized titles, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`title\`.`)
  .option(`--position <position>`, `Where it sits in the set, ascending.`, parseInteger)
  .option(`--title <title>`, `The fallback name shown when no locale matches.`)
  .option(`--tone <tone>`, `Semantic badge colour.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, description, descriptions, isDefault, labels, position, title, tone, idempotencyKey } = await promptForMissing(
          _options,
          contactEventKindsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contact-event-kinds\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, contactEventKindsUpdateSpecs, { method: "put" });
const contactLifecycleStagesListSpecs: PromptSpec[] = [
  { key: "active", option: "--active <active>", name: "active", description: "true answers only the values still on offer (what a picker lists), false only the retired ones. Left out, every value comes back — a read never hides a retired value unless asked.", type: "boolean", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
customersValueLists
  .command(`contact-lifecycle-stages-list`)
  .description(`Where a PERSON stands in the marketing and sales funnel, apart from the company's stage. The marketing apps name the six seeded codes; a merchant may rename them and add steps of their own. A fresh install is seeded with subscriber, lead, mql, sql, opportunity, customer, and the set seeds on first read too, so the page is never empty and \`contacts.lifecycle_stage\` always has a value it may carry. The whole set comes back in one page in the tenant's own order — this route takes no limit/offset/order, so \`page\` describes the full set. Retired values are included; \`?active=true\` answers only the values on offer, \`?active=false\` only the retired ones. No other filter is taken.`)
  .alias("customers-contact-lifecycle-stages-list")
  .option(
    `--active [value]`,
    `true answers only the values still on offer (what a picker lists), false only the retired ones. Left out, every value comes back — a read never hides a retired value unless asked.`,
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
        const { active, filter } = await promptForMissing(
          _options,
          contactLifecycleStagesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contact-lifecycle-stages";
        const _query: QueryPair[] = [];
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, contactLifecycleStagesListSpecs, { method: "get" });
const contactLifecycleStagesCreateSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", description: "What `contacts.lifecycle_stage` will store. Lowercase, starting with a letter; immutable afterwards.", type: "string", required: true },
  { key: "title", option: "--title <title>", name: "title", description: "The fallback name shown when no locale matches.", type: "string", required: true },
  { key: "active", option: "--active <active>", name: "active", description: "Whether pickers offer this value. Default true. An inactive value cannot be created as the default.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "One line of help for whoever picks this value.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "Localized descriptions, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `description`.", type: "object", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Promote this value; the previous default is demoted in the same call.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized titles, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `title`.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where it sits in the set, ascending. Default 0.", type: "integer", required: false },
  { key: "tone", option: "--tone <tone>", name: "tone", description: "Semantic badge colour.", type: "string", required: false, enum: ["neutral","info","success","warning","danger"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`contact-lifecycle-stages-create`)
  .description(`Extends this tenant's contact stages set with a value of their own — the whole reason these four stopped being CHECK constraints. Where a PERSON stands in the marketing and sales funnel, apart from the company's stage. The marketing apps name the six seeded codes; a merchant may rename them and add steps of their own. The code is lowercase and becomes what \`contacts.lifecycle_stage\` stores; it cannot be changed afterwards, because every record carrying it would be orphaned.`)
  .alias("customers-contact-lifecycle-stages-create")
  .option(`--code <code>`, `What \`contacts.lifecycle_stage\` will store. Lowercase, starting with a letter; immutable afterwards.`)
  .option(`--title <title>`, `The fallback name shown when no locale matches.`)
  .option(
    `--active [value]`,
    `Whether pickers offer this value. Default true. An inactive value cannot be created as the default.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `One line of help for whoever picks this value.`)
  .option(`--descriptions <descriptions>`, `Localized descriptions, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`description\`.`)
  .option(
    `--is-default [value]`,
    `Promote this value; the previous default is demoted in the same call.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Localized titles, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`title\`.`)
  .option(`--position <position>`, `Where it sits in the set, ascending. Default 0.`, parseInteger)
  .option(`--tone <tone>`, `Semantic badge colour.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, title, active, description, descriptions, isDefault, labels, position, tone, idempotencyKey } = await promptForMissing(
          _options,
          contactLifecycleStagesCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contact-lifecycle-stages";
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, contactLifecycleStagesCreateSpecs, { method: "post" });
const contactLifecycleStagesDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The contact stage to remove.", type: "string", required: true, resource: { listPath: "/customers/contact-lifecycle-stages", hasLimit: false } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`contact-lifecycle-stages-delete`)
  .description(`Takes a value out of the contact stages set. There is no foreign key behind \`contacts.lifecycle_stage\` — one added to a table that starts empty fails the migration of every existing tenant — so this route IS the integrity: it refuses while any record still carries the code, and it refuses to empty the set. Retiring a value that is in use is therefore a two-step job: move the records onto another value first, then remove it.`)
  .alias("customers-contact-lifecycle-stages-delete")
  .option(`--id <id>`, `The contact stage to remove.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          contactLifecycleStagesDeleteSpecs,
          _command,
        );
        await confirmDestructive(`customers-value-lists contact-lifecycle-stages-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contact-lifecycle-stages\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, contactLifecycleStagesDeleteSpecs, { method: "delete", destructive: true });
const contactLifecycleStagesGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The contact stage to read. Note that records store the CODE, not this id.", type: "string", required: true, resource: { listPath: "/customers/contact-lifecycle-stages", hasLimit: false } },
];
customersValueLists
  .command(`contact-lifecycle-stages-get`)
  .description(`One value of the contact stages set, by its id — its code, its fallback title, the per-language \`labels\` an operator reads and the badge \`tone\` a client renders it with. Where a PERSON stands in the marketing and sales funnel, apart from the company's stage. The marketing apps name the six seeded codes; a merchant may rename them and add steps of their own. Reading one value is the rare path: \`GET /customers/contact-lifecycle-stages\` answers the whole set in a single page, which is what a select needs.`)
  .alias("customers-contact-lifecycle-stages-get")
  .option(`--id <id>`, `The contact stage to read. Note that records store the CODE, not this id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          contactLifecycleStagesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contact-lifecycle-stages\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, contactLifecycleStagesGetSpecs, { method: "get" });
const contactLifecycleStagesUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The contact stage to edit.", type: "string", required: true, resource: { listPath: "/customers/contact-lifecycle-stages", hasLimit: false } },
  { key: "active", option: "--active <active>", name: "active", description: "False retires the value: records that carry it keep it, pickers stop offering it. Refused on the default — make another entry the default first.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "One line of help for whoever picks this value.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "Localized descriptions, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `description`.", type: "object", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Promote this value; the previous default is demoted. Refused for an inactive value.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized titles, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `title`.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where it sits in the set, ascending.", type: "integer", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "The fallback name shown when no locale matches.", type: "string", required: false },
  { key: "tone", option: "--tone <tone>", name: "tone", description: "Semantic badge colour.", type: "string", required: false, enum: ["neutral","info","success","warning","danger"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`contact-lifecycle-stages-update`)
  .description(`Everything about a value except the value itself: its titles, its help text, its badge tone, its \`position\` in the select, and which one of the set is the default. The \`code\` is immutable, so no record carrying it is ever orphaned by an edit here — a merchant who retitles \`lead\` to wording of their own changes what people READ and nothing about what \`contacts.lifecycle_stage\` stores. Seeded values (\`is_system\`) are renameable like any other, and re-seeding leaves the rename alone.`)
  .alias("customers-contact-lifecycle-stages-update")
  .option(`--id <id>`, `The contact stage to edit.`)
  .option(
    `--active [value]`,
    `False retires the value: records that carry it keep it, pickers stop offering it. Refused on the default — make another entry the default first.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `One line of help for whoever picks this value.`)
  .option(`--descriptions <descriptions>`, `Localized descriptions, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`description\`.`)
  .option(
    `--is-default [value]`,
    `Promote this value; the previous default is demoted. Refused for an inactive value.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Localized titles, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`title\`.`)
  .option(`--position <position>`, `Where it sits in the set, ascending.`, parseInteger)
  .option(`--title <title>`, `The fallback name shown when no locale matches.`)
  .option(`--tone <tone>`, `Semantic badge colour.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, description, descriptions, isDefault, labels, position, title, tone, idempotencyKey } = await promptForMissing(
          _options,
          contactLifecycleStagesUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contact-lifecycle-stages\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, contactLifecycleStagesUpdateSpecs, { method: "put" });
const contactPointKindsListSpecs: PromptSpec[] = [
  { key: "active", option: "--active <active>", name: "active", description: "true answers only the values still on offer (what a picker lists), false only the retired ones. Left out, every value comes back — a read never hides a retired value unless asked.", type: "boolean", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
customersValueLists
  .command(`contact-point-kinds-list`)
  .description(`Which document a contact point receives. Four is what an ERP delivers per debtor; a merchant whose own mails a credit note or a statement separately adds theirs. A fresh install is seeded with invoice, order_confirmation, shipping_notice, dunning, and the set seeds on first read too, so the page is never empty. The whole set comes back in one page in the tenant's own order — this route takes no limit/offset/order, so \`page\` describes the full set. Retired values are included; \`?active=true\` answers only the values on offer, \`?active=false\` only the retired ones. No other filter is taken.`)
  .alias("customers-contact-point-kinds-list")
  .option(
    `--active [value]`,
    `true answers only the values still on offer (what a picker lists), false only the retired ones. Left out, every value comes back — a read never hides a retired value unless asked.`,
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
        const { active, filter } = await promptForMissing(
          _options,
          contactPointKindsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contact-point-kinds";
        const _query: QueryPair[] = [];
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, contactPointKindsListSpecs, { method: "get" });
const contactPointKindsCreateSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", description: "What `contact_points.kind` will store. Lowercase, starting with a letter; immutable afterwards.", type: "string", required: true },
  { key: "title", option: "--title <title>", name: "title", description: "The fallback name shown when no locale matches.", type: "string", required: true },
  { key: "active", option: "--active <active>", name: "active", description: "Whether pickers offer this value. Default true. An inactive value cannot be created as the default.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "One line of help for whoever picks this value.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "Localized descriptions, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `description`.", type: "object", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Promote this value; the previous default is demoted in the same call.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized titles, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `title`.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where it sits in the set, ascending. Default 0.", type: "integer", required: false },
  { key: "tone", option: "--tone <tone>", name: "tone", description: "Semantic badge colour.", type: "string", required: false, enum: ["neutral","info","success","warning","danger"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`contact-point-kinds-create`)
  .description(`Extends this tenant's recipient types set with a value of their own — the whole reason these four stopped being CHECK constraints. Which document a contact point receives. Four is what an ERP delivers per debtor; a merchant whose own mails a credit note or a statement separately adds theirs. The code is lowercase and becomes what \`contact_points.kind\` stores; it cannot be changed afterwards, because every record carrying it would be orphaned.`)
  .alias("customers-contact-point-kinds-create")
  .option(`--code <code>`, `What \`contact_points.kind\` will store. Lowercase, starting with a letter; immutable afterwards.`)
  .option(`--title <title>`, `The fallback name shown when no locale matches.`)
  .option(
    `--active [value]`,
    `Whether pickers offer this value. Default true. An inactive value cannot be created as the default.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `One line of help for whoever picks this value.`)
  .option(`--descriptions <descriptions>`, `Localized descriptions, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`description\`.`)
  .option(
    `--is-default [value]`,
    `Promote this value; the previous default is demoted in the same call.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Localized titles, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`title\`.`)
  .option(`--position <position>`, `Where it sits in the set, ascending. Default 0.`, parseInteger)
  .option(`--tone <tone>`, `Semantic badge colour.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, title, active, description, descriptions, isDefault, labels, position, tone, idempotencyKey } = await promptForMissing(
          _options,
          contactPointKindsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contact-point-kinds";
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, contactPointKindsCreateSpecs, { method: "post" });
const contactPointKindsDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The recipient type to remove.", type: "string", required: true, resource: { listPath: "/customers/contact-point-kinds", hasLimit: false } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`contact-point-kinds-delete`)
  .description(`Takes a value out of the recipient types set. There is no foreign key behind \`contact_points.kind\` — one added to a table that starts empty fails the migration of every existing tenant — so this route IS the integrity: it refuses while any record still carries the code, and it refuses to empty the set. Retiring a value that is in use is therefore a two-step job: move the records onto another value first, then remove it.`)
  .alias("customers-contact-point-kinds-delete")
  .option(`--id <id>`, `The recipient type to remove.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          contactPointKindsDeleteSpecs,
          _command,
        );
        await confirmDestructive(`customers-value-lists contact-point-kinds-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contact-point-kinds\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, contactPointKindsDeleteSpecs, { method: "delete", destructive: true });
const contactPointKindsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The recipient type to read. Note that records store the CODE, not this id.", type: "string", required: true, resource: { listPath: "/customers/contact-point-kinds", hasLimit: false } },
];
customersValueLists
  .command(`contact-point-kinds-get`)
  .description(`One value of the recipient types set, by its id — its code, its fallback title, the per-language \`labels\` an operator reads and the badge \`tone\` a client renders it with. Which document a contact point receives. Four is what an ERP delivers per debtor; a merchant whose own mails a credit note or a statement separately adds theirs. Reading one value is the rare path: \`GET /customers/contact-point-kinds\` answers the whole set in a single page, which is what a select needs.`)
  .alias("customers-contact-point-kinds-get")
  .option(`--id <id>`, `The recipient type to read. Note that records store the CODE, not this id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          contactPointKindsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contact-point-kinds\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, contactPointKindsGetSpecs, { method: "get" });
const contactPointKindsUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The recipient type to edit.", type: "string", required: true, resource: { listPath: "/customers/contact-point-kinds", hasLimit: false } },
  { key: "active", option: "--active <active>", name: "active", description: "False retires the value: records that carry it keep it, pickers stop offering it. Refused on the default — make another entry the default first.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "One line of help for whoever picks this value.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "Localized descriptions, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `description`.", type: "object", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Promote this value; the previous default is demoted. Refused for an inactive value.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized titles, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `title`.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where it sits in the set, ascending.", type: "integer", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "The fallback name shown when no locale matches.", type: "string", required: false },
  { key: "tone", option: "--tone <tone>", name: "tone", description: "Semantic badge colour.", type: "string", required: false, enum: ["neutral","info","success","warning","danger"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`contact-point-kinds-update`)
  .description(`Everything about a value except the value itself: its titles, its help text, its badge tone, its \`position\` in the select, and which one of the set is the default. The \`code\` is immutable, so no record carrying it is ever orphaned by an edit here — a merchant who retitles \`invoice\` to wording of their own changes what people READ and nothing about what \`contact_points.kind\` stores. Seeded values (\`is_system\`) are renameable like any other, and re-seeding leaves the rename alone.`)
  .alias("customers-contact-point-kinds-update")
  .option(`--id <id>`, `The recipient type to edit.`)
  .option(
    `--active [value]`,
    `False retires the value: records that carry it keep it, pickers stop offering it. Refused on the default — make another entry the default first.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `One line of help for whoever picks this value.`)
  .option(`--descriptions <descriptions>`, `Localized descriptions, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`description\`.`)
  .option(
    `--is-default [value]`,
    `Promote this value; the previous default is demoted. Refused for an inactive value.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Localized titles, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`title\`.`)
  .option(`--position <position>`, `Where it sits in the set, ascending.`, parseInteger)
  .option(`--title <title>`, `The fallback name shown when no locale matches.`)
  .option(`--tone <tone>`, `Semantic badge colour.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, description, descriptions, isDefault, labels, position, title, tone, idempotencyKey } = await promptForMissing(
          _options,
          contactPointKindsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contact-point-kinds\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, contactPointKindsUpdateSpecs, { method: "put" });
const customerGroupsListSpecs: PromptSpec[] = [
  { key: "active", option: "--active <active>", name: "active", description: "true answers only the values still on offer (what a picker lists), false only the retired ones. Left out, every value comes back — a read never hides a retired value unless asked.", type: "boolean", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
customersValueLists
  .command(`customer-groups-list`)
  .description(`What kind of business a company is, as the merchant sorts its customers — an electrical installer, a heating engineer, a public authority. Offered at registration; a buyer picks one and the merchant moves the company afterwards. A fresh install is seeded with nothing: the set is empty until the merchant adds values, and an empty set is a real answer — a form hides the field while it is. The whole set comes back in one page in the tenant's own order — this route takes no limit/offset/order, so \`page\` describes the full set. Retired values are included; \`?active=true\` answers only the values on offer, \`?active=false\` only the retired ones. No other filter is taken.`)
  .alias("customers-customer-groups-list")
  .option(
    `--active [value]`,
    `true answers only the values still on offer (what a picker lists), false only the retired ones. Left out, every value comes back — a read never hides a retired value unless asked.`,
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
        const { active, filter } = await promptForMissing(
          _options,
          customerGroupsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/customer-groups";
        const _query: QueryPair[] = [];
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, customerGroupsListSpecs, { method: "get" });
const customerGroupsCreateSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", description: "What `organizations.customer_group` will store. Lowercase, starting with a letter; immutable afterwards.", type: "string", required: true },
  { key: "title", option: "--title <title>", name: "title", description: "The fallback name shown when no locale matches.", type: "string", required: true },
  { key: "active", option: "--active <active>", name: "active", description: "Whether pickers offer this value. Default true. An inactive value cannot be created as the default.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "One line of help for whoever picks this value.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "Localized descriptions, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `description`.", type: "object", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Promote this value; the previous default is demoted in the same call.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized titles, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `title`.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where it sits in the set, ascending. Default 0.", type: "integer", required: false },
  { key: "tone", option: "--tone <tone>", name: "tone", description: "Semantic badge colour.", type: "string", required: false, enum: ["neutral","info","success","warning","danger"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`customer-groups-create`)
  .description(`Extends this tenant's customer groups set with a value of their own — the whole reason these four stopped being CHECK constraints. What kind of business a company is, as the merchant sorts its customers — an electrical installer, a heating engineer, a public authority. Offered at registration; a buyer picks one and the merchant moves the company afterwards. The code is lowercase and becomes what \`organizations.customer_group\` stores; it cannot be changed afterwards, because every record carrying it would be orphaned.`)
  .alias("customers-customer-groups-create")
  .option(`--code <code>`, `What \`organizations.customer_group\` will store. Lowercase, starting with a letter; immutable afterwards.`)
  .option(`--title <title>`, `The fallback name shown when no locale matches.`)
  .option(
    `--active [value]`,
    `Whether pickers offer this value. Default true. An inactive value cannot be created as the default.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `One line of help for whoever picks this value.`)
  .option(`--descriptions <descriptions>`, `Localized descriptions, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`description\`.`)
  .option(
    `--is-default [value]`,
    `Promote this value; the previous default is demoted in the same call.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Localized titles, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`title\`.`)
  .option(`--position <position>`, `Where it sits in the set, ascending. Default 0.`, parseInteger)
  .option(`--tone <tone>`, `Semantic badge colour.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, title, active, description, descriptions, isDefault, labels, position, tone, idempotencyKey } = await promptForMissing(
          _options,
          customerGroupsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/customer-groups";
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, customerGroupsCreateSpecs, { method: "post" });
const customerGroupsDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The customer group to remove.", type: "string", required: true, resource: { listPath: "/customers/customer-groups", hasLimit: false } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`customer-groups-delete`)
  .description(`Takes a value out of the customer groups set. There is no foreign key behind \`organizations.customer_group\` — one added to a table that starts empty fails the migration of every existing tenant — so this route IS the integrity: it refuses while any record still carries the code (the set itself may be emptied: nothing needs a value from it). Retiring a value that is in use is therefore a two-step job: move the records onto another value first, then remove it.`)
  .alias("customers-customer-groups-delete")
  .option(`--id <id>`, `The customer group to remove.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          customerGroupsDeleteSpecs,
          _command,
        );
        await confirmDestructive(`customers-value-lists customer-groups-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/customer-groups\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, customerGroupsDeleteSpecs, { method: "delete", destructive: true });
const customerGroupsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The customer group to read. Note that records store the CODE, not this id.", type: "string", required: true, resource: { listPath: "/customers/customer-groups", hasLimit: false } },
];
customersValueLists
  .command(`customer-groups-get`)
  .description(`One value of the customer groups set, by its id — its code, its fallback title, the per-language \`labels\` an operator reads and the badge \`tone\` a client renders it with. What kind of business a company is, as the merchant sorts its customers — an electrical installer, a heating engineer, a public authority. Offered at registration; a buyer picks one and the merchant moves the company afterwards. Reading one value is the rare path: \`GET /customers/customer-groups\` answers the whole set in a single page, which is what a select needs.`)
  .alias("customers-customer-groups-get")
  .option(`--id <id>`, `The customer group to read. Note that records store the CODE, not this id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          customerGroupsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/customer-groups\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, customerGroupsGetSpecs, { method: "get" });
const customerGroupsUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The customer group to edit.", type: "string", required: true, resource: { listPath: "/customers/customer-groups", hasLimit: false } },
  { key: "active", option: "--active <active>", name: "active", description: "False retires the value: records that carry it keep it, pickers stop offering it. Refused on the default — make another entry the default first.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "One line of help for whoever picks this value.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "Localized descriptions, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `description`.", type: "object", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Promote this value; the previous default is demoted. Refused for an inactive value.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized titles, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `title`.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where it sits in the set, ascending.", type: "integer", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "The fallback name shown when no locale matches.", type: "string", required: false },
  { key: "tone", option: "--tone <tone>", name: "tone", description: "Semantic badge colour.", type: "string", required: false, enum: ["neutral","info","success","warning","danger"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`customer-groups-update`)
  .description(`Everything about a value except the value itself: its titles, its help text, its badge tone, its \`position\` in the select, and which one of the set is the default. The \`code\` is immutable, so no record carrying it is ever orphaned by an edit here — a merchant who retitles \`electrical_installer\` to wording of their own changes what people READ and nothing about what \`organizations.customer_group\` stores. Seeded values (\`is_system\`) are renameable like any other, and re-seeding leaves the rename alone.`)
  .alias("customers-customer-groups-update")
  .option(`--id <id>`, `The customer group to edit.`)
  .option(
    `--active [value]`,
    `False retires the value: records that carry it keep it, pickers stop offering it. Refused on the default — make another entry the default first.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `One line of help for whoever picks this value.`)
  .option(`--descriptions <descriptions>`, `Localized descriptions, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`description\`.`)
  .option(
    `--is-default [value]`,
    `Promote this value; the previous default is demoted. Refused for an inactive value.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Localized titles, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`title\`.`)
  .option(`--position <position>`, `Where it sits in the set, ascending.`, parseInteger)
  .option(`--title <title>`, `The fallback name shown when no locale matches.`)
  .option(`--tone <tone>`, `Semantic badge colour.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, description, descriptions, isDefault, labels, position, title, tone, idempotencyKey } = await promptForMissing(
          _options,
          customerGroupsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/customer-groups\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, customerGroupsUpdateSpecs, { method: "put" });
const defaultsSpecs: PromptSpec[] = [
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`defaults`)
  .description(`What the app.installed event runs. It fills all 8 of the value sets a tenant needs before anything else works — the payment terms, the address types, the lifecycle stages, the contact stages, the activity types, the recipient types, the customer groups and the legal forms — in one call. Idempotent by code: a set that already has its rows is left completely alone, so a re-delivered event and a merchant's renames both survive. A tenant installed before these tables existed is seeded lazily instead, by the first read that finds one empty.`)
  .alias("customers-defaults")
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
          defaultsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/defaults";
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, defaultsSpecs, { method: "post" });
const legalFormsListSpecs: PromptSpec[] = [
  { key: "active", option: "--active <active>", name: "active", description: "true answers only the values still on offer (what a picker lists), false only the retired ones. Left out, every value comes back — a read never hides a retired value unless asked.", type: "boolean", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
customersValueLists
  .command(`legal-forms-list`)
  .description(`A company's legal form — GmbH, GmbH & Co. KG, sole trader. Offered at registration, and the company keeps it. A fresh install is seeded with nothing: the set is empty until the merchant adds values, and an empty set is a real answer — a form hides the field while it is. The whole set comes back in one page in the tenant's own order — this route takes no limit/offset/order, so \`page\` describes the full set. Retired values are included; \`?active=true\` answers only the values on offer, \`?active=false\` only the retired ones. No other filter is taken.`)
  .alias("customers-legal-forms-list")
  .option(
    `--active [value]`,
    `true answers only the values still on offer (what a picker lists), false only the retired ones. Left out, every value comes back — a read never hides a retired value unless asked.`,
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
        const { active, filter } = await promptForMissing(
          _options,
          legalFormsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/legal-forms";
        const _query: QueryPair[] = [];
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, legalFormsListSpecs, { method: "get" });
const legalFormsCreateSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", description: "What `organizations.legal_form` will store. Lowercase, starting with a letter; immutable afterwards.", type: "string", required: true },
  { key: "title", option: "--title <title>", name: "title", description: "The fallback name shown when no locale matches.", type: "string", required: true },
  { key: "active", option: "--active <active>", name: "active", description: "Whether pickers offer this value. Default true. An inactive value cannot be created as the default.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "One line of help for whoever picks this value.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "Localized descriptions, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `description`.", type: "object", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Promote this value; the previous default is demoted in the same call.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized titles, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `title`.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where it sits in the set, ascending. Default 0.", type: "integer", required: false },
  { key: "tone", option: "--tone <tone>", name: "tone", description: "Semantic badge colour.", type: "string", required: false, enum: ["neutral","info","success","warning","danger"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`legal-forms-create`)
  .description(`Extends this tenant's legal forms set with a value of their own — the whole reason these four stopped being CHECK constraints. A company's legal form — GmbH, GmbH & Co. KG, sole trader. Offered at registration, and the company keeps it. The code is lowercase and becomes what \`organizations.legal_form\` stores; it cannot be changed afterwards, because every record carrying it would be orphaned.`)
  .alias("customers-legal-forms-create")
  .option(`--code <code>`, `What \`organizations.legal_form\` will store. Lowercase, starting with a letter; immutable afterwards.`)
  .option(`--title <title>`, `The fallback name shown when no locale matches.`)
  .option(
    `--active [value]`,
    `Whether pickers offer this value. Default true. An inactive value cannot be created as the default.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `One line of help for whoever picks this value.`)
  .option(`--descriptions <descriptions>`, `Localized descriptions, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`description\`.`)
  .option(
    `--is-default [value]`,
    `Promote this value; the previous default is demoted in the same call.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Localized titles, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`title\`.`)
  .option(`--position <position>`, `Where it sits in the set, ascending. Default 0.`, parseInteger)
  .option(`--tone <tone>`, `Semantic badge colour.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, title, active, description, descriptions, isDefault, labels, position, tone, idempotencyKey } = await promptForMissing(
          _options,
          legalFormsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/legal-forms";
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, legalFormsCreateSpecs, { method: "post" });
const legalFormsDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The legal form to remove.", type: "string", required: true, resource: { listPath: "/customers/legal-forms", hasLimit: false } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`legal-forms-delete`)
  .description(`Takes a value out of the legal forms set. There is no foreign key behind \`organizations.legal_form\` — one added to a table that starts empty fails the migration of every existing tenant — so this route IS the integrity: it refuses while any record still carries the code (the set itself may be emptied: nothing needs a value from it). Retiring a value that is in use is therefore a two-step job: move the records onto another value first, then remove it.`)
  .alias("customers-legal-forms-delete")
  .option(`--id <id>`, `The legal form to remove.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          legalFormsDeleteSpecs,
          _command,
        );
        await confirmDestructive(`customers-value-lists legal-forms-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/legal-forms\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, legalFormsDeleteSpecs, { method: "delete", destructive: true });
const legalFormsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The legal form to read. Note that records store the CODE, not this id.", type: "string", required: true, resource: { listPath: "/customers/legal-forms", hasLimit: false } },
];
customersValueLists
  .command(`legal-forms-get`)
  .description(`One value of the legal forms set, by its id — its code, its fallback title, the per-language \`labels\` an operator reads and the badge \`tone\` a client renders it with. A company's legal form — GmbH, GmbH & Co. KG, sole trader. Offered at registration, and the company keeps it. Reading one value is the rare path: \`GET /customers/legal-forms\` answers the whole set in a single page, which is what a select needs.`)
  .alias("customers-legal-forms-get")
  .option(`--id <id>`, `The legal form to read. Note that records store the CODE, not this id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          legalFormsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/legal-forms\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, legalFormsGetSpecs, { method: "get" });
const legalFormsUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The legal form to edit.", type: "string", required: true, resource: { listPath: "/customers/legal-forms", hasLimit: false } },
  { key: "active", option: "--active <active>", name: "active", description: "False retires the value: records that carry it keep it, pickers stop offering it. Refused on the default — make another entry the default first.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "One line of help for whoever picks this value.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "Localized descriptions, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `description`.", type: "object", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Promote this value; the previous default is demoted. Refused for an inactive value.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized titles, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `title`.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where it sits in the set, ascending.", type: "integer", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "The fallback name shown when no locale matches.", type: "string", required: false },
  { key: "tone", option: "--tone <tone>", name: "tone", description: "Semantic badge colour.", type: "string", required: false, enum: ["neutral","info","success","warning","danger"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`legal-forms-update`)
  .description(`Everything about a value except the value itself: its titles, its help text, its badge tone, its \`position\` in the select, and which one of the set is the default. The \`code\` is immutable, so no record carrying it is ever orphaned by an edit here — a merchant who retitles \`gmbh\` to wording of their own changes what people READ and nothing about what \`organizations.legal_form\` stores. Seeded values (\`is_system\`) are renameable like any other, and re-seeding leaves the rename alone.`)
  .alias("customers-legal-forms-update")
  .option(`--id <id>`, `The legal form to edit.`)
  .option(
    `--active [value]`,
    `False retires the value: records that carry it keep it, pickers stop offering it. Refused on the default — make another entry the default first.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `One line of help for whoever picks this value.`)
  .option(`--descriptions <descriptions>`, `Localized descriptions, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`description\`.`)
  .option(
    `--is-default [value]`,
    `Promote this value; the previous default is demoted. Refused for an inactive value.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Localized titles, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`title\`.`)
  .option(`--position <position>`, `Where it sits in the set, ascending.`, parseInteger)
  .option(`--title <title>`, `The fallback name shown when no locale matches.`)
  .option(`--tone <tone>`, `Semantic badge colour.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, description, descriptions, isDefault, labels, position, title, tone, idempotencyKey } = await promptForMissing(
          _options,
          legalFormsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/legal-forms\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, legalFormsUpdateSpecs, { method: "put" });
const lifecycleStagesListSpecs: PromptSpec[] = [
  { key: "active", option: "--active <active>", name: "active", description: "true answers only the values still on offer (what a picker lists), false only the retired ones. Left out, every value comes back — a read never hides a retired value unless asked.", type: "boolean", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
customersValueLists
  .command(`lifecycle-stages-list`)
  .description(`Where a company stands in the sales pipeline — a separate axis from status, and one whose steps are a sales team's own. A fresh install is seeded with lead, prospect, customer, churned, and the set seeds on first read too, so the page is never empty and \`organizations.lifecycle_stage\` always has a value it may carry. The whole set comes back in one page in the tenant's own order — this route takes no limit/offset/order, so \`page\` describes the full set. Retired values are included; \`?active=true\` answers only the values on offer, \`?active=false\` only the retired ones. No other filter is taken.`)
  .alias("customers-lifecycle-stages-list")
  .option(
    `--active [value]`,
    `true answers only the values still on offer (what a picker lists), false only the retired ones. Left out, every value comes back — a read never hides a retired value unless asked.`,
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
        const { active, filter } = await promptForMissing(
          _options,
          lifecycleStagesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/lifecycle-stages";
        const _query: QueryPair[] = [];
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, lifecycleStagesListSpecs, { method: "get" });
const lifecycleStagesCreateSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", description: "What `organizations.lifecycle_stage` will store. Lowercase, starting with a letter; immutable afterwards.", type: "string", required: true },
  { key: "title", option: "--title <title>", name: "title", description: "The fallback name shown when no locale matches.", type: "string", required: true },
  { key: "active", option: "--active <active>", name: "active", description: "Whether pickers offer this value. Default true. An inactive value cannot be created as the default.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "One line of help for whoever picks this value.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "Localized descriptions, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `description`.", type: "object", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Promote this value; the previous default is demoted in the same call.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized titles, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `title`.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where it sits in the set, ascending. Default 0.", type: "integer", required: false },
  { key: "tone", option: "--tone <tone>", name: "tone", description: "Semantic badge colour.", type: "string", required: false, enum: ["neutral","info","success","warning","danger"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`lifecycle-stages-create`)
  .description(`Extends this tenant's lifecycle stages set with a value of their own — the whole reason these four stopped being CHECK constraints. Where a company stands in the sales pipeline — a separate axis from status, and one whose steps are a sales team's own. The code is lowercase and becomes what \`organizations.lifecycle_stage\` stores; it cannot be changed afterwards, because every record carrying it would be orphaned.`)
  .alias("customers-lifecycle-stages-create")
  .option(`--code <code>`, `What \`organizations.lifecycle_stage\` will store. Lowercase, starting with a letter; immutable afterwards.`)
  .option(`--title <title>`, `The fallback name shown when no locale matches.`)
  .option(
    `--active [value]`,
    `Whether pickers offer this value. Default true. An inactive value cannot be created as the default.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `One line of help for whoever picks this value.`)
  .option(`--descriptions <descriptions>`, `Localized descriptions, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`description\`.`)
  .option(
    `--is-default [value]`,
    `Promote this value; the previous default is demoted in the same call.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Localized titles, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`title\`.`)
  .option(`--position <position>`, `Where it sits in the set, ascending. Default 0.`, parseInteger)
  .option(`--tone <tone>`, `Semantic badge colour.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, title, active, description, descriptions, isDefault, labels, position, tone, idempotencyKey } = await promptForMissing(
          _options,
          lifecycleStagesCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/lifecycle-stages";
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, lifecycleStagesCreateSpecs, { method: "post" });
const lifecycleStagesDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The lifecycle stage to remove.", type: "string", required: true, resource: { listPath: "/customers/lifecycle-stages", hasLimit: false } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`lifecycle-stages-delete`)
  .description(`Takes a value out of the lifecycle stages set. There is no foreign key behind \`organizations.lifecycle_stage\` — one added to a table that starts empty fails the migration of every existing tenant — so this route IS the integrity: it refuses while any record still carries the code, and it refuses to empty the set. Retiring a value that is in use is therefore a two-step job: move the records onto another value first, then remove it.`)
  .alias("customers-lifecycle-stages-delete")
  .option(`--id <id>`, `The lifecycle stage to remove.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          lifecycleStagesDeleteSpecs,
          _command,
        );
        await confirmDestructive(`customers-value-lists lifecycle-stages-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/lifecycle-stages\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, lifecycleStagesDeleteSpecs, { method: "delete", destructive: true });
const lifecycleStagesGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The lifecycle stage to read. Note that records store the CODE, not this id.", type: "string", required: true, resource: { listPath: "/customers/lifecycle-stages", hasLimit: false } },
];
customersValueLists
  .command(`lifecycle-stages-get`)
  .description(`One value of the lifecycle stages set, by its id — its code, its fallback title, the per-language \`labels\` an operator reads and the badge \`tone\` a client renders it with. Where a company stands in the sales pipeline — a separate axis from status, and one whose steps are a sales team's own. Reading one value is the rare path: \`GET /customers/lifecycle-stages\` answers the whole set in a single page, which is what a select needs.`)
  .alias("customers-lifecycle-stages-get")
  .option(`--id <id>`, `The lifecycle stage to read. Note that records store the CODE, not this id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          lifecycleStagesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/lifecycle-stages\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, lifecycleStagesGetSpecs, { method: "get" });
const lifecycleStagesUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The lifecycle stage to edit.", type: "string", required: true, resource: { listPath: "/customers/lifecycle-stages", hasLimit: false } },
  { key: "active", option: "--active <active>", name: "active", description: "False retires the value: records that carry it keep it, pickers stop offering it. Refused on the default — make another entry the default first.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "One line of help for whoever picks this value.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "Localized descriptions, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `description`.", type: "object", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Promote this value; the previous default is demoted. Refused for an inactive value.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized titles, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `title`.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where it sits in the set, ascending.", type: "integer", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "The fallback name shown when no locale matches.", type: "string", required: false },
  { key: "tone", option: "--tone <tone>", name: "tone", description: "Semantic badge colour.", type: "string", required: false, enum: ["neutral","info","success","warning","danger"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`lifecycle-stages-update`)
  .description(`Everything about a value except the value itself: its titles, its help text, its badge tone, its \`position\` in the select, and which one of the set is the default. The \`code\` is immutable, so no record carrying it is ever orphaned by an edit here — a merchant who retitles \`customer\` to wording of their own changes what people READ and nothing about what \`organizations.lifecycle_stage\` stores. Seeded values (\`is_system\`) are renameable like any other, and re-seeding leaves the rename alone.`)
  .alias("customers-lifecycle-stages-update")
  .option(`--id <id>`, `The lifecycle stage to edit.`)
  .option(
    `--active [value]`,
    `False retires the value: records that carry it keep it, pickers stop offering it. Refused on the default — make another entry the default first.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `One line of help for whoever picks this value.`)
  .option(`--descriptions <descriptions>`, `Localized descriptions, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`description\`.`)
  .option(
    `--is-default [value]`,
    `Promote this value; the previous default is demoted. Refused for an inactive value.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Localized titles, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`title\`.`)
  .option(`--position <position>`, `Where it sits in the set, ascending.`, parseInteger)
  .option(`--title <title>`, `The fallback name shown when no locale matches.`)
  .option(`--tone <tone>`, `Semantic badge colour.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, description, descriptions, isDefault, labels, position, title, tone, idempotencyKey } = await promptForMissing(
          _options,
          lifecycleStagesUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/lifecycle-stages\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, lifecycleStagesUpdateSpecs, { method: "put" });
const paymentTermsListSpecs: PromptSpec[] = [
  { key: "active", option: "--active <active>", name: "active", description: "true answers only the values still on offer (what a picker lists), false only the retired ones. Left out, every value comes back — a read never hides a retired value unless asked.", type: "boolean", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
customersValueLists
  .command(`payment-terms-list`)
  .description(`When a company has to pay. A wholesaler who agrees net 45 with one customer used to need a release of this app to say so. A fresh install is seeded with prepayment, direct_debit, net_7, net_14, net_30, net_60, net_90, and the set seeds on first read too, so the page is never empty and \`organizations.payment_terms\` always has a value it may carry. The whole set comes back in one page in the tenant's own order — this route takes no limit/offset/order, so \`page\` describes the full set. Retired values are included; \`?active=true\` answers only the values on offer, \`?active=false\` only the retired ones. No other filter is taken.`)
  .alias("customers-payment-terms-list")
  .option(
    `--active [value]`,
    `true answers only the values still on offer (what a picker lists), false only the retired ones. Left out, every value comes back — a read never hides a retired value unless asked.`,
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
        const { active, filter } = await promptForMissing(
          _options,
          paymentTermsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/payment-terms";
        const _query: QueryPair[] = [];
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, paymentTermsListSpecs, { method: "get" });
const paymentTermsCreateSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", description: "What `organizations.payment_terms` will store. Lowercase, starting with a letter; immutable afterwards.", type: "string", required: true },
  { key: "title", option: "--title <title>", name: "title", description: "The fallback name shown when no locale matches.", type: "string", required: true },
  { key: "active", option: "--active <active>", name: "active", description: "Whether pickers offer this value. Default true. An inactive value cannot be created as the default.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "One line of help for whoever picks this value.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "Localized descriptions, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `description`.", type: "object", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Promote this value; the previous default is demoted in the same call.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized titles, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `title`.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where it sits in the set, ascending. Default 0.", type: "integer", required: false },
  { key: "tone", option: "--tone <tone>", name: "tone", description: "Semantic badge colour.", type: "string", required: false, enum: ["neutral","info","success","warning","danger"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`payment-terms-create`)
  .description(`Extends this tenant's payment terms set with a value of their own — the whole reason these four stopped being CHECK constraints. When a company has to pay. A wholesaler who agrees net 45 with one customer used to need a release of this app to say so. The code is lowercase and becomes what \`organizations.payment_terms\` stores; it cannot be changed afterwards, because every record carrying it would be orphaned.`)
  .alias("customers-payment-terms-create")
  .option(`--code <code>`, `What \`organizations.payment_terms\` will store. Lowercase, starting with a letter; immutable afterwards.`)
  .option(`--title <title>`, `The fallback name shown when no locale matches.`)
  .option(
    `--active [value]`,
    `Whether pickers offer this value. Default true. An inactive value cannot be created as the default.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `One line of help for whoever picks this value.`)
  .option(`--descriptions <descriptions>`, `Localized descriptions, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`description\`.`)
  .option(
    `--is-default [value]`,
    `Promote this value; the previous default is demoted in the same call.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Localized titles, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`title\`.`)
  .option(`--position <position>`, `Where it sits in the set, ascending. Default 0.`, parseInteger)
  .option(`--tone <tone>`, `Semantic badge colour.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, title, active, description, descriptions, isDefault, labels, position, tone, idempotencyKey } = await promptForMissing(
          _options,
          paymentTermsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/payment-terms";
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, paymentTermsCreateSpecs, { method: "post" });
const paymentTermsDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The payment term to remove.", type: "string", required: true, resource: { listPath: "/customers/payment-terms", hasLimit: false } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`payment-terms-delete`)
  .description(`Takes a value out of the payment terms set. There is no foreign key behind \`organizations.payment_terms\` — one added to a table that starts empty fails the migration of every existing tenant — so this route IS the integrity: it refuses while any record still carries the code, and it refuses to empty the set. Retiring a value that is in use is therefore a two-step job: move the records onto another value first, then remove it.`)
  .alias("customers-payment-terms-delete")
  .option(`--id <id>`, `The payment term to remove.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          paymentTermsDeleteSpecs,
          _command,
        );
        await confirmDestructive(`customers-value-lists payment-terms-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/payment-terms\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, paymentTermsDeleteSpecs, { method: "delete", destructive: true });
const paymentTermsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The payment term to read. Note that records store the CODE, not this id.", type: "string", required: true, resource: { listPath: "/customers/payment-terms", hasLimit: false } },
];
customersValueLists
  .command(`payment-terms-get`)
  .description(`One value of the payment terms set, by its id — its code, its fallback title, the per-language \`labels\` an operator reads and the badge \`tone\` a client renders it with. When a company has to pay. A wholesaler who agrees net 45 with one customer used to need a release of this app to say so. Reading one value is the rare path: \`GET /customers/payment-terms\` answers the whole set in a single page, which is what a select needs.`)
  .alias("customers-payment-terms-get")
  .option(`--id <id>`, `The payment term to read. Note that records store the CODE, not this id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          paymentTermsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/payment-terms\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, paymentTermsGetSpecs, { method: "get" });
const paymentTermsUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The payment term to edit.", type: "string", required: true, resource: { listPath: "/customers/payment-terms", hasLimit: false } },
  { key: "active", option: "--active <active>", name: "active", description: "False retires the value: records that carry it keep it, pickers stop offering it. Refused on the default — make another entry the default first.", type: "boolean", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "One line of help for whoever picks this value.", type: "string", required: false },
  { key: "descriptions", option: "--descriptions <descriptions>", name: "descriptions", description: "Localized descriptions, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `description`.", type: "object", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Promote this value; the previous default is demoted. Refused for an inactive value.", type: "boolean", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localized titles, keyed by language tag ({ \"en\": …, \"de\": … }). Null when nobody translated this value — a client then falls back to `title`.", type: "object", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Where it sits in the set, ascending.", type: "integer", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "The fallback name shown when no locale matches.", type: "string", required: false },
  { key: "tone", option: "--tone <tone>", name: "tone", description: "Semantic badge colour.", type: "string", required: false, enum: ["neutral","info","success","warning","danger"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersValueLists
  .command(`payment-terms-update`)
  .description(`Everything about a value except the value itself: its titles, its help text, its badge tone, its \`position\` in the select, and which one of the set is the default. The \`code\` is immutable, so no record carrying it is ever orphaned by an edit here — a merchant who retitles \`net_30\` to wording of their own changes what people READ and nothing about what \`organizations.payment_terms\` stores. Seeded values (\`is_system\`) are renameable like any other, and re-seeding leaves the rename alone.`)
  .alias("customers-payment-terms-update")
  .option(`--id <id>`, `The payment term to edit.`)
  .option(
    `--active [value]`,
    `False retires the value: records that carry it keep it, pickers stop offering it. Refused on the default — make another entry the default first.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--description <description>`, `One line of help for whoever picks this value.`)
  .option(`--descriptions <descriptions>`, `Localized descriptions, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`description\`.`)
  .option(
    `--is-default [value]`,
    `Promote this value; the previous default is demoted. Refused for an inactive value.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--labels <labels>`, `Localized titles, keyed by language tag ({ "en": …, "de": … }). Null when nobody translated this value — a client then falls back to \`title\`.`)
  .option(`--position <position>`, `Where it sits in the set, ascending.`, parseInteger)
  .option(`--title <title>`, `The fallback name shown when no locale matches.`)
  .option(`--tone <tone>`, `Semantic badge colour.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, description, descriptions, isDefault, labels, position, title, tone, idempotencyKey } = await promptForMissing(
          _options,
          paymentTermsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/payment-terms\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, paymentTermsUpdateSpecs, { method: "put" });
const vocabulariesListSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
customersValueLists
  .command(`vocabularies-list`)
  .description(`Discovery for the vocabulary routes: every enum this app publishes, each as a name, a title and a description. The VALUES are deliberately left out — this is the call that says which vocabularies exist, and the detail route is the one that answers what is in them. Names: address-types, contact-event-kinds, contact-lifecycle-stages, contact-point-kinds, contact-statuses, credit-limit-modes, customer-groups, lead-sources, legal-forms, lifecycle-stages, locales, order-approval-modes, organization-statuses, payment-terms, permissions, registration-statuses, roles, rule-matches, segment-member-types, segment-sources, shipping-advice, shop-access. Fetch one with GET /customers/vocabularies/{name}; a client holding the qualified pair 'customers.<name>' builds that URL from the pair alone.`)
  .alias("customers-vocabularies-list")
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
        const _apiPath = "\/customers\/vocabularies";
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, vocabulariesListSpecs, { method: "get" });
const vocabulariesGetSpecs: PromptSpec[] = [
  { key: "name", option: "--name <name>", name: "name", description: "The vocabulary name — the part after the dot in the qualified id.", type: "string", required: true, enum: ["address-types","contact-event-kinds","contact-lifecycle-stages","contact-point-kinds","contact-statuses","credit-limit-modes","customer-groups","lead-sources","legal-forms","lifecycle-stages","locales","order-approval-modes","organization-statuses","payment-terms","permissions","registration-statuses","roles","rule-matches","segment-member-types","segment-sources","shipping-advice","shop-access"], resource: { listPath: "/customers/vocabularies", hasLimit: false } },
];
customersValueLists
  .command(`vocabularies-get`)
  .description(`One vocabulary in full: every permitted value, each with its title, its description and the badge tone a client renders it with — enough to build a select without a second call. Two kinds of set, and 'source' says which one answered. 'schema' — the values are read out of the column's CHECK constraint, so the served set IS the enforced set and the two cannot drift; a value added to the constraint appears here even before anyone labels it, titled from its own key. 'table' — the values are the TENANT's own rows (payment terms, address types, lifecycle stages, activity types, roles), so they carry labels/descriptions per locale, is_system, is_default and active, and a merchant may add to them without a release of this app. A value the merchant retired (active: false) is not in 'values', which is what a picker offers; it is in 'inactive', in the same shape, so a screen still renders the title of a record that carries one from this one answer. 'tenant'/'defaults' are the two answers for a set the merchant configures but may not extend. Either way 'closed' is true: the set is exhaustive at this moment, so a value in neither 'values' nor 'inactive' is stale data rather than a missing label. Values come back in the order a select should offer them — lifecycle order for a status, the merchant's own position for a table. Names: address-types, contact-event-kinds, contact-lifecycle-stages, contact-point-kinds, contact-statuses, credit-limit-modes, customer-groups, lead-sources, legal-forms, lifecycle-stages, locales, order-approval-modes, organization-statuses, payment-terms, permissions, registration-statuses, roles, rule-matches, segment-member-types, segment-sources, shipping-advice, shop-access.`)
  .alias("customers-vocabularies-get")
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
        const _apiPath = "\/customers\/vocabularies\/{name}".replace("{name}", encodeURIComponent(simpleValue(name, false, false)));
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
registerPromptSpecs(customersValueLists.commands.at(-1)!, vocabulariesGetSpecs, { method: "get" });
