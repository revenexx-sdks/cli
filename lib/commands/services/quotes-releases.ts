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

export const quotesReleases = commandGroup("quotes-releases")
  .description(
    commandDescriptions["quotesReleases"] ??
      `A discount above a sales user's own limit, released or declined by someone who may release it before the quote goes out.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const requestSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The quote.", type: "string", required: true },
  { key: "note", option: "--note <note>", name: "note", description: "What the requester tells whoever decides, e.g. why the discount is worth it.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
quotesReleases
  .command(`request`)
  .description(`A sales user whose quote on the desk (\`requested\`, \`in_review\`) has a position discounted above their own limit, within the central one, and who does not hold \`revenexx.quotes.release\`, asks for it to be released. The request is recorded with the quote's revision and a fingerprint of its prices and positions, the quote shows \`release_status: requested\`, and everyone who holds \`revenexx.quotes.release\` with a scope covering the quote's customer is told by push and in their inbox (occasion \`quotes.release_requested\`), the requester left out. The request stands whether or not anyone could be told; \`notified\` says how many were, \`approvers\` how many there are (null when they could not be asked). Asked again for the same positions, the open request is answered (200, \`repeated: true\`) and nobody is told twice; asked for changed positions, the earlier request lapses and a new one is made. Only a sales user asks; the back office sends within the central limit itself. A SALES USER needs \`revenexx.quotes.price\` (403 \`permission_missing\` without it) and reaches only the quotes of the organizations in the data scope the gateway states for that key; any other quote is a 404.`)
  .option(`--id <id>`, `The quote.`)
  .option(`--note <note>`, `What the requester tells whoever decides, e.g. why the discount is worth it.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, note, idempotencyKey } = await promptForMissing(
          _options,
          requestSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/quotes\/{id}\/release-request".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (note !== undefined) {
          _payload["note"] = note;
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
registerPromptSpecs(quotesReleases.commands.at(-1)!, requestSpecs, { method: "post" });
const listSpecs: PromptSpec[] = [
  { key: "status", option: "--status <status>", name: "status", description: "One state or several, separated by commas: requested, released, declined, lapsed, used.", type: "string", required: false },
  { key: "quoteId", option: "--quote-id <quote-id>", name: "quote_id", description: "The releases of one quote.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The releases of one customer.", type: "string", required: false },
  { key: "requestedBy", option: "--requested-by <requested-by>", name: "requested_by", description: "The releases one person asked for.", type: "string", required: false },
  { key: "decidedBy", option: "--decided-by <decided-by>", name: "decided_by", description: "The releases one person decided.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200). A larger value is clamped rather than refused.", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0). Page with `page.total` and `page.hasMore`.", type: "integer", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
quotesReleases
  .command(`list`)
  .description(`The release requests, newest first. \`status=requested\` is an approver's worklist. A buyer is refused (403 \`caller_not_accepted\`). A SALES USER needs \`revenexx.quotes.read\` (403 \`permission_missing\` without it) and reads only the releases of the organizations in the data scope the gateway states for that key.`)
  .option(`--status <status>`, `One state or several, separated by commas: requested, released, declined, lapsed, used.`)
  .option(`--quote-id <quote-id>`, `The releases of one quote.`)
  .option(`--organization-id <organization-id>`, `The releases of one customer.`)
  .option(`--requested-by <requested-by>`, `The releases one person asked for.`)
  .option(`--decided-by <decided-by>`, `The releases one person decided.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200). A larger value is clamped rather than refused.`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0). Page with \`page.total\` and \`page.hasMore\`.`, parseInteger)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { status, quoteId, organizationId, requestedBy, decidedBy, limit, offset, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/releases";
        const _query: QueryPair[] = [];
        if (status !== undefined) {
          appendQuery(_query, "status", status, "form", true, false);
        }
        if (quoteId !== undefined) {
          appendQuery(_query, "quote_id", quoteId, "form", true, false);
        }
        if (organizationId !== undefined) {
          appendQuery(_query, "organization_id", organizationId, "form", true, false);
        }
        if (requestedBy !== undefined) {
          appendQuery(_query, "requested_by", requestedBy, "form", true, false);
        }
        if (decidedBy !== undefined) {
          appendQuery(_query, "decided_by", decidedBy, "form", true, false);
        }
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
registerPromptSpecs(quotesReleases.commands.at(-1)!, listSpecs, { method: "get" });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The release.", type: "string", required: true, resource: { listPath: "/quotes/releases", hasLimit: true } },
];
quotesReleases
  .command(`get`)
  .description(`One release request, as it stands. A buyer is refused (403 \`caller_not_accepted\`). A SALES USER needs \`revenexx.quotes.read\` (403 \`permission_missing\` without it) and reads only the releases of the organizations in the data scope the gateway states for that key.`)
  .option(`--id <id>`, `The release.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/releases\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(quotesReleases.commands.at(-1)!, getSpecs, { method: "get" });
const declineSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The release.", type: "string", required: true, resource: { listPath: "/quotes/releases", hasLimit: true } },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Why the discount is not released, in the words the sales user reads.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
quotesReleases
  .command(`decline`)
  .description(`Someone who may release discounts declines a request, with a reason the requester reads. The quote shows \`release_status: declined\` and stays on the desk; the sales user prices it within their limit, or asks again. They are told (occasion \`quotes.release_declined\`; the reason is in the inbox entry, not in the push). Nobody declines their own request. A SALES USER needs \`revenexx.quotes.release\` (403 \`permission_missing\` without it) and reaches only the releases of the organizations in the data scope the gateway states for that key; any other is a 404.`)
  .option(`--id <id>`, `The release.`)
  .option(`--reason <reason>`, `Why the discount is not released, in the words the sales user reads.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, reason, idempotencyKey } = await promptForMissing(
          _options,
          declineSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/releases\/{id}\/decline".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(quotesReleases.commands.at(-1)!, declineSpecs, { method: "post" });
const releaseSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The release.", type: "string", required: true, resource: { listPath: "/quotes/releases", hasLimit: true } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
quotesReleases
  .command(`release`)
  .description(`Someone who may release discounts releases a request: a sales user holding \`revenexx.quotes.release\` for the quote's customer, or the back office. The release holds for exactly the positions it was asked for: when a price or a position changed meanwhile, or the quote left the desk, it lapses instead (409 \`release_lapsed\`) and the sales user asks again. No release lifts the central limit (422). Nobody releases their own request. The quote shows \`release_status: released\`, the sales user may send it, and they are told (occasion \`quotes.release_granted\`); \`requester_told\` says whether the message was taken. A SALES USER needs \`revenexx.quotes.release\` (403 \`permission_missing\` without it) and reaches only the releases of the organizations in the data scope the gateway states for that key; any other is a 404.`)
  .option(`--id <id>`, `The release.`)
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
        const { id, body, idempotencyKey } = await promptForMissing(
          _options,
          releaseSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/quotes\/releases\/{id}\/release".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(quotesReleases.commands.at(-1)!, releaseSpecs, { method: "post" });
