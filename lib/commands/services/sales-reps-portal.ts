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

export const salesRepsPortal = commandGroup("sales-reps-portal")
  .description(
    commandDescriptions["salesRepsPortal"] ??
      `The rep portal's own addresses, and the two a shop calls about reps. The rep portal's server asserts the signed-in rep to the gateway as \`X-Revenexx-Principal: rep:<code>\`; the gateway resolves it through this app (it is the role provider for sales users, subject \`sales_user\`) and forwards the rep as \`X-Revenexx-Caller: rep\` with \`X-Revenexx-Rep\`. Only the \`my/…\` addresses accept such a caller, and each is narrowed to the rep's data scope — the customers they carry, their team's or all, as their roles give it: the worklist, the people of one customer, opening the shop as one of them, leaving again, and what a buyer may see of the rep. A customer out of reach is absent from the list and a 404 at its own address. A buyer, asserted by the shop as \`contact:<id>\`, reads the reps who carry their company — the name always, the address and phone number only where the rep chose to show them — and the shop ends a handed-over session here when the buyer signs out.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const actingEndSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The entry, as the sign-in link carried it in `acting`.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsPortal
  .command(`acting-end`)
  .description(`Called by the shop's server when a handed-over buyer session ends — the buyer signed out, or the session ran out. The id is the \`acting\` value the shop received on the sign-in link. Only the buyer the entry names may end it; ending one already closed answers it unchanged.`)
  .alias("sales-reps-acting-end")
  .option(`--id <id>`, `The entry, as the sign-in link carried it in \`acting\`.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          actingEndSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/acting\/{id}\/end".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(salesRepsPortal.commands.at(-1)!, actingEndSpecs, { method: "post" });
const myActingLeaveSpecs: PromptSpec[] = [
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsPortal
  .command(`my-acting-leave`)
  .description(`Leave the buyer's shop: every open entry of the signed-in rep is closed with this moment as its end. An entry already closed is left as it is, so a second call answers an empty list.`)
  .alias("sales-reps-my-acting-leave")
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { idempotencyKey } = await promptForMissing(
          _options,
          myActingLeaveSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/my\/acting\/leave";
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
registerPromptSpecs(salesRepsPortal.commands.at(-1)!, myActingLeaveSpecs, { method: "post" });
const myColleaguesListSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", description: "One rep code, or up to 50 separated by commas.", type: "string", required: true },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
salesRepsPortal
  .command(`my-colleagues-list`)
  .description(`Name, team and photo of the sales users a surface names by code — the team view, the field service of the day, a customer's responsible rep, who asked for a release. Only working sales users are answered, in the order asked; a code naming nobody, or somebody who left, is absent. The signed-in rep's own code is allowed. Read by code only, at most 50 at a time: a lookup of people the surface already knows, never a list of everybody.`)
  .alias("sales-reps-my-colleagues-list")
  .option(`--code <code>`, `One rep code, or up to 50 separated by commas.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, filter } = await promptForMissing(
          _options,
          myColleaguesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/my\/colleagues";
        const _query: QueryPair[] = [];
        if (code !== undefined) {
          appendQuery(_query, "code", code, "form", true, false);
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
registerPromptSpecs(salesRepsPortal.commands.at(-1)!, myColleaguesListSpecs, { method: "get" });
const myCustomersListSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default and maximum 50). A larger value is clamped.", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset (default 0).", type: "integer", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
salesRepsPortal
  .command(`my-customers-list`)
  .description(`Every customer in the signed-in sales user's reach for \`revenexx.customers.organizations.read\` (the narrowest scope of their roles when they do not hold it): with \`own\` the customers they carry, in the order the coverage was recorded; with \`team\` the customers every member of their team carries (only their own without a team); with \`all\` every customer, as the customers app lists them. Each item says whether the person carries it themselves, the role they have there, whether they are the responsible rep, and who the customer is as the customers app answers it. A customer out of reach is absent rather than refused. \`scope\` says which reach this page was read with. Paged 50 at a time at most.`)
  .alias("sales-reps-my-customers-list")
  .option(`--limit <limit>`, `Page size (default and maximum 50). A larger value is clamped.`, parseInteger)
  .option(`--offset <offset>`, `Row offset (default 0).`, parseInteger)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, filter } = await promptForMissing(
          _options,
          myCustomersListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/my\/customers";
        const _query: QueryPair[] = [];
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
registerPromptSpecs(salesRepsPortal.commands.at(-1)!, myCustomersListSpecs, { method: "get" });
const myCustomersContactsListSpecs: PromptSpec[] = [
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The customer, as the customers app knows the organization. It has to be one the signed-in rep carries.", type: "string", required: true, resource: { listPath: "/sales-reps/my/customers", hasLimit: true } },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset (default 0).", type: "integer", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
salesRepsPortal
  .command(`my-customers-contacts-list`)
  .description(`The contacts of one customer in the sales user's reach for \`revenexx.customers.contacts.read\`, as the customers app answers them — the list a sales user picks whom to act as from. A customer out of reach is a 404, whether it exists or not.`)
  .alias("sales-reps-my-customers-contacts-list")
  .option(`--organization-id <organization-id>`, `The customer, as the customers app knows the organization. It has to be one the signed-in rep carries.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset (default 0).`, parseInteger)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { organizationId, limit, offset, filter } = await promptForMissing(
          _options,
          myCustomersContactsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/my\/customers\/{organization_id}\/contacts".replace("{organization_id}", encodeURIComponent(simpleValue(organizationId, false, false)));
        const _query: QueryPair[] = [];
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
registerPromptSpecs(salesRepsPortal.commands.at(-1)!, myCustomersContactsListSpecs, { method: "get" });
const myCustomersContactsActSpecs: PromptSpec[] = [
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The customer, as the customers app knows the organization. It has to be one the signed-in rep carries.", type: "string", required: true, resource: { listPath: "/sales-reps/my/customers", hasLimit: true } },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The person to act as. It has to belong to the customer in the path.", type: "string", required: true, resource: { listPath: "/sales-reps/my/customers/{organization_id}/contacts", hasLimit: true } },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Why the rep acts for this buyer, recorded in the log.", type: "string", required: false },
  { key: "tour", option: "--tour <tour>", name: "tour", description: "The key of a tour of the help app to start in the shop. It has to be one this buyer can see. Left out or null, the handover starts none and the help app is not asked.", type: "string", required: false },
  { key: "tourCounts", option: "--tour-counts <tour-counts>", name: "tour_counts", description: "Whether the tour counts as the buyer's own progress. Off by default: the rep is showing it. Without `tour` it has no effect.", type: "boolean", required: false, default: "false" },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsPortal
  .command(`my-customers-contacts-act`)
  .description(`Hand the signed-in rep a buyer session for one person of a customer they carry, and answer the shop address that opens it. In this order: one of the sales user's roles has to grant \`revenexx.sales_reps.act_for_buyer\`, the customer has to be within that key's reach (the customers they carry, their team's, or all), and the person has to belong to it; then the log entry is recorded (rep, customer, person, start, reason), and only then is the buyer session minted through the customers app's hand-off — so a session nobody can attribute never exists. A refused mint closes the entry at once. One handover per rep is open at a time: a new one ends the one before. The answer's \`url\` is the sign-in link page of the storefront serving the buyer's market (the tenant's storefronts in Experience Studio, at the page their theme declares; the setting \`act_link_url\` overrides it) carrying the sign-in secret, the landing the tenant chose (\`act_landing\`: \`home\` or \`quick_order\`), the entry's id as \`acting\`, and the market, locale and currency matching the buyer's language and country. With \`tour\` the shop starts that tour of the help app: it is checked as the buyer before anything is recorded, and the link carries \`tour\` and \`tour_counts\` (\`0\` or \`1\`). ⚠ \`url\` is a credential for one hour and one use: hand it to the rep's browser, never log it.`)
  .alias("sales-reps-my-customers-contacts-act")
  .option(`--organization-id <organization-id>`, `The customer, as the customers app knows the organization. It has to be one the signed-in rep carries.`)
  .option(`--contact-id <contact-id>`, `The person to act as. It has to belong to the customer in the path.`)
  .option(`--reason <reason>`, `Why the rep acts for this buyer, recorded in the log.`)
  .option(`--tour <tour>`, `The key of a tour of the help app to start in the shop. It has to be one this buyer can see. Left out or null, the handover starts none and the help app is not asked.`)
  .option(
    `--tour-counts [value]`,
    `Whether the tour counts as the buyer's own progress. Off by default: the rep is showing it. Without \`tour\` it has no effect.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { organizationId, contactId, reason, tour, tourCounts, idempotencyKey } = await promptForMissing(
          _options,
          myCustomersContactsActSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/my\/customers\/{organization_id}\/contacts\/{contact_id}\/act".replace("{organization_id}", encodeURIComponent(simpleValue(organizationId, false, false))).replace("{contact_id}", encodeURIComponent(simpleValue(contactId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (reason !== undefined) {
          _payload["reason"] = reason;
        }
        if (tour !== undefined) {
          _payload["tour"] = tour;
        }
        if (tourCounts !== undefined) {
          _payload["tour_counts"] = tourCounts;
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
registerPromptSpecs(salesRepsPortal.commands.at(-1)!, myCustomersContactsActSpecs, { method: "post" });
const myPhotoDeleteSpecs: PromptSpec[] = [
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsPortal
  .command(`my-photo-delete`)
  .description(`The signed-in rep removes their own photo; every surface shows the initials again. The file is removed first and the rep's record cleared after, so a removal the media storage did not confirm is a 502 and the photo stays. Removing a photo nobody has answers the same, without error. A browser or the edge may still show a removed picture from its cache for up to an hour; the path is never answered again.`)
  .alias("sales-reps-my-photo-delete")
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { idempotencyKey } = await promptForMissing(
          _options,
          myPhotoDeleteSpecs,
          _command,
        );
        await confirmDestructive(`sales-reps-portal my-photo-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/my\/photo";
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
registerPromptSpecs(salesRepsPortal.commands.at(-1)!, myPhotoDeleteSpecs, { method: "delete", destructive: true });
const myPhotoSetSpecs: PromptSpec[] = [
  { key: "content", option: "--content <content>", name: "content", description: "The image bytes, base64-encoded. A `data:image/…;base64,` prefix is accepted and ignored: the type is read from the bytes, never from a declared one.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsPortal
  .command(`my-photo-set`)
  .description(`The signed-in rep's own photo, from the profile of the rep portal or the Sales Companion. Shown inside the merchant's sales team and to the buyers of the customers the rep carries. The file is stored as a public image of the merchant in the platform's media storage, under a name of this app's choosing that carries no part of the rep's code or name, tagged \`sales-reps\` and \`sales-user-photo\`. It is answered as a path under \`/cdn/\` on the merchant's own domain, never as a storage address. A new photo replaces the old one: the new file is stored first, the rep then points at it — only if their photo did not change meanwhile, else 409 \`photo_changed\` and the new file is removed again — and the old file is removed last. When the media storage refuses that last removal, the new photo stands and the old file stays in the merchant's media library. The rep's record changes, so the ordinary \`rep.updated\` event goes out.`)
  .alias("sales-reps-my-photo-set")
  .option(`--content <content>`, `The image bytes, base64-encoded. A \`data:image/…;base64,\` prefix is accepted and ignored: the type is read from the bytes, never from a declared one.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { content, idempotencyKey } = await promptForMissing(
          _options,
          myPhotoSetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/my\/photo";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (content !== undefined) {
          _payload["content"] = content;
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
registerPromptSpecs(salesRepsPortal.commands.at(-1)!, myPhotoSetSpecs, { method: "put" });
salesRepsPortal
  .command(`my-profile-read`)
  .description(`What the signed-in rep's profile page and header show of the rep: the name, the photo, and whether buyers are shown the address and the phone number. The same shape PUT /sales-reps/my/profile answers.`)
  .alias("sales-reps-my-profile-read")
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/my\/profile";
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
const myProfileUpdateSpecs: PromptSpec[] = [
  { key: "showsEmail", option: "--shows-email <shows-email>", name: "shows_email", description: "Whether a buyer of a customer this rep carries is shown the rep's `email` (GET /sales-reps/my/reps). False by default: the address is the rep's own to publish, so a rep or an operator switches it on. The name is always shown.", type: "boolean", required: false },
  { key: "showsPhone", option: "--shows-phone <shows-phone>", name: "shows_phone", description: "Whether a buyer of a customer this rep carries is shown the rep's `phone` (GET /sales-reps/my/reps). False by default, for the same reason as `shows_email`.", type: "boolean", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsPortal
  .command(`my-profile-update`)
  .description(`The rep's own choice of whether the buyers they carry see their address and their phone number. Only these two flags; anything else in the body is refused.`)
  .alias("sales-reps-my-profile-update")
  .option(
    `--shows-email [value]`,
    `Whether a buyer of a customer this rep carries is shown the rep's \`email\` (GET /sales-reps/my/reps). False by default: the address is the rep's own to publish, so a rep or an operator switches it on. The name is always shown.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--shows-phone [value]`,
    `Whether a buyer of a customer this rep carries is shown the rep's \`phone\` (GET /sales-reps/my/reps). False by default, for the same reason as \`shows_email\`.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { showsEmail, showsPhone, idempotencyKey } = await promptForMissing(
          _options,
          myProfileUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/my\/profile";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (showsEmail !== undefined) {
          _payload["shows_email"] = showsEmail;
        }
        if (showsPhone !== undefined) {
          _payload["shows_phone"] = showsPhone;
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
registerPromptSpecs(salesRepsPortal.commands.at(-1)!, myProfileUpdateSpecs, { method: "put" });
const myRepsListSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
salesRepsPortal
  .command(`my-reps-list`)
  .description(`Who looks after the buyer's company: every active rep carrying it, the responsible one first, each with their name, their photo as a path on the merchant's own domain (\`photo_path\`, null without one), and only the contact details the rep chose to show. A buyer with no company, or a company nobody carries, gets an empty list.`)
  .alias("sales-reps-my-reps-list")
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
          myRepsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/my\/reps";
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
registerPromptSpecs(salesRepsPortal.commands.at(-1)!, myRepsListSpecs, { method: "get" });
const principalResolveSpecs: PromptSpec[] = [
  { key: "repCode", option: "--rep-code <rep-code>", name: "rep_code", description: "The code the rep portal asserted.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsPortal
  .command(`principal-resolve`)
  .description(`The capability the API gateway calls to turn \`X-Revenexx-Principal: rep:<code>\` into the caller it forwards (this app is the role provider for subject \`sales_user\`). Sent \`{rep_code}\`, it answers the person in the shape every role provider answers (ADR-0148 §22): \`active\` is true only for a sales user the merchant has not deactivated, and the gateway refuses an inactive one before any app runs. \`permissions\` is the union of the keys of the person's active roles; \`roles\` names those roles; \`scope\` maps each key to how far it reaches (\`own\`, \`team\`, \`all\` — the widest among the roles granting it), with \`default\` the narrowest of the person's roles and \`team\` their team code; \`limits\` holds each limit at the highest value a role states. The gateway asks on every call (30 seconds cached), so a change takes effect within half a minute. An inactive sales user holds nothing. The code is composed (Unicode NFC) before it is compared, as the stored code is.`)
  .alias("sales-reps-principal-resolve")
  .option(`--rep-code <rep-code>`, `The code the rep portal asserted.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { repCode, idempotencyKey } = await promptForMissing(
          _options,
          principalResolveSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/principal\/resolve";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (repCode !== undefined) {
          _payload["rep_code"] = repCode;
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
registerPromptSpecs(salesRepsPortal.commands.at(-1)!, principalResolveSpecs, { method: "post" });
