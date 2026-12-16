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

export const paymentsLedger = commandGroup("payments-ledger")
  .description(
    commandDescriptions["paymentsLedger"] ??
      `What actually happened to one buyer's money, and everything that moves it. A payment is the record: an amount, a currency, the fee that was computed for it, the method code it was made under, the PSP it went through, and where it stands — created → requires_action → authorized → captured, with failed, cancelled and refunded as the ends. Four transitions move it and a lattice decides which is legal from where: a transition the lattice forbids answers 400, one the merchant's own window forbids (capture_expiry_days, refund_window_days) answers 422, and a provider that is configured and refuses answers 502. \`next_action\` is the instruction the storefront must follow next and is set exactly at requires_action. The routes with no screen of their own are here because every row they touch is a payment: the PSP webhook resolves one and moves its status, the order-reference capture collects every payment behind one shipment, the one-off redaction rewrites \`error_message\` on rows written before the failure taxonomy existed, and the relink links payments that carry only an order reference to the order it names. The daily dunning scan belongs here for the same reason and is not screenless at all — it writes the reminder clock onto unpaid invoice and prepayment payments, and the Cockpit fires it from the Payments list. The vocabularies sit here too — three of the four sets they publish are columns of this row.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const listSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. Anything else is refused with 400.", type: "string", required: false },
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "The cart a payment pays for. Indexed.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The paying customer contact. Indexed.", type: "string", required: false },
  { key: "orderId", option: "--order-id <order-id>", name: "order_id", description: "The order a payment is for, as the orders app knows it. Indexed — this is how an order finds what has been paid against it.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The buyer's organization, projected from the order when the payment was created. Indexed — one customer's payments across every order.", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", description: "Restrict to one lifecycle state. Indexed.", type: "string", required: false, enum: ["created","requires_action","authorized","captured","failed","cancelled","refunded"] },
  { key: "orderRef", option: "--order-ref <order-ref>", name: "order_ref", description: "Exact external order reference.", type: "string", required: false },
  { key: "methodCode", option: "--method-code <method-code>", name: "method_code", description: "Exact code of the method the payment was made with.", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "Restrict to self-managed or PSP-backed payments.", type: "string", required: false, enum: ["self_managed","psp"] },
  { key: "provider", option: "--provider <provider>", name: "provider", description: "Exact PSP code.", type: "string", required: false },
  { key: "dunningStage", option: "--dunning-stage <dunning-stage>", name: "dunning_stage", description: "Restrict to one dunning stage — what the daily scan wrote.", type: "string", required: false, enum: ["none","reminder","overdue"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "idempotency_key", description: "Exact idempotency key. Unique per tenant, so this answers at most one row.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "Exact key of the system that booked the payment — the ERP's document number, not the provider's own transaction id. This is the reconciliation lookup. Not unique: a payment cannot be updated here, so several rows may legitimately carry one key, and this may answer more than one.", type: "string", required: false },
  { key: "reference", option: "--reference <reference>", name: "reference", description: "Exact reference — what the payment is called by: the provider transaction id, else the external id, else the order reference, else the method code. Indexed; the same value other apps' payment pickers show.", type: "string", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "Exact instant a payment was last confirmed against its source. The index behind it is what makes a delta run cheap, and a delta run SORTS (`?order=source_synced_at.desc`) rather than naming one instant — `external_refs` and `source_data` carry no parameter at all, because such a column is compared as a whole document.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
paymentsLedger
  .command(`list`)
  .description(`The ledger, paged and filtered — the Payments screen, the reconciliation query and the way an order or a cart finds out what has been paid against it. Every column of the entity is an exact-match filter, which is what makes it useful: \`?cart_id=\` and \`?contact_id=\` are indexed, \`?status=authorized&kind=self_managed\` is the awaiting-payment queue the dunning scan classifies, and \`?order_ref=\` is the only way to resolve a payment by its external reference. Rows come back in the database's own order, so a newest-first list needs \`?order=created_at.desc\`. \`error_message\` is answered from the failure taxonomy rather than echoed out of the column, so what a driver or a PSP actually wrote is never serialized here. On a buyer's own call the list holds that buyer's payments only, and a \`contact_id\` naming anyone else answers 400 \`buyer_mismatch\`.`)
  .alias("payments-list")
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. Anything else is refused with 400.`)
  .option(`--cart-id <cart-id>`, `The cart a payment pays for. Indexed.`)
  .option(`--contact-id <contact-id>`, `The paying customer contact. Indexed.`)
  .option(`--order-id <order-id>`, `The order a payment is for, as the orders app knows it. Indexed — this is how an order finds what has been paid against it.`)
  .option(`--organization-id <organization-id>`, `The buyer's organization, projected from the order when the payment was created. Indexed — one customer's payments across every order.`)
  .option(`--status <status>`, `Restrict to one lifecycle state. Indexed.`)
  .option(`--order-ref <order-ref>`, `Exact external order reference.`)
  .option(`--method-code <method-code>`, `Exact code of the method the payment was made with.`)
  .option(`--kind <kind>`, `Restrict to self-managed or PSP-backed payments.`)
  .option(`--provider <provider>`, `Exact PSP code.`)
  .option(`--dunning-stage <dunning-stage>`, `Restrict to one dunning stage — what the daily scan wrote.`)
  .option(`--idempotency-key <idempotency-key>`, `Exact idempotency key. Unique per tenant, so this answers at most one row.`)
  .option(`--external-id <external-id>`, `Exact key of the system that booked the payment — the ERP's document number, not the provider's own transaction id. This is the reconciliation lookup. Not unique: a payment cannot be updated here, so several rows may legitimately carry one key, and this may answer more than one.`)
  .option(`--reference <reference>`, `Exact reference — what the payment is called by: the provider transaction id, else the external id, else the order reference, else the method code. Indexed; the same value other apps' payment pickers show.`)
  .option(`--source-synced-at <source-synced-at>`, `Exact instant a payment was last confirmed against its source. The index behind it is what makes a delta run cheap, and a delta run SORTS (\`?order=source_synced_at.desc\`) rather than naming one instant — \`external_refs\` and \`source_data\` carry no parameter at all, because such a column is compared as a whole document.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, cartId, contactId, orderId, organizationId, status, orderRef, methodCode, kind, provider, dunningStage, idempotencyKey, externalId, reference, sourceSyncedAt, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/payments";
        const _query: QueryPair[] = [];
        if (limit !== undefined) {
          appendQuery(_query, "limit", limit, "form", true, false);
        }
        if (offset !== undefined) {
          appendQuery(_query, "offset", offset, "form", true, false);
        }
        if (order !== undefined) {
          appendQuery(_query, "order", order, "form", true, false);
        }
        if (cartId !== undefined) {
          appendQuery(_query, "cart_id", cartId, "form", true, false);
        }
        if (contactId !== undefined) {
          appendQuery(_query, "contact_id", contactId, "form", true, false);
        }
        if (orderId !== undefined) {
          appendQuery(_query, "order_id", orderId, "form", true, false);
        }
        if (organizationId !== undefined) {
          appendQuery(_query, "organization_id", organizationId, "form", true, false);
        }
        if (status !== undefined) {
          appendQuery(_query, "status", status, "form", true, false);
        }
        if (orderRef !== undefined) {
          appendQuery(_query, "order_ref", orderRef, "form", true, false);
        }
        if (methodCode !== undefined) {
          appendQuery(_query, "method_code", methodCode, "form", true, false);
        }
        if (kind !== undefined) {
          appendQuery(_query, "kind", kind, "form", true, false);
        }
        if (provider !== undefined) {
          appendQuery(_query, "provider", provider, "form", true, false);
        }
        if (dunningStage !== undefined) {
          appendQuery(_query, "dunning_stage", dunningStage, "form", true, false);
        }
        if (idempotencyKey !== undefined) {
          appendQuery(_query, "idempotency_key", idempotencyKey, "form", true, false);
        }
        if (externalId !== undefined) {
          appendQuery(_query, "external_id", externalId, "form", true, false);
        }
        if (reference !== undefined) {
          appendQuery(_query, "reference", reference, "form", true, false);
        }
        if (sourceSyncedAt !== undefined) {
          appendQuery(_query, "source_synced_at", sourceSyncedAt, "form", true, false);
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
registerPromptSpecs(paymentsLedger.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "amount", option: "--amount <amount>", name: "amount", description: "What the provider is asked to authorize, in `currency`. 0 is legal (a free order) and negative is refused by the handler and by the CHECK behind it. `fee_amount` is recorded beside this and is NOT added to it — a checkout that charges its payment surcharge sends a total that already includes it.", type: "number", required: true },
  { key: "methodCode", option: "--method-code <method-code>", name: "method_code", description: "The `code` of the payment method this payment was made with, copied at creation. Deliberately a code and not a foreign key: the ledger records what happened and has to outlive the configuration it happened under. It must name a method this tenant has configured; eligibility for the buyer context below is re-checked here, whatever the checkout showed.", type: "string", required: true },
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "The cart this payment pays for. Not a foreign key: the payment is a record of what happened and outlives the cart. Indexed, so it is the cheap way to find the payment behind a checkout.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The paying customer contact. Not a foreign key — a payment must survive a contact being merged or erased. Indexed.", type: "string", required: false },
  { key: "country", option: "--country <country>", name: "country", description: "The buyer's ISO 3166-1 alpha-2 country code, for the eligibility check. A method restricted to countries is refused with 422 without it.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "ISO 4217 code the amount and the fee are in. The database bounds the length at three characters and nothing else, so lower case is stored as written. Defaults to EUR.", type: "string", required: false },
  { key: "customer", option: "--customer <customer>", name: "customer", description: "Who pays, for a provider that asks for it (Novalnet does): handed over with the payment and stored nowhere. Every field optional. A complete `billing` lets the provider's payment page skip its own address form.", type: "object", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The key this payment has in the system that BOOKED it — the ERP's own document number for the receipt. A different thing from `psp_payment_id`, which is the provider's own transaction id: one payment is known to two systems and this is the merchant's side of that pair, which is what makes a reconciliation run possible at all. Free text, nullable, and deliberately NOT unique — a payment cannot be updated here, so there is no upsert for a uniqueness rule to serve, and an import that must not book twice sends its key as `idempotency_key` too and gets the same payment back with 200. null for a payment a checkout made, which is the ordinary case.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this payment, keyed by system name — a second ERP, a bank statement reference, a dunning platform. `external_id` is the leading system and `psp_payment_id` is the provider's own; this is the rest. Free jsonb: the database constrains neither the keys nor the values. Not a query parameter — such a column is compared as a WHOLE document, so a filter over part of one is refused rather than answered.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "idempotency_key", description: "The caller's own key for this creation attempt. Sending it again answers the SAME payment with 200 instead of creating a second one — which is what makes a retried checkout safe. Unique per tenant, so a filter on it answers at most one row. The replay answers 200, not 201.", type: "string", required: false },
  { key: "instrument", option: "--instrument <instrument>", name: "instrument", description: "What the buyer pays with, handed to the provider for this one call and written nowhere. A typed instrument is `{ type: '<connector>_<kind>', …fields }` — a type opening with a catalog code and an underscore; any other `type` (`{ type: 'card', token }`) is an untyped token as before — produced by the provider's own card field in the browser: `{ type: 'novalnet_card', pan_hash, unique_id }` from Novalnet's card iframe. The untyped `{ token }` (or the top-level `token`) is a provider token such as Stripe's `pm_…`. No instrument at a connector with a payment page sends the buyer there (`requires_action`, redirect). A connector refuses what it does not take with 422 `instrument_not_accepted` — Novalnet takes no card data and no plain token, only its card field's reference.", type: "object", required: false },
  { key: "language", option: "--language <language>", name: "language", description: "The language the provider's payment page speaks to the buyer, as a two-letter code. German when absent.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form data to keep on the payment. Merged with the keys this app writes itself (`provider_method`, `return_url`, later the cancel/refund reasons), which win on a collision.", type: "object", required: false },
  { key: "orderId", option: "--order-id <order-id>", name: "order_id", description: "The order this payment is for, as the orders app knows it (its uuid). Optional. When it is sent, the payment is checked against the order before anything is written: its currency must be the order's (409 `currency_mismatch`), and together with every payment of the order that is created, requires_action, authorized or captured it must not exceed the order's `grand_total` (409 `amount_exceeds_order`) — several payments per order are fine. A `cancelled` order takes no payment (409 `order_not_payable`); every other order status passes. An order that does not exist is 400 `unknown_order`; an orders app that cannot be asked is 502 `orders_unavailable` and nothing is created. On a buyer's own call the order must be the buyer's (400 `buyer_mismatch`). Left out, the payment is accepted unchecked, as before 1.0 — a purchase under approval has no order yet.", type: "string", required: false },
  { key: "orderRef", option: "--order-ref <order-ref>", name: "order_ref", description: "The external order reference the checkout wrote onto the payment. It is what POST /payments/orders/{order_ref}/capture resolves and the fallback key a PSP webhook is matched on when it carries no transaction id — so an integration that leaves it null gives up both. Free text with no uniqueness: several payments may share one reference. When a payment is created without `order_id`, a reference that names exactly one order of the tenant — its id or its number — in the payment's currency, with a total the payment fits into, links the payment to that order (`order_id`, `organization_id`); one that does not, or an orders app that does not answer within three seconds, leaves the payment unlinked and is never a refusal.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The buyer's organization, checked and not stored (RAD-512): the payment is refused with 403 `method_not_allowed_for_organization` when the organization's non-empty `allowed_payment_methods` does not list `method_code`. The organization of the order the payment names is checked the same way whether or not this is sent, and it is the one the payment records. An organization the customers app does not know is 400 `unknown_organization`; a customers app that cannot be asked is 503 `organization_lookup_failed`. A method limited to customer `segments` (RAD-518) needs every organization the payment is for — this one and the order's — to be a member of one of them, and one at all: otherwise 403 `method_not_allowed_for_segment`. Not a uuid: 400 `invalid_value`.", type: "string", required: false },
  { key: "returnUrl", option: "--return-url <return-url>", name: "return_url", description: "Where the PSP sends the buyer back after a redirect or a 3-D Secure challenge. Kept in `metadata.return_url` and handed to the driver — a PSP method that needs a redirect and has none leaves the buyer stranded at the provider.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said about this payment, kept as it said it. `system` names it, `etag` is the token an `If-Match` write-back has to hand back — there is nowhere else to keep it between two runs — and `raw` holds the source fields this app does not model, so they survive a round trip instead of being lost. Free jsonb; nothing here is read by this app.", type: "object", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this payment was last confirmed against the system that booked it. What a delta run asks for changes since, and what tells an operator a feed has gone quiet — a capture or a refund does not touch it, because it says when the SOURCE was last seen and not when the row moved. Indexed, and null for a payment no source owns.", type: "string", required: false },
  { key: "idempotencyKeyHeader", option: "--idempotency-key-header <idempotency-key-header>", name: "Idempotency-Key_header", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
paymentsLedger
  .command(`create`)
  .description(`The checkout's write: it opens the ledger row and takes it as far as the named method allows, in one call. A create cannot omit \`method_code\` and \`amount\`; every other column is optional or defaulted by the database. Nothing else about the money is the caller's to choose: \`kind\`, \`provider\` and \`fee_amount\` are read off the method that \`method_code\` names, so a caller can neither pick an acquirer nor discount its own fee. \`amount: 0\` is legal (free orders); negative is 400. Eligibility is enforced HERE and not only in the checkout UI — the same country and order-value rules POST /payments/methods/eligible applies answer 422 if the method does not apply to this buyer, and a method the buyer's organization may not use — the organization \`organization_id\` names or the one the order belongs to — answers 403 \`method_not_allowed_for_organization\` before anything is written or any provider is asked (RAD-512; \`details\` names the method, the organization and whether it came from the body or the order). A method limited to customer \`segments\` (RAD-518) answers 403 \`method_not_allowed_for_segment\` when the payment is for no organization at all, or for one that is a member of none of them (\`details\` names the method, its segments, the organization and its source). Both checks fail closed: a customers app that cannot be asked is 503 \`organization_lookup_failed\` and nothing is created, so an outage never lifts a restriction. What comes back depends on the method: a self-managed one (invoice, prepayment) is \`authorized\` at once with the dunning clock already started, and a PSP one is \`captured\` or \`authorized\`, or \`requires_action\` with \`next_action\` — the instruction the storefront must carry out, typically a redirect, set at that status and at no other. Send an \`idempotency_key\` and a repeat of the same call answers 200 with the payment that key already named, unchanged and not re-authorized; the same key with another method, amount or currency is 409 \`idempotency_key_reused\`. On a buyer's own call — the gateway resolved a contact — only the checkout's routes answer (eligibility, creating and confirming a payment, the buyer's own payments, vocabularies, catalog, logos); every other route answers 403 \`buyer_not_permitted\`. What is never stored: the \`instrument\`, \`token\` or \`card\` is handed to the driver in-process and no token or PAN is written to the row.`)
  .alias("payments-create")
  .option(`--amount <amount>`, `What the provider is asked to authorize, in \`currency\`. 0 is legal (a free order) and negative is refused by the handler and by the CHECK behind it. \`fee_amount\` is recorded beside this and is NOT added to it — a checkout that charges its payment surcharge sends a total that already includes it.`, parseNumber)
  .option(`--method-code <method-code>`, `The \`code\` of the payment method this payment was made with, copied at creation. Deliberately a code and not a foreign key: the ledger records what happened and has to outlive the configuration it happened under. It must name a method this tenant has configured; eligibility for the buyer context below is re-checked here, whatever the checkout showed.`)
  .option(`--cart-id <cart-id>`, `The cart this payment pays for. Not a foreign key: the payment is a record of what happened and outlives the cart. Indexed, so it is the cheap way to find the payment behind a checkout.`)
  .option(`--contact-id <contact-id>`, `The paying customer contact. Not a foreign key — a payment must survive a contact being merged or erased. Indexed.`)
  .option(`--country <country>`, `The buyer's ISO 3166-1 alpha-2 country code, for the eligibility check. A method restricted to countries is refused with 422 without it.`)
  .option(`--currency <currency>`, `ISO 4217 code the amount and the fee are in. The database bounds the length at three characters and nothing else, so lower case is stored as written. Defaults to EUR.`)
  .option(`--customer <customer>`, `Who pays, for a provider that asks for it (Novalnet does): handed over with the payment and stored nowhere. Every field optional. A complete \`billing\` lets the provider's payment page skip its own address form.`)
  .option(`--external-id <external-id>`, `The key this payment has in the system that BOOKED it — the ERP's own document number for the receipt. A different thing from \`psp_payment_id\`, which is the provider's own transaction id: one payment is known to two systems and this is the merchant's side of that pair, which is what makes a reconciliation run possible at all. Free text, nullable, and deliberately NOT unique — a payment cannot be updated here, so there is no upsert for a uniqueness rule to serve, and an import that must not book twice sends its key as \`idempotency_key\` too and gets the same payment back with 200. null for a payment a checkout made, which is the ordinary case.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this payment, keyed by system name — a second ERP, a bank statement reference, a dunning platform. \`external_id\` is the leading system and \`psp_payment_id\` is the provider's own; this is the rest. Free jsonb: the database constrains neither the keys nor the values. Not a query parameter — such a column is compared as a WHOLE document, so a filter over part of one is refused rather than answered.`)
  .option(`--idempotency-key <idempotency-key>`, `The caller's own key for this creation attempt. Sending it again answers the SAME payment with 200 instead of creating a second one — which is what makes a retried checkout safe. Unique per tenant, so a filter on it answers at most one row. The replay answers 200, not 201.`)
  .option(`--instrument <instrument>`, `What the buyer pays with, handed to the provider for this one call and written nowhere. A typed instrument is \`{ type: '<connector>_<kind>', …fields }\` — a type opening with a catalog code and an underscore; any other \`type\` (\`{ type: 'card', token }\`) is an untyped token as before — produced by the provider's own card field in the browser: \`{ type: 'novalnet_card', pan_hash, unique_id }\` from Novalnet's card iframe. The untyped \`{ token }\` (or the top-level \`token\`) is a provider token such as Stripe's \`pm_…\`. No instrument at a connector with a payment page sends the buyer there (\`requires_action\`, redirect). A connector refuses what it does not take with 422 \`instrument_not_accepted\` — Novalnet takes no card data and no plain token, only its card field's reference.`)
  .option(`--language <language>`, `The language the provider's payment page speaks to the buyer, as a two-letter code. German when absent.`)
  .option(`--metadata <metadata>`, `Free-form data to keep on the payment. Merged with the keys this app writes itself (\`provider_method\`, \`return_url\`, later the cancel/refund reasons), which win on a collision.`)
  .option(`--order-id <order-id>`, `The order this payment is for, as the orders app knows it (its uuid). Optional. When it is sent, the payment is checked against the order before anything is written: its currency must be the order's (409 \`currency_mismatch\`), and together with every payment of the order that is created, requires_action, authorized or captured it must not exceed the order's \`grand_total\` (409 \`amount_exceeds_order\`) — several payments per order are fine. A \`cancelled\` order takes no payment (409 \`order_not_payable\`); every other order status passes. An order that does not exist is 400 \`unknown_order\`; an orders app that cannot be asked is 502 \`orders_unavailable\` and nothing is created. On a buyer's own call the order must be the buyer's (400 \`buyer_mismatch\`). Left out, the payment is accepted unchecked, as before 1.0 — a purchase under approval has no order yet.`)
  .option(`--order-ref <order-ref>`, `The external order reference the checkout wrote onto the payment. It is what POST /payments/orders/{order_ref}/capture resolves and the fallback key a PSP webhook is matched on when it carries no transaction id — so an integration that leaves it null gives up both. Free text with no uniqueness: several payments may share one reference. When a payment is created without \`order_id\`, a reference that names exactly one order of the tenant — its id or its number — in the payment's currency, with a total the payment fits into, links the payment to that order (\`order_id\`, \`organization_id\`); one that does not, or an orders app that does not answer within three seconds, leaves the payment unlinked and is never a refusal.`)
  .option(`--organization-id <organization-id>`, `The buyer's organization, checked and not stored (RAD-512): the payment is refused with 403 \`method_not_allowed_for_organization\` when the organization's non-empty \`allowed_payment_methods\` does not list \`method_code\`. The organization of the order the payment names is checked the same way whether or not this is sent, and it is the one the payment records. An organization the customers app does not know is 400 \`unknown_organization\`; a customers app that cannot be asked is 503 \`organization_lookup_failed\`. A method limited to customer \`segments\` (RAD-518) needs every organization the payment is for — this one and the order's — to be a member of one of them, and one at all: otherwise 403 \`method_not_allowed_for_segment\`. Not a uuid: 400 \`invalid_value\`.`)
  .option(`--return-url <return-url>`, `Where the PSP sends the buyer back after a redirect or a 3-D Secure challenge. Kept in \`metadata.return_url\` and handed to the driver — a PSP method that needs a redirect and has none leaves the buyer stranded at the provider.`)
  .option(`--source-data <source-data>`, `What the source said about this payment, kept as it said it. \`system\` names it, \`etag\` is the token an \`If-Match\` write-back has to hand back — there is nowhere else to keep it between two runs — and \`raw\` holds the source fields this app does not model, so they survive a round trip instead of being lost. Free jsonb; nothing here is read by this app.`)
  .option(`--source-synced-at <source-synced-at>`, `When this payment was last confirmed against the system that booked it. What a delta run asks for changes since, and what tells an operator a feed has gone quiet — a capture or a refund does not touch it, because it says when the SOURCE was last seen and not when the row moved. Indexed, and null for a payment no source owns.`)
  .option(`--idempotency-key-header <idempotency-key-header>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { amount, methodCode, cartId, contactId, country, currency, customer, externalId, externalRefs, idempotencyKey, instrument, language, metadata, orderId, orderRef, organizationId, returnUrl, sourceData, sourceSyncedAt, idempotencyKeyHeader } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/payments";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (amount !== undefined) {
          _payload["amount"] = amount;
        }
        if (cartId !== undefined) {
          _payload["cart_id"] = cartId;
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (country !== undefined) {
          _payload["country"] = country;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (customer !== undefined) {
          _payload["customer"] = resolveBodyParam(customer);
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (idempotencyKey !== undefined) {
          _payload["idempotency_key"] = idempotencyKey;
        }
        if (instrument !== undefined) {
          _payload["instrument"] = resolveBodyParam(instrument);
        }
        if (language !== undefined) {
          _payload["language"] = language;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (methodCode !== undefined) {
          _payload["method_code"] = methodCode;
        }
        if (orderId !== undefined) {
          _payload["order_id"] = orderId;
        }
        if (orderRef !== undefined) {
          _payload["order_ref"] = orderRef;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (returnUrl !== undefined) {
          _payload["return_url"] = returnUrl;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        if (idempotencyKeyHeader !== undefined) {
          _headers["Idempotency-Key"] = simpleValue(idempotencyKeyHeader, false, false);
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
registerPromptSpecs(paymentsLedger.commands.at(-1)!, createSpecs, { method: "post" });
const dunningScanSpecs: PromptSpec[] = [
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
paymentsLedger
  .command(`dunning-scan`)
  .description(`Classifies every unpaid self-managed payment (invoice, prepayment) as on time / reminder due / overdue from payment_reminder_after_days and overdue_after_days, writes the stage and the next due date, and reports PSP payments still waiting on a callback longer than webhook_stale_after_minutes. Pure function of each payment's age, so it is idempotent — it also runs daily as the 'dunning-scan' schedule. It classifies and does not send: a stage change emits payment.updated, and what a reminder looks like is the merchant's workflow.`)
  .alias("payments-dunning-scan")
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { idempotencyKey } = await promptForMissing(
          _options,
          dunningScanSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/payments\/dunning\/scan";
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
registerPromptSpecs(paymentsLedger.commands.at(-1)!, dunningScanSpecs, { method: "post" });
const errorsRedactSpecs: PromptSpec[] = [
  { key: "apply", option: "--apply <apply>", name: "apply", description: "Write the reclassified values. Defaults to false, which reports what WOULD change and touches nothing.", type: "boolean", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "How many payments to scan, oldest first. Defaults to 500, capped at 5000 — a tenant with more pre-taxonomy rows needs several runs, and re-running is free.", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
paymentsLedger
  .command(`errors-redact`)
  .description(`Rows written before the failure taxonomy still store the provider's/runtime's raw text in error_message. API responses never repeat it (the read path projects), but the column is also read directly through Baseline, so it needs rewriting once per tenant. Dry-run by default — reports what it would touch and changes nothing until apply:true. Idempotent: rows already carrying a taxonomy message are skipped.`)
  .alias("payments-errors-redact")
  .option(
    `--apply [value]`,
    `Write the reclassified values. Defaults to false, which reports what WOULD change and touches nothing.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--limit <limit>`, `How many payments to scan, oldest first. Defaults to 500, capped at 5000 — a tenant with more pre-taxonomy rows needs several runs, and re-running is free.`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { apply, limit, idempotencyKey } = await promptForMissing(
          _options,
          errorsRedactSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/payments\/errors\/redact";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (apply !== undefined) {
          _payload["apply"] = apply;
        }
        if (limit !== undefined) {
          _payload["limit"] = limit;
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
registerPromptSpecs(paymentsLedger.commands.at(-1)!, errorsRedactSpecs, { method: "post" });
const ordersRelinkSpecs: PromptSpec[] = [
  { key: "after", option: "--after <after>", name: "after", description: "Continue after this creation time — the `next` a previous run answered. Left out, the scan starts at the oldest payment.", type: "string", required: false },
  { key: "apply", option: "--apply <apply>", name: "apply", description: "Write the links. Defaults to false, which reports what WOULD be linked and touches nothing.", type: "boolean", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "How many payments without an organization to scan, oldest first. Defaults to 100, capped at 500.", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
paymentsLedger
  .command(`orders-relink`)
  .description(`Resolves the \`order_ref\` of payments that name no \`order_id\` to the order it names — by id when it is one, otherwise by number through the orders app — and writes \`order_id\` and the order's \`organization_id\`, nothing else. A payment that already names its order but no organization gets the order's organization. A match is linked only when it can have been this payment's order: the same currency, an amount within the order's total, and an order no younger than the payment — a number a later order reuses is reported, never linked. It is the same resolution creating a payment now runs, for payments written before it did. Dry-run by default — reports what it would link and changes nothing until apply:true. Oldest first, \`limit\` rows a run; \`after\` continues from the \`next\` of the previous run. Idempotent: a linked payment is no longer scanned. An orders app that cannot be asked answers 502 \`orders_unavailable\` and the run stops where it was.`)
  .alias("payments-orders-relink")
  .option(`--after <after>`, `Continue after this creation time — the \`next\` a previous run answered. Left out, the scan starts at the oldest payment.`)
  .option(
    `--apply [value]`,
    `Write the links. Defaults to false, which reports what WOULD be linked and touches nothing.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--limit <limit>`, `How many payments without an organization to scan, oldest first. Defaults to 100, capped at 500.`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { after, apply, limit, idempotencyKey } = await promptForMissing(
          _options,
          ordersRelinkSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/payments\/orders\/relink";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (after !== undefined) {
          _payload["after"] = after;
        }
        if (apply !== undefined) {
          _payload["apply"] = apply;
        }
        if (limit !== undefined) {
          _payload["limit"] = limit;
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
registerPromptSpecs(paymentsLedger.commands.at(-1)!, ordersRelinkSpecs, { method: "post" });
const ordersCaptureSpecs: PromptSpec[] = [
  { key: "orderRef", option: "--order-ref <order-ref>", name: "order_ref", description: "The external order reference the checkout wrote onto the payment, trimmed before it is resolved. Free text — the example is an invented shape, not a reference any tenant holds, and one no payment carries answers 404.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
paymentsLedger
  .command(`orders-capture`)
  .description(`This is the hook the tenant's \`auto_capture_policy: 'on_ship'\` was written for: fulfilment knows the order it shipped and not the payment ids behind it, so the shipment calls this one route with the reference it already holds and the money for that order is collected in a single request. Resolves payments by their order_ref (the same key the PSP webhooks fall back to), captures every authorized one and reports the rest instead of failing — an order whose payment was already captured is a successful no-op, and a provider that refuses one payment lands in \`skipped\` rather than failing the call. Note that payments.order_ref is nullable with no foreign key: this route is exactly as good as the reference the checkout writes onto the payment.`)
  .alias("payments-orders-capture")
  .option(`--order-ref <order-ref>`, `The external order reference the checkout wrote onto the payment, trimmed before it is resolved. Free text — the example is an invented shape, not a reference any tenant holds, and one no payment carries answers 404.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { orderRef, idempotencyKey } = await promptForMissing(
          _options,
          ordersCaptureSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/payments\/orders\/{order_ref}\/capture".replace("{order_ref}", encodeURIComponent(simpleValue(orderRef, false, false)));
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
registerPromptSpecs(paymentsLedger.commands.at(-1)!, ordersCaptureSpecs, { method: "post" });
const vocabulariesListSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
paymentsLedger
  .command(`vocabularies-list`)
  .description(`The enums this app owns, four of them: statuses, method kinds, fee types and dunning stages. This is the index and carries a name and a title per set and nothing more — the values themselves, with their labels and badge tones, are one call further down at GET /payments/vocabularies/{name}, so a client that only needs to know which sets exist does not pay for all of them. Values come out of the CHECK constraints, so what is served is what the database enforces — a client renders a status this app adds without a release of its own.`)
  .alias("payments-vocabularies-list")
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
          vocabulariesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/payments\/vocabularies";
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
registerPromptSpecs(paymentsLedger.commands.at(-1)!, vocabulariesListSpecs, { method: "get" });
const vocabulariesGetSpecs: PromptSpec[] = [
  { key: "name", option: "--name <name>", name: "name", description: "Which vocabulary to read. The set is closed: GET /payments/vocabularies lists exactly these.", type: "string", required: true, enum: ["checkout-modes","connection-states","dunning-stages","fee-types","method-kinds","provider-methods","providers","statuses"], resource: { listPath: "/payments/vocabularies", hasLimit: false } },
];
paymentsLedger
  .command(`vocabularies-get`)
  .description(`One set in full: every value it permits, the label to show for each and the badge tone to render it in, which is what a client needs to draw a status chip without hard-coding this app's enums. The value set is parsed out of the CHECK constraint in schema.json, so what is served IS what the database enforces. Labels are curated on top and can only add words and colour — a permitted value nobody labelled still appears, titled from its own key, which is why \`title\` and \`description\` are a locale map on a labelled value and a plain string on an unlabelled one.`)
  .alias("payments-vocabularies-get")
  .option(`--name <name>`, `Which vocabulary to read. The set is closed: GET /payments/vocabularies lists exactly these.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { name } = await promptForMissing(
          _options,
          vocabulariesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/payments\/vocabularies\/{name}".replace("{name}", encodeURIComponent(simpleValue(name, false, false)));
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
registerPromptSpecs(paymentsLedger.commands.at(-1)!, vocabulariesGetSpecs, { method: "get" });
const webhooksIngestSpecs: PromptSpec[] = [
  { key: "provider", option: "--provider <provider>", name: "provider", description: "The catalog provider code whose callback shape to normalize. Anything the normalizer does not recognise is read as the generic {event, psp_payment_id?, order_ref?, error?} envelope rather than refused.", type: "string", required: true },
  { key: "id", option: "--id <id>", name: "id", description: "The dispatcher's delivery id. Echoed back as `delivery_id` so a delivery and what the ledger did can be correlated.", type: "object", required: false },
  { key: "receivedAt", option: "--received-at <received-at>", name: "received_at", description: "When the ingress received the callback. A Stripe signature must lie within 300 seconds of it — of the receipt, not of the delivery, so a retry or a redelivery later is still genuine.", type: "object", required: false },
  { key: "request", option: "--request <request>", name: "request", description: "The captured HTTP request as the PSP sent it.", type: "object", required: false },
  { key: "verified", option: "--verified <verified>", name: "verified", description: "Whether the ingress verified the callback at the edge. `true` is taken on the edge's word. Anything else — the payments endpoint runs the edge profile `none`, so its envelopes always say `false` — is verified by this app per provider (`webhook_verification`): a callback it cannot verify is refused with 422 `webhook_unverified`.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
paymentsLedger
  .command(`webhooks-ingest`)
  .description(`The sink a PSP callback ends up in, and an inbound ingress endpoint in the sense of ADR-0066: the provider never posts here directly, it posts to webhooks.revenexx.com, which verifies and captures the delivery and dispatches its envelope to this route through the gateway. That indirection is also what makes this the one override point for PSP callback handling — everything a callback does to the ledger happens here and nowhere else, so a deployment that needs a provider's callbacks normalized differently replaces this operation instead of touching the lifecycle routes. Consumes the dispatch envelope from webhooks.revenexx.com: normalizes the provider callback (stripe payment intents, PayPal events, the payment SDK's reading of the provider's own shape + a generic shape), resolves the payment by psp_payment_id or order_ref and moves the ledger. An envelope the edge did not verify is verified here, per the provider's \`webhook_verification\`: the payment SDK checks the provider's signature (prism), the app checks Stripe's signature header or asks PayPal's verify API, or — for a provider whose callback cannot be verified but whose payment can be read back — only the payment id is taken and the status is fetched from the provider (refetch); PayPal or the provider not answering is a 502 the dispatcher retries. Facts only move forward — provider retries and redeliveries are idempotent no-ops; a callback nobody verified is refused.`)
  .alias("payments-webhooks-ingest")
  .option(`--provider <provider>`, `The catalog provider code whose callback shape to normalize. Anything the normalizer does not recognise is read as the generic {event, psp_payment_id?, order_ref?, error?} envelope rather than refused.`)
  .option(`--id <id>`, `The dispatcher's delivery id. Echoed back as \`delivery_id\` so a delivery and what the ledger did can be correlated.`)
  .option(`--received-at <received-at>`, `When the ingress received the callback. A Stripe signature must lie within 300 seconds of it — of the receipt, not of the delivery, so a retry or a redelivery later is still genuine.`)
  .option(`--request <request>`, `The captured HTTP request as the PSP sent it.`)
  .option(`--verified <verified>`, `Whether the ingress verified the callback at the edge. \`true\` is taken on the edge's word. Anything else — the payments endpoint runs the edge profile \`none\`, so its envelopes always say \`false\` — is verified by this app per provider (\`webhook_verification\`): a callback it cannot verify is refused with 422 \`webhook_unverified\`.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { provider, id, receivedAt, request, verified, idempotencyKey } = await promptForMissing(
          _options,
          webhooksIngestSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/payments\/webhooks\/{provider}".replace("{provider}", encodeURIComponent(simpleValue(provider, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (id !== undefined) {
          _payload["id"] = resolveLooseParam(id);
        }
        if (receivedAt !== undefined) {
          _payload["received_at"] = resolveLooseParam(receivedAt);
        }
        if (request !== undefined) {
          _payload["request"] = resolveBodyParam(request);
        }
        if (verified !== undefined) {
          _payload["verified"] = resolveLooseParam(verified);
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
registerPromptSpecs(paymentsLedger.commands.at(-1)!, webhooksIngestSpecs, { method: "post" });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The payment. A uuid — the data plane casts this segment and answers 400, not 404, for anything else.", type: "string", required: true, resource: { listPath: "/payments", hasLimit: true } },
];
paymentsLedger
  .command(`get`)
  .description(`One ledger row in full: the amount and the fee that were computed at creation, the method code and PSP it was made through, where it stands in the lifecycle, the timestamp of each transition it has been through (\`authorized_at\`, \`captured_at\`, \`failed_at\`, \`refunded_at\`), the dunning columns the daily scan maintains and, while the buyer still has something to do, \`next_action\`. This is the call to poll after sending a buyer to a PSP redirect. Two things it does not do: \`error_message\` is answered from the failure taxonomy and never carries the provider's or the runtime's own words, and there is no route that resolves a payment by \`order_ref\` — that column is nullable and not unique, so it is a filter on the list (\`GET /payments?order_ref=…\`) which may legitimately answer several rows. On a buyer's own call a payment of another contact answers 404.`)
  .alias("payments-get")
  .option(`--id <id>`, `The payment. A uuid — the data plane casts this segment and answers 400, not 404, for anything else.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/payments\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(paymentsLedger.commands.at(-1)!, getSpecs, { method: "get" });
const cancelSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The payment. A uuid — the data plane casts this segment and answers 400, not 404, for anything else.", type: "string", required: true, resource: { listPath: "/payments", hasLimit: true } },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "The operator's own words for why. Kept on the payment (`metadata.cancel_reason` / `metadata.refund_reason`) AND handed to the provider's own cancellation or refund reason field, so it is readable in the PSP's dashboard too. Trimmed and cut at 500 characters.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
paymentsLedger
  .command(`cancel`)
  .description(`Drops the claim before any money has been taken — the abandoned basket, the buyer who never came back from the redirect, the invoice an operator writes off. It is the only transition that starts from three statuses rather than one, because everything short of captured can still be released. A captured payment is not cancellable at all: that is a refund, and the lattice answers 400 rather than pretending. Unlike capture and refund this transition has no time window — the merchant's \`capture_expiry_days\` and \`refund_window_days\` do not apply, so a stale authorization can always be released even once it is too old to collect. On a PSP payment the provider is called and the \`reason\` in the body is passed to it, so it reaches the PSP's own cancellation-reason field as well as being stored under \`metadata.cancel_reason\`. Cancelling stops the dunning clock: the stage goes back to \`none\` and the due date is cleared.`)
  .alias("payments-cancel")
  .option(`--id <id>`, `The payment. A uuid — the data plane casts this segment and answers 400, not 404, for anything else.`)
  .option(`--reason <reason>`, `The operator's own words for why. Kept on the payment (\`metadata.cancel_reason\` / \`metadata.refund_reason\`) AND handed to the provider's own cancellation or refund reason field, so it is readable in the PSP's dashboard too. Trimmed and cut at 500 characters.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, reason, idempotencyKey } = await promptForMissing(
          _options,
          cancelSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/payments\/{id}\/cancel".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(paymentsLedger.commands.at(-1)!, cancelSpecs, { method: "post" });
const captureSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The payment. A uuid — the data plane casts this segment and answers 400, not 404, for anything else.", type: "string", required: true, resource: { listPath: "/payments", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
paymentsLedger
  .command(`capture`)
  .description(`Collects money that is currently only reserved. It starts from \`authorized\` and from nothing else — under \`auto_capture_policy: 'immediate'\` a payment is captured in the same request that created it and never passes through here, so this is the route for the 'manual' and 'on_ship' policies, and POST /payments/orders/{order_ref}/capture is the same operation addressed by the order reference a warehouse actually holds. There is no request body and no amount: the ledger carries one amount and one status, so a capture is the whole authorization or nothing. On a self-managed payment it takes no PSP anywhere near it — it records that an invoice or a prepayment was paid, and stops the dunning clock. Refused with 422 once the authorization is older than the tenant's \`capture_expiry_days\` (the message carries both numbers), because an expired authorization is declined by the provider anyway and a 422 here is the cheap version of finding out later.`)
  .alias("payments-capture")
  .option(`--id <id>`, `The payment. A uuid — the data plane casts this segment and answers 400, not 404, for anything else.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          captureSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/payments\/{id}\/capture".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(paymentsLedger.commands.at(-1)!, captureSpecs, { method: "post" });
const confirmSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The payment. A uuid — the data plane casts this segment and answers 400, not 404, for anything else.", type: "string", required: true, resource: { listPath: "/payments", hasLimit: true } },
  { key: "returnParams", option: "--return-params <return-params>", name: "return_params", description: "Every query parameter the provider appended when it sent the buyer back, as received. The app checks what proves the return genuine (Novalnet: `checksum` over `tid`, `status` and the secret the app kept) and then reads the status from the provider itself — the parameters' own status is never believed. A failed return without a checksum moves nothing: the payment stays `requires_action` until the provider's callback or the page's expiry closes it.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
paymentsLedger
  .command(`confirm`)
  .description(`The other half of a redirect. POST /payments answered \`requires_action\` with a \`next_action\` the storefront carried out — a 3-D Secure step, a wallet approval, a bank login — and this is the call that asks the PSP how it went and writes the answer to the ledger. It starts from \`requires_action\` and from nothing else, so a payment that already came back authorized needs no confirm and the lattice answers 400 rather than repeating one — except a payment a checkout flow made, which answers as it stands (200). \`next_action\` is cleared by this call whatever the outcome. Where the tenant's \`auto_capture_policy\` is 'immediate' the money is taken straight after the authorization, in the same request, so a successful confirm can come back \`captured\` rather than \`authorized\`; a failed auto-capture does not fail the confirm, because a good authorization is worth more than a tidy status. On a buyer's own call a payment of another contact answers 404.`)
  .alias("payments-confirm")
  .option(`--id <id>`, `The payment. A uuid — the data plane casts this segment and answers 400, not 404, for anything else.`)
  .option(`--return-params <return-params>`, `Every query parameter the provider appended when it sent the buyer back, as received. The app checks what proves the return genuine (Novalnet: \`checksum\` over \`tid\`, \`status\` and the secret the app kept) and then reads the status from the provider itself — the parameters' own status is never believed. A failed return without a checksum moves nothing: the payment stays \`requires_action\` until the provider's callback or the page's expiry closes it.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, returnParams, idempotencyKey } = await promptForMissing(
          _options,
          confirmSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/payments\/{id}\/confirm".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (returnParams !== undefined) {
          _payload["return_params"] = resolveBodyParam(returnParams);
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
registerPromptSpecs(paymentsLedger.commands.at(-1)!, confirmSpecs, { method: "post" });
const refundSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The payment. A uuid — the data plane casts this segment and answers 400, not 404, for anything else.", type: "string", required: true, resource: { listPath: "/payments", hasLimit: true } },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "The operator's own words for why. Kept on the payment (`metadata.cancel_reason` / `metadata.refund_reason`) AND handed to the provider's own cancellation or refund reason field, so it is readable in the PSP's dashboard too. Trimmed and cut at 500 characters.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
paymentsLedger
  .command(`refund`)
  .description(`Gives captured money back. It starts from \`captured\` and from nothing else — money that was only authorized is cancelled, not refunded, and the lattice answers 400 rather than guessing which was meant. All or nothing: the ledger carries one amount and one status, so there is no partial refund and no second one to express — a refunded payment is refunded in full, and a repeat is a 400 because \`refunded\` is not a status a refund starts from. The \`reason\` in the body is handed to the driver in the same call, so it reaches the PSP's own refund-reason field rather than being a note only this database ever sees, and it is stored under \`metadata.refund_reason\`. On a self-managed payment nothing is sent anywhere: it records that the merchant paid the buyer back by their own means. Refused with 422 once the capture is older than the tenant's \`refund_window_days\` (the message carries both numbers) — past that the provider stops accepting a refund against the transaction and it has to be made by bank transfer.`)
  .alias("payments-refund")
  .option(`--id <id>`, `The payment. A uuid — the data plane casts this segment and answers 400, not 404, for anything else.`)
  .option(`--reason <reason>`, `The operator's own words for why. Kept on the payment (\`metadata.cancel_reason\` / \`metadata.refund_reason\`) AND handed to the provider's own cancellation or refund reason field, so it is readable in the PSP's dashboard too. Trimmed and cut at 500 characters.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, reason, idempotencyKey } = await promptForMissing(
          _options,
          refundSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/payments\/{id}\/refund".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(paymentsLedger.commands.at(-1)!, refundSpecs, { method: "post" });
