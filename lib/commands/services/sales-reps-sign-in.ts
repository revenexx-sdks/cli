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

export const salesRepsSignIn = commandGroup("sales-reps-sign-in")
  .description(
    commandDescriptions["salesRepsSignIn"] ??
      `How a rep signs in, and how they get a login at all. A rep is a PLATFORM USER of this tenant, signing in with their real e-mail address — and when that address already belongs to a shop buyer of the same tenant, the invitation LINKS that login instead of creating a second one, so one person has one password. Which of the two they act as is decided by the surface: every route here asks for an ACTIVE rep linked to the login and answers a login with none exactly as it answers a wrong password. The caller is the rep portal's server, holding the tenant API key: it keeps the session, asks \`me\` on every request, and is the only party that ever sees the session secret, which leaves this app in one field (\`session.secret\`) on the answers that open a session. The requests that mail a link or a code answer \`{ "accepted": true }\` whoever the address belongs to — no user id, no expiry — and the ids travel only inside the mailed link. The second factor is an e-mail code, switched on per tenant (off by default), and its challenge needs the session secret the password sign-in answered. Creating or importing a rep mails nobody: the invitation is an explicit call, and a mail that did not go out is a 502.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

salesRepsSignIn
  .command(`auth-approvals-read`)
  .description(`The authenticator app reads the rep's open requests, newest first: when a push arrives, and when it is opened. Called with the rep's person token of the client \`authenticator\`.`)
  .alias("sales-reps-auth-approvals-read")
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/approvals";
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
const authApprovalsAnswerSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The request.", type: "string", required: true, resource: { listPath: "/sales-reps/auth/approvals", hasLimit: false } },
  { key: "decision", option: "--decision <decision>", name: "decision", description: "What the rep decided.", type: "string", required: true, enum: ["approve","deny"] },
  { key: "code", option: "--code <code>", name: "code", description: "With `approve`: the authenticator's current code.", type: "string", required: false },
  { key: "number", option: "--number <number>", name: "number", description: "With `approve`: the number the rep tapped.", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`auth-approvals-answer`)
  .description(`The authenticator app answers one request. \`approve\` takes the number the rep tapped and the authenticator's current code: the right number and a valid code approve the sign-in; a wrong number ends the request. \`deny\` ends it, mails the rep, and records the attempt (the event \`approval.denied\`).`)
  .alias("sales-reps-auth-approvals-answer")
  .option(`--id <id>`, `The request.`)
  .option(`--decision <decision>`, `What the rep decided.`)
  .option(`--code <code>`, `With \`approve\`: the authenticator's current code.`)
  .option(`--number <number>`, `With \`approve\`: the number the rep tapped.`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, decision, code, number, idempotencyKey } = await promptForMissing(
          _options,
          authApprovalsAnswerSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/approvals\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (decision !== undefined) {
          _payload["decision"] = decision;
        }
        if (number !== undefined) {
          _payload["number"] = number;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, authApprovalsAnswerSpecs, { method: "post" });
const authEnrolSpecs: PromptSpec[] = [
  { key: "enrolment", option: "--enrolment <enrolment>", name: "enrolment", description: "`rx_enrol` from the QR code. Single use.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`auth-enrol`)
  .description(`A sign-in route for the client \`authenticator\` only (the gateway refuses it to every other client): the phone that scanned the setup QR code redeems \`rx_enrol\` and is signed in as the rep, for the approval routes and its push device. Valid ten minutes, once. The session it opens has no maximum age here (the gateway ends it after 90 days without use) and ends when the authenticator is removed.`)
  .alias("sales-reps-auth-enrol")
  .option(`--enrolment <enrolment>`, `\`rx_enrol\` from the QR code. Single use.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { enrolment, idempotencyKey } = await promptForMissing(
          _options,
          authEnrolSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/enrol";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (enrolment !== undefined) {
          _payload["enrolment"] = enrolment;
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, authEnrolSpecs, { method: "post" });
const authInvitationAcceptSpecs: PromptSpec[] = [
  { key: "secret", option: "--secret <secret>", name: "secret", description: "`secret` from the invitation link's query. Single use.", type: "string", required: true, secret: true },
  { key: "userId", option: "--user-id <user-id>", name: "user_id", description: "`userId` from the invitation link's query.", type: "string", required: true },
  { key: "password", option: "--password <password>", name: "password", description: "The new password, 8 to 256 characters. For a login the rep shares with a shop buyer of this tenant it is the one password of both. Required while password sign-in is offered, refused while it is not.", type: "string", required: false, secret: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`auth-invitation-accept`)
  .description(`The rep portal's server calls this with the tenant API key; a rep is a platform user of this tenant, and every sign-in asks for an ACTIVE rep linked to the login. The invitation's link proves the mailbox; the password chosen here is the login's from now on. Signs nobody in — the rep signs in afterwards. In a tenant that switched password sign-in off, no password is taken and the rep signs in with a link or a code.`)
  .alias("sales-reps-auth-invitation-accept")
  .option(`--secret <secret>`, `\`secret\` from the invitation link's query. Single use.`)
  .option(`--user-id <user-id>`, `\`userId\` from the invitation link's query.`)
  .option(`--password <password>`, `The new password, 8 to 256 characters. For a login the rep shares with a shop buyer of this tenant it is the one password of both. Required while password sign-in is offered, refused while it is not.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { secret, userId, password, idempotencyKey } = await promptForMissing(
          _options,
          authInvitationAcceptSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/invitation";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (password !== undefined) {
          _payload["password"] = password;
        }
        if (secret !== undefined) {
          _payload["secret"] = secret;
        }
        if (userId !== undefined) {
          _payload["user_id"] = userId;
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, authInvitationAcceptSpecs, { method: "put" });
const authLoginSpecs: PromptSpec[] = [
  { key: "email", option: "--email <email>", name: "email", description: "The address the rep signs in with. Compared as the identity service holds it: trimmed and in lower case.", type: "string", required: true },
  { key: "password", option: "--password <password>", name: "password", description: "The rep's password.", type: "string", required: true, secret: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`auth-login`)
  .description(`The rep portal's server calls this with the tenant API key; a rep is a platform user of this tenant, and every sign-in asks for an ACTIVE rep linked to the login. The identity service checks the password; a wrong one, an address nobody holds, a blocked login and a login with no active rep — a shop buyer's, a deactivated rep's — all get the same 401. With the tenant's second factor on, the code is mailed here and the answer is \`mfa_required: true\` with a session \`me\` refuses until the code is confirmed. Where the tenant allows only the authenticator and the rep has none, the mailed code opens a sign-in for the authenticator's setup only, which the answer says with \`authenticator_setup_required: true\`; an app is refused with 403 instead and nothing is mailed.`)
  .alias("sales-reps-auth-login")
  .option(`--email <email>`, `The address the rep signs in with. Compared as the identity service holds it: trimmed and in lower case.`)
  .option(`--password <password>`, `The rep's password.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { email, password, idempotencyKey } = await promptForMissing(
          _options,
          authLoginSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/login";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (email !== undefined) {
          _payload["email"] = email;
        }
        if (password !== undefined) {
          _payload["password"] = password;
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, authLoginSpecs, { method: "post" });
const authLogoutSpecs: PromptSpec[] = [
  { key: "sessionId", option: "--session-id <session-id>", name: "session_id", description: "The session id, as the sign-in answered it.", type: "string", required: true },
  { key: "userId", option: "--user-id <user-id>", name: "user_id", description: "The platform user of the session, as the sign-in answered it.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`auth-logout`)
  .description(`The rep portal's server calls this with the tenant API key; a rep is a platform user of this tenant, and every sign-in asks for an ACTIVE rep linked to the login. Deletes the session. A session already gone counts as logged out.`)
  .alias("sales-reps-auth-logout")
  .option(`--session-id <session-id>`, `The session id, as the sign-in answered it.`)
  .option(`--user-id <user-id>`, `The platform user of the session, as the sign-in answered it.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { sessionId, userId, idempotencyKey } = await promptForMissing(
          _options,
          authLogoutSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/logout";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (sessionId !== undefined) {
          _payload["session_id"] = sessionId;
        }
        if (userId !== undefined) {
          _payload["user_id"] = userId;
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, authLogoutSpecs, { method: "post" });
const authMagicLinkRequestSpecs: PromptSpec[] = [
  { key: "email", option: "--email <email>", name: "email", description: "The address to send the link to. Compared as the identity service holds it: trimmed and in lower case.", type: "string", required: true },
  { key: "url", option: "--url <url>", name: "url", description: "Where the mailed link points: a page of the rep portal, which receives `userId`, `secret` and `expire` on its query. It has to sit on one of the tenant's allowed link origins (this app's settings); left out, the first of them is used.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`auth-magic-link-request`)
  .description(`The rep portal's server calls this with the tenant API key; a rep is a platform user of this tenant, and every sign-in asks for an ACTIVE rep linked to the login. Mails a link valid for an hour, usable once, to an address that belongs to an active rep's login; every other address gets the same answer and no mail. It never creates a login. A login holds one live link or code: a new one voids the one before it; it no longer touches an open invitation or new-password link.`)
  .alias("sales-reps-auth-magic-link-request")
  .option(`--email <email>`, `The address to send the link to. Compared as the identity service holds it: trimmed and in lower case.`)
  .option(`--url <url>`, `Where the mailed link points: a page of the rep portal, which receives \`userId\`, \`secret\` and \`expire\` on its query. It has to sit on one of the tenant's allowed link origins (this app's settings); left out, the first of them is used.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { email, url, idempotencyKey } = await promptForMissing(
          _options,
          authMagicLinkRequestSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/magic-link";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (email !== undefined) {
          _payload["email"] = email;
        }
        if (url !== undefined) {
          _payload["url"] = url;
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, authMagicLinkRequestSpecs, { method: "post" });
const authMagicLinkConfirmSpecs: PromptSpec[] = [
  { key: "secret", option: "--secret <secret>", name: "secret", description: "`secret` from the sign-in link's query. Single use.", type: "string", required: true, secret: true },
  { key: "userId", option: "--user-id <user-id>", name: "user_id", description: "`userId` from the sign-in link's query.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`auth-magic-link-confirm`)
  .description(`The rep portal's server calls this with the tenant API key; a rep is a platform user of this tenant, and every sign-in asks for an ACTIVE rep linked to the login. Redeems the link once. The link proves the mailbox, so it satisfies the second factor too. Where the tenant allows only the authenticator (\`mfa_methods: ["totp"]\`), the mailbox completes nothing: a rep with an authenticator is answered \`mfa_required: true\` and owes its code or the phone, and a rep without one gets a sign-in for the authenticator's setup only (\`authenticator_setup_required: true\`, no \`rep\`; an app is refused with 403).`)
  .alias("sales-reps-auth-magic-link-confirm")
  .option(`--secret <secret>`, `\`secret\` from the sign-in link's query. Single use.`)
  .option(`--user-id <user-id>`, `\`userId\` from the sign-in link's query.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { secret, userId, idempotencyKey } = await promptForMissing(
          _options,
          authMagicLinkConfirmSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/magic-link";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (secret !== undefined) {
          _payload["secret"] = secret;
        }
        if (userId !== undefined) {
          _payload["user_id"] = userId;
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, authMagicLinkConfirmSpecs, { method: "put" });
const authMeSpecs: PromptSpec[] = [
  { key: "sessionId", option: "--session-id <session-id>", name: "session_id", description: "The session id, as the sign-in answered it.", type: "string", required: true },
  { key: "userId", option: "--user-id <user-id>", name: "user_id", description: "The platform user of the session, as the sign-in answered it.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`auth-me`)
  .description(`The rep portal's server calls this with the tenant API key; a rep is a platform user of this tenant, and every sign-in asks for an ACTIVE rep linked to the login. Asked by the portal's server on every request, so deactivating a rep, blocking their login and the tenant's maximum session age take effect on the next one. Answers the rep's own record and nothing about any other rep. It is not a resolver the gateway calls, and nothing outside this app is narrowed by it.`)
  .alias("sales-reps-auth-me")
  .option(`--session-id <session-id>`, `The session id, as the sign-in answered it.`)
  .option(`--user-id <user-id>`, `The platform user of the session, as the sign-in answered it.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { sessionId, userId, idempotencyKey } = await promptForMissing(
          _options,
          authMeSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/me";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (sessionId !== undefined) {
          _payload["session_id"] = sessionId;
        }
        if (userId !== undefined) {
          _payload["user_id"] = userId;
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, authMeSpecs, { method: "post" });
const authMfaApprovalRequestSpecs: PromptSpec[] = [
  { key: "sessionSecret", option: "--session-secret <session-secret>", name: "session_secret", description: "`session.secret` from the password sign-in's answer, the proof of the half-finished sign-in. A public client sends `mfa_token` instead, and the gateway puts the secret in.", type: "string", required: true, secret: true },
  { key: "ip", option: "--ip <ip>", name: "ip", description: "The visitor's address, for the phone and the mail. Read only from the rep portal's server (an API key caller); for any other caller the address is the gateway's `X-Revenexx-Client-Ip`.", type: "string", required: false },
  { key: "userAgent", option: "--user-agent <user-agent>", name: "user_agent", description: "The visitor's user agent, for the phone to show what is signing in. Read only from the rep portal's server (an API key caller); ignored from any other caller.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`auth-mfa-approval-request`)
  .description(`The rep portal's server calls this with the tenant API key; a rep is a platform user of this tenant, and every sign-in asks for an ACTIVE rep linked to the login. For a password sign-in that owes a second factor, by a rep whose authenticator app is signed in (\`methods\` holds \`approve\`): creates a request valid 90 seconds with three numbers, pushes it to the rep's phone, and answers the number the surface shows. Poll with PUT. The waiting session's secret is not stored.`)
  .alias("sales-reps-auth-mfa-approval-request")
  .option(`--session-secret <session-secret>`, `\`session.secret\` from the password sign-in's answer, the proof of the half-finished sign-in. A public client sends \`mfa_token\` instead, and the gateway puts the secret in.`)
  .option(`--ip <ip>`, `The visitor's address, for the phone and the mail. Read only from the rep portal's server (an API key caller); for any other caller the address is the gateway's \`X-Revenexx-Client-Ip\`.`)
  .option(`--user-agent <user-agent>`, `The visitor's user agent, for the phone to show what is signing in. Read only from the rep portal's server (an API key caller); ignored from any other caller.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { sessionSecret, ip, userAgent, idempotencyKey } = await promptForMissing(
          _options,
          authMfaApprovalRequestSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/mfa\/approval";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (ip !== undefined) {
          _payload["ip"] = ip;
        }
        if (sessionSecret !== undefined) {
          _payload["session_secret"] = sessionSecret;
        }
        if (userAgent !== undefined) {
          _payload["user_agent"] = userAgent;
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, authMfaApprovalRequestSpecs, { method: "post" });
const authMfaApprovalConfirmSpecs: PromptSpec[] = [
  { key: "requestId", option: "--request-id <request-id>", name: "request_id", description: "From POST.", type: "string", required: true },
  { key: "sessionSecret", option: "--session-secret <session-secret>", name: "session_secret", description: "`session.secret` from the password sign-in's answer, the proof of the half-finished sign-in. A public client sends `mfa_token` instead, and the gateway puts the secret in.", type: "string", required: true, secret: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`auth-mfa-approval-confirm`)
  .description(`The rep portal's server calls this with the tenant API key; a rep is a platform user of this tenant, and every sign-in asks for an ACTIVE rep linked to the login. The surface polls this every few seconds. \`approved\` completes the sign-in as a confirmed code does: the answer carries the rep and the session, without its secret, and \`me\` accepts the session from now on. \`denied\` shows "Sign-in rejected"; \`wrong_number\` and \`expired\` end the request, and the rep can ask again or type a code.`)
  .alias("sales-reps-auth-mfa-approval-confirm")
  .option(`--request-id <request-id>`, `From POST.`)
  .option(`--session-secret <session-secret>`, `\`session.secret\` from the password sign-in's answer, the proof of the half-finished sign-in. A public client sends \`mfa_token\` instead, and the gateway puts the secret in.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { requestId, sessionSecret, idempotencyKey } = await promptForMissing(
          _options,
          authMfaApprovalConfirmSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/mfa\/approval";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (requestId !== undefined) {
          _payload["request_id"] = requestId;
        }
        if (sessionSecret !== undefined) {
          _payload["session_secret"] = sessionSecret;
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, authMfaApprovalConfirmSpecs, { method: "put" });
const authMfaAuthenticatorDeleteSpecs: PromptSpec[] = [
  { key: "challengeId", option: "--challenge-id <challenge-id>", name: "challenge_id", description: "The challenge of the mailed code, from the 202 answer.", type: "string", required: false },
  { key: "code", option: "--code <code>", name: "code", description: "Fresh proof, for a confirmed authenticator: the code it shows now, or, with `challenge_id`, the code just mailed. Without it a code is mailed and the answer is 202.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`auth-mfa-authenticator-delete`)
  .description(`A signed-in rep sets up their own authenticator: the rep portal's server asserts the rep, or the Sales Companion calls with the rep's person token. The authenticator is the identity service's TOTP factor of the rep's login. A confirmed authenticator goes only with fresh proof (\`code\`, see 202), and the rep is mailed. Removes the authenticator from the rep's login, ends every phone that signed in with its QR code — their next refresh is refused, and their push device goes with the sign-in — and ends any request still waiting for the phone. Removing none is not an error.`)
  .alias("sales-reps-auth-mfa-authenticator-delete")
  .option(`--challenge-id <challenge-id>`, `The challenge of the mailed code, from the 202 answer.`)
  .option(`--code <code>`, `Fresh proof, for a confirmed authenticator: the code it shows now, or, with \`challenge_id\`, the code just mailed. Without it a code is mailed and the answer is 202.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { challengeId, code, idempotencyKey } = await promptForMissing(
          _options,
          authMfaAuthenticatorDeleteSpecs,
          _command,
        );
        await confirmDestructive(`sales-reps-sign-in auth-mfa-authenticator-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/mfa\/authenticator";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (challengeId !== undefined) {
          _payload["challenge_id"] = challengeId;
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, authMfaAuthenticatorDeleteSpecs, { method: "delete", destructive: true });
const authMfaAuthenticatorCreateSpecs: PromptSpec[] = [
  { key: "challengeId", option: "--challenge-id <challenge-id>", name: "challenge_id", description: "The challenge of the mailed code, from the 202 answer.", type: "string", required: false },
  { key: "code", option: "--code <code>", name: "code", description: "Fresh proof, for a confirmed authenticator: the code it shows now, or, with `challenge_id`, the code just mailed. Without it a code is mailed and the answer is 202.", type: "string", required: false },
  { key: "sessionSecret", option: "--session-secret <session-secret>", name: "session_secret", description: "Instead of asserting the rep: `session.secret` of a sign-in the rep portal's server holds. The rep is the session's, and the session has to stand as `me` asks it, full or for the setup only. This is how a sign-in marked `authenticator_setup_required` (the tenant allows only the authenticator, the rep has none) reaches the setup, the one thing it opens. Ignored when the gateway names a rep.", type: "string", required: false, secret: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`auth-mfa-authenticator-create`)
  .description(`A signed-in rep sets up their own authenticator: the rep portal's server asserts the rep, or the Sales Companion calls with the rep's person token. The authenticator is the identity service's TOTP factor of the rep's login. A rep who already has a confirmed authenticator replaces it only with fresh proof (\`code\`, see 202); the old one is removed, its phone signed out, and the rep mailed. Answers the \`otpauth://\` link the surface shows as a QR code: the standard parameters under the tenant's name, plus \`rx_kind=gateway\`, \`rx_push\` (the gateway's base URL), \`rx_enrol\` (a one-time enrolment token, ten minutes), \`rx_tenant\` (the tenant) and \`rx_tenant_name\`. The rep portal's server may instead send \`session_secret\` without asserting a rep: that is the way for a sign-in that opens only the setup. Any authenticator app reads the code; the revenexx Authenticator also signs in with \`rx_enrol\` (POST /sales-reps/auth/enrol) to receive sign-in requests. The authenticator counts only once it is confirmed with a code (PUT). A new setup replaces one never confirmed, and signs out a phone that enrolled with it. ⚠ The link carries the secret: show it, never log it.`)
  .alias("sales-reps-auth-mfa-authenticator-create")
  .option(`--challenge-id <challenge-id>`, `The challenge of the mailed code, from the 202 answer.`)
  .option(`--code <code>`, `Fresh proof, for a confirmed authenticator: the code it shows now, or, with \`challenge_id\`, the code just mailed. Without it a code is mailed and the answer is 202.`)
  .option(`--session-secret <session-secret>`, `Instead of asserting the rep: \`session.secret\` of a sign-in the rep portal's server holds. The rep is the session's, and the session has to stand as \`me\` asks it, full or for the setup only. This is how a sign-in marked \`authenticator_setup_required\` (the tenant allows only the authenticator, the rep has none) reaches the setup, the one thing it opens. Ignored when the gateway names a rep.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { challengeId, code, sessionSecret, idempotencyKey } = await promptForMissing(
          _options,
          authMfaAuthenticatorCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/mfa\/authenticator";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (challengeId !== undefined) {
          _payload["challenge_id"] = challengeId;
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (sessionSecret !== undefined) {
          _payload["session_secret"] = sessionSecret;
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, authMfaAuthenticatorCreateSpecs, { method: "post" });
const authMfaAuthenticatorConfirmSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", description: "The code the authenticator shows now. Spaces do not matter.", type: "string", required: true },
  { key: "sessionSecret", option: "--session-secret <session-secret>", name: "session_secret", description: "Instead of asserting the rep: `session.secret` of a sign-in the rep portal's server holds. The rep is the session's, and the session has to stand as `me` asks it, full or for the setup only. This is how a sign-in marked `authenticator_setup_required` (the tenant allows only the authenticator, the rep has none) reaches the setup, the one thing it opens. Ignored when the gateway names a rep.", type: "string", required: false, secret: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`auth-mfa-authenticator-confirm`)
  .description(`A signed-in rep sets up their own authenticator: the rep portal's server asserts the rep, or the Sales Companion calls with the rep's person token. The authenticator is the identity service's TOTP factor of the rep's login. Confirms the authenticator set up by POST with a code it shows; from here it is a second factor the rep may give, and the rep is mailed that it was added. Wrong codes count toward the limit. The rep portal's server may instead send \`session_secret\` without asserting a rep: that is the way for a sign-in that opens only the setup. Confirming does not make such a sign-in whole: where only the authenticator is allowed it then owes the authenticator's code like any sign-in of a rep who has one (\`mfa_required: true\` in the answer; POST and PUT /sales-reps/auth/mfa/challenge with \`factor: totp\`).`)
  .alias("sales-reps-auth-mfa-authenticator-confirm")
  .option(`--code <code>`, `The code the authenticator shows now. Spaces do not matter.`)
  .option(`--session-secret <session-secret>`, `Instead of asserting the rep: \`session.secret\` of a sign-in the rep portal's server holds. The rep is the session's, and the session has to stand as \`me\` asks it, full or for the setup only. This is how a sign-in marked \`authenticator_setup_required\` (the tenant allows only the authenticator, the rep has none) reaches the setup, the one thing it opens. Ignored when the gateway names a rep.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, sessionSecret, idempotencyKey } = await promptForMissing(
          _options,
          authMfaAuthenticatorConfirmSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/mfa\/authenticator";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (sessionSecret !== undefined) {
          _payload["session_secret"] = sessionSecret;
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, authMfaAuthenticatorConfirmSpecs, { method: "put" });
const authMfaChallengeRequestSpecs: PromptSpec[] = [
  { key: "sessionSecret", option: "--session-secret <session-secret>", name: "session_secret", description: "`session.secret` from the password sign-in's answer. It is the proof the challenge asks for: the user is read from this session, never taken from the body.", type: "string", required: true, secret: true },
  { key: "factor", option: "--factor <factor>", name: "factor", description: "`email` (the default): mail a code. `totp`: the code comes from the rep's authenticator.", type: "string", required: false, enum: ["email","totp"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`auth-mfa-challenge-request`)
  .description(`The rep portal's server calls this with the tenant API key; a rep is a platform user of this tenant, and every sign-in asks for an ACTIVE rep linked to the login. With \`factor: email\` (the default) a code is mailed for the half-finished sign-in — again, or for the first time where the sign-in mailed none because the rep has an authenticator. With \`factor: totp\` nothing is mailed: the challenge names what the authenticator's code answers. Needs that sign-in's session secret.`)
  .alias("sales-reps-auth-mfa-challenge-request")
  .option(`--session-secret <session-secret>`, `\`session.secret\` from the password sign-in's answer. It is the proof the challenge asks for: the user is read from this session, never taken from the body.`)
  .option(`--factor <factor>`, `\`email\` (the default): mail a code. \`totp\`: the code comes from the rep's authenticator.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { sessionSecret, factor, idempotencyKey } = await promptForMissing(
          _options,
          authMfaChallengeRequestSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/mfa\/challenge";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (factor !== undefined) {
          _payload["factor"] = factor;
        }
        if (sessionSecret !== undefined) {
          _payload["session_secret"] = sessionSecret;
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, authMfaChallengeRequestSpecs, { method: "post" });
const authMfaChallengeConfirmSpecs: PromptSpec[] = [
  { key: "challengeId", option: "--challenge-id <challenge-id>", name: "challenge_id", description: "The challenge from the sign-in, or from the request for a new code.", type: "string", required: true },
  { key: "code", option: "--code <code>", name: "code", description: "The code from the mail, or the authenticator's code for a `totp` challenge. Spaces in it do not matter.", type: "string", required: true },
  { key: "sessionSecret", option: "--session-secret <session-secret>", name: "session_secret", description: "`session.secret` from the password sign-in's answer. It is the proof the challenge asks for: the user is read from this session, never taken from the body.", type: "string", required: true, secret: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`auth-mfa-challenge-confirm`)
  .description(`The rep portal's server calls this with the tenant API key; a rep is a platform user of this tenant, and every sign-in asks for an ACTIVE rep linked to the login. Completes the sign-in the password started: from here \`me\` accepts the session. Does not answer the secret again — the portal's server already holds it. Where the tenant allows only the authenticator and the rep has none, the mailed code completes a sign-in for the authenticator's setup only: \`authenticator_setup_required: true\` and no \`rep\` (an app is refused with 403 and the sign-in ended).`)
  .alias("sales-reps-auth-mfa-challenge-confirm")
  .option(`--challenge-id <challenge-id>`, `The challenge from the sign-in, or from the request for a new code.`)
  .option(`--code <code>`, `The code from the mail, or the authenticator's code for a \`totp\` challenge. Spaces in it do not matter.`)
  .option(`--session-secret <session-secret>`, `\`session.secret\` from the password sign-in's answer. It is the proof the challenge asks for: the user is read from this session, never taken from the body.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { challengeId, code, sessionSecret, idempotencyKey } = await promptForMissing(
          _options,
          authMfaChallengeConfirmSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/mfa\/challenge";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (challengeId !== undefined) {
          _payload["challenge_id"] = challengeId;
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (sessionSecret !== undefined) {
          _payload["session_secret"] = sessionSecret;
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, authMfaChallengeConfirmSpecs, { method: "put" });
const authOtpRequestSpecs: PromptSpec[] = [
  { key: "email", option: "--email <email>", name: "email", description: "The address to send the code to. Compared as the identity service holds it: trimmed and in lower case.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`auth-otp-request`)
  .description(`The rep portal's server calls this with the tenant API key; a rep is a platform user of this tenant, and every sign-in asks for an ACTIVE rep linked to the login. Mails a code valid for fifteen minutes — six digits, or six characters from 0-9 and a-f where the tenant's \`otp_code_format\` setting says \`alphanumeric\` or while the identity service has not confirmed the limits that make six digits safe — to an address that belongs to an active rep's login — for a mailbox on another device, or an app shell a link will not open in. Every other address gets the same answer and no mail.`)
  .alias("sales-reps-auth-otp-request")
  .option(`--email <email>`, `The address to send the code to. Compared as the identity service holds it: trimmed and in lower case.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { email, idempotencyKey } = await promptForMissing(
          _options,
          authOtpRequestSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/otp";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (email !== undefined) {
          _payload["email"] = email;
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, authOtpRequestSpecs, { method: "post" });
const authOtpConfirmSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", description: "The code from the mail. Spaces and the case of its letters do not matter, and a code mailed before the tenant changed its code format still works until it expires.", type: "string", required: true },
  { key: "email", option: "--email <email>", name: "email", description: "The address the code was sent to. Compared as the identity service holds it: trimmed and in lower case.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`auth-otp-confirm`)
  .description(`The rep portal's server calls this with the tenant API key; a rep is a platform user of this tenant, and every sign-in asks for an ACTIVE rep linked to the login. Redeemed with the address the code went to, because the request never answered an id. Usable once; satisfies the second factor. A code takes five wrong tries; after them it is void, even when right, until a new one is asked for. Ten wrong tries of a login's codes within an hour have every code of the login refused until the hour has passed; a sign-in link still works. A login holds one live link or code: asking for a new one voids the one before it. A void code is refused in the same words as a wrong one. Where the tenant allows only the authenticator (\`mfa_methods: ["totp"]\`), the mailbox completes nothing: a rep with an authenticator is answered \`mfa_required: true\` and owes its code or the phone, and a rep without one gets a sign-in for the authenticator's setup only (\`authenticator_setup_required: true\`, no \`rep\`; an app is refused with 403).`)
  .alias("sales-reps-auth-otp-confirm")
  .option(`--code <code>`, `The code from the mail. Spaces and the case of its letters do not matter, and a code mailed before the tenant changed its code format still works until it expires.`)
  .option(`--email <email>`, `The address the code was sent to. Compared as the identity service holds it: trimmed and in lower case.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, email, idempotencyKey } = await promptForMissing(
          _options,
          authOtpConfirmSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/otp";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (email !== undefined) {
          _payload["email"] = email;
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, authOtpConfirmSpecs, { method: "put" });
const authRecoveryRequestSpecs: PromptSpec[] = [
  { key: "email", option: "--email <email>", name: "email", description: "The address to send the link to. Compared as the identity service holds it: trimmed and in lower case.", type: "string", required: true },
  { key: "url", option: "--url <url>", name: "url", description: "Where the mailed link points: a page of the rep portal, which receives `userId`, `secret` and `expire` on its query. It has to sit on one of the tenant's allowed link origins (this app's settings); left out, the first of them is used.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`auth-recovery-request`)
  .description(`The rep portal's server calls this with the tenant API key; a rep is a platform user of this tenant, and every sign-in asks for an ACTIVE rep linked to the login. Mails a link valid for an hour to an address that belongs to an active rep's login; every other address gets the same answer and no mail.`)
  .alias("sales-reps-auth-recovery-request")
  .option(`--email <email>`, `The address to send the link to. Compared as the identity service holds it: trimmed and in lower case.`)
  .option(`--url <url>`, `Where the mailed link points: a page of the rep portal, which receives \`userId\`, \`secret\` and \`expire\` on its query. It has to sit on one of the tenant's allowed link origins (this app's settings); left out, the first of them is used.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { email, url, idempotencyKey } = await promptForMissing(
          _options,
          authRecoveryRequestSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/recovery";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (email !== undefined) {
          _payload["email"] = email;
        }
        if (url !== undefined) {
          _payload["url"] = url;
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, authRecoveryRequestSpecs, { method: "post" });
const authRecoveryConfirmSpecs: PromptSpec[] = [
  { key: "password", option: "--password <password>", name: "password", description: "The new password, 8 to 256 characters. For a login the rep shares with a shop buyer of this tenant it is the one password of both.", type: "string", required: true, secret: true },
  { key: "secret", option: "--secret <secret>", name: "secret", description: "`secret` from the recovery link's query. Single use.", type: "string", required: true, secret: true },
  { key: "userId", option: "--user-id <user-id>", name: "user_id", description: "`userId` from the recovery link's query.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`auth-recovery-confirm`)
  .description(`The rep portal's server calls this with the tenant API key; a rep is a platform user of this tenant, and every sign-in asks for an ACTIVE rep linked to the login. Redeems the link once and sets the password. Signs nobody in: the rep signs in with the new password afterwards.`)
  .alias("sales-reps-auth-recovery-confirm")
  .option(`--password <password>`, `The new password, 8 to 256 characters. For a login the rep shares with a shop buyer of this tenant it is the one password of both.`)
  .option(`--secret <secret>`, `\`secret\` from the recovery link's query. Single use.`)
  .option(`--user-id <user-id>`, `\`userId\` from the recovery link's query.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { password, secret, userId, idempotencyKey } = await promptForMissing(
          _options,
          authRecoveryConfirmSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/auth\/recovery";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (password !== undefined) {
          _payload["password"] = password;
        }
        if (secret !== undefined) {
          _payload["secret"] = secret;
        }
        if (userId !== undefined) {
          _payload["user_id"] = userId;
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, authRecoveryConfirmSpecs, { method: "put" });
const repsIdentitySpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The rep to give a login.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`reps-identity`)
  .description(`The repair for reps an import wrote without a login: the same linking as the invitation, and no mail at all. Idempotent — a rep who has their login is answered 200 with \`kept\` and nothing is touched. Telling the rep is the invitation's job.`)
  .alias("sales-reps-reps-identity")
  .option(`--id <id>`, `The rep to give a login.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          repsIdentitySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/reps\/{id}\/identity".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, repsIdentitySpecs, { method: "post" });
const repsInviteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The rep to invite.", type: "string", required: true },
  { key: "inviter", option: "--inviter <inviter>", name: "inviter", description: "Who the mail says invited them. Defaults to `team`.", type: "string", required: false },
  { key: "team", option: "--team <team>", name: "team", description: "What the mail says they were invited into. Defaults to the host of `url`.", type: "string", required: false },
  { key: "url", option: "--url <url>", name: "url", description: "Where the mailed link points: a page of the rep portal, which receives `userId`, `secret` and `expire` on its query. It has to sit on one of the tenant's allowed link origins (this app's settings); left out, the first of them is used.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
salesRepsSignIn
  .command(`reps-invite`)
  .description(`The one call that tells a rep anything: creating or importing a rep mails nobody. It links the platform user that already holds the rep's address, or creates one, then mails a link valid for seven days to the page that sets the password (PUT /sales-reps/auth/invitation). Repeatable; each call mails a new link. A mail that did not go out is a 502 — the login stays linked, and the call can simply be repeated.`)
  .alias("sales-reps-reps-invite")
  .option(`--id <id>`, `The rep to invite.`)
  .option(`--inviter <inviter>`, `Who the mail says invited them. Defaults to \`team\`.`)
  .option(`--team <team>`, `What the mail says they were invited into. Defaults to the host of \`url\`.`)
  .option(`--url <url>`, `Where the mailed link points: a page of the rep portal, which receives \`userId\`, \`secret\` and \`expire\` on its query. It has to sit on one of the tenant's allowed link origins (this app's settings); left out, the first of them is used.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, inviter, team, url, idempotencyKey } = await promptForMissing(
          _options,
          repsInviteSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/sales-reps\/reps\/{id}\/invite".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (inviter !== undefined) {
          _payload["inviter"] = inviter;
        }
        if (team !== undefined) {
          _payload["team"] = team;
        }
        if (url !== undefined) {
          _payload["url"] = url;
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
registerPromptSpecs(salesRepsSignIn.commands.at(-1)!, repsInviteSpecs, { method: "post" });
