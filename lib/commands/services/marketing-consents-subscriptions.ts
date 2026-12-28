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

export const marketingConsentsSubscriptions = commandGroup("marketing-consents-subscriptions")
  .description(
    commandDescriptions["marketingConsentsSubscriptions"] ??
      `The life of a subscription: a sign-up opens it pending and asks the sequencer for an advertising-free confirmation, the click confirms it, a withdrawal from any surface ends it at once and reaches the sequencer's suppression. The eligibility call answers per recipient whether a marketing send is allowed and on which basis; the preference centre lets a recipient choose behind a personal link.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const confirmSpecs: PromptSpec[] = [
  { key: "subscriptionsToken", option: "--subscriptions-token <subscriptions-token>", name: "token", description: "The token from the confirmation message.", type: "string", required: true, secret: true },
  { key: "ip", option: "--ip <ip>", name: "ip", description: "The person's IP address.", type: "string", required: false },
  { key: "pageUrl", option: "--page-url <page-url>", name: "page_url", description: "The confirmation page.", type: "string", required: false },
  { key: "userAgent", option: "--user-agent <user-agent>", name: "user_agent", description: "The person's browser.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
marketingConsentsSubscriptions
  .command(`confirm`)
  .description(`The double opt-in click, called by the storefront's confirmation page. Turns the pending subscription confirmed on the consent_doi basis and writes the proof with the person's IP and browser. A second click answers the same without writing anything. An expired link lapses the sign-up.`)
  .option(`--subscriptions-token <subscriptions-token>`, `The token from the confirmation message.`)
  .option(`--ip <ip>`, `The person's IP address.`)
  .option(`--page-url <page-url>`, `The confirmation page.`)
  .option(`--user-agent <user-agent>`, `The person's browser.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { subscriptionsToken, ip, pageUrl, userAgent, idempotencyKey } = await promptForMissing(
          _options,
          confirmSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/marketing-consents\/confirm\/{token}".replace("{token}", encodeURIComponent(simpleValue(subscriptionsToken, false, false)));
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
        if (pageUrl !== undefined) {
          _payload["page_url"] = pageUrl;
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
registerPromptSpecs(marketingConsentsSubscriptions.commands.at(-1)!, confirmSpecs, { method: "post" });
const contactsLinkRunSpecs: PromptSpec[] = [
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
marketingConsentsSubscriptions
  .command(`contacts-link-run`)
  .description(`Every subscription without a contact whose address exactly one customers contact holds gets that contact — the backfill for consents that came in before their contact existed. An address no contact or several contacts hold is left for a person ("Ohne Kontakt"); no contact is ever created. Idempotent; the hourly \`sweep-events\` schedule runs the same pass.`)
  .alias("marketing-consents-contacts-link-run")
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
          contactsLinkRunSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/marketing-consents\/contacts\/link\/run";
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
registerPromptSpecs(marketingConsentsSubscriptions.commands.at(-1)!, contactsLinkRunSpecs, { method: "post" });
const eligibilityCheckSpecs: PromptSpec[] = [
  { key: "recipients", option: "--recipients <recipients>", name: "recipients", description: "Up to 500 recipients.", type: "object", required: true },
  { key: "channel", option: "--channel <channel>", name: "channel", description: "Defaults to email.", type: "string", required: false, enum: ["email","sms","whatsapp","push"] },
  { key: "subscriptionType", option: "--subscription-type <subscription-type>", name: "subscription_type", description: "The code of the type the send is under. Required except on push.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
marketingConsentsSubscriptions
  .command(`eligibility-check`)
  .description(`The one call \`mailings\` and \`journeys\` make before every batch, and the messaging service before every marketing push to a person. Per recipient: allowed or not, with the legal basis or the reason. Only a confirmed subscription allows; \`contract\` never does; \`existing_customer\` only on a type that allows it; an erased address answers \`erased\`. At most 500 recipients per call. The sequencer's suppression stays the last refusal at send time. On \`channel: push\` a recipient is the person \`contact:<id>\` (or \`contact_id\`), the type is optional — without one, any active type offered by push whose consent allows answers yes, and the item names it — and while the tenant has marketing by push switched off every recipient is refused for \`push_channel_disabled\`.`)
  .alias("marketing-consents-eligibility-check")
  .option(`--recipients <recipients>`, `Up to 500 recipients.`)
  .option(`--channel <channel>`, `Defaults to email.`)
  .option(`--subscription-type <subscription-type>`, `The code of the type the send is under. Required except on push.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { recipients, channel, subscriptionType, idempotencyKey } = await promptForMissing(
          _options,
          eligibilityCheckSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/marketing-consents\/eligibility";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (channel !== undefined) {
          _payload["channel"] = channel;
        }
        if (recipients !== undefined) {
          _payload["recipients"] = resolveBodyParam(recipients);
        }
        if (subscriptionType !== undefined) {
          _payload["subscription_type"] = subscriptionType;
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
registerPromptSpecs(marketingConsentsSubscriptions.commands.at(-1)!, eligibilityCheckSpecs, { method: "post" });
const setupOverviewSpecs: PromptSpec[] = [
  { key: "lang", option: "--lang <lang>", name: "lang", description: "Language of the panel rows; Accept-Language otherwise.", type: "string", required: false, enum: ["de","en"] },
];
marketingConsentsSubscriptions
  .command(`setup-overview`)
  .description(`"Marketing einrichten": the four steps before the first advertising mail — a Verteiler on email, its published consent text, sender and postal address for the mail footer (read from mailings' settings), and consent asked in the shop or a form (done once a sign-up came from there) — each done, open or unknown. With the figures of email subscriptions: how many may receive advertising, new and withdrawn in 30 days, awaiting confirmation, without a contact, and where consents come from (every confirmed email consent counted per source, its share of those who may receive advertising). Labels follow \`lang\` or Accept-Language (de unless en).`)
  .alias("marketing-consents-setup-overview")
  .option(`--lang <lang>`, `Language of the panel rows; Accept-Language otherwise.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { lang } = await promptForMissing(
          _options,
          setupOverviewSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/marketing-consents\/overview";
        const _query: QueryPair[] = [];
        if (lang !== undefined) {
          appendQuery(_query, "lang", lang, "form", true, false);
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
registerPromptSpecs(marketingConsentsSubscriptions.commands.at(-1)!, setupOverviewSpecs, { method: "get" });
const preferencesLinksSpecs: PromptSpec[] = [
  { key: "recipients", option: "--recipients <recipients>", name: "recipients", description: "Up to 500.", type: "object", required: true },
  { key: "channel", option: "--channel <channel>", name: "channel", description: "Defaults to email.", type: "string", required: false, enum: ["email","sms","whatsapp","push"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
marketingConsentsSubscriptions
  .command(`preferences-links`)
  .description(`One stable personal link per address and channel, for the mandatory footer of every marketing message. The same address gets the same token every time. At most 500 per call.`)
  .alias("marketing-consents-preferences-links")
  .option(`--recipients <recipients>`, `Up to 500.`)
  .option(`--channel <channel>`, `Defaults to email.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { recipients, channel, idempotencyKey } = await promptForMissing(
          _options,
          preferencesLinksSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/marketing-consents\/preferences\/links";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (channel !== undefined) {
          _payload["channel"] = channel;
        }
        if (recipients !== undefined) {
          _payload["recipients"] = resolveBodyParam(recipients);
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
registerPromptSpecs(marketingConsentsSubscriptions.commands.at(-1)!, preferencesLinksSpecs, { method: "post" });
const preferencesGetSpecs: PromptSpec[] = [
  { key: "subscriptionsToken", option: "--subscriptions-token <subscriptions-token>", name: "token", description: "The personal token.", type: "string", required: true, secret: true },
  { key: "locale", option: "--locale <locale>", name: "locale", description: "The language for labels and wording (default de).", type: "string", required: false },
];
marketingConsentsSubscriptions
  .command(`preferences-get`)
  .description(`Behind a personal link: every active type the channel offers, where the address stands on each, and the wording to show. The storefront renders the page.`)
  .alias("marketing-consents-preferences-get")
  .option(`--subscriptions-token <subscriptions-token>`, `The personal token.`)
  .option(`--locale <locale>`, `The language for labels and wording (default de).`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { subscriptionsToken, locale } = await promptForMissing(
          _options,
          preferencesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/marketing-consents\/preferences\/{token}".replace("{token}", encodeURIComponent(simpleValue(subscriptionsToken, false, false)));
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
registerPromptSpecs(marketingConsentsSubscriptions.commands.at(-1)!, preferencesGetSpecs, { method: "get" });
const preferencesUpdateSpecs: PromptSpec[] = [
  { key: "subscriptionsToken", option: "--subscriptions-token <subscriptions-token>", name: "token", description: "The personal token.", type: "string", required: true, secret: true },
  { key: "choices", option: "--choices <choices>", name: "choices", description: "The choices.", type: "object", required: false },
  { key: "ip", option: "--ip <ip>", name: "ip", description: "The person's IP address.", type: "string", required: false },
  { key: "locale", option: "--locale <locale>", name: "locale", description: "The language of the page.", type: "string", required: false },
  { key: "unsubscribeAll", option: "--unsubscribe-all <unsubscribe-all>", name: "unsubscribe_all", description: "Withdraw every type of the channel.", type: "boolean", required: false },
  { key: "userAgent", option: "--user-agent <user-agent>", name: "user_agent", description: "The person's browser.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
marketingConsentsSubscriptions
  .command(`preferences-update`)
  .description(`Per type: \`subscribed: false\` withdraws at once (source preference_centre, pushed to the sequencer); \`subscribed: true\` signs up — with a confirmation first when the type requires double opt-in. \`unsubscribe_all: true\` withdraws every type of the channel. Answers the page as it now stands, with what changed.`)
  .alias("marketing-consents-preferences-update")
  .option(`--subscriptions-token <subscriptions-token>`, `The personal token.`)
  .option(`--choices <choices>`, `The choices.`)
  .option(`--ip <ip>`, `The person's IP address.`)
  .option(`--locale <locale>`, `The language of the page.`)
  .option(
    `--unsubscribe-all [value]`,
    `Withdraw every type of the channel.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--user-agent <user-agent>`, `The person's browser.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { subscriptionsToken, choices, ip, locale, unsubscribeAll, userAgent, idempotencyKey } = await promptForMissing(
          _options,
          preferencesUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/marketing-consents\/preferences\/{token}".replace("{token}", encodeURIComponent(simpleValue(subscriptionsToken, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (choices !== undefined) {
          _payload["choices"] = resolveBodyParam(choices);
        }
        if (ip !== undefined) {
          _payload["ip"] = ip;
        }
        if (locale !== undefined) {
          _payload["locale"] = locale;
        }
        if (unsubscribeAll !== undefined) {
          _payload["unsubscribe_all"] = unsubscribeAll;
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
registerPromptSpecs(marketingConsentsSubscriptions.commands.at(-1)!, preferencesUpdateSpecs, { method: "post" });
const pushConsentGetSpecs: PromptSpec[] = [
  { key: "locale", option: "--locale <locale>", name: "locale", description: "The language for labels and wording (default de).", type: "string", required: false },
];
marketingConsentsSubscriptions
  .command(`push-consent-get`)
  .description(`For the shop's and the app's push toggles: every active type offered by push, where the signed-in buyer stands on each, the wording to show, and whether the tenant has the channel switched on. The buyer is the contact the gateway named; nobody reads another buyer's push consent here.`)
  .alias("marketing-consents-push-consent-get")
  .option(`--locale <locale>`, `The language for labels and wording (default de).`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { locale } = await promptForMissing(
          _options,
          pushConsentGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/marketing-consents\/push-consent";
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
registerPromptSpecs(marketingConsentsSubscriptions.commands.at(-1)!, pushConsentGetSpecs, { method: "get" });
const pushConsentUpdateSpecs: PromptSpec[] = [
  { key: "choices", option: "--choices <choices>", name: "choices", description: "The choices.", type: "object", required: false },
  { key: "ip", option: "--ip <ip>", name: "ip", description: "The buyer's IP address, as the shop or app saw it.", type: "string", required: false },
  { key: "locale", option: "--locale <locale>", name: "locale", description: "The language of the screen.", type: "string", required: false },
  { key: "unsubscribeAll", option: "--unsubscribe-all <unsubscribe-all>", name: "unsubscribe_all", description: "Withdraw every push consent.", type: "boolean", required: false },
  { key: "userAgent", option: "--user-agent <user-agent>", name: "user_agent", description: "The buyer's browser or app.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
marketingConsentsSubscriptions
  .command(`push-consent-update`)
  .description(`Per type: \`subscribed: true\` gives the buyer's consent to marketing by push, confirmed at once on \`consent_single\` with the proof (source storefront, the wording version, IP and browser when sent); \`subscribed: false\` withdraws at once. \`unsubscribe_all: true\` withdraws every push consent. Consent for push is kept apart from e-mail, SMS and WhatsApp. While the tenant has marketing by push switched off, a yes is refused and a no still works: a no in the same request is applied, and the yes is answered as \`refused\` with reason \`push_channel_disabled\`.`)
  .alias("marketing-consents-push-consent-update")
  .option(`--choices <choices>`, `The choices.`)
  .option(`--ip <ip>`, `The buyer's IP address, as the shop or app saw it.`)
  .option(`--locale <locale>`, `The language of the screen.`)
  .option(
    `--unsubscribe-all [value]`,
    `Withdraw every push consent.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--user-agent <user-agent>`, `The buyer's browser or app.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { choices, ip, locale, unsubscribeAll, userAgent, idempotencyKey } = await promptForMissing(
          _options,
          pushConsentUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/marketing-consents\/push-consent";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (choices !== undefined) {
          _payload["choices"] = resolveBodyParam(choices);
        }
        if (ip !== undefined) {
          _payload["ip"] = ip;
        }
        if (locale !== undefined) {
          _payload["locale"] = locale;
        }
        if (unsubscribeAll !== undefined) {
          _payload["unsubscribe_all"] = unsubscribeAll;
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
registerPromptSpecs(marketingConsentsSubscriptions.commands.at(-1)!, pushConsentUpdateSpecs, { method: "post" });
const listSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Filter to rows whose `id` is exactly this value. The row's own id, generated by the database. A caller never sends one; it reads one back and puts it in the path of later calls.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "Filter to rows whose `contact_id` is exactly this value. The `customers` contact holding the address. Null until one exists — a sign-up creates one at lifecycle stage `subscriber` — and after an erasure.", type: "string", required: false },
  { key: "channel", option: "--channel <channel>", name: "channel", description: "Filter to rows whose `channel` is exactly this value. How the address is reached: email, sms or whatsapp.", type: "string", required: false, enum: ["email","sms","whatsapp","push"] },
  { key: "address", option: "--address <address>", name: "address", description: "Filter to rows whose `address` is exactly this value. The address: a lower-cased email or an E.164 phone number. Null after an erasure.", type: "string", required: false },
  { key: "addressHash", option: "--address-hash <address-hash>", name: "address_hash", description: "Filter to rows whose `address_hash` is exactly this value. SHA-256 of the normalised address, hex. Every lookup goes through it, and it is the only part of the address an erasure keeps.", type: "string", required: false },
  { key: "subscriptionTypeId", option: "--subscription-type-id <subscription-type-id>", name: "subscription_type_id", description: "Filter to rows whose `subscription_type_id` is exactly this value. The subscription type this row belongs to.", type: "string", required: false },
  { key: "state", option: "--state <state>", name: "state", description: "Filter to rows whose `state` is exactly this value. Where the subscription stands: pending (waiting for the click), confirmed, withdrawn or lapsed (the click never came). Only confirmed can make a send allowed.", type: "string", required: false, enum: ["pending","confirmed","withdrawn","lapsed"] },
  { key: "legalBasis", option: "--legal-basis <legal-basis>", name: "legal_basis", description: "Filter to rows whose `legal_basis` is exactly this value. Why a send is allowed: consent_doi (double opt-in), consent_single (imported single opt-in, weaker proof), existing_customer (§7 (3) UWG) or contract (never a basis for advertising).", type: "string", required: false, enum: ["consent_doi","consent_single","existing_customer","contract"] },
  { key: "consentTextId", option: "--consent-text-id <consent-text-id>", name: "consent_text_id", description: "Filter to rows whose `consent_text_id` is exactly this value. The published consent text — wording and version — the person agreed to. Null for the existing-customer basis and for imports, which saw no wording.", type: "string", required: false },
  { key: "locale", option: "--locale <locale>", name: "locale", description: "Filter to rows whose `locale` is exactly this value. The language of the sign-up, used for the confirmation mail and the preference centre.", type: "string", required: false },
  { key: "market", option: "--market <market>", name: "market", description: "Filter to rows whose `market` is exactly this value. The market code the row was written in, taken from `x-revenexx-market`; '' is the shop as a whole.", type: "string", required: false },
  { key: "campaignRef", option: "--campaign-ref <campaign-ref>", name: "campaign_ref", description: "Filter to rows whose `campaign_ref` is exactly this value. The campaign the sign-up came from, as the caller named it (a campaigns id). Attribution only.", type: "string", required: false },
  { key: "source", option: "--source <source>", name: "source", description: "Filter to rows whose `source` is exactly this value. Where it came from: form, storefront (a shop sign-up box), import, admin, unsubscribe_header (RFC 8058 one-click), preference_centre, order, complaint (a spam report) — and, on events only, system (the lapse job).", type: "string", required: false, enum: ["form","storefront","import","admin","unsubscribe_header","preference_centre","order","complaint"] },
  { key: "sourceRef", option: "--source-ref <source-ref>", name: "source_ref", description: "Filter to rows whose `source_ref` is exactly this value. What exactly it came from: a form id, an order id, a message id, an import id.", type: "string", required: false },
  { key: "requestedAt", option: "--requested-at <requested-at>", name: "requested_at", description: "Filter to rows whose `requested_at` is exactly this value. When the latest sign-up for this address and type arrived.", type: "string", required: false },
  { key: "confirmationSentAt", option: "--confirmation-sent-at <confirmation-sent-at>", name: "confirmation_sent_at", description: "Filter to rows whose `confirmation_sent_at` is exactly this value. When the sequencer accepted the confirmation message. Null while none went out — the sign-up stands, the person can ask again.", type: "string", required: false },
  { key: "confirmedAt", option: "--confirmed-at <confirmed-at>", name: "confirmed_at", description: "Filter to rows whose `confirmed_at` is exactly this value. When the subscription became confirmed: the click, an order (existing customer), an import, or the sign-up itself on a type without double opt-in.", type: "string", required: false },
  { key: "withdrawnAt", option: "--withdrawn-at <withdrawn-at>", name: "withdrawn_at", description: "Filter to rows whose `withdrawn_at` is exactly this value. When it was withdrawn.", type: "string", required: false },
  { key: "lapseAt", option: "--lapse-at <lapse-at>", name: "lapse_at", description: "Filter to rows whose `lapse_at` is exactly this value. When a pending sign-up lapses if nobody clicks.", type: "string", required: false },
  { key: "erasedAt", option: "--erased-at <erased-at>", name: "erased_at", description: "Filter to rows whose `erased_at` is exactly this value. When the address was erased on request. The row keeps type, basis, times and the address hash.", type: "string", required: false },
  { key: "suppressionWrittenAt", option: "--suppression-written-at <suppression-written-at>", name: "suppression_written_at", description: "Filter to rows whose `suppression_written_at` is exactly this value. When the sequencer's suppression received the withdrawal. Null on a withdrawn row means the hourly job will try again.", type: "string", required: false },
  { key: "suppressionRef", option: "--suppression-ref <suppression-ref>", name: "suppression_ref", description: "Filter to rows whose `suppression_ref` is exactly this value. The id of the suppression this app wrote into the sequencer for the withdrawal, so the sweep can tell this app's own rows from unsubscribes it has to act on.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "Filter to rows whose `external_id` is exactly this value. The key of this record in the system that leads it — a marketing tool, an ERP, an ad platform. Unique per tenant when set; an import matches on it.", type: "string", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "Filter to rows whose `source_synced_at` is exactly this value. When a sync last wrote this record from its source system. Null for a record only ever kept here.", type: "string", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Filter to rows whose `created_at` is exactly this value. When the row was created. Server-set.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "Filter to rows whose `updated_at` is exactly this value. When the row was last written. Server-set.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200). A larger value is clamped.", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column', 'column.asc' or 'column.desc'.", type: "string", required: false },
  { key: "registerGranted", option: "--register-granted <register-granted>", name: "register_granted", description: "Filter to rows whose `register_granted` is exactly this value. Push only: whether the sequencer's push consent register holds a yes for this person, as it last confirmed. Null means a change waits to be reported; the hourly job sends it again until the register confirms it. Empty on other channels.", type: "boolean", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
marketingConsentsSubscriptions
  .command(`list`)
  .description(`Every subscription. Filter by \`subscription_type_id\`, \`state\`, \`channel\`, \`contact_id\`, \`address\`.`)
  .option(`--id <id>`, `Filter to rows whose \`id\` is exactly this value. The row's own id, generated by the database. A caller never sends one; it reads one back and puts it in the path of later calls.`)
  .option(`--contact-id <contact-id>`, `Filter to rows whose \`contact_id\` is exactly this value. The \`customers\` contact holding the address. Null until one exists — a sign-up creates one at lifecycle stage \`subscriber\` — and after an erasure.`)
  .option(`--channel <channel>`, `Filter to rows whose \`channel\` is exactly this value. How the address is reached: email, sms or whatsapp.`)
  .option(`--address <address>`, `Filter to rows whose \`address\` is exactly this value. The address: a lower-cased email or an E.164 phone number. Null after an erasure.`)
  .option(`--address-hash <address-hash>`, `Filter to rows whose \`address_hash\` is exactly this value. SHA-256 of the normalised address, hex. Every lookup goes through it, and it is the only part of the address an erasure keeps.`)
  .option(`--subscription-type-id <subscription-type-id>`, `Filter to rows whose \`subscription_type_id\` is exactly this value. The subscription type this row belongs to.`)
  .option(`--state <state>`, `Filter to rows whose \`state\` is exactly this value. Where the subscription stands: pending (waiting for the click), confirmed, withdrawn or lapsed (the click never came). Only confirmed can make a send allowed.`)
  .option(`--legal-basis <legal-basis>`, `Filter to rows whose \`legal_basis\` is exactly this value. Why a send is allowed: consent_doi (double opt-in), consent_single (imported single opt-in, weaker proof), existing_customer (§7 (3) UWG) or contract (never a basis for advertising).`)
  .option(`--consent-text-id <consent-text-id>`, `Filter to rows whose \`consent_text_id\` is exactly this value. The published consent text — wording and version — the person agreed to. Null for the existing-customer basis and for imports, which saw no wording.`)
  .option(`--locale <locale>`, `Filter to rows whose \`locale\` is exactly this value. The language of the sign-up, used for the confirmation mail and the preference centre.`)
  .option(`--market <market>`, `Filter to rows whose \`market\` is exactly this value. The market code the row was written in, taken from \`x-revenexx-market\`; '' is the shop as a whole.`)
  .option(`--campaign-ref <campaign-ref>`, `Filter to rows whose \`campaign_ref\` is exactly this value. The campaign the sign-up came from, as the caller named it (a campaigns id). Attribution only.`)
  .option(`--source <source>`, `Filter to rows whose \`source\` is exactly this value. Where it came from: form, storefront (a shop sign-up box), import, admin, unsubscribe_header (RFC 8058 one-click), preference_centre, order, complaint (a spam report) — and, on events only, system (the lapse job).`)
  .option(`--source-ref <source-ref>`, `Filter to rows whose \`source_ref\` is exactly this value. What exactly it came from: a form id, an order id, a message id, an import id.`)
  .option(`--requested-at <requested-at>`, `Filter to rows whose \`requested_at\` is exactly this value. When the latest sign-up for this address and type arrived.`)
  .option(`--confirmation-sent-at <confirmation-sent-at>`, `Filter to rows whose \`confirmation_sent_at\` is exactly this value. When the sequencer accepted the confirmation message. Null while none went out — the sign-up stands, the person can ask again.`)
  .option(`--confirmed-at <confirmed-at>`, `Filter to rows whose \`confirmed_at\` is exactly this value. When the subscription became confirmed: the click, an order (existing customer), an import, or the sign-up itself on a type without double opt-in.`)
  .option(`--withdrawn-at <withdrawn-at>`, `Filter to rows whose \`withdrawn_at\` is exactly this value. When it was withdrawn.`)
  .option(`--lapse-at <lapse-at>`, `Filter to rows whose \`lapse_at\` is exactly this value. When a pending sign-up lapses if nobody clicks.`)
  .option(`--erased-at <erased-at>`, `Filter to rows whose \`erased_at\` is exactly this value. When the address was erased on request. The row keeps type, basis, times and the address hash.`)
  .option(`--suppression-written-at <suppression-written-at>`, `Filter to rows whose \`suppression_written_at\` is exactly this value. When the sequencer's suppression received the withdrawal. Null on a withdrawn row means the hourly job will try again.`)
  .option(`--suppression-ref <suppression-ref>`, `Filter to rows whose \`suppression_ref\` is exactly this value. The id of the suppression this app wrote into the sequencer for the withdrawal, so the sweep can tell this app's own rows from unsubscribes it has to act on.`)
  .option(`--external-id <external-id>`, `Filter to rows whose \`external_id\` is exactly this value. The key of this record in the system that leads it — a marketing tool, an ERP, an ad platform. Unique per tenant when set; an import matches on it.`)
  .option(`--source-synced-at <source-synced-at>`, `Filter to rows whose \`source_synced_at\` is exactly this value. When a sync last wrote this record from its source system. Null for a record only ever kept here.`)
  .option(`--created-at <created-at>`, `Filter to rows whose \`created_at\` is exactly this value. When the row was created. Server-set.`)
  .option(`--updated-at <updated-at>`, `Filter to rows whose \`updated_at\` is exactly this value. When the row was last written. Server-set.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200). A larger value is clamped.`, parseInteger)
  .option(`--offset <offset>`, `Row offset (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column', 'column.asc' or 'column.desc'.`)
  .option(
    `--register-granted [value]`,
    `Filter to rows whose \`register_granted\` is exactly this value. Push only: whether the sequencer's push consent register holds a yes for this person, as it last confirmed. Null means a change waits to be reported; the hourly job sends it again until the register confirms it. Empty on other channels.`,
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
        const { id, contactId, channel, address, addressHash, subscriptionTypeId, state, legalBasis, consentTextId, locale, market, campaignRef, source, sourceRef, requestedAt, confirmationSentAt, confirmedAt, withdrawnAt, lapseAt, erasedAt, suppressionWrittenAt, suppressionRef, externalId, sourceSyncedAt, createdAt, updatedAt, limit, offset, order, registerGranted, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/marketing-consents\/subscriptions";
        const _query: QueryPair[] = [];
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (contactId !== undefined) {
          appendQuery(_query, "contact_id", contactId, "form", true, false);
        }
        if (channel !== undefined) {
          appendQuery(_query, "channel", channel, "form", true, false);
        }
        if (address !== undefined) {
          appendQuery(_query, "address", address, "form", true, false);
        }
        if (addressHash !== undefined) {
          appendQuery(_query, "address_hash", addressHash, "form", true, false);
        }
        if (subscriptionTypeId !== undefined) {
          appendQuery(_query, "subscription_type_id", subscriptionTypeId, "form", true, false);
        }
        if (state !== undefined) {
          appendQuery(_query, "state", state, "form", true, false);
        }
        if (legalBasis !== undefined) {
          appendQuery(_query, "legal_basis", legalBasis, "form", true, false);
        }
        if (consentTextId !== undefined) {
          appendQuery(_query, "consent_text_id", consentTextId, "form", true, false);
        }
        if (locale !== undefined) {
          appendQuery(_query, "locale", locale, "form", true, false);
        }
        if (market !== undefined) {
          appendQuery(_query, "market", market, "form", true, false);
        }
        if (campaignRef !== undefined) {
          appendQuery(_query, "campaign_ref", campaignRef, "form", true, false);
        }
        if (source !== undefined) {
          appendQuery(_query, "source", source, "form", true, false);
        }
        if (sourceRef !== undefined) {
          appendQuery(_query, "source_ref", sourceRef, "form", true, false);
        }
        if (requestedAt !== undefined) {
          appendQuery(_query, "requested_at", requestedAt, "form", true, false);
        }
        if (confirmationSentAt !== undefined) {
          appendQuery(_query, "confirmation_sent_at", confirmationSentAt, "form", true, false);
        }
        if (confirmedAt !== undefined) {
          appendQuery(_query, "confirmed_at", confirmedAt, "form", true, false);
        }
        if (withdrawnAt !== undefined) {
          appendQuery(_query, "withdrawn_at", withdrawnAt, "form", true, false);
        }
        if (lapseAt !== undefined) {
          appendQuery(_query, "lapse_at", lapseAt, "form", true, false);
        }
        if (erasedAt !== undefined) {
          appendQuery(_query, "erased_at", erasedAt, "form", true, false);
        }
        if (suppressionWrittenAt !== undefined) {
          appendQuery(_query, "suppression_written_at", suppressionWrittenAt, "form", true, false);
        }
        if (suppressionRef !== undefined) {
          appendQuery(_query, "suppression_ref", suppressionRef, "form", true, false);
        }
        if (registerGranted !== undefined) {
          appendQuery(_query, "register_granted", registerGranted, "form", true, false);
        }
        if (externalId !== undefined) {
          appendQuery(_query, "external_id", externalId, "form", true, false);
        }
        if (sourceSyncedAt !== undefined) {
          appendQuery(_query, "source_synced_at", sourceSyncedAt, "form", true, false);
        }
        if (createdAt !== undefined) {
          appendQuery(_query, "created_at", createdAt, "form", true, false);
        }
        if (updatedAt !== undefined) {
          appendQuery(_query, "updated_at", updatedAt, "form", true, false);
        }
        if (limit !== undefined) {
          appendQuery(_query, "limit", limit, "form", true, false);
        }
        if (offset !== undefined) {
          appendQuery(_query, "offset", offset, "form", true, false);
        }
        if (order !== undefined) {
          appendQuery(_query, "order", order, "form", true, false);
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
registerPromptSpecs(marketingConsentsSubscriptions.commands.at(-1)!, listSpecs, { method: "get" });
const requestSpecs: PromptSpec[] = [
  { key: "subscriptionType", option: "--subscription-type <subscription-type>", name: "subscription_type", description: "The code of the subscription type.", type: "string", required: true },
  { key: "address", option: "--address <address>", name: "address", description: "Alias for `email` or `phone`, whichever the channel takes.", type: "string", required: false },
  { key: "attribution", option: "--attribution <attribution>", name: "attribution", description: "Where the latest sign-up came from, as its caller sent it: UTM values, the ad click id and its kind (gclid, fbclid, li_fat_id, msclkid), landing page, referrer and the visitor's consent-banner state { ads, analytics, policy_version, purposes? } — the same object an order carries. Every subscription.* announcement carries it, so an ad platform can be told about a confirmed sign-up when the visitor allowed it. Null for imports, the back office and the existing-customer basis, when none was sent, and after an erasure. Optional. A malformed one is refused with 400 (`invalid_attribution`, `unknown_attribution_field`) naming the field in `details.field`.", type: "object", required: false },
  { key: "campaignRef", option: "--campaign-ref <campaign-ref>", name: "campaign_ref", description: "The campaign the sign-up came from, as the caller named it (a campaigns id). Attribution only.", type: "string", required: false },
  { key: "channel", option: "--channel <channel>", name: "channel", description: "Defaults to email, or sms when only `phone` is sent.", type: "string", required: false, enum: ["email","sms","whatsapp","push"] },
  { key: "consentTextId", option: "--consent-text-id <consent-text-id>", name: "consent_text_id", description: "The published wording the person saw. Without it the newest published version of the type in `locale` is recorded.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The contact, when the caller knows it (a signed-in buyer). Skips the lookup.", type: "string", required: false },
  { key: "email", option: "--email <email>", name: "email", description: "The email address (email channel).", type: "string", required: false },
  { key: "firstName", option: "--first-name <first-name>", name: "first_name", description: "For a new contact.", type: "string", required: false },
  { key: "ip", option: "--ip <ip>", name: "ip", description: "The person's IP address, as the storefront saw it.", type: "string", required: false },
  { key: "lastName", option: "--last-name <last-name>", name: "last_name", description: "For a new contact.", type: "string", required: false },
  { key: "locale", option: "--locale <locale>", name: "locale", description: "The language of the sign-up (default de).", type: "string", required: false },
  { key: "pageUrl", option: "--page-url <page-url>", name: "page_url", description: "The page the sign-up was made on.", type: "string", required: false },
  { key: "phone", option: "--phone <phone>", name: "phone", description: "The phone number in international form (sms, whatsapp).", type: "string", required: false },
  { key: "source", option: "--source <source>", name: "source", description: "Where the sign-up was made (default storefront).", type: "string", required: false, enum: ["form","storefront","admin","preference_centre"] },
  { key: "sourceRef", option: "--source-ref <source-ref>", name: "source_ref", description: "What exactly it came from: a form id, an order id, a message id, an import id.", type: "string", required: false },
  { key: "userAgent", option: "--user-agent <user-agent>", name: "user_agent", description: "The person's browser.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
marketingConsentsSubscriptions
  .command(`request`)
  .description(`Used by the forms listener and the storefront. Opens (or reopens) a pending subscription, creates the \`customers\` contact when the address has none (stage \`subscriber\`), writes the \`requested\` proof and asks the sequencer for the advertising-free confirmation. The token is in that message only — never in this answer. A confirmed address is answered as it is; a pending one asked again within ten minutes gets no second mail. A type without double opt-in is confirmed at once on the single-opt-in basis. On \`channel: push\` only the signed-in buyer signs up, for themselves (the address is \`contact:<id>\` of the contact the gateway named), confirmed at once on \`consent_single\`, and only while the tenant has marketing by push switched on.`)
  .option(`--subscription-type <subscription-type>`, `The code of the subscription type.`)
  .option(`--address <address>`, `Alias for \`email\` or \`phone\`, whichever the channel takes.`)
  .option(`--attribution <attribution>`, `Where the latest sign-up came from, as its caller sent it: UTM values, the ad click id and its kind (gclid, fbclid, li_fat_id, msclkid), landing page, referrer and the visitor's consent-banner state { ads, analytics, policy_version, purposes? } — the same object an order carries. Every subscription.* announcement carries it, so an ad platform can be told about a confirmed sign-up when the visitor allowed it. Null for imports, the back office and the existing-customer basis, when none was sent, and after an erasure. Optional. A malformed one is refused with 400 (\`invalid_attribution\`, \`unknown_attribution_field\`) naming the field in \`details.field\`.`)
  .option(`--campaign-ref <campaign-ref>`, `The campaign the sign-up came from, as the caller named it (a campaigns id). Attribution only.`)
  .option(`--channel <channel>`, `Defaults to email, or sms when only \`phone\` is sent.`)
  .option(`--consent-text-id <consent-text-id>`, `The published wording the person saw. Without it the newest published version of the type in \`locale\` is recorded.`)
  .option(`--contact-id <contact-id>`, `The contact, when the caller knows it (a signed-in buyer). Skips the lookup.`)
  .option(`--email <email>`, `The email address (email channel).`)
  .option(`--first-name <first-name>`, `For a new contact.`)
  .option(`--ip <ip>`, `The person's IP address, as the storefront saw it.`)
  .option(`--last-name <last-name>`, `For a new contact.`)
  .option(`--locale <locale>`, `The language of the sign-up (default de).`)
  .option(`--page-url <page-url>`, `The page the sign-up was made on.`)
  .option(`--phone <phone>`, `The phone number in international form (sms, whatsapp).`)
  .option(`--source <source>`, `Where the sign-up was made (default storefront).`)
  .option(`--source-ref <source-ref>`, `What exactly it came from: a form id, an order id, a message id, an import id.`)
  .option(`--user-agent <user-agent>`, `The person's browser.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { subscriptionType, address, attribution, campaignRef, channel, consentTextId, contactId, email, firstName, ip, lastName, locale, pageUrl, phone, source, sourceRef, userAgent, idempotencyKey } = await promptForMissing(
          _options,
          requestSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/marketing-consents\/subscriptions\/request";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (address !== undefined) {
          _payload["address"] = address;
        }
        if (attribution !== undefined) {
          _payload["attribution"] = resolveBodyParam(attribution);
        }
        if (campaignRef !== undefined) {
          _payload["campaign_ref"] = campaignRef;
        }
        if (channel !== undefined) {
          _payload["channel"] = channel;
        }
        if (consentTextId !== undefined) {
          _payload["consent_text_id"] = consentTextId;
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (email !== undefined) {
          _payload["email"] = email;
        }
        if (firstName !== undefined) {
          _payload["first_name"] = firstName;
        }
        if (ip !== undefined) {
          _payload["ip"] = ip;
        }
        if (lastName !== undefined) {
          _payload["last_name"] = lastName;
        }
        if (locale !== undefined) {
          _payload["locale"] = locale;
        }
        if (pageUrl !== undefined) {
          _payload["page_url"] = pageUrl;
        }
        if (phone !== undefined) {
          _payload["phone"] = phone;
        }
        if (source !== undefined) {
          _payload["source"] = source;
        }
        if (sourceRef !== undefined) {
          _payload["source_ref"] = sourceRef;
        }
        if (subscriptionType !== undefined) {
          _payload["subscription_type"] = subscriptionType;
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
registerPromptSpecs(marketingConsentsSubscriptions.commands.at(-1)!, requestSpecs, { method: "post" });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The subscription.", type: "string", required: true, resource: { listPath: "/marketing-consents/subscriptions", hasLimit: true } },
];
marketingConsentsSubscriptions
  .command(`get`)
  .description(`One subscription by id.`)
  .option(`--id <id>`, `The subscription.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/marketing-consents\/subscriptions\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(marketingConsentsSubscriptions.commands.at(-1)!, getSpecs, { method: "get" });
const createContactSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The subscription.", type: "string", required: true, resource: { listPath: "/marketing-consents/subscriptions", hasLimit: true } },
  { key: "firstName", option: "--first-name <first-name>", name: "first_name", description: "First name, if known.", type: "string", required: false },
  { key: "lastName", option: "--last-name <last-name>", name: "last_name", description: "Last name, if known.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The customers organisation the person works for, if any.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
marketingConsentsSubscriptions
  .command(`create-contact`)
  .description(`"Kontakt anlegen": on a person's request in the back office, for an imported or older consent — imports and the linking run never create a contact (a real sign-up creates its own). Creates a customers contact with the subscription's address at lifecycle stage \`subscriber\` and links every subscription of that address to it. Refused when a contact already holds the address: that one is linked with \`link-contact\` instead, so an address never gets a second person.`)
  .option(`--id <id>`, `The subscription.`)
  .option(`--first-name <first-name>`, `First name, if known.`)
  .option(`--last-name <last-name>`, `Last name, if known.`)
  .option(`--organization-id <organization-id>`, `The customers organisation the person works for, if any.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, firstName, lastName, organizationId, idempotencyKey } = await promptForMissing(
          _options,
          createContactSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/marketing-consents\/subscriptions\/{id}\/create-contact".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (firstName !== undefined) {
          _payload["first_name"] = firstName;
        }
        if (lastName !== undefined) {
          _payload["last_name"] = lastName;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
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
registerPromptSpecs(marketingConsentsSubscriptions.commands.at(-1)!, createContactSpecs, { method: "post" });
const linkContactSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The subscription.", type: "string", required: true, resource: { listPath: "/marketing-consents/subscriptions", hasLimit: true } },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The customers contact this address belongs to.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
marketingConsentsSubscriptions
  .command(`link-contact`)
  .description(`"Kontakt zuordnen": the back office names the customers contact an address belongs to. Every subscription of that address and channel without a contact gets it, as do their consent events and preference link without one; a contact already there is never replaced. The proof itself is not touched. Linking the same contact again changes nothing. customers' consent mirror and the audiences follow at their next hourly run.`)
  .option(`--id <id>`, `The subscription.`)
  .option(`--contact-id <contact-id>`, `The customers contact this address belongs to.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, contactId, idempotencyKey } = await promptForMissing(
          _options,
          linkContactSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/marketing-consents\/subscriptions\/{id}\/link-contact".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(marketingConsentsSubscriptions.commands.at(-1)!, linkContactSpecs, { method: "post" });
const withdrawSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The subscription.", type: "string", required: true, resource: { listPath: "/marketing-consents/subscriptions", hasLimit: true } },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Why, in the operator's words — kept as the proof's source reference.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
marketingConsentsSubscriptions
  .command(`withdraw`)
  .description(`Ends the subscription at once, writes the \`withdrawn\` proof (source admin) and pushes the address into the sequencer's suppression for the type. Withdrawing twice changes nothing.`)
  .option(`--id <id>`, `The subscription.`)
  .option(`--reason <reason>`, `Why, in the operator's words — kept as the proof's source reference.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, reason, idempotencyKey } = await promptForMissing(
          _options,
          withdrawSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/marketing-consents\/subscriptions\/{id}\/withdraw".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(marketingConsentsSubscriptions.commands.at(-1)!, withdrawSpecs, { method: "post" });
const setupSummarySpecs: PromptSpec[] = [
  { key: "lang", option: "--lang <lang>", name: "lang", description: "Language of the texts; Accept-Language otherwise.", type: "string", required: false, enum: ["de","en"] },
  { key: "from", option: "--from <from>", name: "from", description: "Start of the start page's window; not used.", type: "string", required: false },
  { key: "to", option: "--to <to>", name: "to", description: "End of the start page's window; not used.", type: "string", required: false },
];
marketingConsentsSubscriptions
  .command(`setup-summary`)
  .description(`For the Cockpit's marketing start page „Was steht an?“: who may receive advertising by email as a KPI, and confirmed consents that belong to no contact as something that needs attention (audiences cannot count them). Plain strings in the language of \`lang\` or Accept-Language (de unless en). The \`from\`/\`to\` window the start page sends is accepted and has no effect: nothing here is dated.`)
  .alias("marketing-consents-setup-summary")
  .option(`--lang <lang>`, `Language of the texts; Accept-Language otherwise.`)
  .option(`--from <from>`, `Start of the start page's window; not used.`)
  .option(`--to <to>`, `End of the start page's window; not used.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { lang, from, to } = await promptForMissing(
          _options,
          setupSummarySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/marketing-consents\/summary";
        const _query: QueryPair[] = [];
        if (lang !== undefined) {
          appendQuery(_query, "lang", lang, "form", true, false);
        }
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
registerPromptSpecs(marketingConsentsSubscriptions.commands.at(-1)!, setupSummarySpecs, { method: "get" });
