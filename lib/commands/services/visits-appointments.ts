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

export const visitsAppointments = commandGroup("visits-appointments")
  .description(
    commandDescriptions["visitsAppointments"] ??
      `Appointments: the planned slot with a customer, its owner, its state, the planner range and the queue of appointments to re-assign.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const listSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as column.asc or column.desc.", type: "string", required: false, enum: ["starts_at.asc","starts_at.desc","created_at.asc","created_at.desc","updated_at.asc","updated_at.desc"] },
  { key: "owner", option: "--owner <owner>", name: "owner", description: "Only this owner (person reference).", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "Only this customer.", type: "string", required: false },
  { key: "state", option: "--state <state>", name: "state", description: "Only this state.", type: "string", required: false, enum: ["planned","confirmed","done","cancelled","missed"] },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "Only this kind.", type: "string", required: false, enum: ["visit","call","online"] },
  { key: "reassign", option: "--reassign <reassign>", name: "reassign", description: "The queue to re-assign.", type: "boolean", required: false },
  { key: "visitId", option: "--visit-id <visit-id>", name: "visit_id", description: "Only the appointment of this visit.", type: "string", required: false },
  { key: "calendarState", option: "--calendar-state <calendar-state>", name: "calendar_state", description: "Only this calendar state.", type: "string", required: false },
  { key: "from", option: "--from <from>", name: "from", description: "Starting at or after this moment.", type: "string", required: false },
  { key: "to", option: "--to <to>", name: "to", description: "Starting before this moment.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
visitsAppointments
  .command(`list`)
  .description(`The appointments the caller reaches: a sales user their own and those of the customers and people in the scope of their right to read appointments; a Cockpit user all. \`reassign=true\` is the queue of appointments to re-assign.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as column.asc or column.desc.`)
  .option(`--owner <owner>`, `Only this owner (person reference).`)
  .option(`--organization-id <organization-id>`, `Only this customer.`)
  .option(`--state <state>`, `Only this state.`)
  .option(`--kind <kind>`, `Only this kind.`)
  .option(
    `--reassign [value]`,
    `The queue to re-assign.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--visit-id <visit-id>`, `Only the appointment of this visit.`)
  .option(`--calendar-state <calendar-state>`, `Only this calendar state.`)
  .option(`--from <from>`, `Starting at or after this moment.`)
  .option(`--to <to>`, `Starting before this moment.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, owner, organizationId, state, kind, reassign, visitId, calendarState, from, to, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/appointments";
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
        if (owner !== undefined) {
          appendQuery(_query, "owner", owner, "form", true, false);
        }
        if (organizationId !== undefined) {
          appendQuery(_query, "organization_id", organizationId, "form", true, false);
        }
        if (state !== undefined) {
          appendQuery(_query, "state", state, "form", true, false);
        }
        if (kind !== undefined) {
          appendQuery(_query, "kind", kind, "form", true, false);
        }
        if (reassign !== undefined) {
          appendQuery(_query, "reassign", reassign, "form", true, false);
        }
        if (visitId !== undefined) {
          appendQuery(_query, "visit_id", visitId, "form", true, false);
        }
        if (calendarState !== undefined) {
          appendQuery(_query, "calendar_state", calendarState, "form", true, false);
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
registerPromptSpecs(visitsAppointments.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The customer.", type: "string", required: true },
  { key: "startsAt", option: "--starts-at <starts-at>", name: "starts_at", description: "When it starts.", type: "string", required: true },
  { key: "city", option: "--city <city>", name: "city", description: "The city of the place.", type: "string", required: false },
  { key: "clientId", option: "--client-id <client-id>", name: "client_id", description: "A UUID the device made; the same create twice answers the appointment that exists.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The contact, if any.", type: "string", required: false },
  { key: "contactName", option: "--contact-name <contact-name>", name: "contact_name", description: "The contact's name, for the calendar and the device.", type: "string", required: false },
  { key: "endsAt", option: "--ends-at <ends-at>", name: "ends_at", description: "When it ends; default one hour after the start.", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "Visit, call or online meeting. Default visit.", type: "string", required: false, enum: ["visit","call","online"] },
  { key: "note", option: "--note <note>", name: "note", description: "A note.", type: "string", required: false },
  { key: "owner", option: "--owner <owner>", name: "owner", description: "The owner, as a person reference. A sales user may name only themselves; a Cockpit user anybody.", type: "string", required: false },
  { key: "placeLatitude", option: "--place-latitude <place-latitude>", name: "place_latitude", description: "Latitude of the place, for nearness at check-in.", type: "number", required: false },
  { key: "placeLongitude", option: "--place-longitude <place-longitude>", name: "place_longitude", description: "Longitude of the place.", type: "number", required: false },
  { key: "street", option: "--street <street>", name: "street", description: "The street of the place.", type: "string", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "A title.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsAppointments
  .command(`create`)
  .description(`Plans a slot with a customer in the caller's scope. A sales user owns it; a Cockpit user owns it or names an owner, and planning for a sales user needs the setting operators_plan_for_sales_users. The owner is told when somebody else planned it. With client_id, a repeat answers the existing appointment with 200.`)
  .option(`--organization-id <organization-id>`, `The customer.`)
  .option(`--starts-at <starts-at>`, `When it starts.`)
  .option(`--city <city>`, `The city of the place.`)
  .option(`--client-id <client-id>`, `A UUID the device made; the same create twice answers the appointment that exists.`)
  .option(`--contact-id <contact-id>`, `The contact, if any.`)
  .option(`--contact-name <contact-name>`, `The contact's name, for the calendar and the device.`)
  .option(`--ends-at <ends-at>`, `When it ends; default one hour after the start.`)
  .option(`--kind <kind>`, `Visit, call or online meeting. Default visit.`)
  .option(`--note <note>`, `A note.`)
  .option(`--owner <owner>`, `The owner, as a person reference. A sales user may name only themselves; a Cockpit user anybody.`)
  .option(`--place-latitude <place-latitude>`, `Latitude of the place, for nearness at check-in.`, parseNumber)
  .option(`--place-longitude <place-longitude>`, `Longitude of the place.`, parseNumber)
  .option(`--street <street>`, `The street of the place.`)
  .option(`--title <title>`, `A title.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { organizationId, startsAt, city, clientId, contactId, contactName, endsAt, kind, note, owner, placeLatitude, placeLongitude, street, title, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/appointments";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (city !== undefined) {
          _payload["city"] = city;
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
        if (endsAt !== undefined) {
          _payload["ends_at"] = endsAt;
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (note !== undefined) {
          _payload["note"] = note;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (owner !== undefined) {
          _payload["owner"] = owner;
        }
        if (placeLatitude !== undefined) {
          _payload["place_latitude"] = placeLatitude;
        }
        if (placeLongitude !== undefined) {
          _payload["place_longitude"] = placeLongitude;
        }
        if (startsAt !== undefined) {
          _payload["starts_at"] = startsAt;
        }
        if (street !== undefined) {
          _payload["street"] = street;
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
registerPromptSpecs(visitsAppointments.commands.at(-1)!, createSpecs, { method: "post" });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The appointment.", type: "string", required: true, resource: { listPath: "/visits/appointments", hasLimit: true } },
];
visitsAppointments
  .command(`get`)
  .description(`One appointment in reach; outside the scope it does not exist (404).`)
  .option(`--id <id>`, `The appointment.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/appointments\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(visitsAppointments.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The appointment.", type: "string", required: true, resource: { listPath: "/visits/appointments", hasLimit: true } },
  { key: "city", option: "--city <city>", name: "city", description: "The city of the place.", type: "string", required: false },
  { key: "clientId", option: "--client-id <client-id>", name: "client_id", description: "A UUID the device made; the same create twice answers the appointment that exists.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The contact, if any.", type: "string", required: false },
  { key: "contactName", option: "--contact-name <contact-name>", name: "contact_name", description: "The contact's name, for the calendar and the device.", type: "string", required: false },
  { key: "endsAt", option: "--ends-at <ends-at>", name: "ends_at", description: "When it ends; default one hour after the start.", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "Visit, call or online meeting. Default visit.", type: "string", required: false, enum: ["visit","call","online"] },
  { key: "note", option: "--note <note>", name: "note", description: "A note.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The customer.", type: "string", required: false },
  { key: "owner", option: "--owner <owner>", name: "owner", description: "The owner, as a person reference. A sales user may name only themselves; a Cockpit user anybody.", type: "string", required: false },
  { key: "placeLatitude", option: "--place-latitude <place-latitude>", name: "place_latitude", description: "Latitude of the place, for nearness at check-in.", type: "number", required: false },
  { key: "placeLongitude", option: "--place-longitude <place-longitude>", name: "place_longitude", description: "Longitude of the place.", type: "number", required: false },
  { key: "startsAt", option: "--starts-at <starts-at>", name: "starts_at", description: "When it starts.", type: "string", required: false },
  { key: "state", option: "--state <state>", name: "state", description: "The new state.", type: "string", required: false, enum: ["planned","confirmed","missed"] },
  { key: "street", option: "--street <street>", name: "street", description: "The street of the place.", type: "string", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "A title.", type: "string", required: false },
  { key: "appointmentsVersion", option: "--appointments-version <appointments-version>", name: "version", description: "The version this change was based on; an outdated one answers 409 version_conflict. Without it the change applies to the record as it is now (a Cockpit form).", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsAppointments
  .command(`update`)
  .description(`Changes an open appointment, based on the version it was read at. \`state\` may be set to confirmed or missed (only a person sets missed). A new owner takes it out of the queue to re-assign. The owner is told when somebody else changed it.`)
  .option(`--id <id>`, `The appointment.`)
  .option(`--city <city>`, `The city of the place.`)
  .option(`--client-id <client-id>`, `A UUID the device made; the same create twice answers the appointment that exists.`)
  .option(`--contact-id <contact-id>`, `The contact, if any.`)
  .option(`--contact-name <contact-name>`, `The contact's name, for the calendar and the device.`)
  .option(`--ends-at <ends-at>`, `When it ends; default one hour after the start.`)
  .option(`--kind <kind>`, `Visit, call or online meeting. Default visit.`)
  .option(`--note <note>`, `A note.`)
  .option(`--organization-id <organization-id>`, `The customer.`)
  .option(`--owner <owner>`, `The owner, as a person reference. A sales user may name only themselves; a Cockpit user anybody.`)
  .option(`--place-latitude <place-latitude>`, `Latitude of the place, for nearness at check-in.`, parseNumber)
  .option(`--place-longitude <place-longitude>`, `Longitude of the place.`, parseNumber)
  .option(`--starts-at <starts-at>`, `When it starts.`)
  .option(`--state <state>`, `The new state.`)
  .option(`--street <street>`, `The street of the place.`)
  .option(`--title <title>`, `A title.`)
  .option(`--appointments-version <appointments-version>`, `The version this change was based on; an outdated one answers 409 version_conflict. Without it the change applies to the record as it is now (a Cockpit form).`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, city, clientId, contactId, contactName, endsAt, kind, note, organizationId, owner, placeLatitude, placeLongitude, startsAt, state, street, title, appointmentsVersion, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/appointments\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (city !== undefined) {
          _payload["city"] = city;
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
        if (endsAt !== undefined) {
          _payload["ends_at"] = endsAt;
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (note !== undefined) {
          _payload["note"] = note;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (owner !== undefined) {
          _payload["owner"] = owner;
        }
        if (placeLatitude !== undefined) {
          _payload["place_latitude"] = placeLatitude;
        }
        if (placeLongitude !== undefined) {
          _payload["place_longitude"] = placeLongitude;
        }
        if (startsAt !== undefined) {
          _payload["starts_at"] = startsAt;
        }
        if (state !== undefined) {
          _payload["state"] = state;
        }
        if (street !== undefined) {
          _payload["street"] = street;
        }
        if (title !== undefined) {
          _payload["title"] = title;
        }
        if (appointmentsVersion !== undefined) {
          _payload["version"] = appointmentsVersion;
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
registerPromptSpecs(visitsAppointments.commands.at(-1)!, updateSpecs, { method: "put" });
const cancelSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The appointment.", type: "string", required: true, resource: { listPath: "/visits/appointments", hasLimit: true } },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Why.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsAppointments
  .command(`cancel`)
  .description(`Cancels an open appointment with an optional reason; it stays readable. Cancelling twice answers it unchanged; the calendar event is removed.`)
  .option(`--id <id>`, `The appointment.`)
  .option(`--reason <reason>`, `Why.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, reason, idempotencyKey } = await promptForMissing(
          _options,
          cancelSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/appointments\/{id}\/cancel".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(visitsAppointments.commands.at(-1)!, cancelSpecs, { method: "post" });
const plannerRangeSpecs: PromptSpec[] = [
  { key: "from", option: "--from <from>", name: "from", description: "First day.", type: "string", required: false },
  { key: "to", option: "--to <to>", name: "to", description: "Last day, inclusive.", type: "string", required: false },
  { key: "owner", option: "--owner <owner>", name: "owner", description: "Only this owner (person reference).", type: "string", required: false },
];
visitsAppointments
  .command(`planner-range`)
  .description(`Dated items between two dates (to inclusive, at most 62 days): appointments, due tasks and the owner's busy times (start and end only). The shape the Cockpit calendar view reads.`)
  .alias("visits-planner-range")
  .option(`--from <from>`, `First day.`)
  .option(`--to <to>`, `Last day, inclusive.`)
  .option(`--owner <owner>`, `Only this owner (person reference).`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { from, to, owner } = await promptForMissing(
          _options,
          plannerRangeSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/planner";
        const _query: QueryPair[] = [];
        if (from !== undefined) {
          appendQuery(_query, "from", from, "form", true, false);
        }
        if (to !== undefined) {
          appendQuery(_query, "to", to, "form", true, false);
        }
        if (owner !== undefined) {
          appendQuery(_query, "owner", owner, "form", true, false);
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
registerPromptSpecs(visitsAppointments.commands.at(-1)!, plannerRangeSpecs, { method: "get" });
