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

export const newsAnnouncements = commandGroup("news-announcements")
  .description(
    commandDescriptions["newsAnnouncements"] ??
      `Announcements: one text for an audience, one record for all recipients. Cockpit users write to every audience and publish marketing; a sales user with the right writes to their own customers, and a text of theirs reaching more than one customer waits for a release. Every step is logged with the text as it was; the author sees by name who opened and who acknowledged.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const listSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "state", option: "--state <state>", name: "state", description: "Only this state.", type: "string", required: false, enum: ["draft","scheduled","awaiting_release","published","withdrawn"] },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "Only announcements or only messages.", type: "string", required: false, enum: ["announcement","message"] },
  { key: "purpose", option: "--purpose <purpose>", name: "purpose", description: "Only service texts or only marketing.", type: "string", required: false, enum: ["service","marketing"] },
  { key: "author", option: "--author <author>", name: "author", description: "Cockpit users: only this author reference.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
newsAnnouncements
  .command(`list`)
  .description(`A Cockpit user lists every announcement and message; a sales user their own, and those waiting for a release they may give. Filter by \`state\`, \`kind\`, \`purpose\`; a Cockpit user also by \`author\`.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--state <state>`, `Only this state.`)
  .option(`--kind <kind>`, `Only announcements or only messages.`)
  .option(`--purpose <purpose>`, `Only service texts or only marketing.`)
  .option(`--author <author>`, `Cockpit users: only this author reference.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, state, kind, purpose, author, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/news\/announcements";
        const _query: QueryPair[] = [];
        if (limit !== undefined) {
          appendQuery(_query, "limit", limit, "form", true, false);
        }
        if (offset !== undefined) {
          appendQuery(_query, "offset", offset, "form", true, false);
        }
        if (state !== undefined) {
          appendQuery(_query, "state", state, "form", true, false);
        }
        if (kind !== undefined) {
          appendQuery(_query, "kind", kind, "form", true, false);
        }
        if (purpose !== undefined) {
          appendQuery(_query, "purpose", purpose, "form", true, false);
        }
        if (author !== undefined) {
          appendQuery(_query, "author", author, "form", true, false);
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
registerPromptSpecs(newsAnnouncements.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "title", option: "--title <title>", name: "title", description: "The headline.", type: "string", required: true },
  { key: "attachments", option: "--attachments <attachments>", name: "attachments", type: "object", required: false },
  { key: "audience", option: "--audience <audience>", name: "audience", description: "Whom it addresses.", type: "object", required: false },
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
newsAnnouncements
  .command(`create`)
  .description(`A draft nobody else sees. A sales user names their own customers only and needs revenexx.news.announcements.manage; push or e-mail needs revenexx.news.announcements.notify; marketing is for Cockpit users. The author is recorded as \`rep:<code>\` or \`operator:<subject>\`.`)
  .option(`--title <title>`, `The headline.`)
  .option(`--attachments <attachments>`, ``)
  .option(`--audience <audience>`, `Whom it addresses.`)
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
        const { title, attachments, audience, body, imageUrl, locale, notifyEmail, notifyPush, pinnedUntil, priority, productIds, publishAt, purpose, requiresAck, translations, validFrom, validUntil, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/news\/announcements";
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
registerPromptSpecs(newsAnnouncements.commands.at(-1)!, createSpecs, { method: "post" });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The announcement's id.", type: "string", required: true, resource: { listPath: "/news/announcements", hasLimit: true } },
];
newsAnnouncements
  .command(`get`)
  .description(`With its audience as written and its targets as fixed at publication. A sales user reads their own, and those waiting for their release.`)
  .option(`--id <id>`, `The announcement's id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/news\/announcements\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(newsAnnouncements.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The announcement's id.", type: "string", required: true, resource: { listPath: "/news/announcements", hasLimit: true } },
  { key: "attachments", option: "--attachments <attachments>", name: "attachments", type: "object", required: false },
  { key: "audience", option: "--audience <audience>", name: "audience", description: "Whom it addresses.", type: "object", required: false },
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
  { key: "title", option: "--title <title>", name: "title", description: "The headline.", type: "string", required: false },
  { key: "translations", option: "--translations <translations>", name: "translations", description: "Title and text per further language.", type: "object", required: false },
  { key: "validFrom", option: "--valid-from <valid-from>", name: "valid_from", type: "string", required: false },
  { key: "validUntil", option: "--valid-until <valid-until>", name: "valid_until", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
newsAnnouncements
  .command(`update`)
  .description(`Only what the body names changes. A published announcement keeps its audience, purpose and notifications and changes its words and display only; the log keeps the earlier text. A change to one that waits for a release or is scheduled takes it back to a draft.`)
  .option(`--id <id>`, `The announcement's id.`)
  .option(`--attachments <attachments>`, ``)
  .option(`--audience <audience>`, `Whom it addresses.`)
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
  .option(`--title <title>`, `The headline.`)
  .option(`--translations <translations>`, `Title and text per further language.`)
  .option(`--valid-from <valid-from>`, ``)
  .option(`--valid-until <valid-until>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, attachments, audience, body, imageUrl, locale, notifyEmail, notifyPush, pinnedUntil, priority, productIds, publishAt, purpose, requiresAck, title, translations, validFrom, validUntil, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/news\/announcements\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(newsAnnouncements.commands.at(-1)!, updateSpecs, { method: "put" });
const logSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The announcement's id.", type: "string", required: true, resource: { listPath: "/news/announcements", hasLimit: true } },
];
newsAnnouncements
  .command(`log`)
  .description(`Every creation, change, submission, scheduling, publication, release and withdrawal, with the person, the time and the text as it was.`)
  .option(`--id <id>`, `The announcement's id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          logSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/news\/announcements\/{id}\/log".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(newsAnnouncements.commands.at(-1)!, logSpecs, { method: "get" });
const publishSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The announcement's id.", type: "string", required: true, resource: { listPath: "/news/announcements", hasLimit: true } },
  { key: "publishAt", option: "--publish-at <publish-at>", name: "publish_at", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
newsAnnouncements
  .command(`publish`)
  .description(`Fixes the audience (a sales user's "my customers" as the list of their customers now) and publishes at once, or at \`publish_at\`. A sales user's text reaching more than one customer waits for a release instead. Push and e-mail, when ticked, are handed to the messaging service in batches. A sales user publishes at most the daily limit (429 \`daily_limit_reached\`).`)
  .option(`--id <id>`, `The announcement's id.`)
  .option(`--publish-at <publish-at>`, ``)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, publishAt, idempotencyKey } = await promptForMissing(
          _options,
          publishSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/news\/announcements\/{id}\/publish".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (publishAt !== undefined) {
          _payload["publish_at"] = publishAt;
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
registerPromptSpecs(newsAnnouncements.commands.at(-1)!, publishSpecs, { method: "post" });
const receiptsSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The announcement's id.", type: "string", required: true, resource: { listPath: "/news/announcements", hasLimit: true } },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
];
newsAnnouncements
  .command(`receipts`)
  .description(`For its author and Cockpit users only; anybody else gets 404. With named receipts on at publication: who opened and who acknowledged, by name and time. Off: counts only. Whether a reader archived it is never said.`)
  .option(`--id <id>`, `The announcement's id.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, limit, offset } = await promptForMissing(
          _options,
          receiptsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/news\/announcements\/{id}\/receipts".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        if (limit !== undefined) {
          appendQuery(_query, "limit", limit, "form", true, false);
        }
        if (offset !== undefined) {
          appendQuery(_query, "offset", offset, "form", true, false);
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
registerPromptSpecs(newsAnnouncements.commands.at(-1)!, receiptsSpecs, { method: "get" });
const releaseSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The announcement's id.", type: "string", required: true, resource: { listPath: "/news/announcements", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
newsAnnouncements
  .command(`release`)
  .description(`Publishes a sales user's text that reaches more than one customer. A Cockpit user releases any; a sales user needs revenexx.news.announcements.release with a scope that holds every customer it reaches.`)
  .option(`--id <id>`, `The announcement's id.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          releaseSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/news\/announcements\/{id}\/release".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(newsAnnouncements.commands.at(-1)!, releaseSpecs, { method: "post" });
const withdrawSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The announcement's id.", type: "string", required: true, resource: { listPath: "/news/announcements", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
newsAnnouncements
  .command(`withdraw`)
  .description(`Takes it out of every inbox and every count at once, and stops a handover still running.`)
  .option(`--id <id>`, `The announcement's id.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          withdrawSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/news\/announcements\/{id}\/withdraw".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(newsAnnouncements.commands.at(-1)!, withdrawSpecs, { method: "post" });
