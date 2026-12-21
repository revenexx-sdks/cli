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

export const customers = commandGroup("customers")
  .description(
    commandDescriptions["customers"] ??
      `Storefront access: the authentication passthrough a shop front-end calls, and the principal resolver the API gateway calls. Register, log in, log out, recover a password, resolve the current session back to its contact — this app owns the customer DATA while the platform identity service owns the sessions, so these routes forward to it and answer with both halves. Session material travels in the body, which makes the expected caller a trusted BFF rather than a browser. These are the only operations here with no Cockpit screen; every group below is one.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const authHandoffSpecs: PromptSpec[] = [
  { key: "handoffKey", option: "--handoff-key <handoff-key>", name: "handoff_key", description: "The operations secret that makes the caller a trusted in-cluster app. Configured on both functions; never a value a browser or a storefront holds. In the body rather than a header because the gateway forwards a fixed header set, the same reason session material travels this way.", type: "string", required: true },
  { key: "actingRep", option: "--acting-rep <acting-rep>", name: "acting_rep", description: "The code of the sales rep who acts for the buyer, when a rep asked for this session. Sent together with `impersonation_id`, or neither. The session the secret opens then remembers the rep: the current-user call answers it, and the gateway hands it to every app the session calls. A buyer's own sign-in never carries one.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The buyer to sign in, as this app knows them. Exactly one of this and `email` is sent — this one when the caller already resolved the external name to a contact.", type: "string", required: false },
  { key: "email", option: "--email <email>", name: "email", description: "The buyer to sign in, by address, when the caller holds no contact id. Exactly one of this and `contact_id` is sent. An address nobody holds is a 404 — this route never registers.", type: "string", required: false },
  { key: "impersonationId", option: "--impersonation-id <impersonation-id>", name: "impersonation_id", description: "The sales-reps app's log entry for this act. Sent together with `acting_rep`, or neither.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customers
  .command(`auth-handoff`)
  .description(`The same token \`POST /customers/auth/magic-link\` mints, answered WITH its secret instead of mailed — for a buyer another system has already authenticated and who therefore has no mailbox to check and no link to click. Punchout is the caller it exists for: an ERP hands its user over, this app decides whether that buyer may sign in, and the secret is redeemed through \`PUT /customers/auth/magic-link\` exactly as a mailed one is. Which is also why the method checked is the magic-link one: a store with \`login_magic_link\` off cannot redeem what this mints. Nothing is delivered, no account is founded (an address nobody holds is a 404 here, not a registration) and no \`contact_event\` is written — signing in is mechanics, and this app keeps it off the event bus. Not callable from a browser or a storefront: \`handoff_key\` is an operations secret configured on the calling app, and a deployment that has none has this capability switched off.`)
  .option(`--handoff-key <handoff-key>`, `The operations secret that makes the caller a trusted in-cluster app. Configured on both functions; never a value a browser or a storefront holds. In the body rather than a header because the gateway forwards a fixed header set, the same reason session material travels this way.`)
  .option(`--acting-rep <acting-rep>`, `The code of the sales rep who acts for the buyer, when a rep asked for this session. Sent together with \`impersonation_id\`, or neither. The session the secret opens then remembers the rep: the current-user call answers it, and the gateway hands it to every app the session calls. A buyer's own sign-in never carries one.`)
  .option(`--contact-id <contact-id>`, `The buyer to sign in, as this app knows them. Exactly one of this and \`email\` is sent — this one when the caller already resolved the external name to a contact.`)
  .option(`--email <email>`, `The buyer to sign in, by address, when the caller holds no contact id. Exactly one of this and \`contact_id\` is sent. An address nobody holds is a 404 — this route never registers.`)
  .option(`--impersonation-id <impersonation-id>`, `The sales-reps app's log entry for this act. Sent together with \`acting_rep\`, or neither.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { handoffKey, actingRep, contactId, email, impersonationId, idempotencyKey } = await promptForMissing(
          _options,
          authHandoffSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/auth\/handoff";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actingRep !== undefined) {
          _payload["acting_rep"] = actingRep;
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (email !== undefined) {
          _payload["email"] = email;
        }
        if (handoffKey !== undefined) {
          _payload["handoff_key"] = handoffKey;
        }
        if (impersonationId !== undefined) {
          _payload["impersonation_id"] = impersonationId;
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
registerPromptSpecs(customers.commands.at(-1)!, authHandoffSpecs, { method: "post" });
const authLoginSpecs: PromptSpec[] = [
  { key: "password", option: "--password <password>", name: "password", description: "The password from registration or recovery. Wrong credentials are a 401; a correct one on an undecided application is a 403.", type: "string", required: true, secret: true },
  { key: "email", option: "--email <email>", name: "email", description: "Deprecated alias of `identifier`, kept so every storefront written against the earlier contract keeps working. Read exactly like `identifier` — an address, a username or a customer number — and ignored when `identifier` is sent too.", type: "string", required: false },
  { key: "identifier", option: "--identifier <identifier>", name: "identifier", description: "Who is signing in: the buyer's email address, their username, or their company's customer number. Which of the three a shop accepts is the merchant's choice (`login_identifier_email`, `login_identifier_username`, `login_identifier_customer_number`); a shape the shop does not accept is a 403 `identifier_not_offered`. The shape is read from the value — anything holding an `@` is an address, only digits is a customer number, anything else a username. A customer number names a COMPANY and signs in as its primary contact, which makes it a shared account.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customers
  .command(`auth-login`)
  .description(`An identifier — email address, username or customer number, as the shop allows — and a password go in; a session and the CONTACT behind it come back, so a storefront knows in one call both that the buyer is signed in and who they are. The session is minted server-side rather than handed back from the credential check, because the account route hides the session secret from non-privileged responses and a trusted BFF needs it. \`permissions\` carries the buyer's effective grants, so a BFF does not need a second call to decide what to render.`)
  .option(`--password <password>`, `The password from registration or recovery. Wrong credentials are a 401; a correct one on an undecided application is a 403.`)
  .option(`--email <email>`, `Deprecated alias of \`identifier\`, kept so every storefront written against the earlier contract keeps working. Read exactly like \`identifier\` — an address, a username or a customer number — and ignored when \`identifier\` is sent too.`)
  .option(`--identifier <identifier>`, `Who is signing in: the buyer's email address, their username, or their company's customer number. Which of the three a shop accepts is the merchant's choice (\`login_identifier_email\`, \`login_identifier_username\`, \`login_identifier_customer_number\`); a shape the shop does not accept is a 403 \`identifier_not_offered\`. The shape is read from the value — anything holding an \`@\` is an address, only digits is a customer number, anything else a username. A customer number names a COMPANY and signs in as its primary contact, which makes it a shared account.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { password, email, identifier, idempotencyKey } = await promptForMissing(
          _options,
          authLoginSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/auth\/login";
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
        if (identifier !== undefined) {
          _payload["identifier"] = identifier;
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
registerPromptSpecs(customers.commands.at(-1)!, authLoginSpecs, { method: "post" });
const authLogoutSpecs: PromptSpec[] = [
  { key: "sessionId", option: "--session-id <session-id>", name: "session_id", description: "The session to revoke — `session.$id` from the login.", type: "string", required: true },
  { key: "userId", option: "--user-id <user-id>", name: "user_id", description: "The platform user — `session.userId` from the login.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customers
  .command(`auth-logout`)
  .description(`Ends ONE session — the buyer signs out on this device and stays signed in on the others, because the session id is what is revoked and not the account. The contact row is untouched: signing out is not blocking, and a caller wanting the second thing wants \`status: "blocked"\` on the contact instead. Both ids come from what \`/customers/auth/login\` answered, and a BFF should drop its own cookie whatever this answers — the session is unusable afterwards either way.`)
  .option(`--session-id <session-id>`, `The session to revoke — \`session.\$id\` from the login.`)
  .option(`--user-id <user-id>`, `The platform user — \`session.userId\` from the login.`)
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
        const _apiPath = "\/customers\/auth\/logout";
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
registerPromptSpecs(customers.commands.at(-1)!, authLogoutSpecs, { method: "post" });
const authMagicLinkSpecs: PromptSpec[] = [
  { key: "email", option: "--email <email>", name: "email", description: "Who to send the link to. An address that cannot sign in is answered exactly like one that can, and nothing is sent to it.", type: "string", required: true },
  { key: "url", option: "--url <url>", name: "url", description: "Where the mailed link points. `userId`, `secret` and `expire` are appended as query parameters; the first two are what the confirm call takes.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customers
  .command(`auth-magic-link`)
  .description(`Sign in without a password: a link goes to the address, and \`PUT /customers/auth/magic-link\` turns it into a session. Only a buyer this shop holds, with a login of its own, who may sign in is sent one. For anybody else — an address nobody holds, a contact with no login, a blocked buyer or company, an undecided application, a buyer whose company switched sign-in links off — nothing is created and nothing is sent, and the answer is the same 201 in the same shape, so it cannot be used to find out who is a customer. It never founds an account. The address is matched without regard to case or the spaces around it, and the link goes to the address as the contact holds it. The mail is this shop's own template through the messaging service; the secret is not in this response, only in the link. A login holds one live link or code at a time: asking for a new one voids the one before it. A login is sent at most three links and codes together in ten minutes; a request over that mints nothing and mails nothing, so the link or code the buyer already holds stays good, and is answered exactly like any other request.`)
  .option(`--email <email>`, `Who to send the link to. An address that cannot sign in is answered exactly like one that can, and nothing is sent to it.`)
  .option(`--url <url>`, `Where the mailed link points. \`userId\`, \`secret\` and \`expire\` are appended as query parameters; the first two are what the confirm call takes.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { email, url, idempotencyKey } = await promptForMissing(
          _options,
          authMagicLinkSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/auth\/magic-link";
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
registerPromptSpecs(customers.commands.at(-1)!, authMagicLinkSpecs, { method: "post" });
const authMagicLinkConfirmSpecs: PromptSpec[] = [
  { key: "secret", option: "--secret <secret>", name: "secret", description: "The one-time secret the mailed link carried. Spent on first use and expiring, so a second attempt with the same one is a 401 rather than a second session.", type: "string", required: true, secret: true },
  { key: "userId", option: "--user-id <user-id>", name: "user_id", description: "The `userId` the mailed link carried.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customers
  .command(`auth-magic-link-confirm`)
  .description(`The buyer clicked the link and the storefront read \`userId\` and \`secret\` out of it. Answers exactly what a password login answers — session, contact and effective grants — because a shop must not have to branch on how somebody signed in.`)
  .option(`--secret <secret>`, `The one-time secret the mailed link carried. Spent on first use and expiring, so a second attempt with the same one is a 401 rather than a second session.`)
  .option(`--user-id <user-id>`, `The \`userId\` the mailed link carried.`)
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
        const _apiPath = "\/customers\/auth\/magic-link";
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
registerPromptSpecs(customers.commands.at(-1)!, authMagicLinkConfirmSpecs, { method: "put" });
const authMeSpecs: PromptSpec[] = [
  { key: "sessionId", option: "--session-id <session-id>", name: "session_id", description: "The session the storefront holds for that user — `session.$id` from the login. A revoked or expired one is a 401.", type: "string", required: true },
  { key: "userId", option: "--user-id <user-id>", name: "user_id", description: "The platform user to resolve — `session.userId` from the login.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customers
  .command(`auth-me`)
  .description(`The platform user, the customer record mirrored against it and the effective grants, in one call. The expected caller is a trusted storefront BFF holding the session on the buyer's behalf, which is why the ids travel in the body rather than in a browser-facing header. The grants are derived here on every call rather than returned from anywhere they could be cached, so a role changed a second ago is already reflected.`)
  .option(`--session-id <session-id>`, `The session the storefront holds for that user — \`session.\$id\` from the login. A revoked or expired one is a 401.`)
  .option(`--user-id <user-id>`, `The platform user to resolve — \`session.userId\` from the login.`)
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
        const _apiPath = "\/customers\/auth\/me";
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
registerPromptSpecs(customers.commands.at(-1)!, authMeSpecs, { method: "post" });
const authMfaChallengeSpecs: PromptSpec[] = [
  { key: "sessionSecret", option: "--session-secret <session-secret>", name: "session_secret", description: "The `session.secret` the password sign-in answered. It is what proves the password; the user challenged is the one it belongs to.", type: "string", required: true, secret: true },
  { key: "factor", option: "--factor <factor>", name: "factor", description: "Which factor to challenge. `email` (the default) is the only one this route sends; any other value is a 400 `factor_not_supported`.", type: "string", required: false, enum: ["email"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customers
  .command(`auth-mfa-challenge`)
  .description(`Between the password and the finished session: the buyer has proved one thing and is asked for another. Takes the session the password sign-in answered, and challenges the user that session belongs to; a user named by the caller is not read. Until the session checks out nothing is read about anybody and nothing is mailed. Answered through \`PUT /customers/auth/mfa/challenge\` with the same session. Needs a platform build that returns the challenge code; without one there is no way to read what to send, and the call answers 502 rather than mailing an empty challenge.`)
  .option(`--session-secret <session-secret>`, `The \`session.secret\` the password sign-in answered. It is what proves the password; the user challenged is the one it belongs to.`)
  .option(`--factor <factor>`, `Which factor to challenge. \`email\` (the default) is the only one this route sends; any other value is a 400 \`factor_not_supported\`.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { sessionSecret, factor, idempotencyKey } = await promptForMissing(
          _options,
          authMfaChallengeSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/auth\/mfa\/challenge";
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
registerPromptSpecs(customers.commands.at(-1)!, authMfaChallengeSpecs, { method: "post" });
const authMfaChallengeConfirmSpecs: PromptSpec[] = [
  { key: "challengeId", option: "--challenge-id <challenge-id>", name: "challenge_id", description: "The `$id` the send answered with.", type: "string", required: true },
  { key: "code", option: "--code <code>", name: "code", description: "What the buyer typed.", type: "string", required: true },
  { key: "sessionSecret", option: "--session-secret <session-secret>", name: "session_secret", description: "The same session the challenge was created with.", type: "string", required: true, secret: true },
  { key: "userId", option: "--user-id <user-id>", name: "user_id", description: "Not read. Whose sign-in this completes comes from the identity service.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customers
  .command(`auth-mfa-challenge-confirm`)
  .description(`The code the buyer typed, against the challenge it was sent for. The session becomes fully authenticated when this answers, and the answer is the one every completed sign-in gives: the session (without its secret, which the caller already holds) and the contact.`)
  .option(`--challenge-id <challenge-id>`, `The \`\$id\` the send answered with.`)
  .option(`--code <code>`, `What the buyer typed.`)
  .option(`--session-secret <session-secret>`, `The same session the challenge was created with.`)
  .option(`--user-id <user-id>`, `Not read. Whose sign-in this completes comes from the identity service.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { challengeId, code, sessionSecret, userId, idempotencyKey } = await promptForMissing(
          _options,
          authMfaChallengeConfirmSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/auth\/mfa\/challenge";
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
registerPromptSpecs(customers.commands.at(-1)!, authMfaChallengeConfirmSpecs, { method: "put" });
const authOtpSpecs: PromptSpec[] = [
  { key: "email", option: "--email <email>", name: "email", description: "Who to send the code to. As with the sign-in link, an address that cannot sign in is answered exactly like one that can, and nothing is sent to it.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customers
  .command(`auth-otp`)
  .description(`The same token as the sign-in link, delivered as a short code instead — for a buyer on a phone, where leaving for a mail client and coming back loses the checkout they were in the middle of. Six digits by default; six characters from 0-9 and a-f where the shop's \`otp_code_format\` setting says \`alphanumeric\`, and also while the identity service has not confirmed the limits that make six digits safe. Redeemed with \`PUT /customers/auth/otp\`. Sent under the same rule as the link: only to a buyer who may sign in, and for anybody else nothing is created or sent while the answer looks exactly the same. A login is sent at most three links and codes together in ten minutes; a request over that mints nothing and mails nothing, so the link or code the buyer already holds stays good, and is answered exactly like any other request.`)
  .option(`--email <email>`, `Who to send the code to. As with the sign-in link, an address that cannot sign in is answered exactly like one that can, and nothing is sent to it.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { email, idempotencyKey } = await promptForMissing(
          _options,
          authOtpSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/auth\/otp";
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
registerPromptSpecs(customers.commands.at(-1)!, authOtpSpecs, { method: "post" });
const authOtpConfirmSpecs: PromptSpec[] = [
  { key: "email", option: "--email <email>", name: "email", description: "The address the code was asked for. Matched as the request matched it, without regard to case or the spaces around it.", type: "string", required: true },
  { key: "secret", option: "--secret <secret>", name: "secret", description: "The code the buyer typed. Spaces and the case of its letters do not matter. Spent on first use and expiring, so a second attempt with the same one is a 401 rather than a second session.", type: "string", required: true, secret: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customers
  .command(`auth-otp-confirm`)
  .description(`The code the buyer typed, plus the address it was asked for. Answers exactly what a password login answers — session, contact and effective grants — so a storefront never has to branch on how somebody signed in. The code is spent on first use and expires, so a second attempt with the same one is a 401 rather than a second session. Spaces in the typed code and the case of its letters do not matter, and a code mailed before the shop changed its code format still works until it expires. A code takes five wrong tries; after them it is void, even when right, until a new one is asked for, and it is refused in the same words as a wrong code. Ten wrong tries of a login within an hour, sent through either sign-in route, have every code of it refused until the hour has passed; a sign-in link still signs in. Asking for a new code, or a new link, voids the one before it.`)
  .option(`--email <email>`, `The address the code was asked for. Matched as the request matched it, without regard to case or the spaces around it.`)
  .option(`--secret <secret>`, `The code the buyer typed. Spaces and the case of its letters do not matter. Spent on first use and expiring, so a second attempt with the same one is a 401 rather than a second session.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { email, secret, idempotencyKey } = await promptForMissing(
          _options,
          authOtpConfirmSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/auth\/otp";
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
        if (secret !== undefined) {
          _payload["secret"] = secret;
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
registerPromptSpecs(customers.commands.at(-1)!, authOtpConfirmSpecs, { method: "put" });
const authRecoverySpecs: PromptSpec[] = [
  { key: "email", option: "--email <email>", name: "email", description: "Who to send the recovery mail to. An address nobody holds is not distinguished here — do not build an account-existence check on the answer.", type: "string", required: true },
  { key: "url", option: "--url <url>", name: "url", description: "Where the mailed link points. `userId`, `secret` and `expire` are appended as query parameters — the first two are what the confirm call takes. Same shape the identity service's own mail used, so a storefront that already handles that link needs no change.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customers
  .command(`auth-recovery`)
  .description(`Step one of two: a link goes to the address given, and \`PUT /customers/auth/recovery\` is what the buyer's browser comes back to. The identity service mints the token; the MAIL is this shop's own — the tenant's template, layout, language and sending domain, through the messaging service. The secret is NOT in this answer: it exists only inside the mailed link, which is the whole point of the two-step shape, and echoing it here would make the mail decorative. One thing about the contact CAN change: a buyer this shop holds who carries no platform login — an address written straight into the record by an import — is given one here, because the alternative is telling the one person who cannot help themselves that no account exists, with no other way in. Only a buyer who may sign in is given one: a blocked buyer, an application not yet approved and a contact in the trash get none. A login under the user this app mints for the address that no buyer names is deleted and replaced, never taken over. The address is matched without regard to case or the spaces around it, and the mail goes to the address as the contact holds it. Nothing else about the contact moves, and the password only moves in step two.`)
  .option(`--email <email>`, `Who to send the recovery mail to. An address nobody holds is not distinguished here — do not build an account-existence check on the answer.`)
  .option(`--url <url>`, `Where the mailed link points. \`userId\`, \`secret\` and \`expire\` are appended as query parameters — the first two are what the confirm call takes. Same shape the identity service's own mail used, so a storefront that already handles that link needs no change.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { email, url, idempotencyKey } = await promptForMissing(
          _options,
          authRecoverySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/auth\/recovery";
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
registerPromptSpecs(customers.commands.at(-1)!, authRecoverySpecs, { method: "post" });
const authRecoveryConfirmSpecs: PromptSpec[] = [
  { key: "password", option: "--password <password>", name: "password", description: "The new password. It replaces the old one immediately; existing sessions are the identity service's business, not this app's.", type: "string", required: true, secret: true },
  { key: "secret", option: "--secret <secret>", name: "secret", description: "The one-time secret from the mailed link. Only that value works — it is spent on first use and expires, and anything else is a 401, so no example here would be anything but a call that fails.", type: "string", required: true, secret: true },
  { key: "userId", option: "--user-id <user-id>", name: "user_id", description: "The `userId` the mailed link carried.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customers
  .command(`auth-recovery-confirm`)
  .description(`Step two: the \`userId\` and \`secret\` the mailed link carried, plus the password the buyer just typed. The secret is spent on first use and expires, so a link cannot be replayed and a second attempt with the same one is a 401 rather than a second password change. The new password is in effect the moment this answers; what happens to sessions opened with the old one is the identity service's policy, not this app's.`)
  .option(`--password <password>`, `The new password. It replaces the old one immediately; existing sessions are the identity service's business, not this app's.`)
  .option(`--secret <secret>`, `The one-time secret from the mailed link. Only that value works — it is spent on first use and expires, and anything else is a 401, so no example here would be anything but a call that fails.`)
  .option(`--user-id <user-id>`, `The \`userId\` the mailed link carried.`)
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
        const _apiPath = "\/customers\/auth\/recovery";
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
registerPromptSpecs(customers.commands.at(-1)!, authRecoveryConfirmSpecs, { method: "put" });
const authRegisterSpecs: PromptSpec[] = [
  { key: "email", option: "--email <email>", name: "email", description: "The buyer's address. It becomes the login AND the unique key of the contact, so a second registration with it is a 409 — including while the first one is still waiting for approval.", type: "string", required: true },
  { key: "password", option: "--password <password>", name: "password", description: "The password the buyer chooses. It is hashed by the identity service at this moment and never travels again: an approval later enables the account, it does not issue a new credential.", type: "string", required: true, secret: true },
  { key: "billingAddress", option: "--billing-address <billing-address>", name: "billing_address", description: "The billing address from the registration form. Becomes an address of type `billing`, marked default, on the company this registration founds — or, for a standalone buyer, on the contact. Checked as every address is (the address type and its country's rules: a postal code where the country has one, in its format) BEFORE anything is written, so a malformed one is a 400 `address_invalid` and creates nothing. A field it does not know is a 400 `unknown_field`.", type: "object", required: false },
  { key: "customerGroup", option: "--customer-group <customer-group>", name: "customer_group", description: "The customer group the buyer picked: a code of GET /customers/vocabularies/customer-groups, stored on the company this registration founds. A code the list does not hold is a 400, a retired one a 409 `value_inactive`. Only with `organization_name`; without one it is a 400 `field_needs_organization`. A storefront hides the field while the list is empty.", type: "string", required: false },
  { key: "customerNumber", option: "--customer-number <customer-number>", name: "customer_number", description: "The customer number the buyer says they already have, kept on the company this registration founds. Where is the market's `registration_customer_number_target`: `claimed` (the default) keeps it as `claimed_customer_number`, a claim for the merchant to check; `customer_number` writes it to the company's `customer_number` — unless another company, live or in the trash, holds that number, in which case it is kept as the claim and the answer is the same 201, so the route never tells whether a number exists. It never joins an existing company (joining stays an invitation). Only with `organization_name`; without one it is a 400 `customer_number_needs_organization`.", type: "string", required: false },
  { key: "firstName", option: "--first-name <first-name>", name: "first_name", description: "Given name. Optional: an ERP import often has only a mailbox.", type: "string", required: false },
  { key: "jobTitle", option: "--job-title <job-title>", name: "job_title", description: "What this person does at the company — free text on purpose, because it is a title and not a grant. The permission ladder is `role`; overloading a job title with authority silently un-grants everyone the day the ledger is enforced. Stored on the contact.", type: "string", required: false },
  { key: "lastName", option: "--last-name <last-name>", name: "last_name", description: "Family name. Optional for the same reason.", type: "string", required: false },
  { key: "legalForm", option: "--legal-form <legal-form>", name: "legal_form", description: "The company's legal form: a code of GET /customers/vocabularies/legal-forms, stored on the company this registration founds. Refused like `customer_group`.", type: "string", required: false },
  { key: "locale", option: "--locale <locale>", name: "locale", description: "The language this person is written to in — BCP 47, and one of the store's configured locales. Null falls back to the store default. One of the store's own locales, or the call is a 400.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "REFUSED when set: joining an existing company is an invitation, not a registration, so a value here answers 403 `join_requires_invitation` (400 `organization_ambiguous` beside `organization_name`). Send null or leave it out.", type: "string", required: false },
  { key: "organizationName", option: "--organization-name <organization-name>", name: "organization_name", description: "FOUND a new company, with this contact as its admin. This is what makes the registration a B2B one; leaving it out registers a standalone buyer.", type: "string", required: false },
  { key: "phone", option: "--phone <phone>", name: "phone", description: "Direct number of this person, as somebody typed it — free text, no format is enforced or normalized. E.164 is what an integration should send. Stored on the contact. A tenant whose duplicate detection watches `phone` answers 409 for a number another contact has.", type: "string", required: false },
  { key: "salutation", option: "--salutation <salutation>", name: "salutation", description: "How this person is addressed — free text as the storefront's form offered it (Herr, Frau, Dr., Mx.), not a code. Mail templates print it as given. Stored on the contact.", type: "string", required: false },
  { key: "url", option: "--url <url>", name: "url", description: "Where the welcome mail's button points — the buyer's first stop in this shop. Absent, the mail still goes out and simply carries no button. Ignored when the registration is an APPLICATION: there is no account to send anybody to yet.", type: "string", required: false },
  { key: "vatId", option: "--vat-id <vat-id>", name: "vat_id", description: "VAT identification number (USt-IdNr. in Germany) — the closest thing a B2B buyer has to a legal identity. Validated against the EU VIES service when the tenant's `organization_vat_id_required` setting is on, and stored verbatim otherwise, including for buyers outside the EU. Required when the tenant's `organization_vat_id_required` is on, and checked BEFORE the company is created so a bad one leaves no half-founded organization behind.", type: "string", required: false },
  { key: "verificationUrl", option: "--verification-url <verification-url>", name: "verification_url", description: "Where the address-confirmation link points, when the tenant's `email_verification` asks for one on registration. `userId`, `secret` and `expire` are appended, and `PUT /customers/auth/verification` takes the first two. Without it the registration still succeeds and `verification_sent` is false — this app cannot invent a storefront URL, and a link pointing nowhere is worse than none.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customers
  .command(`auth-register`)
  .description(`One call writes the whole buyer: the contact this app is the system of record for, and the platform user behind its login. When the body names a company it also FOUNDS one — an organization, mirrored into platform auth as a team, with this contact as its admin. The tenant setting registration_mode decides what a registration IS. 'open' (the default, unchanged behaviour) creates a finished account: registration_status='approved', status='active', login works. 'approval_required' creates an APPLICATION: registration_status='pending', status='invited', the platform user exists with the applicant's own password but is DISABLED, and a newly founded organization is parked as 'blocked' — check \`approval_required\` in the response and show a 'we will get back to you' screen instead of logging the buyer in. The registration gates below are all evaluated BEFORE anything is written, and a failure after that point rolls the organization and the contact back together.`)
  .option(`--email <email>`, `The buyer's address. It becomes the login AND the unique key of the contact, so a second registration with it is a 409 — including while the first one is still waiting for approval.`)
  .option(`--password <password>`, `The password the buyer chooses. It is hashed by the identity service at this moment and never travels again: an approval later enables the account, it does not issue a new credential.`)
  .option(`--billing-address <billing-address>`, `The billing address from the registration form. Becomes an address of type \`billing\`, marked default, on the company this registration founds — or, for a standalone buyer, on the contact. Checked as every address is (the address type and its country's rules: a postal code where the country has one, in its format) BEFORE anything is written, so a malformed one is a 400 \`address_invalid\` and creates nothing. A field it does not know is a 400 \`unknown_field\`.`)
  .option(`--customer-group <customer-group>`, `The customer group the buyer picked: a code of GET /customers/vocabularies/customer-groups, stored on the company this registration founds. A code the list does not hold is a 400, a retired one a 409 \`value_inactive\`. Only with \`organization_name\`; without one it is a 400 \`field_needs_organization\`. A storefront hides the field while the list is empty.`)
  .option(`--customer-number <customer-number>`, `The customer number the buyer says they already have, kept on the company this registration founds. Where is the market's \`registration_customer_number_target\`: \`claimed\` (the default) keeps it as \`claimed_customer_number\`, a claim for the merchant to check; \`customer_number\` writes it to the company's \`customer_number\` — unless another company, live or in the trash, holds that number, in which case it is kept as the claim and the answer is the same 201, so the route never tells whether a number exists. It never joins an existing company (joining stays an invitation). Only with \`organization_name\`; without one it is a 400 \`customer_number_needs_organization\`.`)
  .option(`--first-name <first-name>`, `Given name. Optional: an ERP import often has only a mailbox.`)
  .option(`--job-title <job-title>`, `What this person does at the company — free text on purpose, because it is a title and not a grant. The permission ladder is \`role\`; overloading a job title with authority silently un-grants everyone the day the ledger is enforced. Stored on the contact.`)
  .option(`--last-name <last-name>`, `Family name. Optional for the same reason.`)
  .option(`--legal-form <legal-form>`, `The company's legal form: a code of GET /customers/vocabularies/legal-forms, stored on the company this registration founds. Refused like \`customer_group\`.`)
  .option(`--locale <locale>`, `The language this person is written to in — BCP 47, and one of the store's configured locales. Null falls back to the store default. One of the store's own locales, or the call is a 400.`)
  .option(`--organization-id <organization-id>`, `REFUSED when set: joining an existing company is an invitation, not a registration, so a value here answers 403 \`join_requires_invitation\` (400 \`organization_ambiguous\` beside \`organization_name\`). Send null or leave it out.`)
  .option(`--organization-name <organization-name>`, `FOUND a new company, with this contact as its admin. This is what makes the registration a B2B one; leaving it out registers a standalone buyer.`)
  .option(`--phone <phone>`, `Direct number of this person, as somebody typed it — free text, no format is enforced or normalized. E.164 is what an integration should send. Stored on the contact. A tenant whose duplicate detection watches \`phone\` answers 409 for a number another contact has.`)
  .option(`--salutation <salutation>`, `How this person is addressed — free text as the storefront's form offered it (Herr, Frau, Dr., Mx.), not a code. Mail templates print it as given. Stored on the contact.`)
  .option(`--url <url>`, `Where the welcome mail's button points — the buyer's first stop in this shop. Absent, the mail still goes out and simply carries no button. Ignored when the registration is an APPLICATION: there is no account to send anybody to yet.`)
  .option(`--vat-id <vat-id>`, `VAT identification number (USt-IdNr. in Germany) — the closest thing a B2B buyer has to a legal identity. Validated against the EU VIES service when the tenant's \`organization_vat_id_required\` setting is on, and stored verbatim otherwise, including for buyers outside the EU. Required when the tenant's \`organization_vat_id_required\` is on, and checked BEFORE the company is created so a bad one leaves no half-founded organization behind.`)
  .option(`--verification-url <verification-url>`, `Where the address-confirmation link points, when the tenant's \`email_verification\` asks for one on registration. \`userId\`, \`secret\` and \`expire\` are appended, and \`PUT /customers/auth/verification\` takes the first two. Without it the registration still succeeds and \`verification_sent\` is false — this app cannot invent a storefront URL, and a link pointing nowhere is worse than none.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { email, password, billingAddress, customerGroup, customerNumber, firstName, jobTitle, lastName, legalForm, locale, organizationId, organizationName, phone, salutation, url, vatId, verificationUrl, idempotencyKey } = await promptForMissing(
          _options,
          authRegisterSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/auth\/register";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (billingAddress !== undefined) {
          _payload["billing_address"] = resolveBodyParam(billingAddress);
        }
        if (customerGroup !== undefined) {
          _payload["customer_group"] = customerGroup;
        }
        if (customerNumber !== undefined) {
          _payload["customer_number"] = customerNumber;
        }
        if (email !== undefined) {
          _payload["email"] = email;
        }
        if (firstName !== undefined) {
          _payload["first_name"] = firstName;
        }
        if (jobTitle !== undefined) {
          _payload["job_title"] = jobTitle;
        }
        if (lastName !== undefined) {
          _payload["last_name"] = lastName;
        }
        if (legalForm !== undefined) {
          _payload["legal_form"] = legalForm;
        }
        if (locale !== undefined) {
          _payload["locale"] = locale;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (organizationName !== undefined) {
          _payload["organization_name"] = organizationName;
        }
        if (password !== undefined) {
          _payload["password"] = password;
        }
        if (phone !== undefined) {
          _payload["phone"] = phone;
        }
        if (salutation !== undefined) {
          _payload["salutation"] = salutation;
        }
        if (url !== undefined) {
          _payload["url"] = url;
        }
        if (vatId !== undefined) {
          _payload["vat_id"] = vatId;
        }
        if (verificationUrl !== undefined) {
          _payload["verification_url"] = verificationUrl;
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
registerPromptSpecs(customers.commands.at(-1)!, authRegisterSpecs, { method: "post" });
const authVerificationSpecs: PromptSpec[] = [
  { key: "url", option: "--url <url>", name: "url", description: "Where the mailed link points. `userId`, `secret` and `expire` are appended as query parameters; the first two are what the confirm call takes.", type: "string", required: true },
  { key: "userId", option: "--user-id <user-id>", name: "user_id", description: "The platform user whose address is being confirmed — `user_id` from the registration, or `session.userId` from a login.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customers
  .command(`auth-verification`)
  .description(`Confirm that the address belongs to the buyer. Needs no session: the verification is created through the identity service's users surface, because its account counterpart reads the authenticated user and a caller authenticating AS the user cannot see the secret it just created. The buyer still confirms with their own session, through \`PUT /customers/auth/verification\` — only the creation moved. Send it right after a registration, or from an account page.`)
  .option(`--url <url>`, `Where the mailed link points. \`userId\`, \`secret\` and \`expire\` are appended as query parameters; the first two are what the confirm call takes.`)
  .option(`--user-id <user-id>`, `The platform user whose address is being confirmed — \`user_id\` from the registration, or \`session.userId\` from a login.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { url, userId, idempotencyKey } = await promptForMissing(
          _options,
          authVerificationSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/auth\/verification";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (url !== undefined) {
          _payload["url"] = url;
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
registerPromptSpecs(customers.commands.at(-1)!, authVerificationSpecs, { method: "post" });
const authVerificationConfirmSpecs: PromptSpec[] = [
  { key: "secret", option: "--secret <secret>", name: "secret", description: "The one-time secret the mailed link carried. Spent on first use and expiring, so a second attempt with the same one is a 401 rather than a second session.", type: "string", required: true, secret: true },
  { key: "userId", option: "--user-id <user-id>", name: "user_id", description: "The `userId` the mailed link carried.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customers
  .command(`auth-verification-confirm`)
  .description(`The \`userId\` and \`secret\` the mailed link carried. The address counts as confirmed the moment this answers; the secret is spent, so the link cannot be replayed.`)
  .option(`--secret <secret>`, `The one-time secret the mailed link carried. Spent on first use and expiring, so a second attempt with the same one is a 401 rather than a second session.`)
  .option(`--user-id <user-id>`, `The \`userId\` the mailed link carried.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { secret, userId, idempotencyKey } = await promptForMissing(
          _options,
          authVerificationConfirmSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/auth\/verification";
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
registerPromptSpecs(customers.commands.at(-1)!, authVerificationConfirmSpecs, { method: "put" });
const principalResolveSpecs: PromptSpec[] = [
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The contact the caller asserted it is acting for.", type: "string", required: false },
  { key: "sessionId", option: "--session-id <session-id>", name: "session_id", description: "Optional, beside either reference: the session the caller holds for this person. When it is a session a trusted hand-off opened for a rep, the answer names that rep in `acting`; for any other session, or one of another person, `acting` is null. Sent without it, the answer has no `acting` at all.", type: "string", required: false },
  { key: "userId", option: "--user-id <user-id>", name: "user_id", description: "The platform login the gateway authenticated, matched against `contacts.external_user_id` — the identity mirror this app maintains when it registers or invites a contact. Not a uuid: it is whatever the identity service issues as a subject.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customers
  .command(`principal-resolve`)
  .description(`The capability the API gateway calls to turn whoever is acting into the permission set it forwards to every other app as X-Revenexx-Permissions. This app is the platform's role provider (manifest#provides_roles), and this is the hot path of every attributed request — one contact read plus the tenant's role map. Send EXACTLY ONE of two references. \`contact_id\` is the storefront plane: a BFF holding the tenant API key asserted a contact, and the gateway is resolving the assertion. \`user_id\` is the authenticated plane (RAD-12): the gateway verified a person's own Zitadel token and is resolving its subject against \`contacts.external_user_id\`, so the answer stands on a proven identity rather than a claimed one. The answer is the same shape either way — which plane a request came from is the gateway's business, not this app's. A blocked or pending contact always resolves with active=false; what its \`permissions\` then say is the tenant's blocked_contact_behavior setting — 'keep' (the default, the role's grants), 'catalog_only' or 'deny_all'.`)
  .option(`--contact-id <contact-id>`, `The contact the caller asserted it is acting for.`)
  .option(`--session-id <session-id>`, `Optional, beside either reference: the session the caller holds for this person. When it is a session a trusted hand-off opened for a rep, the answer names that rep in \`acting\`; for any other session, or one of another person, \`acting\` is null. Sent without it, the answer has no \`acting\` at all.`)
  .option(`--user-id <user-id>`, `The platform login the gateway authenticated, matched against \`contacts.external_user_id\` — the identity mirror this app maintains when it registers or invites a contact. Not a uuid: it is whatever the identity service issues as a subject.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { contactId, sessionId, userId, idempotencyKey } = await promptForMissing(
          _options,
          principalResolveSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/principal\/resolve";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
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
registerPromptSpecs(customers.commands.at(-1)!, principalResolveSpecs, { method: "post" });
