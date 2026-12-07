import { Command } from "commander";
import { hiddenAliasHelp } from "../../legacy-names.js";
import { resolveBodyParam } from "../../utils.js";
import { sdkForProject } from "../../sdks.js";
import type { RequestParams } from "../../types.js";
import {
  actionRunner,
  commandDescriptions,
  cliConfig,
  parse,
} from "../../parser.js";
import {
  promptForMissing,
  type PromptSpec,
  registerPromptSpecs,
} from "../../interactive.js";

export const auth = new Command("auth")
  .description(
    commandDescriptions["auth"] ??
      `Signing a person in for a public client (an app on a device, code in a browser): refreshing and ending a sign-in, the signed-in person, push devices, and the tenant lookup of a client's first screen. The sign-in steps themselves are the role provider's routes. They are limited per IP, and refused attempts (a wrong password, code or link) per account and IP and per account across every IP; past a limit the answer is 429 \`rate_limited\`. A successful sign-in and a request for a code never count against an account. Calls with a person token have a budget per sign-in (429 \`rate_limited\`), and the document read with a person token lists only the operations that token can call.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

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
        const _apiPath = `/auth/devices`;
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (deviceId !== undefined) {
          _payload[`device_id`] = deviceId;
        }
        if (locale !== undefined) {
          _payload[`locale`] = locale;
        }
        if (platform !== undefined) {
          _payload[`platform`] = platform;
        }
        if (authToken !== undefined) {
          _payload[`token`] = authToken;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
        };
        const _response = await _client.call(
          `put`,
          _apiPath,
          _headers,
          _payload,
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
        const _apiPath = `/auth/devices/remove`;
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (authToken !== undefined) {
          _payload[`token`] = authToken;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
        };
        const _response = await _client.call(
          `post`,
          _apiPath,
          _headers,
          _payload,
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
        const _apiPath = `/auth/logout`;
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (refreshToken !== undefined) {
          _payload[`refresh_token`] = refreshToken;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
        };
        const _response = await _client.call(
          `post`,
          _apiPath,
          _headers,
          _payload,
        );
        parse(_response as Record<string, unknown>);
      },
    ),
  );
registerPromptSpecs(auth.commands.at(-1)!, logoutSpecs, { method: "post" });
auth
  .command(`get-session`)
  .description(`The person behind the access token, as the role provider answers them now, with the tenant, client, subject type, principal and when the sign-in ends (\`expires_at\`; null for a client without an absolute lifetime, whose sign-in ends only unused, signed out or revoked).`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = `/auth/session`;
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "content-type": "application/json",
        };
        const _response = await _client.call(
          `get`,
          _apiPath,
          _headers,
          _payload,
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
  .description(`Name and sign-in methods of a tenant the client is active for, for the client's first screen. Needs no tenant header and no token. Any tenant the client is not active for — an unknown one included — answers 404. Says nothing about any person or address. Rate-limited per IP.`)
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
        const _apiPath = `/auth/tenants/{slug}`.replace(`{slug}`, slug);
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "content-type": "application/json",
        };
        const _response = await _client.call(
          `get`,
          _apiPath,
          _headers,
          _payload,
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
        const _apiPath = `/auth/token`;
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (refreshToken !== undefined) {
          _payload[`refresh_token`] = refreshToken;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
        };
        const _response = await _client.call(
          `post`,
          _apiPath,
          _headers,
          _payload,
        );
        parse(_response as Record<string, unknown>);
      },
    ),
  );
registerPromptSpecs(auth.commands.at(-1)!, refreshTokenSpecs, { method: "post" });
