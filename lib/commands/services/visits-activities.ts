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
  promptForMissing,
  type PromptSpec,
  registerPromptSpecs,
} from "../../interactive.js";

export const visitsActivities = commandGroup("visits-activities")
  .description(
    commandDescriptions["visitsActivities"] ??
      `Activities: a note or a call logged for a customer without an appointment, with an optional follow-up task. Each files one line in the customer timeline.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const listSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as column.asc or column.desc.", type: "string", required: false, enum: ["occurred_at.asc","occurred_at.desc","created_at.asc","created_at.desc"] },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "Only this customer.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "Only this contact.", type: "string", required: false },
  { key: "owner", option: "--owner <owner>", name: "owner", description: "Only this owner (person reference).", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "Only this kind.", type: "string", required: false, enum: ["note","call"] },
  { key: "from", option: "--from <from>", name: "from", description: "Happened at or after this moment.", type: "string", required: false },
  { key: "to", option: "--to <to>", name: "to", description: "Happened before this moment.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
visitsActivities
  .command(`list`)
  .description(`Notes and calls, newest first: a sales user's own and those of the customers in the scope of their right to read activities; a Cockpit user all. \`organization_id\` gives one customer's activities for the timeline; \`owner\` one person's.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as column.asc or column.desc.`)
  .option(`--organization-id <organization-id>`, `Only this customer.`)
  .option(`--contact-id <contact-id>`, `Only this contact.`)
  .option(`--owner <owner>`, `Only this owner (person reference).`)
  .option(`--kind <kind>`, `Only this kind.`)
  .option(`--from <from>`, `Happened at or after this moment.`)
  .option(`--to <to>`, `Happened before this moment.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, organizationId, contactId, owner, kind, from, to, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/activities";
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
        if (organizationId !== undefined) {
          appendQuery(_query, "organization_id", organizationId, "form", true, false);
        }
        if (contactId !== undefined) {
          appendQuery(_query, "contact_id", contactId, "form", true, false);
        }
        if (owner !== undefined) {
          appendQuery(_query, "owner", owner, "form", true, false);
        }
        if (kind !== undefined) {
          appendQuery(_query, "kind", kind, "form", true, false);
        }
        if (from !== undefined) {
          appendQuery(_query, "from", from, "form", true, false);
        }
        if (to !== undefined) {
          appendQuery(_query, "to", to, "form", true, false);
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
registerPromptSpecs(visitsActivities.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "kind", option: "--kind <kind>", name: "kind", description: "A note or a call.", type: "string", required: true, enum: ["note","call"] },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The customer; a sales user only one in the scope of their right to log activities.", type: "string", required: true },
  { key: "text", option: "--text <text>", name: "text", description: "What was said or noted; the first line is the subject of the timeline line.", type: "string", required: true },
  { key: "clientId", option: "--client-id <client-id>", name: "client_id", description: "A UUID the device made; the same create twice answers the activity that exists, with 200.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The contact, if any.", type: "string", required: false },
  { key: "contactName", option: "--contact-name <contact-name>", name: "contact_name", description: "The contact's name, for the device and the Cockpit.", type: "string", required: false },
  { key: "followUp", option: "--follow-up <follow-up>", name: "follow_up", description: "An optional follow-up: a task in the one task list, assigned to the owner and linked to the activity (link_kind activity). A sales user needs the right to manage tasks.", type: "object", required: false },
  { key: "occurredAt", option: "--occurred-at <occurred-at>", name: "occurred_at", description: "When it happened; default now.", type: "string", required: false },
  { key: "owner", option: "--owner <owner>", name: "owner", description: "The owner, as a person reference. A sales user may name only themselves; a Cockpit user anybody.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsActivities
  .command(`create`)
  .description(`Logs a note or a call without an appointment, owned by the caller (a Cockpit user may name another owner). Files one line of kind note or call in the customer timeline, and with \`follow_up\` one task. Safe to send twice with the same client_id: the repeat answers the activity with 200 and files what the first could not.`)
  .option(`--kind <kind>`, `A note or a call.`)
  .option(`--organization-id <organization-id>`, `The customer; a sales user only one in the scope of their right to log activities.`)
  .option(`--text <text>`, `What was said or noted; the first line is the subject of the timeline line.`)
  .option(`--client-id <client-id>`, `A UUID the device made; the same create twice answers the activity that exists, with 200.`)
  .option(`--contact-id <contact-id>`, `The contact, if any.`)
  .option(`--contact-name <contact-name>`, `The contact's name, for the device and the Cockpit.`)
  .option(`--follow-up <follow-up>`, `An optional follow-up: a task in the one task list, assigned to the owner and linked to the activity (link_kind activity). A sales user needs the right to manage tasks.`)
  .option(`--occurred-at <occurred-at>`, `When it happened; default now.`)
  .option(`--owner <owner>`, `The owner, as a person reference. A sales user may name only themselves; a Cockpit user anybody.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { kind, organizationId, text, clientId, contactId, contactName, followUp, occurredAt, owner, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/activities";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (clientId !== undefined) {
          _payload["client_id"] = clientId;
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (contactName !== undefined) {
          _payload["contact_name"] = contactName;
        }
        if (followUp !== undefined) {
          _payload["follow_up"] = resolveBodyParam(followUp);
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (occurredAt !== undefined) {
          _payload["occurred_at"] = occurredAt;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (owner !== undefined) {
          _payload["owner"] = owner;
        }
        if (text !== undefined) {
          _payload["text"] = text;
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
registerPromptSpecs(visitsActivities.commands.at(-1)!, createSpecs, { method: "post" });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The activity.", type: "string", required: true, resource: { listPath: "/visits/activities", hasLimit: true } },
];
visitsActivities
  .command(`get`)
  .description(`One activity in reach; outside the scope it does not exist (404).`)
  .option(`--id <id>`, `The activity.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/activities\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(visitsActivities.commands.at(-1)!, getSpecs, { method: "get" });
