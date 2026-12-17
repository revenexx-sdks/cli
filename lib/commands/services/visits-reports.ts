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

export const visitsReports = commandGroup("visits-reports")
  .description(
    commandDescriptions["visitsReports"] ??
      `Visit reports on the tenant's template: a draft until submitted, frozen on submit, corrected by a new version. Submitting files one line in the customer timeline.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const listSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort as column.asc or column.desc.", type: "string", required: false, enum: ["created_at.asc","created_at.desc","updated_at.asc","updated_at.desc","submitted_at.asc","submitted_at.desc","visit_date.asc","visit_date.desc"] },
  { key: "visitId", option: "--visit-id <visit-id>", name: "visit_id", description: "Only this visit's versions.", type: "string", required: false },
  { key: "state", option: "--state <state>", name: "state", description: "Only this state.", type: "string", required: false, enum: ["draft","submitted","superseded"] },
  { key: "owner", option: "--owner <owner>", name: "owner", description: "Only this author.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "Only this customer.", type: "string", required: false },
  { key: "templateCode", option: "--template-code <template-code>", name: "template_code", description: "Only this template.", type: "string", required: false },
  { key: "overdue", option: "--overdue <overdue>", name: "overdue", description: "Only drafts past the deadline (true).", type: "boolean", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
visitsReports
  .command(`list`)
  .description(`Reports in reach. A colleague reaching a report only through a shared customer reads submitted reports, while the tenant lets colleagues read them. A draft past the tenant's deadline is marked overdue.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort as column.asc or column.desc.`)
  .option(`--visit-id <visit-id>`, `Only this visit's versions.`)
  .option(`--state <state>`, `Only this state.`)
  .option(`--owner <owner>`, `Only this author.`)
  .option(`--organization-id <organization-id>`, `Only this customer.`)
  .option(`--template-code <template-code>`, `Only this template.`)
  .option(
    `--overdue [value]`,
    `Only drafts past the deadline (true).`,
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
        const { limit, offset, order, visitId, state, owner, organizationId, templateCode, overdue, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/reports";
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
        if (visitId !== undefined) {
          appendQuery(_query, "visit_id", visitId, "form", true, false);
        }
        if (state !== undefined) {
          appendQuery(_query, "state", state, "form", true, false);
        }
        if (owner !== undefined) {
          appendQuery(_query, "owner", owner, "form", true, false);
        }
        if (organizationId !== undefined) {
          appendQuery(_query, "organization_id", organizationId, "form", true, false);
        }
        if (templateCode !== undefined) {
          appendQuery(_query, "template_code", templateCode, "form", true, false);
        }
        if (overdue !== undefined) {
          appendQuery(_query, "overdue", overdue, "form", true, false);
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
registerPromptSpecs(visitsReports.commands.at(-1)!, listSpecs, { method: "get" });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The visit.", type: "string", required: true },
  { key: "reportsVersion", option: "--reports-version <reports-version>", name: "version", description: "A report version.", type: "integer", required: false },
];
visitsReports
  .command(`get`)
  .description(`The latest version, or the one named by \`version\`.`)
  .option(`--id <id>`, `The visit.`)
  .option(`--reports-version <reports-version>`, `A report version.`, parseInteger)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, reportsVersion } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/visits\/{id}\/report".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        if (reportsVersion !== undefined) {
          appendQuery(_query, "version", reportsVersion, "form", true, false);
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
registerPromptSpecs(visitsReports.commands.at(-1)!, getSpecs, { method: "get" });
const saveSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The visit.", type: "string", required: true },
  { key: "answers", option: "--answers <answers>", name: "answers", description: "Answers keyed by field.", type: "object", required: false },
  { key: "clientId", option: "--client-id <client-id>", name: "client_id", description: "A UUID the device made for the first draft.", type: "string", required: false },
  { key: "photos", option: "--photos [photos...]", name: "photos", description: "Storage file ids.", type: "array", required: false },
  { key: "summary", option: "--summary <summary>", name: "summary", description: "A summary line.", type: "string", required: false },
  { key: "templateId", option: "--template-id <template-id>", name: "template_id", description: "The template; default the tenant's default.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsReports
  .command(`save`)
  .description(`Writes the draft: answers keyed by the template's fields, a summary, photo ids. Refused once submitted (409 report_submitted); a correction is amend.`)
  .option(`--id <id>`, `The visit.`)
  .option(`--answers <answers>`, `Answers keyed by field.`)
  .option(`--client-id <client-id>`, `A UUID the device made for the first draft.`)
  .option(`--photos [photos...]`, `Storage file ids.`)
  .option(`--summary <summary>`, `A summary line.`)
  .option(`--template-id <template-id>`, `The template; default the tenant's default.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, answers, clientId, photos, summary, templateId, idempotencyKey } = await promptForMissing(
          _options,
          saveSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/visits\/{id}\/report".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (answers !== undefined) {
          _payload["answers"] = resolveBodyParam(answers);
        }
        if (clientId !== undefined) {
          _payload["client_id"] = clientId;
        }
        if (photos !== undefined) {
          _payload["photos"] = photos;
        }
        if (summary !== undefined) {
          _payload["summary"] = summary;
        }
        if (templateId !== undefined) {
          _payload["template_id"] = templateId;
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
registerPromptSpecs(visitsReports.commands.at(-1)!, saveSpecs, { method: "put" });
const amendSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The visit.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsReports
  .command(`amend`)
  .description(`Creates the next version as a draft that names the version it replaces. Submitting it marks the earlier one superseded; the earlier version stays readable.`)
  .option(`--id <id>`, `The visit.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          amendSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/visits\/{id}\/report\/amend".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(visitsReports.commands.at(-1)!, amendSpecs, { method: "post" });
const submitSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The visit.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsReports
  .command(`submit`)
  .description(`Freezes the draft after checking the template's required fields (422 report_incomplete names them), files the one timeline line of the visit in the customers app (first submit only), and publishes visit_report.submitted. A repeat answers the submitted report.`)
  .option(`--id <id>`, `The visit.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          submitSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/visits\/{id}\/report\/submit".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(visitsReports.commands.at(-1)!, submitSpecs, { method: "post" });
