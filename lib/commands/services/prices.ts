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

export const prices = commandGroup("prices")
  .description(
    commandDescriptions["prices"] ??
      `Commerce Studio Prices App — product prices as PRICE LISTS with the full field repertoire: quantity tiers (Staffelpreise), per-entry validity windows (promo prices), currency per list, priorities and buyer scoping (contact, organization, channel — customer segments dock on later). Every list states whether its amounts are NET or GROSS, and a list that does not falls back to the tenant's declared basis instead of to a column default nobody chose; the resolve answer names which of the two decided. Rounding (decimals, mode, merchant price endings) is tenant policy, not a hardcoded wire scale. A missing price is a first-class state: the resolve call answers on_request instead of 0 — the storefront shows 'price on request', never €0. POST /prices/resolve is THE live price call and the designated override point: ERP-priced tenants replace exactly this one capability with a custom app via the gateway capability override while the configuration CRUD stays standard.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const checkSpecs: PromptSpec[] = [
  { key: "at", option: "--at <at>", name: "at", description: "The instant validity windows are read at. Absent is now.", type: "string", required: false },
  { key: "channelId", option: "--channel-id <channel-id>", name: "channel_id", description: "The channel the question is asked for.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The buying contact, if any.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "A currency to price in instead of the market's, upper-case ISO 4217.", type: "string", required: false },
  { key: "lang", option: "--lang <lang>", name: "lang", description: "The language of the texts in the answer.", type: "string", required: false, enum: ["de","en"] },
  { key: "market", option: "--market <market>", name: "market", description: "The market code. Absent is the active market of the request.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The buying organization, if any.", type: "string", required: false },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "The product. `product_id` or `sku` is required.", type: "string", required: false },
  { key: "quantity", option: "--quantity <quantity>", name: "quantity", description: "The quantity the tier is chosen for. Absent is 1.", type: "number", required: false },
  { key: "segmentCodes", option: "--segment-codes [segment-codes...]", name: "segment_codes", description: "Segments the buyer is in, as codes.", type: "array", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", description: "The SKU, matched exactly, for entries that carry no product id.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`check`)
  .description(`The answer to "what does this item cost this customer in this market, and why?" for one item: the price, the list that won, its tier, the reason it won, the line total, and every other list that would have priced the item with the reason it lost. The resolution is exactly the one \`POST /prices/resolve\` runs — same candidate lists, same groups, same tier rule, same tie-break — so the answer matches what the shop quotes.

Configuration, not a buyer route: it names lists a buyer must not learn about. The market is the one \`market\` names, else the active market of the request; a market other than the request's is read through its own market-scoped view. Texts (\`winning_list\`, \`tier\`, \`reason\`, \`why\`, \`summary\`) are German or English after \`lang\`, else the first Accept-Language tag, else German; the \`*_code\` fields beside them are stable. Segments are taken as stated in \`segment_codes\`, not looked up from the organization.`)
  .option(`--at <at>`, `The instant validity windows are read at. Absent is now.`)
  .option(`--channel-id <channel-id>`, `The channel the question is asked for.`)
  .option(`--contact-id <contact-id>`, `The buying contact, if any.`)
  .option(`--currency <currency>`, `A currency to price in instead of the market's, upper-case ISO 4217.`)
  .option(`--lang <lang>`, `The language of the texts in the answer.`)
  .option(`--market <market>`, `The market code. Absent is the active market of the request.`)
  .option(`--organization-id <organization-id>`, `The buying organization, if any.`)
  .option(`--product-id <product-id>`, `The product. \`product_id\` or \`sku\` is required.`)
  .option(`--quantity <quantity>`, `The quantity the tier is chosen for. Absent is 1.`, parseNumber)
  .option(`--segment-codes [segment-codes...]`, `Segments the buyer is in, as codes.`)
  .option(`--sku <sku>`, `The SKU, matched exactly, for entries that carry no product id.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { at, channelId, contactId, currency, lang, market, organizationId, productId, quantity, segmentCodes, sku, idempotencyKey } = await promptForMissing(
          _options,
          checkSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/check";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (at !== undefined) {
          _payload["at"] = at;
        }
        if (channelId !== undefined) {
          _payload["channel_id"] = channelId;
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (lang !== undefined) {
          _payload["lang"] = lang;
        }
        if (market !== undefined) {
          _payload["market"] = market;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (productId !== undefined) {
          _payload["product_id"] = productId;
        }
        if (quantity !== undefined) {
          _payload["quantity"] = quantity;
        }
        if (segmentCodes !== undefined) {
          _payload["segment_codes"] = segmentCodes;
        }
        if (sku !== undefined) {
          _payload["sku"] = sku;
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
registerPromptSpecs(prices.commands.at(-1)!, checkSpecs, { method: "post" });
const entryCreateSpecs: PromptSpec[] = [
  { key: "priceListId", option: "--price-list-id <price-list-id>", name: "price_list_id", description: "The price list this entry belongs to — its currency and tax basis are the ones the amount is quoted in.", type: "string", required: true },
  { key: "description", option: "--description <description>", name: "description", description: "The source’s own label for this price line — what a price book prints next to the amount. Free text, never read into a price, and not the LIST’s description.", type: "string", required: false },
  { key: "discountPercent", option: "--discount-percent <discount-percent>", name: "discount_percent", description: "The line discount the SOURCE stated, kept so a document can show it. NEVER APPLIED: unit_price is the authoritative amount and resolution never computes with this field. Import it as it arrived and subtract nothing.", type: "number", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form bag: whatever JSON object you write round-trips exactly, and this app never reads it. Its keys are yours.", type: "object", required: false },
  { key: "priceQuantity", option: "--price-quantity <price-quantity>", name: "price_quantity", description: "How many units unit_price is the price OF — 100 for a price per 100 m. Omit (null) for one, the ordinary case. A resolution divides unit_price by it to answer the price of one unit.", type: "number", required: false },
  { key: "priceQuantityUnit", option: "--price-quantity-unit <price-quantity-unit>", name: "price_quantity_unit", description: "The unit price_quantity counts in — NOT a duplicate of `unit`. A line can be priced per 100 kg for an article sold by the piece, and both come off the same source line. A resolution converts it into `unit` within one family — mass (mg, g, kg, t), length (mm, cm, dm, m, km), area (mm2, cm2, dm2, m2) and volume (ml, cl, dl, l, hl, cm3, dm3, m3), by symbol or UN/ECE code (KGM, MTR, LTR, …) — and answers an item whose two units no factor joins `on_request` with `unit_not_convertible`, never a wrong price.", type: "string", required: false },
  { key: "priceType", option: "--price-type <price-type>", name: "price_type", description: "Default 'standard'; 'on_request' is the explicit no-price marker — it STOPS resolution for this item on this list and answers \"price on request\" even where a cheaper list exists.", type: "string", required: false, enum: ["standard","on_request"] },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "The product this rung prices. An entry needs product_id or sku — the row CHECK enforces it.", type: "string", required: false },
  { key: "quantityMin", option: "--quantity-min <quantity-min>", name: "quantity_min", description: "Tier threshold (Staffelpreis): this price applies from this quantity upwards (default 1). The rungs of one item are the entries sharing its identity; the highest threshold at or below the requested quantity wins.", type: "number", required: false },
  { key: "referencePrice", option: "--reference-price <reference-price>", name: "reference_price", description: "The recommended retail price (RRP) the source stated for this line, on the same terms as unit_price (per price_quantity units, list currency, list tax basis). Never priced with: resolve answers it as the compare price with reason rrp when the compare_price_rrp setting is on and it is higher than the price. Below 0 is refused with 400 invalid_reference_price.", type: "number", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", description: "The article number this rung prices (alternative to product_id). Matched exactly on resolve — never normalised or case-folded.", type: "string", required: false },
  { key: "unit", option: "--unit <unit>", name: "unit", description: "Unit of measure the price is per — free text, neither validated nor converted here. A resolve call’s `quantity` is counted in it.", type: "string", required: false },
  { key: "unitPrice", option: "--unit-price <unit-price>", name: "unit_price", description: "The price of `price_quantity` units of `unit` (of ONE where it is null), in the LIST’s currency and on the LIST’s tax basis — a decimal amount in major units (19.90), never minor units/cents. Stored at 4 decimals and echoed back exactly as sent (default 0).", type: "number", required: false },
  { key: "validFrom", option: "--valid-from <valid-from>", name: "valid_from", description: "Start of this entry’s own validity (ISO 8601) — how a promo price is expressed: a second rung, live only for its window. null = open-ended.", type: "string", required: false },
  { key: "validUntil", option: "--valid-until <valid-until>", name: "valid_until", description: "End of this entry’s own validity; null = open-ended. Outside it the rung is skipped and the ladder resolves as if it were not there.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`entry-create`)
  .description(`The same add as \`POST /prices/lists/{list_id}/entries\`, with the list named in the body instead of the path — the address the Cockpit writes a new entry through, because a form knows the list as a field it filled in, not as part of a route. Every rule of the nested add applies unchanged: the product named for a SKU-only entry, the write rules, the trash check and the \`price_list.entries_changed\` event.

\`price_list_id\` is required and must name a list of this tenant; a list id nobody has answers 404 rather than attaching a price to nothing. The \`unit_price\` default of 0 warned about on the nested add applies here too.`)
  .option(`--price-list-id <price-list-id>`, `The price list this entry belongs to — its currency and tax basis are the ones the amount is quoted in.`)
  .option(`--description <description>`, `The source’s own label for this price line — what a price book prints next to the amount. Free text, never read into a price, and not the LIST’s description.`)
  .option(`--discount-percent <discount-percent>`, `The line discount the SOURCE stated, kept so a document can show it. NEVER APPLIED: unit_price is the authoritative amount and resolution never computes with this field. Import it as it arrived and subtract nothing.`, parseNumber)
  .option(`--metadata <metadata>`, `Free-form bag: whatever JSON object you write round-trips exactly, and this app never reads it. Its keys are yours.`)
  .option(`--price-quantity <price-quantity>`, `How many units unit_price is the price OF — 100 for a price per 100 m. Omit (null) for one, the ordinary case. A resolution divides unit_price by it to answer the price of one unit.`, parseNumber)
  .option(`--price-quantity-unit <price-quantity-unit>`, `The unit price_quantity counts in — NOT a duplicate of \`unit\`. A line can be priced per 100 kg for an article sold by the piece, and both come off the same source line. A resolution converts it into \`unit\` within one family — mass (mg, g, kg, t), length (mm, cm, dm, m, km), area (mm2, cm2, dm2, m2) and volume (ml, cl, dl, l, hl, cm3, dm3, m3), by symbol or UN/ECE code (KGM, MTR, LTR, …) — and answers an item whose two units no factor joins \`on_request\` with \`unit_not_convertible\`, never a wrong price.`)
  .option(`--price-type <price-type>`, `Default 'standard'; 'on_request' is the explicit no-price marker — it STOPS resolution for this item on this list and answers "price on request" even where a cheaper list exists.`)
  .option(`--product-id <product-id>`, `The product this rung prices. An entry needs product_id or sku — the row CHECK enforces it.`)
  .option(`--quantity-min <quantity-min>`, `Tier threshold (Staffelpreis): this price applies from this quantity upwards (default 1). The rungs of one item are the entries sharing its identity; the highest threshold at or below the requested quantity wins.`, parseNumber)
  .option(`--reference-price <reference-price>`, `The recommended retail price (RRP) the source stated for this line, on the same terms as unit_price (per price_quantity units, list currency, list tax basis). Never priced with: resolve answers it as the compare price with reason rrp when the compare_price_rrp setting is on and it is higher than the price. Below 0 is refused with 400 invalid_reference_price.`, parseNumber)
  .option(`--sku <sku>`, `The article number this rung prices (alternative to product_id). Matched exactly on resolve — never normalised or case-folded.`)
  .option(`--unit <unit>`, `Unit of measure the price is per — free text, neither validated nor converted here. A resolve call’s \`quantity\` is counted in it.`)
  .option(`--unit-price <unit-price>`, `The price of \`price_quantity\` units of \`unit\` (of ONE where it is null), in the LIST’s currency and on the LIST’s tax basis — a decimal amount in major units (19.90), never minor units/cents. Stored at 4 decimals and echoed back exactly as sent (default 0).`, parseNumber)
  .option(`--valid-from <valid-from>`, `Start of this entry’s own validity (ISO 8601) — how a promo price is expressed: a second rung, live only for its window. null = open-ended.`)
  .option(`--valid-until <valid-until>`, `End of this entry’s own validity; null = open-ended. Outside it the rung is skipped and the ladder resolves as if it were not there.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { priceListId, description, discountPercent, metadata, priceQuantity, priceQuantityUnit, priceType, productId, quantityMin, referencePrice, sku, unit, unitPrice, validFrom, validUntil, idempotencyKey } = await promptForMissing(
          _options,
          entryCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/entries";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (discountPercent !== undefined) {
          _payload["discount_percent"] = discountPercent;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (priceListId !== undefined) {
          _payload["price_list_id"] = priceListId;
        }
        if (priceQuantity !== undefined) {
          _payload["price_quantity"] = priceQuantity;
        }
        if (priceQuantityUnit !== undefined) {
          _payload["price_quantity_unit"] = priceQuantityUnit;
        }
        if (priceType !== undefined) {
          _payload["price_type"] = priceType;
        }
        if (productId !== undefined) {
          _payload["product_id"] = productId;
        }
        if (quantityMin !== undefined) {
          _payload["quantity_min"] = quantityMin;
        }
        if (referencePrice !== undefined) {
          _payload["reference_price"] = referencePrice;
        }
        if (sku !== undefined) {
          _payload["sku"] = sku;
        }
        if (unit !== undefined) {
          _payload["unit"] = unit;
        }
        if (unitPrice !== undefined) {
          _payload["unit_price"] = unitPrice;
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
registerPromptSpecs(prices.commands.at(-1)!, entryCreateSpecs, { method: "post" });
const entriesMigrateProductsSpecs: PromptSpec[] = [
  { key: "cursor", option: "--cursor <cursor>", name: "cursor", description: "Where to resume: the `cursor` the previous call answered. Omit it, or send null, to start at the first entry.", type: "string", required: false },
  { key: "dryRun", option: "--dry-run <dry-run>", name: "dry_run", description: "True (the default) writes nothing and answers what a real run would link.", type: "boolean", required: false, default: "true" },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`entries-migrate-products`)
  .description(`A one-off, by-hand migration (RAD-387). An entry may name its item by SKU alone, and such an entry shows no product in any list that labels it by product. Since 3.4.0 an entry written through this app is linked when it is written; this route links the entries written before that, across every list of the tenant.

It walks the entries that carry a SKU and no \`product_id\`, in id order, and asks the products app (\`products.batch\`) which product carries each SKU — an exact match. Caller-driven and chunked: one call works for about six seconds and answers a \`cursor\`; send it back until \`done\` is true.

\`dry_run\` defaults to TRUE, so a call that forgets it writes nothing and answers what it would link. A real run (\`dry_run: false\`) writes each link with a compare-and-set on \`product_id is null\`: an entry somebody linked in the meantime keeps its link, and a second run links nothing twice. A SKU the catalogue does not know is left as it is and named in \`unresolved_skus\`; an entry of a list in the trash is counted under \`in_trash\` and not written until the list is restored.

A real run publishes one \`price_list.entries_changed\` (operation \`link_products\`) per list it linked rungs of: a resolve by product id finds those rungs from now on.`)
  .option(`--cursor <cursor>`, `Where to resume: the \`cursor\` the previous call answered. Omit it, or send null, to start at the first entry.`)
  .option(
    `--dry-run [value]`,
    `True (the default) writes nothing and answers what a real run would link.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { cursor, dryRun, idempotencyKey } = await promptForMissing(
          _options,
          entriesMigrateProductsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/entries\/migrate-products";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (cursor !== undefined) {
          _payload["cursor"] = cursor;
        }
        if (dryRun !== undefined) {
          _payload["dry_run"] = dryRun;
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
registerPromptSpecs(prices.commands.at(-1)!, entriesMigrateProductsSpecs, { method: "post" });
const entryDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The price entry, by id.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`entry-delete`)
  .description(`The same delete as \`DELETE /prices/lists/{list_id}/entries/{id}\`, addressed by the entry alone — the address the Cockpit removes an entry through. What removing a tier does to the price a buyer sees is described there: below the first remaining tier the first one applies, and an item whose last tier goes falls through to the next list or comes back on request, never €0.`)
  .option(`--id <id>`, `The price entry, by id.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          entryDeleteSpecs,
          _command,
        );
        await confirmDestructive(`prices entry-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/entries\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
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
registerPromptSpecs(prices.commands.at(-1)!, entryDeleteSpecs, { method: "delete", destructive: true });
const entryUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The price entry, by id.", type: "string", required: true },
  { key: "description", option: "--description <description>", name: "description", description: "The source’s own label for this price line — what a price book prints next to the amount. Free text, never read into a price, and not the LIST’s description.", type: "string", required: false },
  { key: "discountPercent", option: "--discount-percent <discount-percent>", name: "discount_percent", description: "The line discount the SOURCE stated, kept so a document can show it. NEVER APPLIED: unit_price is the authoritative amount and resolution never computes with this field. Import it as it arrived and subtract nothing.", type: "number", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form bag: whatever JSON object you write round-trips exactly, and this app never reads it. Its keys are yours.", type: "object", required: false },
  { key: "priceListId", option: "--price-list-id <price-list-id>", name: "price_list_id", description: "Echo only: the list the entry is on. Another list is refused with 400 `entry_list_fixed` — an entry stays on its list.", type: "string", required: false },
  { key: "priceQuantity", option: "--price-quantity <price-quantity>", name: "price_quantity", description: "How many units unit_price is the price OF — 100 for a price per 100 m. Omit (null) for one, the ordinary case. A resolution divides unit_price by it to answer the price of one unit.", type: "number", required: false },
  { key: "priceQuantityUnit", option: "--price-quantity-unit <price-quantity-unit>", name: "price_quantity_unit", description: "The unit price_quantity counts in — NOT a duplicate of `unit`. A line can be priced per 100 kg for an article sold by the piece, and both come off the same source line. A resolution converts it into `unit` within one family — mass (mg, g, kg, t), length (mm, cm, dm, m, km), area (mm2, cm2, dm2, m2) and volume (ml, cl, dl, l, hl, cm3, dm3, m3), by symbol or UN/ECE code (KGM, MTR, LTR, …) — and answers an item whose two units no factor joins `on_request` with `unit_not_convertible`, never a wrong price.", type: "string", required: false },
  { key: "priceType", option: "--price-type <price-type>", name: "price_type", description: "Default 'standard'; 'on_request' is the explicit no-price marker — it STOPS resolution for this item on this list and answers \"price on request\" even where a cheaper list exists.", type: "string", required: false, enum: ["standard","on_request"] },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "The product this rung prices. An entry needs product_id or sku — the row CHECK enforces it.", type: "string", required: false },
  { key: "quantityMin", option: "--quantity-min <quantity-min>", name: "quantity_min", description: "Tier threshold (Staffelpreis): this price applies from this quantity upwards (default 1). The rungs of one item are the entries sharing its identity; the highest threshold at or below the requested quantity wins.", type: "number", required: false },
  { key: "referencePrice", option: "--reference-price <reference-price>", name: "reference_price", description: "The recommended retail price (RRP) the source stated for this line, on the same terms as unit_price (per price_quantity units, list currency, list tax basis). Never priced with: resolve answers it as the compare price with reason rrp when the compare_price_rrp setting is on and it is higher than the price. Below 0 is refused with 400 invalid_reference_price.", type: "number", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", description: "The article number this rung prices (alternative to product_id). Matched exactly on resolve — never normalised or case-folded.", type: "string", required: false },
  { key: "unit", option: "--unit <unit>", name: "unit", description: "Unit of measure the price is per — free text, neither validated nor converted here. A resolve call’s `quantity` is counted in it.", type: "string", required: false },
  { key: "unitPrice", option: "--unit-price <unit-price>", name: "unit_price", description: "The price of `price_quantity` units of `unit` (of ONE where it is null), in the LIST’s currency and on the LIST’s tax basis — a decimal amount in major units (19.90), never minor units/cents. Stored at 4 decimals and echoed back exactly as sent (default 0).", type: "number", required: false },
  { key: "validFrom", option: "--valid-from <valid-from>", name: "valid_from", description: "Start of this entry’s own validity (ISO 8601) — how a promo price is expressed: a second rung, live only for its window. null = open-ended.", type: "string", required: false },
  { key: "validUntil", option: "--valid-until <valid-until>", name: "valid_until", description: "End of this entry’s own validity; null = open-ended. Outside it the rung is skipped and the ladder resolves as if it were not there.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`entry-update`)
  .description(`The same partial update as \`PUT /prices/lists/{list_id}/entries/{id}\`, addressed by the entry alone — the address every Cockpit surface writes an entry through, a single edited cell as much as the edit form, because a surface writing one entry always knows its id and not always its list. Send only what changes; \`null\` clears an optional field. An entry left without a product names the catalogue product of its SKU, as on the nested update.

An entry stays on its list: \`price_list_id\` may be echoed as stored and is refused with 400 \`entry_list_fixed\` when it names another list, because the amount is quoted in the list's currency and on its basis and a move would reinterpret it.`)
  .option(`--id <id>`, `The price entry, by id.`)
  .option(`--description <description>`, `The source’s own label for this price line — what a price book prints next to the amount. Free text, never read into a price, and not the LIST’s description.`)
  .option(`--discount-percent <discount-percent>`, `The line discount the SOURCE stated, kept so a document can show it. NEVER APPLIED: unit_price is the authoritative amount and resolution never computes with this field. Import it as it arrived and subtract nothing.`, parseNumber)
  .option(`--metadata <metadata>`, `Free-form bag: whatever JSON object you write round-trips exactly, and this app never reads it. Its keys are yours.`)
  .option(`--price-list-id <price-list-id>`, `Echo only: the list the entry is on. Another list is refused with 400 \`entry_list_fixed\` — an entry stays on its list.`)
  .option(`--price-quantity <price-quantity>`, `How many units unit_price is the price OF — 100 for a price per 100 m. Omit (null) for one, the ordinary case. A resolution divides unit_price by it to answer the price of one unit.`, parseNumber)
  .option(`--price-quantity-unit <price-quantity-unit>`, `The unit price_quantity counts in — NOT a duplicate of \`unit\`. A line can be priced per 100 kg for an article sold by the piece, and both come off the same source line. A resolution converts it into \`unit\` within one family — mass (mg, g, kg, t), length (mm, cm, dm, m, km), area (mm2, cm2, dm2, m2) and volume (ml, cl, dl, l, hl, cm3, dm3, m3), by symbol or UN/ECE code (KGM, MTR, LTR, …) — and answers an item whose two units no factor joins \`on_request\` with \`unit_not_convertible\`, never a wrong price.`)
  .option(`--price-type <price-type>`, `Default 'standard'; 'on_request' is the explicit no-price marker — it STOPS resolution for this item on this list and answers "price on request" even where a cheaper list exists.`)
  .option(`--product-id <product-id>`, `The product this rung prices. An entry needs product_id or sku — the row CHECK enforces it.`)
  .option(`--quantity-min <quantity-min>`, `Tier threshold (Staffelpreis): this price applies from this quantity upwards (default 1). The rungs of one item are the entries sharing its identity; the highest threshold at or below the requested quantity wins.`, parseNumber)
  .option(`--reference-price <reference-price>`, `The recommended retail price (RRP) the source stated for this line, on the same terms as unit_price (per price_quantity units, list currency, list tax basis). Never priced with: resolve answers it as the compare price with reason rrp when the compare_price_rrp setting is on and it is higher than the price. Below 0 is refused with 400 invalid_reference_price.`, parseNumber)
  .option(`--sku <sku>`, `The article number this rung prices (alternative to product_id). Matched exactly on resolve — never normalised or case-folded.`)
  .option(`--unit <unit>`, `Unit of measure the price is per — free text, neither validated nor converted here. A resolve call’s \`quantity\` is counted in it.`)
  .option(`--unit-price <unit-price>`, `The price of \`price_quantity\` units of \`unit\` (of ONE where it is null), in the LIST’s currency and on the LIST’s tax basis — a decimal amount in major units (19.90), never minor units/cents. Stored at 4 decimals and echoed back exactly as sent (default 0).`, parseNumber)
  .option(`--valid-from <valid-from>`, `Start of this entry’s own validity (ISO 8601) — how a promo price is expressed: a second rung, live only for its window. null = open-ended.`)
  .option(`--valid-until <valid-until>`, `End of this entry’s own validity; null = open-ended. Outside it the rung is skipped and the ladder resolves as if it were not there.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, description, discountPercent, metadata, priceListId, priceQuantity, priceQuantityUnit, priceType, productId, quantityMin, referencePrice, sku, unit, unitPrice, validFrom, validUntil, idempotencyKey } = await promptForMissing(
          _options,
          entryUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/entries\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (discountPercent !== undefined) {
          _payload["discount_percent"] = discountPercent;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (priceListId !== undefined) {
          _payload["price_list_id"] = priceListId;
        }
        if (priceQuantity !== undefined) {
          _payload["price_quantity"] = priceQuantity;
        }
        if (priceQuantityUnit !== undefined) {
          _payload["price_quantity_unit"] = priceQuantityUnit;
        }
        if (priceType !== undefined) {
          _payload["price_type"] = priceType;
        }
        if (productId !== undefined) {
          _payload["product_id"] = productId;
        }
        if (quantityMin !== undefined) {
          _payload["quantity_min"] = quantityMin;
        }
        if (referencePrice !== undefined) {
          _payload["reference_price"] = referencePrice;
        }
        if (sku !== undefined) {
          _payload["sku"] = sku;
        }
        if (unit !== undefined) {
          _payload["unit"] = unit;
        }
        if (unitPrice !== undefined) {
          _payload["unit_price"] = unitPrice;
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
registerPromptSpecs(prices.commands.at(-1)!, entryUpdateSpecs, { method: "put" });
const listsListSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Filter to one list by id. The same row `GET /prices/lists/{id}` returns, in page form.", type: "string", required: false },
  { key: "code", option: "--code <code>", name: "code", description: "Filter by the exact list code — the unique per-tenant handle every integration joins on.", type: "string", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "Filter by the exact operator-facing name. Exact match, not a search: prefer `code`.", type: "string", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "Filter by the exact description text. Exact match, not a search.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "Filter to one ISO 4217 currency. Resolution only ever considers lists in the currency of the call, so this is how to see the set a given quote can draw on.", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", description: "Filter by status. Only `active` lists take part in resolution, so `?status=active` is the candidate set.", type: "string", required: false, enum: ["active","inactive"] },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "Filter by kind. `?kind=promotion` is every promotion list — the lists whose win makes resolve answer a compare price with reason `promotion`.", type: "string", required: false, enum: ["standard","promotion"] },
  { key: "priority", option: "--priority <priority>", name: "priority", description: "Filter to one exact priority value — the tie-break within a specificity group.", type: "integer", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Filter to the default list — the one `prices.lists.make-default` moves the flag onto. `?is_default=true` should answer exactly one row; two is the state that leaves a tie unsettled.", type: "boolean", required: false },
  { key: "taxBasis", option: "--tax-basis <tax-basis>", name: "tax_basis", description: "Filter by declared basis. `?tax_basis=` cannot select the lists that state NONE (a filter is an equality, never a null test) — those are the lists that inherit the tenant’s `tax_inclusive_default`, and the resolve answer names them with `tax_basis_source: \"tenant\"`.", type: "string", required: false, enum: ["net","gross"] },
  { key: "taxIncluded", option: "--tax-included <tax-included>", name: "tax_included", description: "Filter by the legacy gross mirror. `?tax_included=true` finds the lists whose basis was stated the old way.", type: "boolean", required: false },
  { key: "requiresAuth", option: "--requires-auth <requires-auth>", name: "requires_auth", description: "Filter to the lists that resolve only for an authenticated buyer — what an anonymous storefront will never see.", type: "boolean", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "Filter to the lists scoped to one contact — the most specific buyer scope there is.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "Filter to the lists scoped to one organization.", type: "string", required: false },
  { key: "segmentCode", option: "--segment-code <segment-code>", name: "segment_code", description: "Filter to the lists scoped to one buyer segment — the graduated price book a whole group of organizations is on. Exact match on the segment’s own code; a list scoped to no segment is never answered by it.", type: "string", required: false },
  { key: "channelId", option: "--channel-id <channel-id>", name: "channel_id", description: "Filter to the lists scoped to one sales channel.", type: "string", required: false },
  { key: "validFrom", option: "--valid-from <valid-from>", name: "valid_from", description: "Exact equality on the start of the list’s validity window — matched to the stored microsecond, not a range. This app publishes no from/until query; narrow a period client-side, or by `order` plus `limit`.", type: "string", required: false },
  { key: "validUntil", option: "--valid-until <valid-until>", name: "valid_until", description: "Exact equality on the end of the list’s validity window — matched to the stored microsecond, not a range. This app publishes no from/until query; narrow a period client-side, or by `order` plus `limit`.", type: "string", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Exact equality on the creation instant — matched to the stored microsecond, not a range. This app publishes no from/until query; narrow a period client-side, or by `order` plus `limit`.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "Exact equality on the last change — matched to the stored microsecond, not a range. This app publishes no from/until query; narrow a period client-side, or by `order` plus `limit`.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "Filter by the key the system that OWNS the price list knows it by — how an import finds the row it wrote last run. Exact match; a price list maintained here carries none and is never answered by it.", type: "string", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "Filter to the price lists last confirmed against their source at exactly this instant. A filter is an equality, so bounding a period means sorting with `order` and paging.", type: "string", required: false },
  { key: "trashed", option: "--trashed <trashed>", name: "trashed", description: "Which lists the page holds with respect to the trash: `exclude` (default) leaves lists in the trash out, `only` answers the trash itself, `include` answers both. Anything else is refused with 400 `invalid_trashed`.", type: "string", required: false, enum: ["exclude","only","include"] },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. Anything else is refused with 400.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
prices
  .command(`lists-list`)
  .description(`One page of the tenant's price list HEADERS — code, currency, tax basis, status, priority, validity window, buyer scope and the default flag. Never the prices themselves: those are a separate page per list (\`GET /prices/lists/{list_id}/entries\`).

Every filter is an EXACT match on a column, ANDed together; a query key that is not a column is dropped in silence, which is why the answer echoes \`filter\`. The scope, currency and status filters are the useful ones, because between them they narrow the set to the candidates a resolve call in a given currency for a given buyer can draw on at all.

Market is deliberately not among them: a list is scoped to a market by an assignment, not a column, and the \`X-Revenexx-Market\` header is what narrows the set — this admin listing shows the tenant's lists whatever their market.`)
  .option(`--id <id>`, `Filter to one list by id. The same row \`GET /prices/lists/{id}\` returns, in page form.`)
  .option(`--code <code>`, `Filter by the exact list code — the unique per-tenant handle every integration joins on.`)
  .option(`--name <name>`, `Filter by the exact operator-facing name. Exact match, not a search: prefer \`code\`.`)
  .option(`--description <description>`, `Filter by the exact description text. Exact match, not a search.`)
  .option(`--currency <currency>`, `Filter to one ISO 4217 currency. Resolution only ever considers lists in the currency of the call, so this is how to see the set a given quote can draw on.`)
  .option(`--status <status>`, `Filter by status. Only \`active\` lists take part in resolution, so \`?status=active\` is the candidate set.`)
  .option(`--kind <kind>`, `Filter by kind. \`?kind=promotion\` is every promotion list — the lists whose win makes resolve answer a compare price with reason \`promotion\`.`)
  .option(`--priority <priority>`, `Filter to one exact priority value — the tie-break within a specificity group.`, parseInteger)
  .option(
    `--is-default [value]`,
    `Filter to the default list — the one \`prices.lists.make-default\` moves the flag onto. \`?is_default=true\` should answer exactly one row; two is the state that leaves a tie unsettled.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--tax-basis <tax-basis>`, `Filter by declared basis. \`?tax_basis=\` cannot select the lists that state NONE (a filter is an equality, never a null test) — those are the lists that inherit the tenant’s \`tax_inclusive_default\`, and the resolve answer names them with \`tax_basis_source: "tenant"\`.`)
  .option(
    `--tax-included [value]`,
    `Filter by the legacy gross mirror. \`?tax_included=true\` finds the lists whose basis was stated the old way.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--requires-auth [value]`,
    `Filter to the lists that resolve only for an authenticated buyer — what an anonymous storefront will never see.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--contact-id <contact-id>`, `Filter to the lists scoped to one contact — the most specific buyer scope there is.`)
  .option(`--organization-id <organization-id>`, `Filter to the lists scoped to one organization.`)
  .option(`--segment-code <segment-code>`, `Filter to the lists scoped to one buyer segment — the graduated price book a whole group of organizations is on. Exact match on the segment’s own code; a list scoped to no segment is never answered by it.`)
  .option(`--channel-id <channel-id>`, `Filter to the lists scoped to one sales channel.`)
  .option(`--valid-from <valid-from>`, `Exact equality on the start of the list’s validity window — matched to the stored microsecond, not a range. This app publishes no from/until query; narrow a period client-side, or by \`order\` plus \`limit\`.`)
  .option(`--valid-until <valid-until>`, `Exact equality on the end of the list’s validity window — matched to the stored microsecond, not a range. This app publishes no from/until query; narrow a period client-side, or by \`order\` plus \`limit\`.`)
  .option(`--created-at <created-at>`, `Exact equality on the creation instant — matched to the stored microsecond, not a range. This app publishes no from/until query; narrow a period client-side, or by \`order\` plus \`limit\`.`)
  .option(`--updated-at <updated-at>`, `Exact equality on the last change — matched to the stored microsecond, not a range. This app publishes no from/until query; narrow a period client-side, or by \`order\` plus \`limit\`.`)
  .option(`--external-id <external-id>`, `Filter by the key the system that OWNS the price list knows it by — how an import finds the row it wrote last run. Exact match; a price list maintained here carries none and is never answered by it.`)
  .option(`--source-synced-at <source-synced-at>`, `Filter to the price lists last confirmed against their source at exactly this instant. A filter is an equality, so bounding a period means sorting with \`order\` and paging.`)
  .option(`--trashed <trashed>`, `Which lists the page holds with respect to the trash: \`exclude\` (default) leaves lists in the trash out, \`only\` answers the trash itself, \`include\` answers both. Anything else is refused with 400 \`invalid_trashed\`.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. Anything else is refused with 400.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, code, name, description, currency, status, kind, priority, isDefault, taxBasis, taxIncluded, requiresAuth, contactId, organizationId, segmentCode, channelId, validFrom, validUntil, createdAt, updatedAt, externalId, sourceSyncedAt, trashed, limit, offset, order, filter } = await promptForMissing(
          _options,
          listsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/lists";
        const _query: QueryPair[] = [];
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (code !== undefined) {
          appendQuery(_query, "code", code, "form", true, false);
        }
        if (name !== undefined) {
          appendQuery(_query, "name", name, "form", true, false);
        }
        if (description !== undefined) {
          appendQuery(_query, "description", description, "form", true, false);
        }
        if (currency !== undefined) {
          appendQuery(_query, "currency", currency, "form", true, false);
        }
        if (status !== undefined) {
          appendQuery(_query, "status", status, "form", true, false);
        }
        if (kind !== undefined) {
          appendQuery(_query, "kind", kind, "form", true, false);
        }
        if (priority !== undefined) {
          appendQuery(_query, "priority", priority, "form", true, false);
        }
        if (isDefault !== undefined) {
          appendQuery(_query, "is_default", isDefault, "form", true, false);
        }
        if (taxBasis !== undefined) {
          appendQuery(_query, "tax_basis", taxBasis, "form", true, false);
        }
        if (taxIncluded !== undefined) {
          appendQuery(_query, "tax_included", taxIncluded, "form", true, false);
        }
        if (requiresAuth !== undefined) {
          appendQuery(_query, "requires_auth", requiresAuth, "form", true, false);
        }
        if (contactId !== undefined) {
          appendQuery(_query, "contact_id", contactId, "form", true, false);
        }
        if (organizationId !== undefined) {
          appendQuery(_query, "organization_id", organizationId, "form", true, false);
        }
        if (segmentCode !== undefined) {
          appendQuery(_query, "segment_code", segmentCode, "form", true, false);
        }
        if (channelId !== undefined) {
          appendQuery(_query, "channel_id", channelId, "form", true, false);
        }
        if (validFrom !== undefined) {
          appendQuery(_query, "valid_from", validFrom, "form", true, false);
        }
        if (validUntil !== undefined) {
          appendQuery(_query, "valid_until", validUntil, "form", true, false);
        }
        if (createdAt !== undefined) {
          appendQuery(_query, "created_at", createdAt, "form", true, false);
        }
        if (updatedAt !== undefined) {
          appendQuery(_query, "updated_at", updatedAt, "form", true, false);
        }
        if (externalId !== undefined) {
          appendQuery(_query, "external_id", externalId, "form", true, false);
        }
        if (sourceSyncedAt !== undefined) {
          appendQuery(_query, "source_synced_at", sourceSyncedAt, "form", true, false);
        }
        if (trashed !== undefined) {
          appendQuery(_query, "trashed", trashed, "form", true, false);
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
registerPromptSpecs(prices.commands.at(-1)!, listsListSpecs, { method: "get" });
const listsCreateSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", description: "Unique list code per tenant — the handle every import and integration addresses this list by. A code already in use answers 409.", type: "string", required: true },
  { key: "name", option: "--name <name>", name: "name", description: "Operator-facing name, shown wherever a human picks a list.", type: "string", required: true },
  { key: "channelId", option: "--channel-id <channel-id>", name: "channel_id", description: "Scope: only this sales channel. Beats the open lists, loses to contact, organization and segment.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "Scope: only this contact. The most specific scope there is — it beats organization, channel and every open list, whatever their priority.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "ISO 4217 code (default EUR) — the currency of EVERY amount in this list, since entries carry none of their own. Resolution only considers lists matching the currency of the call; nothing is ever converted.", type: "string", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "Free text for whoever maintains the list — why it exists and who it is for. Never shown to a buyer.", type: "string", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "The fallback list. Within its group it sorts LAST, so it wins only where nothing more specific priced the item. Taken on a create only while no list carries the flag (409 default_exists otherwise); a change may restate it but never move it (400 default_via_make_default). prices.lists.make-default moves it.", type: "boolean", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "Default 'standard'. 'promotion' marks the list's prices as a promotion: when it prices an item, resolve can answer the price without any promotion list as the compare price (setting compare_price_promotion). Anything else is refused with 400 invalid_kind.", type: "string", required: false, enum: ["standard","promotion"] },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localised names, keyed by language tag — {\"de\": \"Händlerpreise\", \"en\": \"Dealer prices\"}. Omit to show `name` everywhere.", type: "object", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form bag: whatever JSON object you write round-trips exactly, and this app never reads it. Its keys are yours — ERP provenance is the usual content.", type: "object", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "Scope: only buyers of this organization. Beats channel-scoped and open lists.", type: "string", required: false },
  { key: "priority", option: "--priority <priority>", name: "priority", description: "Tie-break WITHIN a specificity group (higher wins, default 0). It never beats scope: an organization list at 0 still wins over an open list at 100.", type: "integer", required: false },
  { key: "requiresAuth", option: "--requires-auth <requires-auth>", name: "requires_auth", description: "Gate: when true the list resolves only for an authenticated buyer (contact or organization context); anonymous resolve calls get on_request. Default false (open to everyone).", type: "boolean", required: false },
  { key: "segmentCode", option: "--segment-code <segment-code>", name: "segment_code", description: "Scope: every buyer in this buyer segment — a GROUP of organizations, which is how a graduated price book is expressed without one list per organization. The segment’s own code, matched exactly against the segment_codes a resolve call states. Ranks between organization and channel.", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", description: "Default 'active' — only active lists resolve. 'inactive' retires a list without deleting its prices.", type: "string", required: false, enum: ["active","inactive"] },
  { key: "taxBasis", option: "--tax-basis <tax-basis>", name: "tax_basis", description: "Whether the amounts in this list are net (tax excluded) or gross (tax included) — the one fact a price cannot be without. Omit (null) to inherit the tenant's tax_inclusive_default setting; the resolve answer names which of the two decided under tax_basis_source.", type: "string", required: false, enum: ["net","gross"] },
  { key: "taxIncluded", option: "--tax-included <tax-included>", name: "tax_included", description: "LEGACY mirror of tax_basis. false is the column default and is NOT read as a statement of intent; true is read as gross, and only where tax_basis is null. Prefer tax_basis.", type: "boolean", required: false },
  { key: "validFrom", option: "--valid-from <valid-from>", name: "valid_from", description: "Start of the validity window of the WHOLE list (ISO 8601); null = open-ended. Outside it the list is not a candidate at all.", type: "string", required: false },
  { key: "validUntil", option: "--valid-until <valid-until>", name: "valid_until", description: "End of the validity window of the whole list; null = open-ended. Lets a season expire on its own instead of being deactivated by hand.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`lists-create`)
  .description(`Opens an empty book, and states in one row the four things that decide whether it will ever price anything: its currency, its priority within a specificity group, its validity window, and its buyer scope (contact, organization or channel — leave all three empty for a list open to everyone).

\`code\` and \`name\` are the only fields required — they are the two columns with no default — and \`code\` is unique per tenant, so a code already in use is a 409 rather than an overwrite of prices somebody is selling on.

Everything else has a default, and two of them are worth choosing rather than accepting. \`currency\` defaults to EUR and is the currency of every amount in the list, since entries carry none; a resolve call only considers lists in the currency it is asked about, and nothing is ever converted. \`tax_basis\` defaults to NOTHING, which means the amounts inherit the tenant's \`tax_inclusive_default\` — state net or gross here and the answer stops depending on a tenant setting somebody may change later.

\`is_default: true\` is taken only while no list of the tenant carries the flag — the first list, the seed. Once a default exists the create is refused with 409 \`default_exists\`: create the list without the flag, then move it with \`POST /prices/lists/{list_id}/make-default\`, which demotes the incumbent in the same call. That is what keeps the flag on exactly one list.

A new list prices nothing at all until it has entries, so it is inert until you add them — which makes it safe to create one ahead of the prices that will fill it.`)
  .option(`--code <code>`, `Unique list code per tenant — the handle every import and integration addresses this list by. A code already in use answers 409.`)
  .option(`--name <name>`, `Operator-facing name, shown wherever a human picks a list.`)
  .option(`--channel-id <channel-id>`, `Scope: only this sales channel. Beats the open lists, loses to contact, organization and segment.`)
  .option(`--contact-id <contact-id>`, `Scope: only this contact. The most specific scope there is — it beats organization, channel and every open list, whatever their priority.`)
  .option(`--currency <currency>`, `ISO 4217 code (default EUR) — the currency of EVERY amount in this list, since entries carry none of their own. Resolution only considers lists matching the currency of the call; nothing is ever converted.`)
  .option(`--description <description>`, `Free text for whoever maintains the list — why it exists and who it is for. Never shown to a buyer.`)
  .option(
    `--is-default [value]`,
    `The fallback list. Within its group it sorts LAST, so it wins only where nothing more specific priced the item. Taken on a create only while no list carries the flag (409 default_exists otherwise); a change may restate it but never move it (400 default_via_make_default). prices.lists.make-default moves it.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--kind <kind>`, `Default 'standard'. 'promotion' marks the list's prices as a promotion: when it prices an item, resolve can answer the price without any promotion list as the compare price (setting compare_price_promotion). Anything else is refused with 400 invalid_kind.`)
  .option(`--labels <labels>`, `Localised names, keyed by language tag — {"de": "Händlerpreise", "en": "Dealer prices"}. Omit to show \`name\` everywhere.`)
  .option(`--metadata <metadata>`, `Free-form bag: whatever JSON object you write round-trips exactly, and this app never reads it. Its keys are yours — ERP provenance is the usual content.`)
  .option(`--organization-id <organization-id>`, `Scope: only buyers of this organization. Beats channel-scoped and open lists.`)
  .option(`--priority <priority>`, `Tie-break WITHIN a specificity group (higher wins, default 0). It never beats scope: an organization list at 0 still wins over an open list at 100.`, parseInteger)
  .option(
    `--requires-auth [value]`,
    `Gate: when true the list resolves only for an authenticated buyer (contact or organization context); anonymous resolve calls get on_request. Default false (open to everyone).`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--segment-code <segment-code>`, `Scope: every buyer in this buyer segment — a GROUP of organizations, which is how a graduated price book is expressed without one list per organization. The segment’s own code, matched exactly against the segment_codes a resolve call states. Ranks between organization and channel.`)
  .option(`--status <status>`, `Default 'active' — only active lists resolve. 'inactive' retires a list without deleting its prices.`)
  .option(`--tax-basis <tax-basis>`, `Whether the amounts in this list are net (tax excluded) or gross (tax included) — the one fact a price cannot be without. Omit (null) to inherit the tenant's tax_inclusive_default setting; the resolve answer names which of the two decided under tax_basis_source.`)
  .option(
    `--tax-included [value]`,
    `LEGACY mirror of tax_basis. false is the column default and is NOT read as a statement of intent; true is read as gross, and only where tax_basis is null. Prefer tax_basis.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--valid-from <valid-from>`, `Start of the validity window of the WHOLE list (ISO 8601); null = open-ended. Outside it the list is not a candidate at all.`)
  .option(`--valid-until <valid-until>`, `End of the validity window of the whole list; null = open-ended. Lets a season expire on its own instead of being deactivated by hand.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, name, channelId, contactId, currency, description, isDefault, kind, labels, metadata, organizationId, priority, requiresAuth, segmentCode, status, taxBasis, taxIncluded, validFrom, validUntil, idempotencyKey } = await promptForMissing(
          _options,
          listsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/lists";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (channelId !== undefined) {
          _payload["channel_id"] = channelId;
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (isDefault !== undefined) {
          _payload["is_default"] = isDefault;
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (labels !== undefined) {
          _payload["labels"] = resolveBodyParam(labels);
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (priority !== undefined) {
          _payload["priority"] = priority;
        }
        if (requiresAuth !== undefined) {
          _payload["requires_auth"] = requiresAuth;
        }
        if (segmentCode !== undefined) {
          _payload["segment_code"] = segmentCode;
        }
        if (status !== undefined) {
          _payload["status"] = status;
        }
        if (taxBasis !== undefined) {
          _payload["tax_basis"] = taxBasis;
        }
        if (taxIncluded !== undefined) {
          _payload["tax_included"] = taxIncluded;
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
registerPromptSpecs(prices.commands.at(-1)!, listsCreateSpecs, { method: "post" });
const listsDefaultsSpecs: PromptSpec[] = [
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`lists-defaults`)
  .description(`Gives a tenant the one open list every tenant needs, so nothing has to exist before the first price can be written. Almost nobody calls it: the app runs it by itself on \`app.installed\`, and the route is the manual re-run — for a tenant installed before that hook existed, or one whose standard list was deleted. Because it is idempotent it is also safe to call from a provisioning script that cannot know which of the two is the case.

What it writes comes from settings, not from constants: the code is the tenant's \`default_price_list_code\`, the currency its \`default_currency\`, and the seeded list STATES its tax basis from \`tax_inclusive_default\` instead of inheriting it, because the one list every tenant gets should not be the ambiguous one.

Idempotent twice over — by that code, and by the existence of ANY default list. So calling it repeatedly is free, changing \`default_price_list_code\` later never produces a second list, and a tenant that has made some other list the default is left exactly as it is (the answer names that list under \`existing\`). It writes nothing else: it never demotes, never touches entries, and never repairs a list that is already there.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { idempotencyKey } = await promptForMissing(
          _options,
          listsDefaultsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/lists\/defaults";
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
registerPromptSpecs(prices.commands.at(-1)!, listsDefaultsSpecs, { method: "post" });
const listsEmptyTrashSpecs: PromptSpec[] = [
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`lists-empty-trash`)
  .description(`Empties the trash: each list in it is deleted for good on its own, exactly as a second delete would, and a list something still needs stays with its reason. The answer lists both halves, so a partial success is visible. Nothing is recoverable afterwards.`)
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
          listsEmptyTrashSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/lists\/trash\/empty";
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
registerPromptSpecs(prices.commands.at(-1)!, listsEmptyTrashSpecs, { method: "post" });
const listsDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The price list, by id.", type: "string", required: true, resource: { listPath: "/prices/lists", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`lists-delete`)
  .description(`The first delete moves the list to the TRASH: it keeps its entries, prices nothing from the next resolve call on, is left out of the list read, refuses every write, and keeps its code reserved. The answer counts the entries that stay with it under \`warnings\`. Only the default list is refused (409 \`default_price_list\`) — every fallback price comes from it, so make another list the default first.

A delete of a list that is already in the trash deletes it for good. Only then do its entries go — \`price_entries.price_list_id\` cascades — and only then does \`price_list.deleted\` fire. Carts, quotes and orders carry the resolved price as a snapshot and no list id, so nothing elsewhere blocks it. The daily purge does the same after the tenant's trash retention.

This is still not the way to take a list out of circulation for a while: \`status: "inactive"\` does that and keeps the list editable. The trash is for a list that should go; \`POST /prices/lists/{id}/restore\` is the way back while it is there.`)
  .option(`--id <id>`, `The price list, by id.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          listsDeleteSpecs,
          _command,
        );
        await confirmDestructive(`prices lists-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/lists\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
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
registerPromptSpecs(prices.commands.at(-1)!, listsDeleteSpecs, { method: "delete", destructive: true });
const listsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The price list, by id.", type: "string", required: true, resource: { listPath: "/prices/lists", hasLimit: true } },
];
prices
  .command(`lists-get`)
  .description(`The list HEADER, never its prices: currency, tax basis, buyer scope, priority, validity window and the default flag — the settings that decide WHETHER this list prices a given buyer, before any amount is looked at. Its entries are a separate page (\`GET /prices/lists/{list_id}/entries\`), because a price book runs to thousands of rows and no read of a list should carry them. This is the admin view and it reads the base table rather than the market-scoped one the resolve call uses, so a list that is invisible in the active market is still returned here.`)
  .option(`--id <id>`, `The price list, by id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          listsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/lists\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(prices.commands.at(-1)!, listsGetSpecs, { method: "get" });
const listsUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The price list, by id.", type: "string", required: true, resource: { listPath: "/prices/lists", hasLimit: true } },
  { key: "channelId", option: "--channel-id <channel-id>", name: "channel_id", description: "Scope: only this sales channel. Beats the open lists, loses to contact, organization and segment.", type: "string", required: false },
  { key: "code", option: "--code <code>", name: "code", description: "Unique list code per tenant — the handle every import and integration addresses this list by. A code already in use answers 409.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "Scope: only this contact. The most specific scope there is — it beats organization, channel and every open list, whatever their priority.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "ISO 4217 code (default EUR) — the currency of EVERY amount in this list, since entries carry none of their own. Resolution only considers lists matching the currency of the call; nothing is ever converted.", type: "string", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "Free text for whoever maintains the list — why it exists and who it is for. Never shown to a buyer.", type: "string", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "The fallback list. Within its group it sorts LAST, so it wins only where nothing more specific priced the item. Taken on a create only while no list carries the flag (409 default_exists otherwise); a change may restate it but never move it (400 default_via_make_default). prices.lists.make-default moves it.", type: "boolean", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "Default 'standard'. 'promotion' marks the list's prices as a promotion: when it prices an item, resolve can answer the price without any promotion list as the compare price (setting compare_price_promotion). Anything else is refused with 400 invalid_kind.", type: "string", required: false, enum: ["standard","promotion"] },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "Localised names, keyed by language tag — {\"de\": \"Händlerpreise\", \"en\": \"Dealer prices\"}. Omit to show `name` everywhere.", type: "object", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form bag: whatever JSON object you write round-trips exactly, and this app never reads it. Its keys are yours — ERP provenance is the usual content.", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "Operator-facing name, shown wherever a human picks a list.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "Scope: only buyers of this organization. Beats channel-scoped and open lists.", type: "string", required: false },
  { key: "priority", option: "--priority <priority>", name: "priority", description: "Tie-break WITHIN a specificity group (higher wins, default 0). It never beats scope: an organization list at 0 still wins over an open list at 100.", type: "integer", required: false },
  { key: "requiresAuth", option: "--requires-auth <requires-auth>", name: "requires_auth", description: "Gate: when true the list resolves only for an authenticated buyer (contact or organization context); anonymous resolve calls get on_request. Default false (open to everyone).", type: "boolean", required: false },
  { key: "segmentCode", option: "--segment-code <segment-code>", name: "segment_code", description: "Scope: every buyer in this buyer segment — a GROUP of organizations, which is how a graduated price book is expressed without one list per organization. The segment’s own code, matched exactly against the segment_codes a resolve call states. Ranks between organization and channel.", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", description: "Default 'active' — only active lists resolve. 'inactive' retires a list without deleting its prices.", type: "string", required: false, enum: ["active","inactive"] },
  { key: "taxBasis", option: "--tax-basis <tax-basis>", name: "tax_basis", description: "Whether the amounts in this list are net (tax excluded) or gross (tax included) — the one fact a price cannot be without. Omit (null) to inherit the tenant's tax_inclusive_default setting; the resolve answer names which of the two decided under tax_basis_source.", type: "string", required: false, enum: ["net","gross"] },
  { key: "taxIncluded", option: "--tax-included <tax-included>", name: "tax_included", description: "LEGACY mirror of tax_basis. false is the column default and is NOT read as a statement of intent; true is read as gross, and only where tax_basis is null. Prefer tax_basis.", type: "boolean", required: false },
  { key: "validFrom", option: "--valid-from <valid-from>", name: "valid_from", description: "Start of the validity window of the WHOLE list (ISO 8601); null = open-ended. Outside it the list is not a candidate at all.", type: "string", required: false },
  { key: "validUntil", option: "--valid-until <valid-until>", name: "valid_until", description: "End of the validity window of the whole list; null = open-ended. Lets a season expire on its own instead of being deactivated by hand.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`lists-update`)
  .description(`A partial update: send only what changes, omitted fields keep their value, and a payload with no updatable column at all is refused rather than answered with an unchanged row. There is no draft and no publish step — the next resolve call reads what this one wrote.

Three edits do more than their field names suggest. \`currency\` is the currency of every amount in the list, and entries carry none of their own, so once the list holds a non-zero amount a change to another currency is refused with 409 \`currency_immutable\`, naming the list and the currency it stays in — nothing converts, and a re-denomination would silently re-price the whole book. \`status: "inactive"\` takes the list out of every quote immediately while keeping its prices — the reversible way to stop selling on a list, and the one to reach for instead of deleting it. \`code\` is the handle imports and integrations address the list by, and a code another list already holds is a 409.

\`is_default\` may be restated as it stands, never changed: a change that sets or clears it is refused with 400 \`default_via_make_default\`. \`POST /prices/lists/{list_id}/make-default\` moves the flag and demotes in the same call. On every write rule a change is checked only where a value changes, so a list stored before a rule existed can be saved back as it is.`)
  .option(`--id <id>`, `The price list, by id.`)
  .option(`--channel-id <channel-id>`, `Scope: only this sales channel. Beats the open lists, loses to contact, organization and segment.`)
  .option(`--code <code>`, `Unique list code per tenant — the handle every import and integration addresses this list by. A code already in use answers 409.`)
  .option(`--contact-id <contact-id>`, `Scope: only this contact. The most specific scope there is — it beats organization, channel and every open list, whatever their priority.`)
  .option(`--currency <currency>`, `ISO 4217 code (default EUR) — the currency of EVERY amount in this list, since entries carry none of their own. Resolution only considers lists matching the currency of the call; nothing is ever converted.`)
  .option(`--description <description>`, `Free text for whoever maintains the list — why it exists and who it is for. Never shown to a buyer.`)
  .option(
    `--is-default [value]`,
    `The fallback list. Within its group it sorts LAST, so it wins only where nothing more specific priced the item. Taken on a create only while no list carries the flag (409 default_exists otherwise); a change may restate it but never move it (400 default_via_make_default). prices.lists.make-default moves it.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--kind <kind>`, `Default 'standard'. 'promotion' marks the list's prices as a promotion: when it prices an item, resolve can answer the price without any promotion list as the compare price (setting compare_price_promotion). Anything else is refused with 400 invalid_kind.`)
  .option(`--labels <labels>`, `Localised names, keyed by language tag — {"de": "Händlerpreise", "en": "Dealer prices"}. Omit to show \`name\` everywhere.`)
  .option(`--metadata <metadata>`, `Free-form bag: whatever JSON object you write round-trips exactly, and this app never reads it. Its keys are yours — ERP provenance is the usual content.`)
  .option(`--name <name>`, `Operator-facing name, shown wherever a human picks a list.`)
  .option(`--organization-id <organization-id>`, `Scope: only buyers of this organization. Beats channel-scoped and open lists.`)
  .option(`--priority <priority>`, `Tie-break WITHIN a specificity group (higher wins, default 0). It never beats scope: an organization list at 0 still wins over an open list at 100.`, parseInteger)
  .option(
    `--requires-auth [value]`,
    `Gate: when true the list resolves only for an authenticated buyer (contact or organization context); anonymous resolve calls get on_request. Default false (open to everyone).`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--segment-code <segment-code>`, `Scope: every buyer in this buyer segment — a GROUP of organizations, which is how a graduated price book is expressed without one list per organization. The segment’s own code, matched exactly against the segment_codes a resolve call states. Ranks between organization and channel.`)
  .option(`--status <status>`, `Default 'active' — only active lists resolve. 'inactive' retires a list without deleting its prices.`)
  .option(`--tax-basis <tax-basis>`, `Whether the amounts in this list are net (tax excluded) or gross (tax included) — the one fact a price cannot be without. Omit (null) to inherit the tenant's tax_inclusive_default setting; the resolve answer names which of the two decided under tax_basis_source.`)
  .option(
    `--tax-included [value]`,
    `LEGACY mirror of tax_basis. false is the column default and is NOT read as a statement of intent; true is read as gross, and only where tax_basis is null. Prefer tax_basis.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--valid-from <valid-from>`, `Start of the validity window of the WHOLE list (ISO 8601); null = open-ended. Outside it the list is not a candidate at all.`)
  .option(`--valid-until <valid-until>`, `End of the validity window of the whole list; null = open-ended. Lets a season expire on its own instead of being deactivated by hand.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, channelId, code, contactId, currency, description, isDefault, kind, labels, metadata, name, organizationId, priority, requiresAuth, segmentCode, status, taxBasis, taxIncluded, validFrom, validUntil, idempotencyKey } = await promptForMissing(
          _options,
          listsUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/lists\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (channelId !== undefined) {
          _payload["channel_id"] = channelId;
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (isDefault !== undefined) {
          _payload["is_default"] = isDefault;
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (labels !== undefined) {
          _payload["labels"] = resolveBodyParam(labels);
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (priority !== undefined) {
          _payload["priority"] = priority;
        }
        if (requiresAuth !== undefined) {
          _payload["requires_auth"] = requiresAuth;
        }
        if (segmentCode !== undefined) {
          _payload["segment_code"] = segmentCode;
        }
        if (status !== undefined) {
          _payload["status"] = status;
        }
        if (taxBasis !== undefined) {
          _payload["tax_basis"] = taxBasis;
        }
        if (taxIncluded !== undefined) {
          _payload["tax_included"] = taxIncluded;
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
registerPromptSpecs(prices.commands.at(-1)!, listsUpdateSpecs, { method: "put" });
const listsCopySpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The price list, by id.", type: "string", required: true, resource: { listPath: "/prices/lists", hasLimit: true } },
  { key: "code", option: "--code <code>", name: "code", description: "The code of the new list, unique per tenant like every list code.", type: "string", required: true },
  { key: "parts", option: "--parts [parts...]", name: "parts", description: "What the copy takes along: `prices` copies every entry of the source. Empty or absent copies the list header only.", type: "array", required: false, enum: ["prices"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`lists-copy`)
  .description(`A new price list from this one (PE-1053, „Kopie anlegen“). It keeps every setting of the source — name, labels, currency, tax basis, buyer scope, priority, validity — starts \`inactive\` and never as the default, and takes the source's entries when \`parts\` names \`prices\`. Sync columns (\`external_id\`, \`external_refs\`, \`source_*\`) stay behind: the copy is nobody's import. The market assignment lives in the platform's scope registry, not on the row, so the copy starts global. A failure after the new list was written deletes it again, entries included.`)
  .option(`--id <id>`, `The price list, by id.`)
  .option(`--code <code>`, `The code of the new list, unique per tenant like every list code.`)
  .option(`--parts [parts...]`, `What the copy takes along: \`prices\` copies every entry of the source. Empty or absent copies the list header only.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, code, parts, idempotencyKey } = await promptForMissing(
          _options,
          listsCopySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/lists\/{id}\/copy".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
        if (parts !== undefined) {
          _payload["parts"] = parts;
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
registerPromptSpecs(prices.commands.at(-1)!, listsCopySpecs, { method: "post" });
const listsRestoreSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The price list, by id.", type: "string", required: true, resource: { listPath: "/prices/lists", hasLimit: true } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`lists-restore`)
  .description(`Brings a list in the trash back as it was, entries included: from the next resolve call it prices again. Everything trashed in the same action comes back with it. Takes the same right as deleting. A list that is not in the trash answers 409 \`not_in_trash\`.`)
  .option(`--id <id>`, `The price list, by id.`)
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
          listsRestoreSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/lists\/{id}\/restore".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(prices.commands.at(-1)!, listsRestoreSpecs, { method: "post" });
const entriesListSpecs: PromptSpec[] = [
  { key: "listId", option: "--list-id <list-id>", name: "list_id", description: "The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.", type: "string", required: true, resource: { listPath: "/prices/lists", hasLimit: true } },
  { key: "id", option: "--id <id>", name: "id", description: "Filter to one entry by id, within this list.", type: "string", required: false },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "Filter to one product — the whole tier ladder that prices it, in this list.", type: "string", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", description: "Filter by exact SKU. Not a prefix and not case-insensitive — the bulk adjust route is where `sku_prefix` lives.", type: "string", required: false },
  { key: "priceType", option: "--price-type <price-type>", name: "price_type", description: "Filter by entry type. `on_request` selects the explicit no-price markers, which is how to audit what a list refuses to quote.", type: "string", required: false, enum: ["standard","on_request"] },
  { key: "quantityMin", option: "--quantity-min <quantity-min>", name: "quantity_min", description: "Filter to one exact tier threshold — `?quantity_min=1` is the base rung of every ladder in the list.", type: "number", required: false },
  { key: "unitPrice", option: "--unit-price <unit-price>", name: "unit_price", description: "Filter to entries at one exact amount, in the list’s currency and on its tax basis. Equality, not a range — `?unit_price=0` finds the rows nobody has priced yet.", type: "number", required: false },
  { key: "unit", option: "--unit <unit>", name: "unit", description: "Filter by exact unit of measure.", type: "string", required: false },
  { key: "priceQuantity", option: "--price-quantity <price-quantity>", name: "price_quantity", description: "Filter to the entries whose amount is the price of exactly this many units — `?price_quantity=100` is every line priced per hundred. Equality, not a range.", type: "number", required: false },
  { key: "priceQuantityUnit", option: "--price-quantity-unit <price-quantity-unit>", name: "price_quantity_unit", description: "Filter by the exact unit the price quantity counts in. It is not the same column as `unit`: a line can be priced per 100 kg for an article sold by the piece.", type: "string", required: false },
  { key: "referencePrice", option: "--reference-price <reference-price>", name: "reference_price", description: "Filter to the entries stating exactly this reference price (RRP). Equality, not a range. The column is never priced with; it only feeds the compare price.", type: "number", required: false },
  { key: "discountPercent", option: "--discount-percent <discount-percent>", name: "discount_percent", description: "Filter to the entries carrying exactly this stated line discount. The column is never applied to a price, so this audits what a source sent, not what a buyer pays.", type: "number", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "Filter by the exact label the source gave the line. Exact match, not a search.", type: "string", required: false },
  { key: "validFrom", option: "--valid-from <valid-from>", name: "valid_from", description: "Exact equality on the start of the entry’s own validity — matched to the stored microsecond, not a range. This app publishes no from/until query; narrow a period client-side, or by `order` plus `limit`.", type: "string", required: false },
  { key: "validUntil", option: "--valid-until <valid-until>", name: "valid_until", description: "Exact equality on the end of the entry’s own validity — matched to the stored microsecond, not a range. This app publishes no from/until query; narrow a period client-side, or by `order` plus `limit`.", type: "string", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Exact equality on the creation instant — matched to the stored microsecond, not a range. This app publishes no from/until query; narrow a period client-side, or by `order` plus `limit`.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "Exact equality on the last change — a bulk adjust only writes the rows whose price actually moved — matched to the stored microsecond, not a range. This app publishes no from/until query; narrow a period client-side, or by `order` plus `limit`.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "Filter by the key the system that OWNS the price entry knows it by — how an import finds the row it wrote last run. Exact match; a price entry maintained here carries none and is never answered by it.", type: "string", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "Filter to the price entrys last confirmed against their source at exactly this instant. A filter is an equality, so bounding a period means sorting with `order` and paging.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. Anything else is refused with 400.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
prices
  .command(`entries-list`)
  .description(`The prices inside one list, a page at a time. An entry is a rung rather than "the price of a product": it carries a quantity threshold, an amount and a unit, its own validity window, and — where the answer is deliberately no number at all — an \`on_request\` marker instead of one. So this page is where the quantity tiers, the promo windows and the "ask us" markers of a book are read.

The ladder of one item is the set of entries sharing an identity, so \`?product_id=…\` (or \`?sku=…\`) is how a caller reads the Staffel a resolve answer was built from, and \`?price_type=on_request\` is how the markers are audited. The response also carries \`page\` and \`filter\` like every other list, and an unknown list_id answers 404 instead of an empty page.`)
  .option(`--list-id <list-id>`, `The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.`)
  .option(`--id <id>`, `Filter to one entry by id, within this list.`)
  .option(`--product-id <product-id>`, `Filter to one product — the whole tier ladder that prices it, in this list.`)
  .option(`--sku <sku>`, `Filter by exact SKU. Not a prefix and not case-insensitive — the bulk adjust route is where \`sku_prefix\` lives.`)
  .option(`--price-type <price-type>`, `Filter by entry type. \`on_request\` selects the explicit no-price markers, which is how to audit what a list refuses to quote.`)
  .option(`--quantity-min <quantity-min>`, `Filter to one exact tier threshold — \`?quantity_min=1\` is the base rung of every ladder in the list.`, parseNumber)
  .option(`--unit-price <unit-price>`, `Filter to entries at one exact amount, in the list’s currency and on its tax basis. Equality, not a range — \`?unit_price=0\` finds the rows nobody has priced yet.`, parseNumber)
  .option(`--unit <unit>`, `Filter by exact unit of measure.`)
  .option(`--price-quantity <price-quantity>`, `Filter to the entries whose amount is the price of exactly this many units — \`?price_quantity=100\` is every line priced per hundred. Equality, not a range.`, parseNumber)
  .option(`--price-quantity-unit <price-quantity-unit>`, `Filter by the exact unit the price quantity counts in. It is not the same column as \`unit\`: a line can be priced per 100 kg for an article sold by the piece.`)
  .option(`--reference-price <reference-price>`, `Filter to the entries stating exactly this reference price (RRP). Equality, not a range. The column is never priced with; it only feeds the compare price.`, parseNumber)
  .option(`--discount-percent <discount-percent>`, `Filter to the entries carrying exactly this stated line discount. The column is never applied to a price, so this audits what a source sent, not what a buyer pays.`, parseNumber)
  .option(`--description <description>`, `Filter by the exact label the source gave the line. Exact match, not a search.`)
  .option(`--valid-from <valid-from>`, `Exact equality on the start of the entry’s own validity — matched to the stored microsecond, not a range. This app publishes no from/until query; narrow a period client-side, or by \`order\` plus \`limit\`.`)
  .option(`--valid-until <valid-until>`, `Exact equality on the end of the entry’s own validity — matched to the stored microsecond, not a range. This app publishes no from/until query; narrow a period client-side, or by \`order\` plus \`limit\`.`)
  .option(`--created-at <created-at>`, `Exact equality on the creation instant — matched to the stored microsecond, not a range. This app publishes no from/until query; narrow a period client-side, or by \`order\` plus \`limit\`.`)
  .option(`--updated-at <updated-at>`, `Exact equality on the last change — a bulk adjust only writes the rows whose price actually moved — matched to the stored microsecond, not a range. This app publishes no from/until query; narrow a period client-side, or by \`order\` plus \`limit\`.`)
  .option(`--external-id <external-id>`, `Filter by the key the system that OWNS the price entry knows it by — how an import finds the row it wrote last run. Exact match; a price entry maintained here carries none and is never answered by it.`)
  .option(`--source-synced-at <source-synced-at>`, `Filter to the price entrys last confirmed against their source at exactly this instant. A filter is an equality, so bounding a period means sorting with \`order\` and paging.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. Anything else is refused with 400.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { listId, id, productId, sku, priceType, quantityMin, unitPrice, unit, priceQuantity, priceQuantityUnit, referencePrice, discountPercent, description, validFrom, validUntil, createdAt, updatedAt, externalId, sourceSyncedAt, limit, offset, order, filter } = await promptForMissing(
          _options,
          entriesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/lists\/{list_id}\/entries".replace("{list_id}", encodeURIComponent(simpleValue(listId, false, false)));
        const _query: QueryPair[] = [];
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (productId !== undefined) {
          appendQuery(_query, "product_id", productId, "form", true, false);
        }
        if (sku !== undefined) {
          appendQuery(_query, "sku", sku, "form", true, false);
        }
        if (priceType !== undefined) {
          appendQuery(_query, "price_type", priceType, "form", true, false);
        }
        if (quantityMin !== undefined) {
          appendQuery(_query, "quantity_min", quantityMin, "form", true, false);
        }
        if (unitPrice !== undefined) {
          appendQuery(_query, "unit_price", unitPrice, "form", true, false);
        }
        if (unit !== undefined) {
          appendQuery(_query, "unit", unit, "form", true, false);
        }
        if (priceQuantity !== undefined) {
          appendQuery(_query, "price_quantity", priceQuantity, "form", true, false);
        }
        if (priceQuantityUnit !== undefined) {
          appendQuery(_query, "price_quantity_unit", priceQuantityUnit, "form", true, false);
        }
        if (referencePrice !== undefined) {
          appendQuery(_query, "reference_price", referencePrice, "form", true, false);
        }
        if (discountPercent !== undefined) {
          appendQuery(_query, "discount_percent", discountPercent, "form", true, false);
        }
        if (description !== undefined) {
          appendQuery(_query, "description", description, "form", true, false);
        }
        if (validFrom !== undefined) {
          appendQuery(_query, "valid_from", validFrom, "form", true, false);
        }
        if (validUntil !== undefined) {
          appendQuery(_query, "valid_until", validUntil, "form", true, false);
        }
        if (createdAt !== undefined) {
          appendQuery(_query, "created_at", createdAt, "form", true, false);
        }
        if (updatedAt !== undefined) {
          appendQuery(_query, "updated_at", updatedAt, "form", true, false);
        }
        if (externalId !== undefined) {
          appendQuery(_query, "external_id", externalId, "form", true, false);
        }
        if (sourceSyncedAt !== undefined) {
          appendQuery(_query, "source_synced_at", sourceSyncedAt, "form", true, false);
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
registerPromptSpecs(prices.commands.at(-1)!, entriesListSpecs, { method: "get" });
const entriesCreateSpecs: PromptSpec[] = [
  { key: "listId", option: "--list-id <list-id>", name: "list_id", description: "The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.", type: "string", required: true, resource: { listPath: "/prices/lists", hasLimit: true } },
  { key: "description", option: "--description <description>", name: "description", description: "The source’s own label for this price line — what a price book prints next to the amount. Free text, never read into a price, and not the LIST’s description.", type: "string", required: false },
  { key: "discountPercent", option: "--discount-percent <discount-percent>", name: "discount_percent", description: "The line discount the SOURCE stated, kept so a document can show it. NEVER APPLIED: unit_price is the authoritative amount and resolution never computes with this field. Import it as it arrived and subtract nothing.", type: "number", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form bag: whatever JSON object you write round-trips exactly, and this app never reads it. Its keys are yours.", type: "object", required: false },
  { key: "priceQuantity", option: "--price-quantity <price-quantity>", name: "price_quantity", description: "How many units unit_price is the price OF — 100 for a price per 100 m. Omit (null) for one, the ordinary case. A resolution divides unit_price by it to answer the price of one unit.", type: "number", required: false },
  { key: "priceQuantityUnit", option: "--price-quantity-unit <price-quantity-unit>", name: "price_quantity_unit", description: "The unit price_quantity counts in — NOT a duplicate of `unit`. A line can be priced per 100 kg for an article sold by the piece, and both come off the same source line. A resolution converts it into `unit` within one family — mass (mg, g, kg, t), length (mm, cm, dm, m, km), area (mm2, cm2, dm2, m2) and volume (ml, cl, dl, l, hl, cm3, dm3, m3), by symbol or UN/ECE code (KGM, MTR, LTR, …) — and answers an item whose two units no factor joins `on_request` with `unit_not_convertible`, never a wrong price.", type: "string", required: false },
  { key: "priceType", option: "--price-type <price-type>", name: "price_type", description: "Default 'standard'; 'on_request' is the explicit no-price marker — it STOPS resolution for this item on this list and answers \"price on request\" even where a cheaper list exists.", type: "string", required: false, enum: ["standard","on_request"] },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "The product this rung prices. An entry needs product_id or sku — the row CHECK enforces it.", type: "string", required: false },
  { key: "quantityMin", option: "--quantity-min <quantity-min>", name: "quantity_min", description: "Tier threshold (Staffelpreis): this price applies from this quantity upwards (default 1). The rungs of one item are the entries sharing its identity; the highest threshold at or below the requested quantity wins.", type: "number", required: false },
  { key: "referencePrice", option: "--reference-price <reference-price>", name: "reference_price", description: "The recommended retail price (RRP) the source stated for this line, on the same terms as unit_price (per price_quantity units, list currency, list tax basis). Never priced with: resolve answers it as the compare price with reason rrp when the compare_price_rrp setting is on and it is higher than the price. Below 0 is refused with 400 invalid_reference_price.", type: "number", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", description: "The article number this rung prices (alternative to product_id). Matched exactly on resolve — never normalised or case-folded.", type: "string", required: false },
  { key: "unit", option: "--unit <unit>", name: "unit", description: "Unit of measure the price is per — free text, neither validated nor converted here. A resolve call’s `quantity` is counted in it.", type: "string", required: false },
  { key: "unitPrice", option: "--unit-price <unit-price>", name: "unit_price", description: "The price of `price_quantity` units of `unit` (of ONE where it is null), in the LIST’s currency and on the LIST’s tax basis — a decimal amount in major units (19.90), never minor units/cents. Stored at 4 decimals and echoed back exactly as sent (default 0).", type: "number", required: false },
  { key: "validFrom", option: "--valid-from <valid-from>", name: "valid_from", description: "Start of this entry’s own validity (ISO 8601) — how a promo price is expressed: a second rung, live only for its window. null = open-ended.", type: "string", required: false },
  { key: "validUntil", option: "--valid-until <valid-until>", name: "valid_until", description: "End of this entry’s own validity; null = open-ended. Outside it the rung is skipped and the ladder resolves as if it were not there.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`entries-create`)
  .description(`Adds ONE rung to one item's quantity ladder in this list. The only thing an entry must have is an identity — \`product_id\` or \`sku\`, which the row CHECK enforces; everything else defaults, and one of those defaults deserves a warning.

\`unit_price\` defaults to **0**. That is the one door through which a zero price enters an app whose whole doctrine is that a missing price is \`on_request\` and never €0: a create that forgets the amount publishes a free item, and the storefront shows 0.00 instead of "price on request". Send the amount, or send \`price_type: "on_request"\` where there genuinely is none. The amount is per ONE unit of \`unit\`, in the LIST's currency (entries carry none) and on the LIST's tax basis, as a decimal in major units — 19.90, never 1990.

Nothing enforces one rung per (item, quantity) on this route: create the same \`quantity_min\` twice and both rows come back in the resolved \`tiers\`, with the last of them setting the price — an ambiguous ladder no error ever mentions (a replace or an import refuses such a payload as \`duplicate_tier\`). \`quantity_min\` defaults to 1 and \`price_type\` to \`standard\`.

This route is for a rung at a time. A whole ladder in one call is \`POST …/entries/ladder\`, an import is \`POST …/entries/bulk\`, and a complete rewrite of the book is \`PUT …/entries\`. An unknown \`list_id\` answers 404 rather than attaching a price to nothing.`)
  .option(`--list-id <list-id>`, `The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.`)
  .option(`--description <description>`, `The source’s own label for this price line — what a price book prints next to the amount. Free text, never read into a price, and not the LIST’s description.`)
  .option(`--discount-percent <discount-percent>`, `The line discount the SOURCE stated, kept so a document can show it. NEVER APPLIED: unit_price is the authoritative amount and resolution never computes with this field. Import it as it arrived and subtract nothing.`, parseNumber)
  .option(`--metadata <metadata>`, `Free-form bag: whatever JSON object you write round-trips exactly, and this app never reads it. Its keys are yours.`)
  .option(`--price-quantity <price-quantity>`, `How many units unit_price is the price OF — 100 for a price per 100 m. Omit (null) for one, the ordinary case. A resolution divides unit_price by it to answer the price of one unit.`, parseNumber)
  .option(`--price-quantity-unit <price-quantity-unit>`, `The unit price_quantity counts in — NOT a duplicate of \`unit\`. A line can be priced per 100 kg for an article sold by the piece, and both come off the same source line. A resolution converts it into \`unit\` within one family — mass (mg, g, kg, t), length (mm, cm, dm, m, km), area (mm2, cm2, dm2, m2) and volume (ml, cl, dl, l, hl, cm3, dm3, m3), by symbol or UN/ECE code (KGM, MTR, LTR, …) — and answers an item whose two units no factor joins \`on_request\` with \`unit_not_convertible\`, never a wrong price.`)
  .option(`--price-type <price-type>`, `Default 'standard'; 'on_request' is the explicit no-price marker — it STOPS resolution for this item on this list and answers "price on request" even where a cheaper list exists.`)
  .option(`--product-id <product-id>`, `The product this rung prices. An entry needs product_id or sku — the row CHECK enforces it.`)
  .option(`--quantity-min <quantity-min>`, `Tier threshold (Staffelpreis): this price applies from this quantity upwards (default 1). The rungs of one item are the entries sharing its identity; the highest threshold at or below the requested quantity wins.`, parseNumber)
  .option(`--reference-price <reference-price>`, `The recommended retail price (RRP) the source stated for this line, on the same terms as unit_price (per price_quantity units, list currency, list tax basis). Never priced with: resolve answers it as the compare price with reason rrp when the compare_price_rrp setting is on and it is higher than the price. Below 0 is refused with 400 invalid_reference_price.`, parseNumber)
  .option(`--sku <sku>`, `The article number this rung prices (alternative to product_id). Matched exactly on resolve — never normalised or case-folded.`)
  .option(`--unit <unit>`, `Unit of measure the price is per — free text, neither validated nor converted here. A resolve call’s \`quantity\` is counted in it.`)
  .option(`--unit-price <unit-price>`, `The price of \`price_quantity\` units of \`unit\` (of ONE where it is null), in the LIST’s currency and on the LIST’s tax basis — a decimal amount in major units (19.90), never minor units/cents. Stored at 4 decimals and echoed back exactly as sent (default 0).`, parseNumber)
  .option(`--valid-from <valid-from>`, `Start of this entry’s own validity (ISO 8601) — how a promo price is expressed: a second rung, live only for its window. null = open-ended.`)
  .option(`--valid-until <valid-until>`, `End of this entry’s own validity; null = open-ended. Outside it the rung is skipped and the ladder resolves as if it were not there.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { listId, description, discountPercent, metadata, priceQuantity, priceQuantityUnit, priceType, productId, quantityMin, referencePrice, sku, unit, unitPrice, validFrom, validUntil, idempotencyKey } = await promptForMissing(
          _options,
          entriesCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/lists\/{list_id}\/entries".replace("{list_id}", encodeURIComponent(simpleValue(listId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (discountPercent !== undefined) {
          _payload["discount_percent"] = discountPercent;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (priceQuantity !== undefined) {
          _payload["price_quantity"] = priceQuantity;
        }
        if (priceQuantityUnit !== undefined) {
          _payload["price_quantity_unit"] = priceQuantityUnit;
        }
        if (priceType !== undefined) {
          _payload["price_type"] = priceType;
        }
        if (productId !== undefined) {
          _payload["product_id"] = productId;
        }
        if (quantityMin !== undefined) {
          _payload["quantity_min"] = quantityMin;
        }
        if (referencePrice !== undefined) {
          _payload["reference_price"] = referencePrice;
        }
        if (sku !== undefined) {
          _payload["sku"] = sku;
        }
        if (unit !== undefined) {
          _payload["unit"] = unit;
        }
        if (unitPrice !== undefined) {
          _payload["unit_price"] = unitPrice;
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
registerPromptSpecs(prices.commands.at(-1)!, entriesCreateSpecs, { method: "post" });
const entriesReplaceSpecs: PromptSpec[] = [
  { key: "listId", option: "--list-id <list-id>", name: "list_id", description: "The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.", type: "string", required: true, resource: { listPath: "/prices/lists", hasLimit: true } },
  { key: "entries", option: "--entries <entries>", name: "entries", description: "The complete new entry set (set semantics).", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`entries-replace`)
  .description(`Set semantics over the WHOLE list, not over one item: every entry of the list is deleted and the payload becomes the complete new book. It exists for the two callers that genuinely hold the whole book in hand — the Cockpit's table editor, whose save is this call, and a small import. \`entries: []\` is a legal payload and empties the list — the items it priced then resolve from the next candidate list, or come back \`on_request\`.

Two consequences of "insert, then delete". Every row is inserted fresh, so all entry ids change and anything holding one is stale afterwards. And it is not a transaction: the new rows go out in bulk first and the old ones are removed after, so a write the store refuses leaves the list as it was, and a failure between the two leaves both sets — repeat the call. The whole payload is normalized and validated BEFORE the first write — a malformed row is a 400 with the list untouched.

For a book of any size, or for adding to one you want to keep, use \`POST …/entries/bulk\`: it upserts in chunks and never wipes.`)
  .option(`--list-id <list-id>`, `The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.`)
  .option(`--entries <entries>`, `The complete new entry set (set semantics).`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { listId, entries, idempotencyKey } = await promptForMissing(
          _options,
          entriesReplaceSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/lists\/{list_id}\/entries".replace("{list_id}", encodeURIComponent(simpleValue(listId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (entries !== undefined) {
          _payload["entries"] = resolveBodyParam(entries);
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
registerPromptSpecs(prices.commands.at(-1)!, entriesReplaceSpecs, { method: "put" });
const entriesAdjustSpecs: PromptSpec[] = [
  { key: "listId", option: "--list-id <list-id>", name: "list_id", description: "The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.", type: "string", required: true, resource: { listPath: "/prices/lists", hasLimit: true } },
  { key: "amount", option: "--amount <amount>", name: "amount", description: "Absolute change added to every unit price, in the list's currency.", type: "number", required: false },
  { key: "dryRun", option: "--dry-run <dry-run>", name: "dry_run", description: "true writes nothing and answers the same preview — what the Cockpit dialog shows before it commits.", type: "boolean", required: false },
  { key: "percent", option: "--percent <percent>", name: "percent", description: "Relative change in percent: 5 raises by 5 %, -10 cuts by 10 %.", type: "number", required: false },
  { key: "rounding", option: "--rounding <rounding>", name: "rounding", description: "Ending the computed prices snap to (nearest match). Omit to use the tenant's bulk_adjust_rounding setting.", type: "string", required: false, enum: ["exact","whole","ending_99","ending_95","ending_50"] },
  { key: "skuPrefix", option: "--sku-prefix <sku-prefix>", name: "sku_prefix", description: "Restrict the change to entries whose SKU starts with this (a prefix, case-sensitive, no wildcards). Entries identified only by product_id never match a prefix. Omit to change the whole list.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`entries-adjust`)
  .description(`Moves every priced entry of the list at once, in whichever of the two ways a merchant thinks about a price change: \`percent\` for a relative one (5 raises everything by 5 %) or \`amount\` for a flat one added to every unit price. One or the other, never both, and \`sku_prefix\` narrows the change to part of the book. On-request entries are never touched, because a percentage of "ask us" is not a number.

The other half of a bulk change is what the arithmetic leaves behind: a 7 % increase turns 19.90 into 21.293, which no merchant prints. Results are therefore rounded to the tenant's price_precision/rounding_mode and then snapped to a declared merchant price ending — x.99, x.95, a whole number — either the one this call names or the tenant's \`bulk_adjust_rounding\`. dry_run answers the same preview and writes nothing, which is what the Cockpit dialog shows before it commits.`)
  .option(`--list-id <list-id>`, `The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.`)
  .option(`--amount <amount>`, `Absolute change added to every unit price, in the list's currency.`, parseNumber)
  .option(
    `--dry-run [value]`,
    `true writes nothing and answers the same preview — what the Cockpit dialog shows before it commits.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--percent <percent>`, `Relative change in percent: 5 raises by 5 %, -10 cuts by 10 %.`, parseNumber)
  .option(`--rounding <rounding>`, `Ending the computed prices snap to (nearest match). Omit to use the tenant's bulk_adjust_rounding setting.`)
  .option(`--sku-prefix <sku-prefix>`, `Restrict the change to entries whose SKU starts with this (a prefix, case-sensitive, no wildcards). Entries identified only by product_id never match a prefix. Omit to change the whole list.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { listId, amount, dryRun, percent, rounding, skuPrefix, idempotencyKey } = await promptForMissing(
          _options,
          entriesAdjustSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/lists\/{list_id}\/entries\/adjust".replace("{list_id}", encodeURIComponent(simpleValue(listId, false, false)));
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
        if (dryRun !== undefined) {
          _payload["dry_run"] = dryRun;
        }
        if (percent !== undefined) {
          _payload["percent"] = percent;
        }
        if (rounding !== undefined) {
          _payload["rounding"] = rounding;
        }
        if (skuPrefix !== undefined) {
          _payload["sku_prefix"] = skuPrefix;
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
registerPromptSpecs(prices.commands.at(-1)!, entriesAdjustSpecs, { method: "post" });
const entriesBulkSpecs: PromptSpec[] = [
  { key: "listId", option: "--list-id <list-id>", name: "list_id", description: "The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.", type: "string", required: true, resource: { listPath: "/prices/lists", hasLimit: true } },
  { key: "entries", option: "--entries <entries>", name: "entries", description: "At most 5000 rows per call — send a large book in chunks.", type: "object", required: true },
  { key: "mode", option: "--mode <mode>", name: "mode", description: "Default 'upsert': a row naming a rung the list already has (same product/sku AND quantity_min) updates it. 'append' always inserts — a re-run then duplicates the ladder, which is what makes an ambiguous tier table.", type: "string", required: false, enum: ["upsert","append"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`entries-bulk`)
  .description(`Adds entries to a list without wiping it, and UPSERTS rather than inserts: a row naming a rung the list already has (same product_id/sku AND quantity_min) updates that rung, so re-running an import corrects prices instead of duplicating the ladder. \`mode: 'append'\` keeps the old insert-everything behaviour. Inserts go out as one PostgREST bulk write per 1000 rows.

This is the route for a large price book, and a large book arrives in chunks: a call carries at most 5000 entries and a longer payload is refused with 400 rather than truncated, so an importer of 200 000 prices sends forty calls. Because the upsert is keyed on the rung rather than on a row id, the chunks may be re-sent and re-ordered freely — a chunk that lands twice writes the same prices twice.`)
  .option(`--list-id <list-id>`, `The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.`)
  .option(`--entries <entries>`, `At most 5000 rows per call — send a large book in chunks.`)
  .option(`--mode <mode>`, `Default 'upsert': a row naming a rung the list already has (same product/sku AND quantity_min) updates it. 'append' always inserts — a re-run then duplicates the ladder, which is what makes an ambiguous tier table.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { listId, entries, mode, idempotencyKey } = await promptForMissing(
          _options,
          entriesBulkSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/lists\/{list_id}\/entries\/bulk".replace("{list_id}", encodeURIComponent(simpleValue(listId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (entries !== undefined) {
          _payload["entries"] = resolveBodyParam(entries);
        }
        if (mode !== undefined) {
          _payload["mode"] = mode;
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
registerPromptSpecs(prices.commands.at(-1)!, entriesBulkSpecs, { method: "post" });
const entriesLadderSpecs: PromptSpec[] = [
  { key: "listId", option: "--list-id <list-id>", name: "list_id", description: "The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.", type: "string", required: true, resource: { listPath: "/prices/lists", hasLimit: true } },
  { key: "basePrice", option: "--base-price <base-price>", name: "base_price", description: "Price for ONE unit at the FIRST tier, in the list’s currency and on the list’s tax basis — a decimal amount in major units (19.90), never minor units/cents.", type: "number", required: true },
  { key: "discountPercent", option: "--discount-percent <discount-percent>", name: "discount_percent", description: "Discount applied per tier, COMPOUNDED down the ladder rather than off the base price: 5 gives 19.90 / 18.91 / 17.96. Default 0.", type: "number", required: false },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "The item the ladder prices.", type: "string", required: false },
  { key: "quantities", option: "--quantities <quantities>", name: "quantities", description: "Tier thresholds, ascending — an array of numbers or a comma-separated string ('1, 10, 50'). Duplicates are collapsed and the set is sorted. Default [1, 10, 50], at most 50 tiers.", type: "object", required: false },
  { key: "replace", option: "--replace <replace>", name: "replace", description: "Default true: the item's existing entries in this list are removed first, so the ladder IS the ladder. false appends.", type: "boolean", required: false },
  { key: "rounding", option: "--rounding <rounding>", name: "rounding", description: "Ending the computed prices snap to (nearest match). Omit to use the tenant's bulk_adjust_rounding setting.", type: "string", required: false, enum: ["exact","whole","ending_99","ending_95","ending_50"] },
  { key: "sku", option: "--sku <sku>", name: "sku", description: "The item the ladder prices (alternative to product_id).", type: "string", required: false },
  { key: "unit", option: "--unit <unit>", name: "unit", description: "Unit of measure carried onto every generated tier. Free text, neither validated nor converted.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`entries-ladder`)
  .description(`Writes a whole quantity-tier ladder (Staffelpreise) for ONE item in one call, instead of typing a rung at a time. Tiers are a flat quantity_min column on purpose — the ladder IS the set of entries sharing an identity, and resolve returns it sorted as one array. What was missing was the gesture: "19.90 from 1, 5 % off per tier at 10 and 50". Prices are rounded and snapped exactly as a bulk adjust is.`)
  .option(`--list-id <list-id>`, `The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.`)
  .option(`--base-price <base-price>`, `Price for ONE unit at the FIRST tier, in the list’s currency and on the list’s tax basis — a decimal amount in major units (19.90), never minor units/cents.`, parseNumber)
  .option(`--discount-percent <discount-percent>`, `Discount applied per tier, COMPOUNDED down the ladder rather than off the base price: 5 gives 19.90 / 18.91 / 17.96. Default 0.`, parseNumber)
  .option(`--product-id <product-id>`, `The item the ladder prices.`)
  .option(`--quantities <quantities>`, `Tier thresholds, ascending — an array of numbers or a comma-separated string ('1, 10, 50'). Duplicates are collapsed and the set is sorted. Default [1, 10, 50], at most 50 tiers.`)
  .option(
    `--replace [value]`,
    `Default true: the item's existing entries in this list are removed first, so the ladder IS the ladder. false appends.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--rounding <rounding>`, `Ending the computed prices snap to (nearest match). Omit to use the tenant's bulk_adjust_rounding setting.`)
  .option(`--sku <sku>`, `The item the ladder prices (alternative to product_id).`)
  .option(`--unit <unit>`, `Unit of measure carried onto every generated tier. Free text, neither validated nor converted.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { listId, basePrice, discountPercent, productId, quantities, replace, rounding, sku, unit, idempotencyKey } = await promptForMissing(
          _options,
          entriesLadderSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/lists\/{list_id}\/entries\/ladder".replace("{list_id}", encodeURIComponent(simpleValue(listId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (basePrice !== undefined) {
          _payload["base_price"] = basePrice;
        }
        if (discountPercent !== undefined) {
          _payload["discount_percent"] = discountPercent;
        }
        if (productId !== undefined) {
          _payload["product_id"] = productId;
        }
        if (quantities !== undefined) {
          _payload["quantities"] = resolveLooseParam(quantities);
        }
        if (replace !== undefined) {
          _payload["replace"] = replace;
        }
        if (rounding !== undefined) {
          _payload["rounding"] = rounding;
        }
        if (sku !== undefined) {
          _payload["sku"] = sku;
        }
        if (unit !== undefined) {
          _payload["unit"] = unit;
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
registerPromptSpecs(prices.commands.at(-1)!, entriesLadderSpecs, { method: "post" });
const entriesDeleteSpecs: PromptSpec[] = [
  { key: "listId", option: "--list-id <list-id>", name: "list_id", description: "The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.", type: "string", required: true, resource: { listPath: "/prices/lists", hasLimit: true } },
  { key: "id", option: "--id <id>", name: "id", description: "The price entry, by id. An entry that belongs to a different list answers 404.", type: "string", required: true, resource: { listPath: "/prices/lists/{list_id}/entries", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`entries-delete`)
  .description(`Removes ONE rung. The item keeps its other rungs and stays priced — which is exactly what makes the lowest rung the dangerous one to delete.

Below the first threshold the FIRST rung's price applies (a minimum quantity belongs to the catalog, not to the price ladder). So deleting the "from 1" rung of a 1/10/50 ladder does not make single units unpriced: it sells them at the 10-up volume price, silently, from the next resolve call onwards. Nothing in the answer marks that the ladder no longer starts where it used to.

Delete an item's LAST rung and this list stops pricing it altogether: the item falls through to the next candidate list, or comes back \`on_request\` — never €0. To retire a price without losing it, set the rung's \`price_type\` to \`on_request\` instead, or deactivate the list. An entry belonging to another list answers 404 rather than being deleted through the wrong parent.`)
  .option(`--list-id <list-id>`, `The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.`)
  .option(`--id <id>`, `The price entry, by id. An entry that belongs to a different list answers 404.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { listId, id, idempotencyKey } = await promptForMissing(
          _options,
          entriesDeleteSpecs,
          _command,
        );
        await confirmDestructive(`prices entries-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/lists\/{list_id}\/entries\/{id}".replace("{list_id}", encodeURIComponent(simpleValue(listId, false, false))).replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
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
registerPromptSpecs(prices.commands.at(-1)!, entriesDeleteSpecs, { method: "delete", destructive: true });
const entriesGetSpecs: PromptSpec[] = [
  { key: "listId", option: "--list-id <list-id>", name: "list_id", description: "The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.", type: "string", required: true, resource: { listPath: "/prices/lists", hasLimit: true } },
  { key: "id", option: "--id <id>", name: "id", description: "The price entry, by id. An entry that belongs to a different list answers 404.", type: "string", required: true, resource: { listPath: "/prices/lists/{list_id}/entries", hasLimit: true } },
];
prices
  .command(`entries-get`)
  .description(`One rung of one ladder, exactly as stored — nothing is rounded, converted or taxed on the way out. \`unit_price\` is the price of \`price_quantity\` units of \`unit\` (of ONE where it is null), in the LIST's currency and on the LIST's tax basis; the entry itself carries neither, which is why a rung read on its own is not yet a price you can show a buyer. \`POST /prices/resolve\` is what turns it into one: it picks the rung that applies to a quantity, names the basis, and adds the net/gross pair and the tax rate. The id is checked against the list in the path, so an entry belonging to another list answers 404 rather than being read through the wrong parent.`)
  .option(`--list-id <list-id>`, `The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.`)
  .option(`--id <id>`, `The price entry, by id. An entry that belongs to a different list answers 404.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { listId, id } = await promptForMissing(
          _options,
          entriesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/lists\/{list_id}\/entries\/{id}".replace("{list_id}", encodeURIComponent(simpleValue(listId, false, false))).replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(prices.commands.at(-1)!, entriesGetSpecs, { method: "get" });
const entriesUpdateSpecs: PromptSpec[] = [
  { key: "listId", option: "--list-id <list-id>", name: "list_id", description: "The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.", type: "string", required: true, resource: { listPath: "/prices/lists", hasLimit: true } },
  { key: "id", option: "--id <id>", name: "id", description: "The price entry, by id. An entry that belongs to a different list answers 404.", type: "string", required: true, resource: { listPath: "/prices/lists/{list_id}/entries", hasLimit: true } },
  { key: "description", option: "--description <description>", name: "description", description: "The source’s own label for this price line — what a price book prints next to the amount. Free text, never read into a price, and not the LIST’s description.", type: "string", required: false },
  { key: "discountPercent", option: "--discount-percent <discount-percent>", name: "discount_percent", description: "The line discount the SOURCE stated, kept so a document can show it. NEVER APPLIED: unit_price is the authoritative amount and resolution never computes with this field. Import it as it arrived and subtract nothing.", type: "number", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form bag: whatever JSON object you write round-trips exactly, and this app never reads it. Its keys are yours.", type: "object", required: false },
  { key: "priceQuantity", option: "--price-quantity <price-quantity>", name: "price_quantity", description: "How many units unit_price is the price OF — 100 for a price per 100 m. Omit (null) for one, the ordinary case. A resolution divides unit_price by it to answer the price of one unit.", type: "number", required: false },
  { key: "priceQuantityUnit", option: "--price-quantity-unit <price-quantity-unit>", name: "price_quantity_unit", description: "The unit price_quantity counts in — NOT a duplicate of `unit`. A line can be priced per 100 kg for an article sold by the piece, and both come off the same source line. A resolution converts it into `unit` within one family — mass (mg, g, kg, t), length (mm, cm, dm, m, km), area (mm2, cm2, dm2, m2) and volume (ml, cl, dl, l, hl, cm3, dm3, m3), by symbol or UN/ECE code (KGM, MTR, LTR, …) — and answers an item whose two units no factor joins `on_request` with `unit_not_convertible`, never a wrong price.", type: "string", required: false },
  { key: "priceType", option: "--price-type <price-type>", name: "price_type", description: "Default 'standard'; 'on_request' is the explicit no-price marker — it STOPS resolution for this item on this list and answers \"price on request\" even where a cheaper list exists.", type: "string", required: false, enum: ["standard","on_request"] },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "The product this rung prices. An entry needs product_id or sku — the row CHECK enforces it.", type: "string", required: false },
  { key: "quantityMin", option: "--quantity-min <quantity-min>", name: "quantity_min", description: "Tier threshold (Staffelpreis): this price applies from this quantity upwards (default 1). The rungs of one item are the entries sharing its identity; the highest threshold at or below the requested quantity wins.", type: "number", required: false },
  { key: "referencePrice", option: "--reference-price <reference-price>", name: "reference_price", description: "The recommended retail price (RRP) the source stated for this line, on the same terms as unit_price (per price_quantity units, list currency, list tax basis). Never priced with: resolve answers it as the compare price with reason rrp when the compare_price_rrp setting is on and it is higher than the price. Below 0 is refused with 400 invalid_reference_price.", type: "number", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", description: "The article number this rung prices (alternative to product_id). Matched exactly on resolve — never normalised or case-folded.", type: "string", required: false },
  { key: "unit", option: "--unit <unit>", name: "unit", description: "Unit of measure the price is per — free text, neither validated nor converted here. A resolve call’s `quantity` is counted in it.", type: "string", required: false },
  { key: "unitPrice", option: "--unit-price <unit-price>", name: "unit_price", description: "The price of `price_quantity` units of `unit` (of ONE where it is null), in the LIST’s currency and on the LIST’s tax basis — a decimal amount in major units (19.90), never minor units/cents. Stored at 4 decimals and echoed back exactly as sent (default 0).", type: "number", required: false },
  { key: "validFrom", option: "--valid-from <valid-from>", name: "valid_from", description: "Start of this entry’s own validity (ISO 8601) — how a promo price is expressed: a second rung, live only for its window. null = open-ended.", type: "string", required: false },
  { key: "validUntil", option: "--valid-until <valid-until>", name: "valid_until", description: "End of this entry’s own validity; null = open-ended. Outside it the rung is skipped and the ladder resolves as if it were not there.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`entries-update`)
  .description(`A partial update of one rung: send only what changes, a payload with no updatable column at all is refused, and the next resolve call reads what this one wrote.

Two edits reach further than the field they touch. Moving \`quantity_min\` moves the rung within the ladder and may land on a threshold the item already has — nothing stops it, and both rows then sit in the resolved \`tiers\`. Setting \`price_type: "on_request"\` on ONE rung takes the WHOLE item off price in this list: resolution stops there and answers "price on request" even though the other rungs still carry amounts, and even where a less specific list would have priced it. That is the intended way to say "ask us" for an item, and a surprise if you meant to retire a single tier.

What this route cannot change is what the amount MEANS: currency and tax basis belong to the list, so re-denominating or switching net/gross is a list edit, not an entry edit. An entry of another list answers 404.`)
  .option(`--list-id <list-id>`, `The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.`)
  .option(`--id <id>`, `The price entry, by id. An entry that belongs to a different list answers 404.`)
  .option(`--description <description>`, `The source’s own label for this price line — what a price book prints next to the amount. Free text, never read into a price, and not the LIST’s description.`)
  .option(`--discount-percent <discount-percent>`, `The line discount the SOURCE stated, kept so a document can show it. NEVER APPLIED: unit_price is the authoritative amount and resolution never computes with this field. Import it as it arrived and subtract nothing.`, parseNumber)
  .option(`--metadata <metadata>`, `Free-form bag: whatever JSON object you write round-trips exactly, and this app never reads it. Its keys are yours.`)
  .option(`--price-quantity <price-quantity>`, `How many units unit_price is the price OF — 100 for a price per 100 m. Omit (null) for one, the ordinary case. A resolution divides unit_price by it to answer the price of one unit.`, parseNumber)
  .option(`--price-quantity-unit <price-quantity-unit>`, `The unit price_quantity counts in — NOT a duplicate of \`unit\`. A line can be priced per 100 kg for an article sold by the piece, and both come off the same source line. A resolution converts it into \`unit\` within one family — mass (mg, g, kg, t), length (mm, cm, dm, m, km), area (mm2, cm2, dm2, m2) and volume (ml, cl, dl, l, hl, cm3, dm3, m3), by symbol or UN/ECE code (KGM, MTR, LTR, …) — and answers an item whose two units no factor joins \`on_request\` with \`unit_not_convertible\`, never a wrong price.`)
  .option(`--price-type <price-type>`, `Default 'standard'; 'on_request' is the explicit no-price marker — it STOPS resolution for this item on this list and answers "price on request" even where a cheaper list exists.`)
  .option(`--product-id <product-id>`, `The product this rung prices. An entry needs product_id or sku — the row CHECK enforces it.`)
  .option(`--quantity-min <quantity-min>`, `Tier threshold (Staffelpreis): this price applies from this quantity upwards (default 1). The rungs of one item are the entries sharing its identity; the highest threshold at or below the requested quantity wins.`, parseNumber)
  .option(`--reference-price <reference-price>`, `The recommended retail price (RRP) the source stated for this line, on the same terms as unit_price (per price_quantity units, list currency, list tax basis). Never priced with: resolve answers it as the compare price with reason rrp when the compare_price_rrp setting is on and it is higher than the price. Below 0 is refused with 400 invalid_reference_price.`, parseNumber)
  .option(`--sku <sku>`, `The article number this rung prices (alternative to product_id). Matched exactly on resolve — never normalised or case-folded.`)
  .option(`--unit <unit>`, `Unit of measure the price is per — free text, neither validated nor converted here. A resolve call’s \`quantity\` is counted in it.`)
  .option(`--unit-price <unit-price>`, `The price of \`price_quantity\` units of \`unit\` (of ONE where it is null), in the LIST’s currency and on the LIST’s tax basis — a decimal amount in major units (19.90), never minor units/cents. Stored at 4 decimals and echoed back exactly as sent (default 0).`, parseNumber)
  .option(`--valid-from <valid-from>`, `Start of this entry’s own validity (ISO 8601) — how a promo price is expressed: a second rung, live only for its window. null = open-ended.`)
  .option(`--valid-until <valid-until>`, `End of this entry’s own validity; null = open-ended. Outside it the rung is skipped and the ladder resolves as if it were not there.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { listId, id, description, discountPercent, metadata, priceQuantity, priceQuantityUnit, priceType, productId, quantityMin, referencePrice, sku, unit, unitPrice, validFrom, validUntil, idempotencyKey } = await promptForMissing(
          _options,
          entriesUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/lists\/{list_id}\/entries\/{id}".replace("{list_id}", encodeURIComponent(simpleValue(listId, false, false))).replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (discountPercent !== undefined) {
          _payload["discount_percent"] = discountPercent;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (priceQuantity !== undefined) {
          _payload["price_quantity"] = priceQuantity;
        }
        if (priceQuantityUnit !== undefined) {
          _payload["price_quantity_unit"] = priceQuantityUnit;
        }
        if (priceType !== undefined) {
          _payload["price_type"] = priceType;
        }
        if (productId !== undefined) {
          _payload["product_id"] = productId;
        }
        if (quantityMin !== undefined) {
          _payload["quantity_min"] = quantityMin;
        }
        if (referencePrice !== undefined) {
          _payload["reference_price"] = referencePrice;
        }
        if (sku !== undefined) {
          _payload["sku"] = sku;
        }
        if (unit !== undefined) {
          _payload["unit"] = unit;
        }
        if (unitPrice !== undefined) {
          _payload["unit_price"] = unitPrice;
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
registerPromptSpecs(prices.commands.at(-1)!, entriesUpdateSpecs, { method: "put" });
const listsMakeDefaultSpecs: PromptSpec[] = [
  { key: "listId", option: "--list-id <list-id>", name: "list_id", description: "The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.", type: "string", required: true, resource: { listPath: "/prices/lists", hasLimit: true } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`lists-make-default`)
  .description(`Promotes this list AND demotes whoever held the flag, in one call. The flag is a single answer, not a per-row opinion: resolution uses it as the last tie-break, so two defaults leave the winner to row order and none leaves a tie unsettled. Promote-then-demote as two PATCHes from a client produces exactly those two states whenever the second call does not land.

The write is as small as the change: exactly one write per row whose flag was wrong, and none at all for the rows that were already right. A tenant already in this state is therefore not written to, which is what makes repeating the call free. The answer is this list as it now stands plus the codes it demoted — empty when it already held the flag.`)
  .option(`--list-id <list-id>`, `The price list the entries belong to. An id no list in this tenant has answers 404 rather than an empty page.`)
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
        const { listId, body, idempotencyKey } = await promptForMissing(
          _options,
          listsMakeDefaultSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/lists\/{list_id}\/make-default".replace("{list_id}", encodeURIComponent(simpleValue(listId, false, false)));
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
registerPromptSpecs(prices.commands.at(-1)!, listsMakeDefaultSpecs, { method: "post" });
const resolveSpecs: PromptSpec[] = [
  { key: "items", option: "--items <items>", name: "items", description: "Items to price, at most 200 per call — a whole cart or a whole product listing in one round trip. The answer holds one entry per item, in this order.", type: "object", required: true },
  { key: "at", option: "--at <at>", name: "at", description: "The instant every validity window — list and entry — is evaluated at (ISO 8601). Default now. This is how a promo price is previewed before it starts, and it is echoed as `basis.evaluated_at`.", type: "string", required: false },
  { key: "channelId", option: "--channel-id <channel-id>", name: "channel_id", description: "Buyer context: the sales channel. Third scope — beats the open lists, loses to contact and organization.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "Buyer context: the contact this quote is for. The most specific scope — a list naming this contact beats every other list, whatever their priority. Sending it (or organization_id) is also what makes the buyer AUTHENTICATED for `requires_auth` lists and for the tenant’s anonymous_resolve_allowed setting. On a buyer's own call it is the acting contact, taken from the platform: the body may restate it, and naming another one is refused with 400 `buyer_mismatch`.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "ISO 4217 code the quote is wanted in. ONLY lists in this currency are candidates and nothing is ever converted, so a wrong value here is not a rounding difference — it is no price at all. Omit to take the buyer market’s currency, then the tenant’s default_currency; `basis.currency_source` names which applied.", type: "string", required: false },
  { key: "marketId", option: "--market-id <market-id>", name: "market_id", description: "Buyer context: the market, as a uuid pin for older callers. Prefer the `X-Revenexx-Market` header, which carries a market CODE and is what scopes the visible price lists. The market decides the tax rates AND which per-market settings (rounding, tie-break, anonymous access) apply — with several markets and no signal at all the answer says `tax.resolved: false`, `reason: market_required` rather than quoting another market’s VAT.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "Buyer context: the organization the buyer belongs to. Second most specific scope; also counts as authenticated. On a buyer's own call it is the acting contact's organization, taken from the platform: the body may restate it, and naming another one is refused with 400 `buyer_mismatch`.", type: "string", required: false },
  { key: "segmentCodes", option: "--segment-codes [segment-codes...]", name: "segment_codes", description: "Buyer context: the buyer segments this buyer is in, by code. A list scoped to any of them is a candidate, and ranks BETWEEN organization and channel — a segment is a group of organizations, so it is less specific than one and more specific than a channel. Refused with 400 `segments_not_accepted` on a buyer's own call (one acting for a contact), because the platform does not state membership yet. Membership is not read here: a call that states no segment never matches a segment-scoped list. At most 50 codes, matched exactly; anything that is not a list of non-empty codes is refused with 400.", type: "array", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
prices
  .command(`resolve`)
  .description(`The live price call. Everything else in this app configures prices; this is the one route that ANSWERS them, and a storefront reaches it on every listing, every product page and every cart. Send up to 200 items and the buyer context they are for — contact, organization, market and channel — and get back, per item, the unit price this buyer pays, the net/gross pair, the tax rate, the list that decided it and that item's full quantity ladder.

Which price wins when several match is the whole value of this app, and it is not guessable from the field types. The order, in full:

1. **Candidates.** A list is a candidate when it is \`active\`, its currency EQUALS the currency of the call (nothing is ever converted — a list in another currency simply does not price the item), the instant \`at\` falls inside its validity window, it is visible in the buyer’s market (the \`X-Revenexx-Market\` header scopes the list view; lists assigned to no market are global and always visible), and its buyer scope matches or is open. A \`requires_auth\` list is dropped for a buyer with neither \`contact_id\` nor \`organization_id\`.
2. **Specificity decides first, and priority never overrules it.** contact-scoped beats organization-scoped beats segment-scoped beats channel-scoped beats open. An organization list at \`priority: 0\` therefore wins over an open list at \`priority: 100\`.
3. **Within one specificity level:** \`priority\` descending, then non-default before default — the default list is deliberately last, so it prices only what nothing else did.
4. **A genuine tie** (same specificity, same priority, same default flag) is settled by the tenant’s \`price_list_priority_tiebreak\` setting — \`lowest_price\`, \`highest_price\`, \`newest\` or \`code\` — never by the order the database happened to return rows in. The setting in force is echoed in \`basis.price_list_priority_tiebreak\`.
5. **The first list that prices the item wins, and the search stops there** — even if a later, less specific list is cheaper. Its FULL tier ladder comes back in \`tiers\`; the rung with the highest \`quantity_min\` at or below the requested \`quantity\` sets \`unit_price\`, and below the first rung the first rung applies.
6. **An \`on_request\` entry stops the search too**, and inside a tie it outranks every price: a list that says "ask us" for this buyer is authoritative, and cannot be undercut by a list that happens to sort after it.
7. **Nothing found → \`on_request\`, never 0**, with a reason (\`not_priced\`, \`on_request_entry\`, \`unit_not_convertible\`, \`anonymous_denied\`, \`no_identity\`). A storefront shows "price on request"; it must never show €0.

Amounts: \`unit_price\` is per ONE unit of the entry’s \`unit\` — a rung stated per \`price_quantity\` units is divided by it and rounded to \`basis.price_precision\` — in \`currency\`, as a decimal in MAJOR units (19.90) — never minor units/cents — and on the basis \`tax_basis\` names. \`tax_basis\` comes from the list’s own column, else from a legacy \`tax_included: true\` on it, else from the tenant’s \`tax_inclusive_default\`; \`tax_basis_source\` says which of the three. Read \`unit_price_net\`/\`unit_price_gross\` where you need an unambiguous number.

Whose prices: a request acting for a contact (the gateway resolved the principal) is priced for THAT contact and its organization, taken from the platform. The body may restate them; a \`contact_id\` or \`organization_id\` naming anybody else is refused with 400 \`buyer_mismatch\`, and \`segment_codes\` with 400 \`segments_not_accepted\`, because the platform does not state segment membership yet. A call acting for no contact — the back office, another app — states its buyer context in the body. The market and the channel are the caller's to choose on either plane.

Tax is never guessed. The market comes from the \`X-Revenexx-Market\` header (a market CODE) or from \`market_id\` in the body; with several markets whose rates differ and no signal, the answer is \`tax.resolved: false\`, \`reason: market_required\` rather than another market’s VAT. \`tax_rate: null\` means UNKNOWN, not 0 %.

An item that cannot be priced never fails the call: it comes back on_request with its reason, so one bad line in a cart does not cost the other lines their prices.

One last thing worth knowing before you build on it. This is the most customised surface this app has in the field: pricing is where a tenant's ERP usually has the last word, and a tenant whose prices are computed there does not want this app's resolution order at all. So the route is deliberately shaped to be REPLACED — one required field, no rejection of an item the caller got wrong, an answer that stands on its own — and it is designed to be swapped 1:1 for a custom app through the gateway's capability override. An ERP-priced tenant overrides \`prices.resolve\` alone: the same path, the same request and the same response, answered by their own service, while every configuration route here (lists, entries, ladders, bulk changes, vocabularies) stays standard and keeps working. That is why the contract below is smaller than the machinery behind it, and why it changes reluctantly. A SALES USER (subject \`sales_user\`) needs \`revenexx.prices.read\` (403 \`permission_missing\` without it) and prices for one of the organizations in the scope the gateway states for that key, named in \`organization_id\`, or with none for the prices anyone may see. An organization outside the scope is answered 404 \`organization_not_found\` and never priced; a sales user names no \`contact_id\` and no \`segment_codes\` (400). A buyer is not asked for the key.`)
  .option(`--items <items>`, `Items to price, at most 200 per call — a whole cart or a whole product listing in one round trip. The answer holds one entry per item, in this order.`)
  .option(`--at <at>`, `The instant every validity window — list and entry — is evaluated at (ISO 8601). Default now. This is how a promo price is previewed before it starts, and it is echoed as \`basis.evaluated_at\`.`)
  .option(`--channel-id <channel-id>`, `Buyer context: the sales channel. Third scope — beats the open lists, loses to contact and organization.`)
  .option(`--contact-id <contact-id>`, `Buyer context: the contact this quote is for. The most specific scope — a list naming this contact beats every other list, whatever their priority. Sending it (or organization_id) is also what makes the buyer AUTHENTICATED for \`requires_auth\` lists and for the tenant’s anonymous_resolve_allowed setting. On a buyer's own call it is the acting contact, taken from the platform: the body may restate it, and naming another one is refused with 400 \`buyer_mismatch\`.`)
  .option(`--currency <currency>`, `ISO 4217 code the quote is wanted in. ONLY lists in this currency are candidates and nothing is ever converted, so a wrong value here is not a rounding difference — it is no price at all. Omit to take the buyer market’s currency, then the tenant’s default_currency; \`basis.currency_source\` names which applied.`)
  .option(`--market-id <market-id>`, `Buyer context: the market, as a uuid pin for older callers. Prefer the \`X-Revenexx-Market\` header, which carries a market CODE and is what scopes the visible price lists. The market decides the tax rates AND which per-market settings (rounding, tie-break, anonymous access) apply — with several markets and no signal at all the answer says \`tax.resolved: false\`, \`reason: market_required\` rather than quoting another market’s VAT.`)
  .option(`--organization-id <organization-id>`, `Buyer context: the organization the buyer belongs to. Second most specific scope; also counts as authenticated. On a buyer's own call it is the acting contact's organization, taken from the platform: the body may restate it, and naming another one is refused with 400 \`buyer_mismatch\`.`)
  .option(`--segment-codes [segment-codes...]`, `Buyer context: the buyer segments this buyer is in, by code. A list scoped to any of them is a candidate, and ranks BETWEEN organization and channel — a segment is a group of organizations, so it is less specific than one and more specific than a channel. Refused with 400 \`segments_not_accepted\` on a buyer's own call (one acting for a contact), because the platform does not state membership yet. Membership is not read here: a call that states no segment never matches a segment-scoped list. At most 50 codes, matched exactly; anything that is not a list of non-empty codes is refused with 400.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { items, at, channelId, contactId, currency, marketId, organizationId, segmentCodes, idempotencyKey } = await promptForMissing(
          _options,
          resolveSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/resolve";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (at !== undefined) {
          _payload["at"] = at;
        }
        if (channelId !== undefined) {
          _payload["channel_id"] = channelId;
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (items !== undefined) {
          _payload["items"] = resolveBodyParam(items);
        }
        if (marketId !== undefined) {
          _payload["market_id"] = marketId;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (segmentCodes !== undefined) {
          _payload["segment_codes"] = segmentCodes;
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
registerPromptSpecs(prices.commands.at(-1)!, resolveSpecs, { method: "post" });
const vocabulariesListSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
prices
  .command(`vocabularies-list`)
  .description(`Discovery for the vocabulary routes: the enums this app enforces, each with its name, its title and its description — and deliberately WITHOUT its values, so a UI can cache this one small answer and then fetch only the value sets it actually renders. Names: list-kinds, list-statuses, price-types, tax-bases. Fetch one with GET /prices/vocabularies/{name}; a client holding the qualified pair 'prices.<name>' builds that URL from the pair alone.`)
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
        const _apiPath = "\/prices\/vocabularies";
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
registerPromptSpecs(prices.commands.at(-1)!, vocabulariesListSpecs, { method: "get" });
const vocabulariesGetSpecs: PromptSpec[] = [
  { key: "name", option: "--name <name>", name: "name", description: "The vocabulary name — the part after the dot in the qualified id.", type: "string", required: true, enum: ["list-kinds","list-statuses","price-types","tax-bases"], resource: { listPath: "/prices/vocabularies", hasLimit: false } },
];
prices
  .command(`vocabularies-get`)
  .description(`One vocabulary in full: every permitted value, each with the title and description a human reads for it and the badge tone a UI colours it with — enough to render a select or a status chip without keeping a private copy of an enum this app enforces. The values are read out of the column's CHECK constraint, so the served set IS the enforced set and the two cannot drift — a value added to the constraint appears here even before anyone labels it, titled from its own key. Values come back in constraint order, which is the order a select should offer. 'closed' says the set is exhaustive, so a value outside it is stale data rather than a missing label. Answers 404 for an unknown name. Names: list-kinds, list-statuses, price-types, tax-bases.`)
  .option(`--name <name>`, `The vocabulary name — the part after the dot in the qualified id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { name } = await promptForMissing(
          _options,
          vocabulariesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/prices\/vocabularies\/{name}".replace("{name}", encodeURIComponent(simpleValue(name, false, false)));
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
registerPromptSpecs(prices.commands.at(-1)!, vocabulariesGetSpecs, { method: "get" });
