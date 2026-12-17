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

export const visitsTasks = commandGroup("visits-tasks")
  .description(
    commandDescriptions["visitsTasks"] ??
      `The one task list: own tasks, assigned tasks and the follow-ups of the customer timeline. Done travels both ways and wins over a change.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const listSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as column.asc or column.desc.", type: "string", required: false, enum: ["due_at.asc","due_at.desc","created_at.asc","created_at.desc","updated_at.asc","updated_at.desc"] },
  { key: "assignee", option: "--assignee <assignee>", name: "assignee", description: "Only this assignee.", type: "string", required: false },
  { key: "state", option: "--state <state>", name: "state", description: "Only this state.", type: "string", required: false, enum: ["open","done"] },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "Only this customer.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "Only this contact.", type: "string", required: false },
  { key: "linkKind", option: "--link-kind <link-kind>", name: "link_kind", description: "Only this link kind.", type: "string", required: false },
  { key: "linkId", option: "--link-id <link-id>", name: "link_id", description: "Only this linked record.", type: "string", required: false },
  { key: "source", option: "--source <source>", name: "source", description: "Only this source.", type: "string", required: false, enum: ["manual","timeline"] },
  { key: "reassign", option: "--reassign <reassign>", name: "reassign", description: "The queue to re-assign.", type: "boolean", required: false },
  { key: "contactEventId", option: "--contact-event-id <contact-event-id>", name: "contact_event_id", description: "The task of this timeline follow-up.", type: "string", required: false },
  { key: "dueBefore", option: "--due-before <due-before>", name: "due_before", description: "Due at or before this moment.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
visitsTasks
  .command(`list`)
  .description(`The one task list: a sales user's own and those in the scope of their right to read tasks; a Cockpit user all. \`reassign=true\` is the queue to re-assign.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as column.asc or column.desc.`)
  .option(`--assignee <assignee>`, `Only this assignee.`)
  .option(`--state <state>`, `Only this state.`)
  .option(`--organization-id <organization-id>`, `Only this customer.`)
  .option(`--contact-id <contact-id>`, `Only this contact.`)
  .option(`--link-kind <link-kind>`, `Only this link kind.`)
  .option(`--link-id <link-id>`, `Only this linked record.`)
  .option(`--source <source>`, `Only this source.`)
  .option(
    `--reassign [value]`,
    `The queue to re-assign.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--contact-event-id <contact-event-id>`, `The task of this timeline follow-up.`)
  .option(`--due-before <due-before>`, `Due at or before this moment.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, assignee, state, organizationId, contactId, linkKind, linkId, source, reassign, contactEventId, dueBefore, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/tasks";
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
        if (assignee !== undefined) {
          appendQuery(_query, "assignee", assignee, "form", true, false);
        }
        if (state !== undefined) {
          appendQuery(_query, "state", state, "form", true, false);
        }
        if (organizationId !== undefined) {
          appendQuery(_query, "organization_id", organizationId, "form", true, false);
        }
        if (contactId !== undefined) {
          appendQuery(_query, "contact_id", contactId, "form", true, false);
        }
        if (linkKind !== undefined) {
          appendQuery(_query, "link_kind", linkKind, "form", true, false);
        }
        if (linkId !== undefined) {
          appendQuery(_query, "link_id", linkId, "form", true, false);
        }
        if (source !== undefined) {
          appendQuery(_query, "source", source, "form", true, false);
        }
        if (reassign !== undefined) {
          appendQuery(_query, "reassign", reassign, "form", true, false);
        }
        if (contactEventId !== undefined) {
          appendQuery(_query, "contact_event_id", contactEventId, "form", true, false);
        }
        if (dueBefore !== undefined) {
          appendQuery(_query, "due_before", dueBefore, "form", true, false);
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
registerPromptSpecs(visitsTasks.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "title", option: "--title <title>", name: "title", description: "The title.", type: "string", required: true },
  { key: "assignee", option: "--assignee <assignee>", name: "assignee", description: "The assignee; default the caller. Another person needs the assign right.", type: "string", required: false },
  { key: "clientId", option: "--client-id <client-id>", name: "client_id", description: "A UUID the device made.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The contact; files a line in the customer timeline.", type: "string", required: false },
  { key: "contactName", option: "--contact-name <contact-name>", name: "contact_name", description: "The contact's name.", type: "string", required: false },
  { key: "dueAt", option: "--due-at <due-at>", name: "due_at", description: "When it is due.", type: "string", required: false },
  { key: "linkId", option: "--link-id <link-id>", name: "link_id", description: "The id it points at.", type: "string", required: false },
  { key: "linkKind", option: "--link-kind <link-kind>", name: "link_kind", description: "What the task points at.", type: "string", required: false, enum: ["visit","quote","order","lead","opportunity","activity"] },
  { key: "note", option: "--note <note>", name: "note", description: "A note.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The customer.", type: "string", required: false },
  { key: "remindAt", option: "--remind-at <remind-at>", name: "remind_at", description: "When to remind.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsTasks
  .command(`create`)
  .description(`A task for oneself, or with the assign right for another person, who is told. A task naming a contact files one plain line in the customer timeline.`)
  .option(`--title <title>`, `The title.`)
  .option(`--assignee <assignee>`, `The assignee; default the caller. Another person needs the assign right.`)
  .option(`--client-id <client-id>`, `A UUID the device made.`)
  .option(`--contact-id <contact-id>`, `The contact; files a line in the customer timeline.`)
  .option(`--contact-name <contact-name>`, `The contact's name.`)
  .option(`--due-at <due-at>`, `When it is due.`)
  .option(`--link-id <link-id>`, `The id it points at.`)
  .option(`--link-kind <link-kind>`, `What the task points at.`)
  .option(`--note <note>`, `A note.`)
  .option(`--organization-id <organization-id>`, `The customer.`)
  .option(`--remind-at <remind-at>`, `When to remind.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { title, assignee, clientId, contactId, contactName, dueAt, linkId, linkKind, note, organizationId, remindAt, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/tasks";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (assignee !== undefined) {
          _payload["assignee"] = assignee;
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
        if (dueAt !== undefined) {
          _payload["due_at"] = dueAt;
        }
        if (linkId !== undefined) {
          _payload["link_id"] = linkId;
        }
        if (linkKind !== undefined) {
          _payload["link_kind"] = linkKind;
        }
        if (note !== undefined) {
          _payload["note"] = note;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (remindAt !== undefined) {
          _payload["remind_at"] = remindAt;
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
registerPromptSpecs(visitsTasks.commands.at(-1)!, createSpecs, { method: "post" });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The task.", type: "string", required: true, resource: { listPath: "/visits/tasks", hasLimit: true } },
];
visitsTasks
  .command(`get`)
  .description(`One task in reach.`)
  .option(`--id <id>`, `The task.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/tasks\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(visitsTasks.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The task.", type: "string", required: true, resource: { listPath: "/visits/tasks", hasLimit: true } },
  { key: "assignee", option: "--assignee <assignee>", name: "assignee", description: "The assignee; default the caller. Another person needs the assign right.", type: "string", required: false },
  { key: "clientId", option: "--client-id <client-id>", name: "client_id", description: "A UUID the device made.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The contact; files a line in the customer timeline.", type: "string", required: false },
  { key: "contactName", option: "--contact-name <contact-name>", name: "contact_name", description: "The contact's name.", type: "string", required: false },
  { key: "dueAt", option: "--due-at <due-at>", name: "due_at", description: "When it is due.", type: "string", required: false },
  { key: "linkId", option: "--link-id <link-id>", name: "link_id", description: "The id it points at.", type: "string", required: false },
  { key: "linkKind", option: "--link-kind <link-kind>", name: "link_kind", description: "What the task points at.", type: "string", required: false, enum: ["visit","quote","order","lead","opportunity","activity"] },
  { key: "note", option: "--note <note>", name: "note", description: "A note.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The customer.", type: "string", required: false },
  { key: "remindAt", option: "--remind-at <remind-at>", name: "remind_at", description: "When to remind.", type: "string", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "The title.", type: "string", required: false },
  { key: "tasksVersion", option: "--tasks-version <tasks-version>", name: "version", description: "The version this change was based on; an outdated one answers 409 version_conflict. Without it the change applies to the record as it is now (a Cockpit form).", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsTasks
  .command(`update`)
  .description(`Changes title, note, dates or link, based on the version read. A done task is refused with 409 task_done: done wins.`)
  .option(`--id <id>`, `The task.`)
  .option(`--assignee <assignee>`, `The assignee; default the caller. Another person needs the assign right.`)
  .option(`--client-id <client-id>`, `A UUID the device made.`)
  .option(`--contact-id <contact-id>`, `The contact; files a line in the customer timeline.`)
  .option(`--contact-name <contact-name>`, `The contact's name.`)
  .option(`--due-at <due-at>`, `When it is due.`)
  .option(`--link-id <link-id>`, `The id it points at.`)
  .option(`--link-kind <link-kind>`, `What the task points at.`)
  .option(`--note <note>`, `A note.`)
  .option(`--organization-id <organization-id>`, `The customer.`)
  .option(`--remind-at <remind-at>`, `When to remind.`)
  .option(`--title <title>`, `The title.`)
  .option(`--tasks-version <tasks-version>`, `The version this change was based on; an outdated one answers 409 version_conflict. Without it the change applies to the record as it is now (a Cockpit form).`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, assignee, clientId, contactId, contactName, dueAt, linkId, linkKind, note, organizationId, remindAt, title, tasksVersion, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/tasks\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (assignee !== undefined) {
          _payload["assignee"] = assignee;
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
        if (dueAt !== undefined) {
          _payload["due_at"] = dueAt;
        }
        if (linkId !== undefined) {
          _payload["link_id"] = linkId;
        }
        if (linkKind !== undefined) {
          _payload["link_kind"] = linkKind;
        }
        if (note !== undefined) {
          _payload["note"] = note;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (remindAt !== undefined) {
          _payload["remind_at"] = remindAt;
        }
        if (title !== undefined) {
          _payload["title"] = title;
        }
        if (tasksVersion !== undefined) {
          _payload["version"] = tasksVersion;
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
registerPromptSpecs(visitsTasks.commands.at(-1)!, updateSpecs, { method: "put" });
const assignSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The task.", type: "string", required: true, resource: { listPath: "/visits/tasks", hasLimit: true } },
  { key: "assignee", option: "--assignee <assignee>", name: "assignee", description: "The new assignee.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsTasks
  .command(`assign`)
  .description(`Sets the assignee (a person reference; null sends it to the queue, Cockpit users only). The new assignee is told unless they assigned it themselves.`)
  .option(`--id <id>`, `The task.`)
  .option(`--assignee <assignee>`, `The new assignee.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, assignee, idempotencyKey } = await promptForMissing(
          _options,
          assignSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/tasks\/{id}\/assign".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (assignee !== undefined) {
          _payload["assignee"] = assignee;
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
registerPromptSpecs(visitsTasks.commands.at(-1)!, assignSpecs, { method: "post" });
const doneSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The task.", type: "string", required: true, resource: { listPath: "/visits/tasks", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsTasks
  .command(`done`)
  .description(`Idempotent; publishes task.done; ticks the timeline follow-up the task was adopted from.`)
  .option(`--id <id>`, `The task.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          doneSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/tasks\/{id}\/done".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(visitsTasks.commands.at(-1)!, doneSpecs, { method: "post" });
const reopenSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The task.", type: "string", required: true, resource: { listPath: "/visits/tasks", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsTasks
  .command(`reopen`)
  .description(`Open again, without a done time.`)
  .option(`--id <id>`, `The task.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          reopenSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/tasks\/{id}\/reopen".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(visitsTasks.commands.at(-1)!, reopenSpecs, { method: "post" });
