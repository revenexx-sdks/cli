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

export const newsMessages = commandGroup("news-messages")
  .description(
    commandDescriptions["newsMessages"] ??
      `A message to one contact or one company, published at once and without a release, and noted in the contact's timeline.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const sendSpecs: PromptSpec[] = [
  { key: "audience", option: "--audience <audience>", name: "audience", type: "object", required: true },
  { key: "title", option: "--title <title>", name: "title", description: "The headline.", type: "string", required: true },
  { key: "attachments", option: "--attachments <attachments>", name: "attachments", type: "object", required: false },
  { key: "body", option: "--body <body>", name: "body", description: "The text.", type: "string", required: false },
  { key: "imageUrl", option: "--image-url <image-url>", name: "image_url", description: "A picture, as an https address.", type: "string", required: false },
  { key: "locale", option: "--locale <locale>", name: "locale", description: "The language it is written in.", type: "string", required: false },
  { key: "notifyEmail", option: "--notify-email <notify-email>", name: "notify_email", description: "E-mail on publication. Off by default; marketing e-mail is handed to the mailings app.", type: "boolean", required: false },
  { key: "notifyPush", option: "--notify-push <notify-push>", name: "notify_push", description: "Push on publication. Off by default; a sales user needs revenexx.news.announcements.notify.", type: "boolean", required: false },
  { key: "pinnedUntil", option: "--pinned-until <pinned-until>", name: "pinned_until", type: "string", required: false },
  { key: "priority", option: "--priority <priority>", name: "priority", type: "string", required: false, enum: ["normal","high"] },
  { key: "productIds", option: "--product-ids [product-ids...]", name: "product_ids", description: "Up to six products, in order.", type: "array", required: false },
  { key: "publishAt", option: "--publish-at <publish-at>", name: "publish_at", description: "Publish at this time instead of at once.", type: "string", required: false },
  { key: "purpose", option: "--purpose <purpose>", name: "purpose", description: "Marketing is published by Cockpit users only. Default service.", type: "string", required: false, enum: ["service","marketing"] },
  { key: "requiresAck", option: "--requires-ack <requires-ack>", name: "requires_ack", description: "Ask the reader to acknowledge it. Such an announcement shows in the inbox even when its category is muted.", type: "boolean", required: false },
  { key: "translations", option: "--translations <translations>", name: "translations", description: "Title and text per further language.", type: "object", required: false },
  { key: "validFrom", option: "--valid-from <valid-from>", name: "valid_from", type: "string", required: false },
  { key: "validUntil", option: "--valid-until <valid-until>", name: "valid_until", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
newsMessages
  .command(`send`)
  .description(`One contact or one company (a Cockpit user also one sales user), published at once without a release. A sales user needs revenexx.news.messages.send and a recipient in its scope. A message to a contact is noted in their timeline in the customers app; \`outcome.timeline\` says whether it was.`)
  .option(`--audience <audience>`, ``)
  .option(`--title <title>`, `The headline.`)
  .option(`--attachments <attachments>`, ``)
  .option(`--body <body>`, `The text.`)
  .option(`--image-url <image-url>`, `A picture, as an https address.`)
  .option(`--locale <locale>`, `The language it is written in.`)
  .option(
    `--notify-email [value]`,
    `E-mail on publication. Off by default; marketing e-mail is handed to the mailings app.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--notify-push [value]`,
    `Push on publication. Off by default; a sales user needs revenexx.news.announcements.notify.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--pinned-until <pinned-until>`, ``)
  .option(`--priority <priority>`, ``)
  .option(`--product-ids [product-ids...]`, `Up to six products, in order.`)
  .option(`--publish-at <publish-at>`, `Publish at this time instead of at once.`)
  .option(`--purpose <purpose>`, `Marketing is published by Cockpit users only. Default service.`)
  .option(
    `--requires-ack [value]`,
    `Ask the reader to acknowledge it. Such an announcement shows in the inbox even when its category is muted.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--translations <translations>`, `Title and text per further language.`)
  .option(`--valid-from <valid-from>`, ``)
  .option(`--valid-until <valid-until>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { audience, title, attachments, body, imageUrl, locale, notifyEmail, notifyPush, pinnedUntil, priority, productIds, publishAt, purpose, requiresAck, translations, validFrom, validUntil, idempotencyKey } = await promptForMissing(
          _options,
          sendSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/news\/messages";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (attachments !== undefined) {
          _payload["attachments"] = resolveBodyParam(attachments);
        }
        if (audience !== undefined) {
          _payload["audience"] = resolveBodyParam(audience);
        }
        if (body !== undefined) {
          _payload["body"] = body;
        }
        if (imageUrl !== undefined) {
          _payload["image_url"] = imageUrl;
        }
        if (locale !== undefined) {
          _payload["locale"] = locale;
        }
        if (notifyEmail !== undefined) {
          _payload["notify_email"] = notifyEmail;
        }
        if (notifyPush !== undefined) {
          _payload["notify_push"] = notifyPush;
        }
        if (pinnedUntil !== undefined) {
          _payload["pinned_until"] = pinnedUntil;
        }
        if (priority !== undefined) {
          _payload["priority"] = priority;
        }
        if (productIds !== undefined) {
          _payload["product_ids"] = productIds;
        }
        if (publishAt !== undefined) {
          _payload["publish_at"] = publishAt;
        }
        if (purpose !== undefined) {
          _payload["purpose"] = purpose;
        }
        if (requiresAck !== undefined) {
          _payload["requires_ack"] = requiresAck;
        }
        if (title !== undefined) {
          _payload["title"] = title;
        }
        if (translations !== undefined) {
          _payload["translations"] = resolveBodyParam(translations);
        }
        if (validFrom !== undefined) {
          _payload["valid_from"] = validFrom;
        }
        if (validUntil !== undefined) {
          _payload["valid_until"] = validUntil;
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
registerPromptSpecs(newsMessages.commands.at(-1)!, sendSpecs, { method: "post" });
