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

export const signals = commandGroup("signals")
  .description(
    commandDescriptions["signals"] ??
      `Commerce Studio Signals App — ten fixed rules turn what the platform already knows into hints for the sales user responsible for a customer: a quote that runs out, a cart left behind, a customer leaving their order rhythm, a bonus tier within reach, a follow-up due, an approval stuck. Each hint keeps the figures that caused it and closes itself when the cause is gone. A tenant switches the rules, sets their thresholds and priority and tries a change in a dry run; it cannot add a rule (a journey can). The recipient is the customer's primary sales user, or every assigned one, or a Cockpit list when nobody carries the customer; a Cockpit user can hold hints too. Some hints are also told by push and in the inbox through the Sequencer, including the three quote occasions. A model may word a person's open hints as a short briefing, off until the tenant switches it on; it decides nothing. Nothing reports how a person handles hints: managers read open hints per team. Reads other apps only through the gateway; a rule whose app is not installed is off and says so.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const cleanupSpecs: PromptSpec[] = [
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
signals
  .command(`cleanup`)
  .description(`Permanently deletes hints that were done, dismissed or resolved longer ago than the tenant setting \`retention_days\` (default 90), and briefings of that age. Open and snoozed hints are kept. Once a hint is deleted, the same cause can raise it again. One call deletes at most 5000 hints of each closed state. A sales user is refused with 403 \`operators_only\`.`)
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
          cleanupSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/signals\/cleanup";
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
registerPromptSpecs(signals.commands.at(-1)!, cleanupSpecs, { method: "post" });
const hintsListSpecs: PromptSpec[] = [
  { key: "unassigned", option: "--unassigned <unassigned>", name: "unassigned", description: "Only the hints of customers nobody carries.", type: "boolean", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 100).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset.", type: "integer", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
signals
  .command(`hints-list`)
  .description(`Returns the open and snoozed hints of all customers, by priority and then newest first. \`unassigned=true\` keeps only the hints nobody has been given. \`page.total\` is the number of hints that match; at most 5000 are read. A sales user is refused with 403 \`operators_only\`.`)
  .option(
    `--unassigned [value]`,
    `Only the hints of customers nobody carries.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--limit <limit>`, `Page size (default 100).`, parseInteger)
  .option(`--offset <offset>`, `Row offset.`, parseInteger)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { unassigned, limit, offset, filter } = await promptForMissing(
          _options,
          hintsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/signals\/hints";
        const _query: QueryPair[] = [];
        if (unassigned !== undefined) {
          appendQuery(_query, "unassigned", unassigned, "form", true, false);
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
registerPromptSpecs(signals.commands.at(-1)!, hintsListSpecs, { method: "get" });
const hintsTakeSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The id of a hint.", type: "string", required: true, resource: { listPath: "/signals/hints", hasLimit: true } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
signals
  .command(`hints-take`)
  .description(`Makes the Cockpit user the recipient of an unassigned hint, so it appears among their own hints. A hint that is closed or unknown answers 404, and one that already has a recipient 409 \`not_unassigned\`. A sales user is refused with 403 \`operators_only\`.`)
  .option(`--id <id>`, `The id of a hint.`)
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
          hintsTakeSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/signals\/hints\/{id}\/take".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(signals.commands.at(-1)!, hintsTakeSpecs, { method: "post" });
const myBriefingGetSpecs: PromptSpec[] = [
  { key: "locale", option: "--locale <locale>", name: "locale", description: "The language of the text, e.g. de or en (default de).", type: "string", required: false },
];
signals
  .command(`my-briefing-get`)
  .description(`Off until the tenant switches the setting briefing_enabled on. Without the switch or a model the text is null and the list stands alone; status says why.`)
  .option(`--locale <locale>`, `The language of the text, e.g. de or en (default de).`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { locale } = await promptForMissing(
          _options,
          myBriefingGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/signals\/my\/briefing";
        const _query: QueryPair[] = [];
        if (locale !== undefined) {
          appendQuery(_query, "locale", locale, "form", true, false);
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
registerPromptSpecs(signals.commands.at(-1)!, myBriefingGetSpecs, { method: "get" });
const myHintsListSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
signals
  .command(`my-hints-list`)
  .description(`Answers a signed-in sales user, or a Cockpit user the gateway names; anyone else is refused with 403 person_unknown.`)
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
          myHintsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/signals\/my\/hints";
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
registerPromptSpecs(signals.commands.at(-1)!, myHintsListSpecs, { method: "get" });
const myHintsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The id of a hint.", type: "string", required: true, resource: { listPath: "/signals/my/hints", hasLimit: false } },
];
signals
  .command(`my-hints-get`)
  .description(`Returns one hint of the caller with the figures that caused it in \`facts\`, closed hints included. An unknown id and another person's hint both answer 404. A call that names no person is refused with 403 \`person_unknown\`.`)
  .option(`--id <id>`, `The id of a hint.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          myHintsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/signals\/my\/hints\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(signals.commands.at(-1)!, myHintsGetSpecs, { method: "get" });
const myHintsDismissSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The id of a hint.", type: "string", required: true, resource: { listPath: "/signals/my/hints", hasLimit: false } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
signals
  .command(`my-hints-dismiss`)
  .description(`Closes the hint with state \`dismissed\`, for a hint the caller will not act on. The same cause does not raise a new hint for the caller while the closed one is kept. A hint that is already closed is refused with 409 \`hint_closed\`, and another person's hint answers 404.`)
  .option(`--id <id>`, `The id of a hint.`)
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
          myHintsDismissSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/signals\/my\/hints\/{id}\/dismiss".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(signals.commands.at(-1)!, myHintsDismissSpecs, { method: "post" });
const myHintsDoneSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The id of a hint.", type: "string", required: true, resource: { listPath: "/signals/my/hints", hasLimit: false } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
signals
  .command(`my-hints-done`)
  .description(`Closes the hint with state \`done\`. The same cause does not raise a new hint for the caller while the closed one is kept. A hint that is already closed is refused with 409 \`hint_closed\`, and another person's hint answers 404.`)
  .option(`--id <id>`, `The id of a hint.`)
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
          myHintsDoneSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/signals\/my\/hints\/{id}\/done".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(signals.commands.at(-1)!, myHintsDoneSpecs, { method: "post" });
const myHintsSnoozeSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The id of a hint.", type: "string", required: true, resource: { listPath: "/signals/my/hints", hasLimit: false } },
  { key: "hours", option: "--hours <hours>", name: "hours", description: "Or how many hours from now.", type: "integer", required: false },
  { key: "until", option: "--until <until>", name: "until", description: "When the hint comes back.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
signals
  .command(`my-hints-snooze`)
  .description(`Hides the hint from the caller's list until the given moment; send \`until\` or \`hours\`, and \`until\` wins when both are sent. A missing, past or more than 30 days distant moment is refused with 400 \`invalid_value\`. Snoozing a snoozed hint replaces the moment. A closed hint is refused with 409 \`hint_closed\`, and another person's hint answers 404.`)
  .option(`--id <id>`, `The id of a hint.`)
  .option(`--hours <hours>`, `Or how many hours from now.`, parseInteger)
  .option(`--until <until>`, `When the hint comes back.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, hours, until, idempotencyKey } = await promptForMissing(
          _options,
          myHintsSnoozeSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/signals\/my\/hints\/{id}\/snooze".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (hours !== undefined) {
          _payload["hours"] = hours;
        }
        if (until !== undefined) {
          _payload["until"] = until;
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
registerPromptSpecs(signals.commands.at(-1)!, myHintsSnoozeSpecs, { method: "post" });
signals
  .command(`my-mutes-get`)
  .description(`Returns the keys of the rules the caller has muted, in rule order; the list is empty when none is muted. A call that names no person is refused with 403 \`person_unknown\`.`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/signals\/my\/mutes";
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
const myMutesUpdateSpecs: PromptSpec[] = [
  { key: "rules", option: "--rules [rules...]", name: "rules", description: "The rule keys to mute; the rest are unmuted.", type: "array", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
signals
  .command(`my-mutes-update`)
  .description(`Replaces the caller's muted rules with the list sent, so send every rule that should stay muted; an empty list unmutes all. A muted rule creates no new hint for the caller, and hints already open stay. A missing list or an unknown key is refused with 400 \`invalid_value\`, and a call that names no person with 403 \`person_unknown\`.`)
  .option(`--rules [rules...]`, `The rule keys to mute; the rest are unmuted.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { rules, idempotencyKey } = await promptForMissing(
          _options,
          myMutesUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/signals\/my\/mutes";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (rules !== undefined) {
          _payload["rules"] = rules;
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
registerPromptSpecs(signals.commands.at(-1)!, myMutesUpdateSpecs, { method: "put" });
const rulesListSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
signals
  .command(`rules-list`)
  .description(`Seeds the ten rules when the tenant has none. A rule whose app is not installed, or whose read the tenant did not consent to, is answered as unavailable with the app it needs.`)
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
          rulesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/signals\/rules";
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
registerPromptSpecs(signals.commands.at(-1)!, rulesListSpecs, { method: "get" });
const rulesDefaultsSpecs: PromptSpec[] = [
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
signals
  .command(`rules-defaults`)
  .description(`Creates the rows of the rules the tenant does not have yet, with the shipped thresholds and priority, and switched on. A rule that already has a row stays untouched, so a repeat answers \`seeded\` 0. A sales user is refused with 403 \`operators_only\`.`)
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
          rulesDefaultsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/signals\/rules\/defaults";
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
registerPromptSpecs(signals.commands.at(-1)!, rulesDefaultsSpecs, { method: "post" });
const rulesSettingsUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The id of a stored rule row (rule_settings).", type: "string", required: true, resource: { listPath: "/signals/rules", hasLimit: false } },
  { key: "days", option: "--days <days>", name: "days", description: "Days: before expiry (rule 2), to the end of the bonus period (rule 5), working days waited (rule 8).", type: "integer", required: false },
  { key: "enabled", option: "--enabled <enabled>", name: "enabled", description: "On or off.", type: "boolean", required: false },
  { key: "factor", option: "--factor <factor>", name: "factor", description: "How many times the usual gap between orders counts as a break (rule 4).", type: "number", required: false },
  { key: "minOrders", option: "--min-orders <min-orders>", name: "min_orders", description: "Orders in the last year a customer needs before rule 4 looks at them.", type: "integer", required: false },
  { key: "minValue", option: "--min-value <min-value>", name: "min_value", description: "Lowest cart value that makes a hint (rule 3).", type: "number", required: false },
  { key: "percent", option: "--percent <percent>", name: "percent", description: "Percent below the next bonus tier (rule 5).", type: "number", required: false },
  { key: "priority", option: "--priority <priority>", name: "priority", description: "1 to 99; 1 is the highest.", type: "integer", required: false },
  { key: "rule", option: "--rule <rule>", name: "rule", description: "The row's rule key; read only.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
signals
  .command(`rules-settings-update`)
  .description(`The write of the Cockpit form Signals › Rules › one rule. A null for a threshold the rule does not have is dropped (the form nulls the fields it hides); a value for one is refused (400 not_a_threshold_of_this_rule), so is one out of range (400 invalid_threshold) and a rule other than the row's (400 rule_mismatch). Answers the row as stored.`)
  .option(`--id <id>`, `The id of a stored rule row (rule_settings).`)
  .option(`--days <days>`, `Days: before expiry (rule 2), to the end of the bonus period (rule 5), working days waited (rule 8).`, parseInteger)
  .option(
    `--enabled [value]`,
    `On or off.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--factor <factor>`, `How many times the usual gap between orders counts as a break (rule 4).`, parseNumber)
  .option(`--min-orders <min-orders>`, `Orders in the last year a customer needs before rule 4 looks at them.`, parseInteger)
  .option(`--min-value <min-value>`, `Lowest cart value that makes a hint (rule 3).`, parseNumber)
  .option(`--percent <percent>`, `Percent below the next bonus tier (rule 5).`, parseNumber)
  .option(`--priority <priority>`, `1 to 99; 1 is the highest.`, parseInteger)
  .option(`--rule <rule>`, `The row's rule key; read only.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, days, enabled, factor, minOrders, minValue, percent, priority, rule, idempotencyKey } = await promptForMissing(
          _options,
          rulesSettingsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/signals\/rules\/{id}\/settings".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (days !== undefined) {
          _payload["days"] = days;
        }
        if (enabled !== undefined) {
          _payload["enabled"] = enabled;
        }
        if (factor !== undefined) {
          _payload["factor"] = factor;
        }
        if (minOrders !== undefined) {
          _payload["min_orders"] = minOrders;
        }
        if (minValue !== undefined) {
          _payload["min_value"] = minValue;
        }
        if (percent !== undefined) {
          _payload["percent"] = percent;
        }
        if (priority !== undefined) {
          _payload["priority"] = priority;
        }
        if (rule !== undefined) {
          _payload["rule"] = rule;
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
registerPromptSpecs(signals.commands.at(-1)!, rulesSettingsUpdateSpecs, { method: "put" });
const rulesGetSpecs: PromptSpec[] = [
  { key: "rule", option: "--rule <rule>", name: "rule", description: "One of the ten rule keys, e.g. quote_expiring.", type: "string", required: true, resource: { listPath: "/signals/rules", hasLimit: false } },
];
signals
  .command(`rules-get`)
  .description(`Returns one rule with its switch, priority, current and shipped thresholds, and whether the apps it reads can be read now. Like the list, it first creates any missing rule rows. A key that is not one of the ten rules answers 404 \`unknown_rule\`.`)
  .option(`--rule <rule>`, `One of the ten rule keys, e.g. quote_expiring.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { rule } = await promptForMissing(
          _options,
          rulesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/signals\/rules\/{rule}".replace("{rule}", encodeURIComponent(simpleValue(rule, false, false)));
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
registerPromptSpecs(signals.commands.at(-1)!, rulesGetSpecs, { method: "get" });
const rulesUpdateSpecs: PromptSpec[] = [
  { key: "rule", option: "--rule <rule>", name: "rule", description: "One of the ten rule keys, e.g. quote_expiring.", type: "string", required: true, resource: { listPath: "/signals/rules", hasLimit: false } },
  { key: "days", option: "--days <days>", name: "days", description: "Days: before expiry (rule 2), to the end of the bonus period (rule 5), working days waited (rule 8).", type: "integer", required: false },
  { key: "enabled", option: "--enabled <enabled>", name: "enabled", description: "On or off.", type: "boolean", required: false },
  { key: "factor", option: "--factor <factor>", name: "factor", description: "How many times the usual gap between orders counts as a break (rule 4).", type: "number", required: false },
  { key: "minOrders", option: "--min-orders <min-orders>", name: "min_orders", description: "Orders in the last year a customer needs before rule 4 looks at them.", type: "integer", required: false },
  { key: "minValue", option: "--min-value <min-value>", name: "min_value", description: "Lowest cart value that makes a hint (rule 3).", type: "number", required: false },
  { key: "percent", option: "--percent <percent>", name: "percent", description: "Percent below the next bonus tier (rule 5).", type: "number", required: false },
  { key: "priority", option: "--priority <priority>", name: "priority", description: "1 to 99; 1 is the highest.", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
signals
  .command(`rules-update`)
  .description(`A threshold the rule does not have is refused (400 not_a_threshold_of_this_rule), and so is one out of range (400 invalid_threshold).`)
  .option(`--rule <rule>`, `One of the ten rule keys, e.g. quote_expiring.`)
  .option(`--days <days>`, `Days: before expiry (rule 2), to the end of the bonus period (rule 5), working days waited (rule 8).`, parseInteger)
  .option(
    `--enabled [value]`,
    `On or off.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--factor <factor>`, `How many times the usual gap between orders counts as a break (rule 4).`, parseNumber)
  .option(`--min-orders <min-orders>`, `Orders in the last year a customer needs before rule 4 looks at them.`, parseInteger)
  .option(`--min-value <min-value>`, `Lowest cart value that makes a hint (rule 3).`, parseNumber)
  .option(`--percent <percent>`, `Percent below the next bonus tier (rule 5).`, parseNumber)
  .option(`--priority <priority>`, `1 to 99; 1 is the highest.`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { rule, days, enabled, factor, minOrders, minValue, percent, priority, idempotencyKey } = await promptForMissing(
          _options,
          rulesUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/signals\/rules\/{rule}".replace("{rule}", encodeURIComponent(simpleValue(rule, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (days !== undefined) {
          _payload["days"] = days;
        }
        if (enabled !== undefined) {
          _payload["enabled"] = enabled;
        }
        if (factor !== undefined) {
          _payload["factor"] = factor;
        }
        if (minOrders !== undefined) {
          _payload["min_orders"] = minOrders;
        }
        if (minValue !== undefined) {
          _payload["min_value"] = minValue;
        }
        if (percent !== undefined) {
          _payload["percent"] = percent;
        }
        if (priority !== undefined) {
          _payload["priority"] = priority;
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
registerPromptSpecs(signals.commands.at(-1)!, rulesUpdateSpecs, { method: "put" });
const rulesDryRunSpecs: PromptSpec[] = [
  { key: "rule", option: "--rule <rule>", name: "rule", description: "One of the ten rule keys, e.g. quote_expiring.", type: "string", required: true, resource: { listPath: "/signals/rules", hasLimit: false } },
  { key: "days", option: "--days <days>", name: "days", description: "Days: before expiry (rule 2), to the end of the bonus period (rule 5), working days waited (rule 8).", type: "integer", required: false },
  { key: "factor", option: "--factor <factor>", name: "factor", description: "How many times the usual gap between orders counts as a break (rule 4).", type: "number", required: false },
  { key: "minOrders", option: "--min-orders <min-orders>", name: "min_orders", description: "Orders in the last year a customer needs before rule 4 looks at them.", type: "integer", required: false },
  { key: "minValue", option: "--min-value <min-value>", name: "min_value", description: "Lowest cart value that makes a hint (rule 3).", type: "number", required: false },
  { key: "percent", option: "--percent <percent>", name: "percent", description: "Percent below the next bonus tier (rule 5).", type: "number", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
signals
  .command(`rules-dry-run`)
  .description(`Tries the stored rule with the thresholds in the body, also when the rule is off. \`count\` leaves out hints that already exist for the same cause and person, and for \`promotion_fits\` it covers only promotions no run has looked at yet. \`count\` is null for a rule that fires on events or cannot be read. A threshold the rule does not have is refused with 400 \`not_a_threshold_of_this_rule\`, one out of range with 400 \`invalid_threshold\`.`)
  .option(`--rule <rule>`, `One of the ten rule keys, e.g. quote_expiring.`)
  .option(`--days <days>`, `Days: before expiry (rule 2), to the end of the bonus period (rule 5), working days waited (rule 8).`, parseInteger)
  .option(`--factor <factor>`, `How many times the usual gap between orders counts as a break (rule 4).`, parseNumber)
  .option(`--min-orders <min-orders>`, `Orders in the last year a customer needs before rule 4 looks at them.`, parseInteger)
  .option(`--min-value <min-value>`, `Lowest cart value that makes a hint (rule 3).`, parseNumber)
  .option(`--percent <percent>`, `Percent below the next bonus tier (rule 5).`, parseNumber)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { rule, days, factor, minOrders, minValue, percent, idempotencyKey } = await promptForMissing(
          _options,
          rulesDryRunSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/signals\/rules\/{rule}\/dry-run".replace("{rule}", encodeURIComponent(simpleValue(rule, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (days !== undefined) {
          _payload["days"] = days;
        }
        if (factor !== undefined) {
          _payload["factor"] = factor;
        }
        if (minOrders !== undefined) {
          _payload["min_orders"] = minOrders;
        }
        if (minValue !== undefined) {
          _payload["min_value"] = minValue;
        }
        if (percent !== undefined) {
          _payload["percent"] = percent;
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
registerPromptSpecs(signals.commands.at(-1)!, rulesDryRunSpecs, { method: "post" });
const runSpecs: PromptSpec[] = [
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
signals
  .command(`run`)
  .description(`Does what the hourly schedule does: opens snoozed hints whose time has passed, creates hints for new causes of the hourly rules and sends the notices that go with them. Open hints whose cause is gone are closed as \`resolved\`. A rule that is off, unavailable or unreadable is skipped. A sales user is refused with 403 \`operators_only\`.`)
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
          runSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/signals\/run";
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
registerPromptSpecs(signals.commands.at(-1)!, runSpecs, { method: "post" });
signals
  .command(`team-counts`)
  .description(`A sales user needs revenexx.signals.team.read: at the level all every team is answered, below it only their own team. An operator reads every team and the unassigned count.`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/signals\/team\/counts";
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
