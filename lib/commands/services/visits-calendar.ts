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

export const visitsCalendar = commandGroup("visits-calendar")
  .description(
    commandDescriptions["visitsCalendar"] ??
      `Calendar sync with Microsoft 365 through Connect: the tenant's restricted account, its proof, and busy times. Unavailable while the app declares no calendar connection.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

visitsCalendar
  .command(`accounts`)
  .description(`The tenant's account: the Connect connection id (null until one is named), the group, and whether the restriction is proven. No credential.`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/calendar\/accounts";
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
const connectSpecs: PromptSpec[] = [
  { key: "groupId", option: "--group-id <group-id>", name: "group_id", description: "The mailbox group the consent is restricted to.", type: "string", required: true },
  { key: "insideMailbox", option: "--inside-mailbox <inside-mailbox>", name: "inside_mailbox", description: "A mailbox of the group.", type: "string", required: true },
  { key: "outsideMailbox", option: "--outside-mailbox <outside-mailbox>", name: "outside_mailbox", description: "A mailbox outside the group.", type: "string", required: true },
  { key: "connectionId", option: "--connection-id <connection-id>", name: "connection_id", description: "The connection in Connect. Optional: without it the account is kept unverified with the reason `no_connection` and nothing syncs.", type: "string", required: false },
  { key: "groupName", option: "--group-name <group-name>", name: "group_name", description: "Its name.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsCalendar
  .command(`connect`)
  .description(`Names the mailbox group, a mailbox inside it and one outside it, and optionally the Connect connection. With a connection it verifies: sync starts only when the inside mailbox is reached and the outside one refused. Without one the account stays unverified (\`no_connection\`) and appointments are kept without calendar sync. While the app declares no calendar connection, nothing is verified and the account stays unverified (\`calendar_unavailable\`).`)
  .option(`--group-id <group-id>`, `The mailbox group the consent is restricted to.`)
  .option(`--inside-mailbox <inside-mailbox>`, `A mailbox of the group.`)
  .option(`--outside-mailbox <outside-mailbox>`, `A mailbox outside the group.`)
  .option(`--connection-id <connection-id>`, `The connection in Connect. Optional: without it the account is kept unverified with the reason \`no_connection\` and nothing syncs.`)
  .option(`--group-name <group-name>`, `Its name.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { groupId, insideMailbox, outsideMailbox, connectionId, groupName, idempotencyKey } = await promptForMissing(
          _options,
          connectSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/calendar\/accounts\/connect";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (connectionId !== undefined) {
          _payload["connection_id"] = connectionId;
        }
        if (groupId !== undefined) {
          _payload["group_id"] = groupId;
        }
        if (groupName !== undefined) {
          _payload["group_name"] = groupName;
        }
        if (insideMailbox !== undefined) {
          _payload["inside_mailbox"] = insideMailbox;
        }
        if (outsideMailbox !== undefined) {
          _payload["outside_mailbox"] = outsideMailbox;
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
registerPromptSpecs(visitsCalendar.commands.at(-1)!, connectSpecs, { method: "post" });
const disconnectSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The account.", type: "string", required: true, resource: { listPath: "/visits/calendar/accounts", hasLimit: false } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsCalendar
  .command(`disconnect`)
  .description(`Sync stops; appointments stay.`)
  .option(`--id <id>`, `The account.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          disconnectSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/calendar\/accounts\/{id}\/disconnect".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(visitsCalendar.commands.at(-1)!, disconnectSpecs, { method: "post" });
const verifySpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The account.", type: "string", required: true, resource: { listPath: "/visits/calendar/accounts", hasLimit: false } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
visitsCalendar
  .command(`verify`)
  .description(`Re-runs the proof.`)
  .option(`--id <id>`, `The account.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          verifySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/calendar\/accounts\/{id}\/verify".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(visitsCalendar.commands.at(-1)!, verifySpecs, { method: "post" });
const busySpecs: PromptSpec[] = [
  { key: "from", option: "--from <from>", name: "from", description: "From.", type: "string", required: false },
  { key: "to", option: "--to <to>", name: "to", description: "Until.", type: "string", required: false },
];
visitsCalendar
  .command(`busy`)
  .description(`Start and end of the caller's other mailbox events; never a title or text.`)
  .option(`--from <from>`, `From.`)
  .option(`--to <to>`, `Until.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { from, to } = await promptForMissing(
          _options,
          busySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/visits\/calendar\/busy";
        const _query: QueryPair[] = [];
        if (from !== undefined) {
          appendQuery(_query, "from", from, "form", true, false);
        }
        if (to !== undefined) {
          appendQuery(_query, "to", to, "form", true, false);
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
registerPromptSpecs(visitsCalendar.commands.at(-1)!, busySpecs, { method: "get" });
