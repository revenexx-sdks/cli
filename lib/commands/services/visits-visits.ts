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

export const visitsVisits = commandGroup("visits-visits")
  .description(
    commandDescriptions["visitsVisits"] ??
      `Visits: what took place at a customer, and its check-ins — one tap on arrival and one on leaving, each with at most one location.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const listSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as column.asc or column.desc.", type: "string", required: false, enum: ["visit_date.asc","visit_date.desc","created_at.asc","created_at.desc","updated_at.asc","updated_at.desc"] },
  { key: "owner", option: "--owner <owner>", name: "owner", description: "Only this owner.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "Only this customer.", type: "string", required: false },
  { key: "state", option: "--state <state>", name: "state", description: "Only this state.", type: "string", required: false, enum: ["open","completed","cancelled"] },
  { key: "purpose", option: "--purpose <purpose>", name: "purpose", description: "Only this purpose.", type: "string", required: false },
  { key: "outcome", option: "--outcome <outcome>", name: "outcome", description: "Only this outcome.", type: "string", required: false },
  { key: "appointmentId", option: "--appointment-id <appointment-id>", name: "appointment_id", description: "Only the visit of this appointment.", type: "string", required: false },
  { key: "reportState", option: "--report-state <report-state>", name: "report_state", description: "Only this report state.", type: "string", required: false, enum: ["none","draft","submitted"] },
  { key: "visitDate", option: "--visit-date <visit-date>", name: "visit_date", description: "Only this day.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
visitsVisits
  .command(`list`)
  .description(`The visits the caller reaches, newest first.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as column.asc or column.desc.`)
  .option(`--owner <owner>`, `Only this owner.`)
  .option(`--organization-id <organization-id>`, `Only this customer.`)
  .option(`--state <state>`, `Only this state.`)
  .option(`--purpose <purpose>`, `Only this purpose.`)
  .option(`--outcome <outcome>`, `Only this outcome.`)
  .option(`--appointment-id <appointment-id>`, `Only the visit of this appointment.`)
  .option(`--report-state <report-state>`, `Only this report state.`)
  .option(`--visit-date <visit-date>`, `Only this day.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, owner, organizationId, state, purpose, outcome, appointmentId, reportState, visitDate, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/visits";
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
        if (purpose !== undefined) {
          appendQuery(_query, "purpose", purpose, "form", true, false);
        }
        if (outcome !== undefined) {
          appendQuery(_query, "outcome", outcome, "form", true, false);
        }
        if (appointmentId !== undefined) {
          appendQuery(_query, "appointment_id", appointmentId, "form", true, false);
        }
        if (reportState !== undefined) {
          appendQuery(_query, "report_state", reportState, "form", true, false);
        }
        if (visitDate !== undefined) {
          appendQuery(_query, "visit_date", visitDate, "form", true, false);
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
registerPromptSpecs(visitsVisits.commands.at(-1)!, listSpecs, { method: "get" });
const startSpecs: PromptSpec[] = [
  { key: "contacts", option: "--contacts <contacts>", name: "contacts", description: "The contacts met; at least one.", type: "object", required: true },
  { key: "purpose", option: "--purpose <purpose>", name: "purpose", description: "A purpose from the tenant's value list.", type: "string", required: true },
  { key: "appointmentId", option: "--appointment-id <appointment-id>", name: "appointment_id", description: "The appointment it comes from.", type: "string", required: false },
  { key: "clientId", option: "--client-id <client-id>", name: "client_id", description: "A UUID the device made.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The customer; taken from the appointment when absent.", type: "string", required: false },
  { key: "owner", option: "--owner <owner>", name: "owner", description: "A Cockpit user may record for another person.", type: "string", required: false },
  { key: "placeLatitude", option: "--place-latitude <place-latitude>", name: "place_latitude", description: "Latitude of the place.", type: "number", required: false },
  { key: "placeLongitude", option: "--place-longitude <place-longitude>", name: "place_longitude", description: "Longitude of the place.", type: "number", required: false },
  { key: "startedAt", option: "--started-at <started-at>", name: "started_at", description: "When it started; default now.", type: "string", required: false },
  { key: "visitDate", option: "--visit-date <visit-date>", name: "visit_date", description: "The day; default today.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsVisits
  .command(`start`)
  .description(`Records a visit at a customer in scope, from an appointment or unplanned, with a purpose from the tenant's list and at least one contact. The start time is stored only while the tenant records visit times.`)
  .option(`--contacts <contacts>`, `The contacts met; at least one.`)
  .option(`--purpose <purpose>`, `A purpose from the tenant's value list.`)
  .option(`--appointment-id <appointment-id>`, `The appointment it comes from.`)
  .option(`--client-id <client-id>`, `A UUID the device made.`)
  .option(`--organization-id <organization-id>`, `The customer; taken from the appointment when absent.`)
  .option(`--owner <owner>`, `A Cockpit user may record for another person.`)
  .option(`--place-latitude <place-latitude>`, `Latitude of the place.`, parseNumber)
  .option(`--place-longitude <place-longitude>`, `Longitude of the place.`, parseNumber)
  .option(`--started-at <started-at>`, `When it started; default now.`)
  .option(`--visit-date <visit-date>`, `The day; default today.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { contacts, purpose, appointmentId, clientId, organizationId, owner, placeLatitude, placeLongitude, startedAt, visitDate, idempotencyKey } = await promptForMissing(
          _options,
          startSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/visits";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (appointmentId !== undefined) {
          _payload["appointment_id"] = appointmentId;
        }
        if (clientId !== undefined) {
          _payload["client_id"] = clientId;
        }
        if (contacts !== undefined) {
          _payload["contacts"] = resolveBodyParam(contacts);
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
        if (purpose !== undefined) {
          _payload["purpose"] = purpose;
        }
        if (startedAt !== undefined) {
          _payload["started_at"] = startedAt;
        }
        if (visitDate !== undefined) {
          _payload["visit_date"] = visitDate;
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
registerPromptSpecs(visitsVisits.commands.at(-1)!, startSpecs, { method: "post" });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The visit.", type: "string", required: true, resource: { listPath: "/visits/visits", hasLimit: true } },
];
visitsVisits
  .command(`get`)
  .description(`One visit in reach.`)
  .option(`--id <id>`, `The visit.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/visits\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(visitsVisits.commands.at(-1)!, getSpecs, { method: "get" });
const cancelSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The visit.", type: "string", required: true, resource: { listPath: "/visits/visits", hasLimit: true } },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Why.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsVisits
  .command(`cancel`)
  .description(`Cancels a visit opened by mistake; refused once its report is submitted.`)
  .option(`--id <id>`, `The visit.`)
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
        const _apiPath = "\/visits\/visits\/{id}\/cancel".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(visitsVisits.commands.at(-1)!, cancelSpecs, { method: "post" });
const checkInsListSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The visit.", type: "string", required: true, resource: { listPath: "/visits/visits", hasLimit: true } },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
visitsVisits
  .command(`check-ins-list`)
  .description(`Visible to the person, a manager whose team scope covers them, and Cockpit users; anybody else reads 404.`)
  .alias("visits-check-ins-list")
  .option(`--id <id>`, `The visit.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, filter } = await promptForMissing(
          _options,
          checkInsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/visits\/{id}\/check-ins".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(visitsVisits.commands.at(-1)!, checkInsListSpecs, { method: "get" });
const checkInSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The visit.", type: "string", required: true, resource: { listPath: "/visits/visits", hasLimit: true } },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "Arrival or departure.", type: "string", required: true, enum: ["arrival","departure"] },
  { key: "accuracyM", option: "--accuracy-m <accuracy-m>", name: "accuracy_m", description: "Accuracy in metres.", type: "number", required: false },
  { key: "at", option: "--at <at>", name: "at", description: "When; default now.", type: "string", required: false },
  { key: "clientId", option: "--client-id <client-id>", name: "client_id", description: "A UUID the device made.", type: "string", required: false },
  { key: "latitude", option: "--latitude <latitude>", name: "latitude", description: "Latitude of the one location.", type: "number", required: false },
  { key: "longitude", option: "--longitude <longitude>", name: "longitude", description: "Longitude of the one location.", type: "number", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsVisits
  .command(`check-in`)
  .description(`One tap on arrival or on leaving, by the visit's owner, with at most one location. What is stored follows the recording policy: nothing while check-in is off (409), the time only, or one location — as coordinates, or only whether the person was near the customer. Publishes no event.`)
  .option(`--id <id>`, `The visit.`)
  .option(`--kind <kind>`, `Arrival or departure.`)
  .option(`--accuracy-m <accuracy-m>`, `Accuracy in metres.`, parseNumber)
  .option(`--at <at>`, `When; default now.`)
  .option(`--client-id <client-id>`, `A UUID the device made.`)
  .option(`--latitude <latitude>`, `Latitude of the one location.`, parseNumber)
  .option(`--longitude <longitude>`, `Longitude of the one location.`, parseNumber)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, kind, accuracyM, at, clientId, latitude, longitude, idempotencyKey } = await promptForMissing(
          _options,
          checkInSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/visits\/{id}\/check-ins".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (accuracyM !== undefined) {
          _payload["accuracy_m"] = accuracyM;
        }
        if (at !== undefined) {
          _payload["at"] = at;
        }
        if (clientId !== undefined) {
          _payload["client_id"] = clientId;
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (latitude !== undefined) {
          _payload["latitude"] = latitude;
        }
        if (longitude !== undefined) {
          _payload["longitude"] = longitude;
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
registerPromptSpecs(visitsVisits.commands.at(-1)!, checkInSpecs, { method: "post" });
const completeSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The visit.", type: "string", required: true, resource: { listPath: "/visits/visits", hasLimit: true } },
  { key: "endedAt", option: "--ended-at <ended-at>", name: "ended_at", description: "When it ended; default now.", type: "string", required: false },
  { key: "outcome", option: "--outcome <outcome>", name: "outcome", description: "An outcome from the tenant's value list.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsVisits
  .command(`complete`)
  .description(`Completes an open visit with an outcome; marks its appointment done; publishes visit.completed without times or places. Refused with 409 report_required while the tenant requires a submitted report.`)
  .option(`--id <id>`, `The visit.`)
  .option(`--ended-at <ended-at>`, `When it ended; default now.`)
  .option(`--outcome <outcome>`, `An outcome from the tenant's value list.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, endedAt, outcome, idempotencyKey } = await promptForMissing(
          _options,
          completeSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/visits\/{id}\/complete".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (endedAt !== undefined) {
          _payload["ended_at"] = endedAt;
        }
        if (outcome !== undefined) {
          _payload["outcome"] = outcome;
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
registerPromptSpecs(visitsVisits.commands.at(-1)!, completeSpecs, { method: "post" });
