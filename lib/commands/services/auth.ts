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

export const auth = commandGroup("auth")
  .description(
    commandDescriptions["auth"] ??
      `Signing a person in for a public client (an app on a device, code in a browser): refreshing and ending a sign-in, the signed-in person, push devices, and the tenant lookup of a client's first screen. The sign-in steps themselves are the role provider's routes. They are limited per IP, and refused attempts (a wrong password, code or link) per account and IP and per account across every IP; past a limit the answer is 429 \`rate_limited\`. A successful sign-in and a request for a code never count against an account. Calls with a person token have a budget per sign-in (429 \`rate_limited\`), and the document read with a person token lists only the operations that token can call.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

auth
  .command(`get-app-config`)
  .description(`What a tenant's mobile app reads at its start, before anybody signs in: colours, start page, switches, texts, and the oldest version phones may still run. Public as a whole; needs no token. Send the ETag of the last answer as If-None-Match and 304 says that it still holds. Any client that is not the tenant's own answers 404. Rate-limited per IP.`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/auth\/app-config";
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
const registerDeviceSpecs: PromptSpec[] = [
  { key: "platform", option: "--platform <platform>", name: "platform", description: "ios is sent through APNs, android through FCM.", type: "string", required: true, enum: ["ios","android"] },
  { key: "authToken", option: "--auth-token <auth-token>", name: "token", description: "The device's push token from APNs or FCM.", type: "string", required: true, secret: true },
  { key: "deviceId", option: "--device-id <device-id>", name: "device_id", description: "The app's own id for the device, optional.", type: "string", required: false },
  { key: "locale", option: "--locale <locale>", name: "locale", description: "The device's language for push texts, optional.", type: "string", required: false },
];
auth
  .command(`register-device`)
  .description(`Registers a push device for the signed-in person's sign-in with the messaging service. The gateway adds the tenant, the client, the person and the sign-in; the client sends only the device. Ending the sign-in removes its devices. A device token that another sign-in in this tenant still holds stays there: 409 \`device_held\`, and nothing is moved; a token whose sign-in has ended is taken over. 503 \`push_unavailable\` when the messaging service cannot take it; try again later. 409 \`push_not_provisioned\` when push is not set up for the tenant; retrying does not help.`)
  .option(`--platform <platform>`, `ios is sent through APNs, android through FCM.`)
  .option(`--auth-token <auth-token>`, `The device's push token from APNs or FCM.`)
  .option(`--device-id <device-id>`, `The app's own id for the device, optional.`)
  .option(`--locale <locale>`, `The device's language for push texts, optional.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { platform, authToken, deviceId, locale } = await promptForMissing(
          _options,
          registerDeviceSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/auth\/devices";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (deviceId !== undefined) {
          _payload["device_id"] = deviceId;
        }
        if (locale !== undefined) {
          _payload["locale"] = locale;
        }
        if (platform !== undefined) {
          _payload["platform"] = platform;
        }
        if (authToken !== undefined) {
          _payload["token"] = authToken;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(auth.commands.at(-1)!, registerDeviceSpecs, { method: "put" });
const removeDeviceSpecs: PromptSpec[] = [
  { key: "authToken", option: "--auth-token <auth-token>", name: "token", description: "The device's push token.", type: "string", required: true, secret: true },
];
auth
  .command(`remove-device`)
  .description(`Forgets a push device of this sign-in, by its token. The same token on another sign-in is left alone. Idempotent.`)
  .option(`--auth-token <auth-token>`, `The device's push token.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { authToken } = await promptForMissing(
          _options,
          removeDeviceSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/auth\/devices\/remove";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (authToken !== undefined) {
          _payload["token"] = authToken;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(auth.commands.at(-1)!, removeDeviceSpecs, { method: "post" });
const logoutSpecs: PromptSpec[] = [
  { key: "refreshToken", option: "--refresh-token <refresh-token>", name: "refresh_token", description: "The refresh token last answered.", type: "string", required: true, secret: true },
];
auth
  .command(`logout`)
  .description(`Ends the role provider's session and revokes the sign-in's refresh tokens. Send the refresh token in the body, or the access token as a bearer. Signing out what has already ended answers the same.`)
  .option(`--refresh-token <refresh-token>`, `The refresh token last answered.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { refreshToken } = await promptForMissing(
          _options,
          logoutSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/auth\/logout";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (refreshToken !== undefined) {
          _payload["refresh_token"] = refreshToken;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(auth.commands.at(-1)!, logoutSpecs, { method: "post" });
const listSalesUserConnectionsSpecs: PromptSpec[] = [
  { key: "xRevenexxSalesUserId", option: "--x-revenexx-sales-user-id <x-revenexx-sales-user-id>", name: "X-Revenexx-Sales-User-Id", description: "With the Site router's token only: the user id of the sales user's sign-in at the Sales Portal, as sent to the session check.", type: "string", required: false },
  { key: "xRevenexxSalesSessionId", option: "--x-revenexx-sales-session-id <x-revenexx-sales-session-id>", name: "X-Revenexx-Sales-Session-Id", description: "With the Site router's token only: the session id of that sign-in.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
auth
  .command(`list-sales-user-connections`)
  .description(`The assistant software the sales user connected in this tenant and that still stands, newest first, and nobody else's. Called as the sales user: the Sales Companion sends the person's access token (\`Authorization: Bearer\`); a server such as the Sales Portal's sends the tenant's API key (\`X-Revenexx-Api-Key\`, \`X-Revenexx-Tenant\`) and names the person in \`X-Revenexx-Principal\` as \`rep:<code>\`, with a key that names \`sales_user\` among the subjects it asserts (a key asserting every subject does not count: 403 \`subject_not_assertable\`) and whose scopes reach the sales users' session check, e.g. \`sales-reps.*\` (otherwise 403 \`key_scope_insufficient\`). On a Site the Sales Portal's server sends the Site router's token for the tenant instead (\`Authorization: Bearer\`, a token the platform minted for a service user of the tenant, pinned to the tenant in \`X-Revenexx-Tenant\`, otherwise 403 \`token_tenant_mismatch\`) with the same \`X-Revenexx-Principal\`, and proves the sales user's own sign-in in \`X-Revenexx-Sales-User-Id\` and \`X-Revenexx-Sales-Session-Id\`: the user and session id of their sign-in, as sent to the session check. A sign-in that is missing, has ended or is another sales user's answers 401 \`sales_session_invalid\`. Any other credential answers 401; a sales user the tenant does not know, or knows as inactive, answers 403 (\`rep_unknown\`, \`rep_inactive\`). Exists only while the gateway signs sales users in to assistants; otherwise 404.`)
  .option(`--x-revenexx-sales-user-id <x-revenexx-sales-user-id>`, `With the Site router's token only: the user id of the sales user's sign-in at the Sales Portal, as sent to the session check.`)
  .option(`--x-revenexx-sales-session-id <x-revenexx-sales-session-id>`, `With the Site router's token only: the session id of that sign-in.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { xRevenexxSalesUserId, xRevenexxSalesSessionId, filter } = await promptForMissing(
          _options,
          listSalesUserConnectionsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/auth\/oauth\/sales\/connections";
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
        if (xRevenexxSalesUserId !== undefined) {
          _headers["X-Revenexx-Sales-User-Id"] = simpleValue(xRevenexxSalesUserId, false, false);
        }
        if (xRevenexxSalesSessionId !== undefined) {
          _headers["X-Revenexx-Sales-Session-Id"] = simpleValue(xRevenexxSalesSessionId, false, false);
        }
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
registerPromptSpecs(auth.commands.at(-1)!, listSalesUserConnectionsSpecs, { method: "get" });
const endSalesUserConnectionSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The connection's id, as the list answers it.", type: "string", required: true, resource: { listPath: "/auth/oauth/sales/connections", hasLimit: false } },
  { key: "xRevenexxSalesUserId", option: "--x-revenexx-sales-user-id <x-revenexx-sales-user-id>", name: "X-Revenexx-Sales-User-Id", description: "With the Site router's token only: the user id of the sales user's sign-in at the Sales Portal, as sent to the session check.", type: "string", required: false },
  { key: "xRevenexxSalesSessionId", option: "--x-revenexx-sales-session-id <x-revenexx-sales-session-id>", name: "X-Revenexx-Sales-Session-Id", description: "With the Site router's token only: the session id of that sign-in.", type: "string", required: false },
];
auth
  .command(`end-sales-user-connection`)
  .description(`Ends the connection at once: the software's tokens stop working, and the sign-in it held at the Sales Portal is ended. Another person's connection, or one in another tenant, answers 404. Called as the sales user: the Sales Companion sends the person's access token (\`Authorization: Bearer\`); a server such as the Sales Portal's sends the tenant's API key (\`X-Revenexx-Api-Key\`, \`X-Revenexx-Tenant\`) and names the person in \`X-Revenexx-Principal\` as \`rep:<code>\`, with a key that names \`sales_user\` among the subjects it asserts (a key asserting every subject does not count: 403 \`subject_not_assertable\`) and whose scopes reach the sales users' session check, e.g. \`sales-reps.*\` (otherwise 403 \`key_scope_insufficient\`). On a Site the Sales Portal's server sends the Site router's token for the tenant instead (\`Authorization: Bearer\`, a token the platform minted for a service user of the tenant, pinned to the tenant in \`X-Revenexx-Tenant\`, otherwise 403 \`token_tenant_mismatch\`) with the same \`X-Revenexx-Principal\`, and proves the sales user's own sign-in in \`X-Revenexx-Sales-User-Id\` and \`X-Revenexx-Sales-Session-Id\`: the user and session id of their sign-in, as sent to the session check. A sign-in that is missing, has ended or is another sales user's answers 401 \`sales_session_invalid\`. Any other credential answers 401; a sales user the tenant does not know, or knows as inactive, answers 403 (\`rep_unknown\`, \`rep_inactive\`). Exists only while the gateway signs sales users in to assistants; otherwise 404.`)
  .option(`--id <id>`, `The connection's id, as the list answers it.`)
  .option(`--x-revenexx-sales-user-id <x-revenexx-sales-user-id>`, `With the Site router's token only: the user id of the sales user's sign-in at the Sales Portal, as sent to the session check.`)
  .option(`--x-revenexx-sales-session-id <x-revenexx-sales-session-id>`, `With the Site router's token only: the session id of that sign-in.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, xRevenexxSalesUserId, xRevenexxSalesSessionId } = await promptForMissing(
          _options,
          endSalesUserConnectionSpecs,
          _command,
        );
        await confirmDestructive(`auth end-sales-user-connection`);
        const _client = await sdkForProject();
        const _apiPath = "\/auth\/oauth\/sales\/connections\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
        };
        if (xRevenexxSalesUserId !== undefined) {
          _headers["X-Revenexx-Sales-User-Id"] = simpleValue(xRevenexxSalesUserId, false, false);
        }
        if (xRevenexxSalesSessionId !== undefined) {
          _headers["X-Revenexx-Sales-Session-Id"] = simpleValue(xRevenexxSalesSessionId, false, false);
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
registerPromptSpecs(auth.commands.at(-1)!, endSalesUserConnectionSpecs, { method: "delete", destructive: true });
auth
  .command(`get-session`)
  .description(`The person behind the access token, as the role provider answers them now, with the tenant, client, subject type, principal and when the sign-in ends (\`expires_at\`; null for a client without an absolute lifetime, whose sign-in ends only unused, signed out or revoked).`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/auth\/session";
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
const getTenantSpecs: PromptSpec[] = [
  { key: "slug", option: "--slug <slug>", name: "slug", description: "The tenant's slug.", type: "string", required: true },
];
auth
  .command(`get-tenant`)
  .description(`Name, brand and sign-in methods of a tenant the client is active for, for the client's first screen. Needs no tenant header and no token. Any tenant the client is not active for — an unknown one included — answers 404. Says nothing about any person or address. Rate-limited per IP.`)
  .option(`--slug <slug>`, `The tenant's slug.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { slug } = await promptForMissing(
          _options,
          getTenantSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/auth\/tenants\/{slug}".replace("{slug}", encodeURIComponent(simpleValue(slug, false, false)));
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
registerPromptSpecs(auth.commands.at(-1)!, getTenantSpecs, { method: "get" });
const refreshTokenSpecs: PromptSpec[] = [
  { key: "refreshToken", option: "--refresh-token <refresh-token>", name: "refresh_token", description: "The refresh token last answered.", type: "string", required: true, secret: true },
];
auth
  .command(`refresh-token`)
  .description(`Rotates the refresh token and answers a new pair, after the role provider confirms the session still stands. A refresh token presented a second time revokes the whole sign-in (\`refresh_token_reused\`); an ended session (the role provider answers 401) answers 401 \`session_invalid\`; any other refusal of the session check answers 503 \`session_check_failed\` and keeps the sign-in, so try again later; a client the tenant blocked answers 403 \`client_not_active\`. Every refresh renews the sign-in for the client's idle lifetime; it ends at the client's absolute lifetime (90 days unless its register entry sets another, or none), or earlier when the role provider's session ends. Rate-limited per IP, apart from sign-in.`)
  .option(`--refresh-token <refresh-token>`, `The refresh token last answered.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { refreshToken } = await promptForMissing(
          _options,
          refreshTokenSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/auth\/token";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (refreshToken !== undefined) {
          _payload["refresh_token"] = refreshToken;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(auth.commands.at(-1)!, refreshTokenSpecs, { method: "post" });
