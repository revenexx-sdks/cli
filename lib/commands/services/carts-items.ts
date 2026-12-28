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

export const cartsItems = commandGroup("carts-items")
  .description(
    commandDescriptions["cartsItems"] ??
      `The lines inside one cart, always addressed through the cart that owns them (\`/carts/{cart_id}/items\`) — a line is never reachable on its own, and an id from another cart answers 404 rather than the row. A line is a catalogue product, a configured product or a free position, and it carries its price twice: the working \`unit_price\` and the \`snapshot\` the buyer was shown. Adding the same article at the same price folds into the line that is already there instead of opening a second one; a configured line always stands alone. Every write here recomputes the owning cart's \`item_count\` and \`subtotal\`, so a cart can never disagree with its own lines.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const listSpecs: PromptSpec[] = [
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "The cart the line belongs to, by its id. An id no cart in this tenant has answers 404 rather than an empty list, so a wrong cart is never mistaken for an empty one.", type: "string", required: true },
  { key: "id", option: "--id <id>", name: "id", description: "One line, in list form.", type: "string", required: false },
  { key: "type", option: "--type <type>", name: "type", description: "Product lines, configured lines or custom lines.", type: "string", required: false, enum: ["product","configuration","custom"] },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "Lines for one catalogue product.", type: "string", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", description: "Exact article number — the join every ERP integration makes. Not a search: no prefix, no wildcard.", type: "string", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "Exact line name. Not a search.", type: "string", required: false },
  { key: "quantity", option: "--quantity <quantity>", name: "quantity", description: "Exact quantity — equality, so it matches a line of exactly this many, never 'at least'.", type: "number", required: false },
  { key: "unit", option: "--unit <unit>", name: "unit", description: "Lines counted in one unit ('pcs', 'm').", type: "string", required: false },
  { key: "unitPrice", option: "--unit-price <unit-price>", name: "unit_price", description: "Exact unit price — the lines still sitting at one particular number after a repricing run.", type: "number", required: false },
  { key: "taxRate", option: "--tax-rate <tax-rate>", name: "tax_rate", description: "Lines at one VAT rate.", type: "number", required: false },
  { key: "lineTotal", option: "--line-total <line-total>", name: "line_total", description: "Exact line total. Equality only — there is no range form, so this finds `0` and little else.", type: "number", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "The line at one position.", type: "integer", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Exact instant, not a range.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "Exact instant, not a range.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. Anything else is refused with 400.", type: "string", required: false },
  { key: "sessionKey", option: "--session-key <session-key>", name: "session_key", description: "For a call acting for a contact: the session key of a cart owned by no contact — a guest's, or a punchout visit's pSid. Such a cart answers 404 to a buyer who does not present its key. A contact's cart is never reached by a key. Ignored on a call acting for no contact.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
cartsItems
  .command(`list`)
  .description(`The array is still called 'items'; the response also carries 'page' and 'filter' like every other list, and an unknown cart_id answers 404 instead of an empty page. A cart with more lines than the page size is not silently truncated — 'page.hasMore' says so. Lines come back in position order unless 'order' says otherwise.`)
  .option(`--cart-id <cart-id>`, `The cart the line belongs to, by its id. An id no cart in this tenant has answers 404 rather than an empty list, so a wrong cart is never mistaken for an empty one.`)
  .option(`--id <id>`, `One line, in list form.`)
  .option(`--type <type>`, `Product lines, configured lines or custom lines.`)
  .option(`--product-id <product-id>`, `Lines for one catalogue product.`)
  .option(`--sku <sku>`, `Exact article number — the join every ERP integration makes. Not a search: no prefix, no wildcard.`)
  .option(`--name <name>`, `Exact line name. Not a search.`)
  .option(`--quantity <quantity>`, `Exact quantity — equality, so it matches a line of exactly this many, never 'at least'.`, parseNumber)
  .option(`--unit <unit>`, `Lines counted in one unit ('pcs', 'm').`)
  .option(`--unit-price <unit-price>`, `Exact unit price — the lines still sitting at one particular number after a repricing run.`, parseNumber)
  .option(`--tax-rate <tax-rate>`, `Lines at one VAT rate.`, parseNumber)
  .option(`--line-total <line-total>`, `Exact line total. Equality only — there is no range form, so this finds \`0\` and little else.`, parseNumber)
  .option(`--position <position>`, `The line at one position.`, parseInteger)
  .option(`--created-at <created-at>`, `Exact instant, not a range.`)
  .option(`--updated-at <updated-at>`, `Exact instant, not a range.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. Anything else is refused with 400.`)
  .option(`--session-key <session-key>`, `For a call acting for a contact: the session key of a cart owned by no contact — a guest's, or a punchout visit's pSid. Such a cart answers 404 to a buyer who does not present its key. A contact's cart is never reached by a key. Ignored on a call acting for no contact.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { cartId, id, type, productId, sku, name, quantity, unit, unitPrice, taxRate, lineTotal, position, createdAt, updatedAt, limit, offset, order, sessionKey, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/carts\/{cart_id}\/items".replace("{cart_id}", encodeURIComponent(simpleValue(cartId, false, false)));
        const _query: QueryPair[] = [];
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (type !== undefined) {
          appendQuery(_query, "type", type, "form", true, false);
        }
        if (productId !== undefined) {
          appendQuery(_query, "product_id", productId, "form", true, false);
        }
        if (sku !== undefined) {
          appendQuery(_query, "sku", sku, "form", true, false);
        }
        if (name !== undefined) {
          appendQuery(_query, "name", name, "form", true, false);
        }
        if (quantity !== undefined) {
          appendQuery(_query, "quantity", quantity, "form", true, false);
        }
        if (unit !== undefined) {
          appendQuery(_query, "unit", unit, "form", true, false);
        }
        if (unitPrice !== undefined) {
          appendQuery(_query, "unit_price", unitPrice, "form", true, false);
        }
        if (taxRate !== undefined) {
          appendQuery(_query, "tax_rate", taxRate, "form", true, false);
        }
        if (lineTotal !== undefined) {
          appendQuery(_query, "line_total", lineTotal, "form", true, false);
        }
        if (position !== undefined) {
          appendQuery(_query, "position", position, "form", true, false);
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
        if (sessionKey !== undefined) {
          appendQuery(_query, "session_key", sessionKey, "form", true, false);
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
registerPromptSpecs(cartsItems.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "The cart the line belongs to, by its id. An id no cart in this tenant has answers 404 rather than an empty list, so a wrong cart is never mistaken for an empty one.", type: "string", required: true },
  { key: "sessionKey", option: "--session-key <session-key>", name: "session_key", description: "For a call acting for a contact: the session key of a cart owned by no contact — a guest's, or a punchout visit's pSid. Such a cart answers 404 to a buyer who does not present its key. A contact's cart is never reached by a key. Ignored on a call acting for no contact.", type: "string", required: false },
  { key: "configuration", option: "--configuration <configuration>", name: "configuration", description: "What was configured on this line, in the configurator's own vocabulary — this app stores it and reads nothing out of it. Its mere PRESENCE is behaviour: a line that carries a configuration never merges with another, because two differently configured units of the same article are not one line. Keys are the configurator's; the example is one shape, not the shape.", type: "object", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "Optional, and it cannot change anything: a line is read in its CART's currency and stores none of its own. Sending the cart's code (or nothing) is accepted — which is what makes an exported line re-importable — and sending a different one answers 409 `currency_mismatch` rather than being converted or quietly stored.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form data the storefront hangs on the line. Stored and returned verbatim; no key in here is read by this app.", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "What the line reads as on the cart page. Falls back to 'sku' when omitted, so a line always has something to show. From a buyer's app it is ignored: the line gets the catalogue's name.", type: "string", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Sort order within the cart, ascending. Default 0 when adding a line; in a bulk replace the payload order fills it in. From a buyer's app a new line always stands at a place of its own: at the one it names while that is free, else behind the others.", type: "integer", required: false },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "The catalogue product, when the line comes from one. Part of the merge identity: same product, same price, one line. From a buyer's app it names the article, and a `sku` beside it is not read.", type: "string", required: false },
  { key: "quantity", option: "--quantity <quantity>", name: "quantity", description: "How much of it — default 1. Fractional is legal (2.5 m of cable); zero and negative are not. On a plain product line that merges into an existing one, this is ADDED to what is already there, and max_quantity_per_line is checked on the result.", type: "number", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", description: "The article number, exactly as the merchant knows it. Free text from the shop's own software, and part of the merge identity together with product_id and unit_price. From a buyer's app it is looked up in the catalogue when no product_id is sent. The example only shows the shape of a real article number; nothing here enforces one.", type: "string", required: false },
  { key: "snapshot", option: "--snapshot <snapshot>", name: "snapshot", description: "The product as the buyer was shown it when this line was added — the cart's own copy, so it stays honest when the catalogue moves underneath it. Free-form apart from the price and the note of an agreed one: conversion reads `unit_price` (or `price` as a fallback) and nothing else. A snapshot without a readable price leaves the line alone in both price modes, which is deliberate — a missing snapshot must never be read as \"free\".", type: "object", required: false },
  { key: "taxRate", option: "--tax-rate <tax-rate>", name: "tax_rate", description: "VAT percent for this line, as a number (19 means 19 %). Stored for the order to use — no total in this app includes tax. From a buyer's app it is ignored, like `unit_price`.", type: "number", required: false },
  { key: "type", option: "--type <type>", name: "type", description: "Line type (default 'product'). Plain product lines merge by product+price; configurations always stand alone. A buyer's app can only send 'product' (422 `article_required`).", type: "string", required: false, enum: ["product","configuration","custom"] },
  { key: "unit", option: "--unit <unit>", name: "unit", description: "The unit the quantity is counted in. Display and ERP hand-over only — this app converts nothing.", type: "string", required: false },
  { key: "unitPrice", option: "--unit-price <unit-price>", name: "unit_price", description: "Net price of one unit — line_total is always derived from it, never sent. Part of the merge identity: the same article at a different price opens a new line rather than averaging into the old one. From a buyer's app it is ignored: the line gets the price the prices app answers for the buyer.", type: "number", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
cartsItems
  .command(`create`)
  .description(`Adds one line to an ACTIVE cart — the add-to-basket call. \`name\` or \`sku\` is required (a line sent with only a SKU takes the SKU as its name, so a line always has something to show) and \`quantity\` must be greater than zero; everything else defaults. The line is priced in the CART's currency and stores none of its own, so a \`currency\` in the payload may only repeat the cart's — a different one is a 409. The one thing that surprises a caller: a plain product line with the same product/sku AND the same \`unit_price\` as a line already in the cart does not open a second row — its quantity is added to that line, and the 201 names a row that already existed. Price is part of that identity on purpose, so a changed price never averages into an old line. A configured or custom line always stands alone. The cart's \`item_count\` (the sum of QUANTITIES) and \`subtotal\` are recomputed before the answer, and \`max_items_per_cart\` / \`max_quantity_per_line\` are checked on the RESULT of the merge (422), so ten calls of one piece cannot walk past a limit one call of ten would hit. A BUYER'S APP (the gateway says so in \`X-Revenexx-Client\`) sends an article and a quantity: number, name, price and tax rate are asked of the products and prices apps, whatever the payload says, and the quantity is added to the article's line at any price, the whole line then costing what the new quantity costs.`)
  .option(`--cart-id <cart-id>`, `The cart the line belongs to, by its id. An id no cart in this tenant has answers 404 rather than an empty list, so a wrong cart is never mistaken for an empty one.`)
  .option(`--session-key <session-key>`, `For a call acting for a contact: the session key of a cart owned by no contact — a guest's, or a punchout visit's pSid. Such a cart answers 404 to a buyer who does not present its key. A contact's cart is never reached by a key. Ignored on a call acting for no contact.`)
  .option(`--configuration <configuration>`, `What was configured on this line, in the configurator's own vocabulary — this app stores it and reads nothing out of it. Its mere PRESENCE is behaviour: a line that carries a configuration never merges with another, because two differently configured units of the same article are not one line. Keys are the configurator's; the example is one shape, not the shape.`)
  .option(`--currency <currency>`, `Optional, and it cannot change anything: a line is read in its CART's currency and stores none of its own. Sending the cart's code (or nothing) is accepted — which is what makes an exported line re-importable — and sending a different one answers 409 \`currency_mismatch\` rather than being converted or quietly stored.`)
  .option(`--metadata <metadata>`, `Free-form data the storefront hangs on the line. Stored and returned verbatim; no key in here is read by this app.`)
  .option(`--name <name>`, `What the line reads as on the cart page. Falls back to 'sku' when omitted, so a line always has something to show. From a buyer's app it is ignored: the line gets the catalogue's name.`)
  .option(`--position <position>`, `Sort order within the cart, ascending. Default 0 when adding a line; in a bulk replace the payload order fills it in. From a buyer's app a new line always stands at a place of its own: at the one it names while that is free, else behind the others.`, parseInteger)
  .option(`--product-id <product-id>`, `The catalogue product, when the line comes from one. Part of the merge identity: same product, same price, one line. From a buyer's app it names the article, and a \`sku\` beside it is not read.`)
  .option(`--quantity <quantity>`, `How much of it — default 1. Fractional is legal (2.5 m of cable); zero and negative are not. On a plain product line that merges into an existing one, this is ADDED to what is already there, and max_quantity_per_line is checked on the result.`, parseNumber)
  .option(`--sku <sku>`, `The article number, exactly as the merchant knows it. Free text from the shop's own software, and part of the merge identity together with product_id and unit_price. From a buyer's app it is looked up in the catalogue when no product_id is sent. The example only shows the shape of a real article number; nothing here enforces one.`)
  .option(`--snapshot <snapshot>`, `The product as the buyer was shown it when this line was added — the cart's own copy, so it stays honest when the catalogue moves underneath it. Free-form apart from the price and the note of an agreed one: conversion reads \`unit_price\` (or \`price\` as a fallback) and nothing else. A snapshot without a readable price leaves the line alone in both price modes, which is deliberate — a missing snapshot must never be read as "free".`)
  .option(`--tax-rate <tax-rate>`, `VAT percent for this line, as a number (19 means 19 %). Stored for the order to use — no total in this app includes tax. From a buyer's app it is ignored, like \`unit_price\`.`, parseNumber)
  .option(`--type <type>`, `Line type (default 'product'). Plain product lines merge by product+price; configurations always stand alone. A buyer's app can only send 'product' (422 \`article_required\`).`)
  .option(`--unit <unit>`, `The unit the quantity is counted in. Display and ERP hand-over only — this app converts nothing.`)
  .option(`--unit-price <unit-price>`, `Net price of one unit — line_total is always derived from it, never sent. Part of the merge identity: the same article at a different price opens a new line rather than averaging into the old one. From a buyer's app it is ignored: the line gets the price the prices app answers for the buyer.`, parseNumber)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { cartId, sessionKey, configuration, currency, metadata, name, position, productId, quantity, sku, snapshot, taxRate, type, unit, unitPrice, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/carts\/{cart_id}\/items".replace("{cart_id}", encodeURIComponent(simpleValue(cartId, false, false)));
        const _query: QueryPair[] = [];
        if (sessionKey !== undefined) {
          appendQuery(_query, "session_key", sessionKey, "form", true, false);
        }
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (configuration !== undefined) {
          _payload["configuration"] = resolveBodyParam(configuration);
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (productId !== undefined) {
          _payload["product_id"] = productId;
        }
        if (quantity !== undefined) {
          _payload["quantity"] = quantity;
        }
        if (sku !== undefined) {
          _payload["sku"] = sku;
        }
        if (snapshot !== undefined) {
          _payload["snapshot"] = resolveBodyParam(snapshot);
        }
        if (taxRate !== undefined) {
          _payload["tax_rate"] = taxRate;
        }
        if (type !== undefined) {
          _payload["type"] = type;
        }
        if (unit !== undefined) {
          _payload["unit"] = unit;
        }
        if (unitPrice !== undefined) {
          _payload["unit_price"] = unitPrice;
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
registerPromptSpecs(cartsItems.commands.at(-1)!, createSpecs, { method: "post" });
const replaceSpecs: PromptSpec[] = [
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "The cart the line belongs to, by its id. An id no cart in this tenant has answers 404 rather than an empty list, so a wrong cart is never mistaken for an empty one.", type: "string", required: true },
  { key: "items", option: "--items <items>", name: "items", description: "The complete new item set (set semantics).", type: "object", required: true },
  { key: "sessionKey", option: "--session-key <session-key>", name: "session_key", description: "For a call acting for a contact: the session key of a cart owned by no contact — a guest's, or a punchout visit's pSid. Such a cart answers 404 to a buyer who does not present its key. A contact's cart is never reached by a key. Ignored on a call acting for no contact.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
cartsItems
  .command(`replace`)
  .description(`Set semantics: the payload IS the cart. Every existing line is dropped and the payload is written in its place, so a line left out of the array is a line removed — this is the storefront sync, not a bulk add, and carts.items.create is what adds. Lines are numbered by their place in the array unless they carry their own \`position\`, and nothing merges: two identical lines in one payload stay two rows. The limits are checked against the payload BEFORE a single existing line is destroyed, so a sync refused with 422 leaves the cart exactly as it was. The cart must be active, and its totals are recomputed before the answer. The note that an operator agreed a price stays with its article. For a BUYER'S APP every line is an article and a quantity, priced as on carts.items.create at its own quantity, and one article without a price refuses the whole list.`)
  .option(`--cart-id <cart-id>`, `The cart the line belongs to, by its id. An id no cart in this tenant has answers 404 rather than an empty list, so a wrong cart is never mistaken for an empty one.`)
  .option(`--items <items>`, `The complete new item set (set semantics).`)
  .option(`--session-key <session-key>`, `For a call acting for a contact: the session key of a cart owned by no contact — a guest's, or a punchout visit's pSid. Such a cart answers 404 to a buyer who does not present its key. A contact's cart is never reached by a key. Ignored on a call acting for no contact.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { cartId, items, sessionKey, idempotencyKey } = await promptForMissing(
          _options,
          replaceSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/carts\/{cart_id}\/items".replace("{cart_id}", encodeURIComponent(simpleValue(cartId, false, false)));
        const _query: QueryPair[] = [];
        if (sessionKey !== undefined) {
          appendQuery(_query, "session_key", sessionKey, "form", true, false);
        }
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (items !== undefined) {
          _payload["items"] = resolveBodyParam(items);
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
registerPromptSpecs(cartsItems.commands.at(-1)!, replaceSpecs, { method: "put" });
const pricedSpecs: PromptSpec[] = [
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "The cart the line belongs to, by its id. An id no cart in this tenant has answers 404 rather than an empty list, so a wrong cart is never mistaken for an empty one.", type: "string", required: true },
  { key: "sessionKey", option: "--session-key <session-key>", name: "session_key", description: "For a call acting for a contact: the session key of a cart owned by no contact — a guest's, or a punchout visit's pSid. Such a cart answers 404 to a buyer who does not present its key. A contact's cart is never reached by a key. Ignored on a call acting for no contact.", type: "string", required: false },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "The catalogue product. Send this or `sku`.", type: "string", required: false },
  { key: "quantity", option: "--quantity <quantity>", name: "quantity", description: "How much of it — default 1. It is also the quantity the price is resolved for, so a tier price applies.", type: "number", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", description: "The article number, when no product id is at hand. Resolved against the products catalogue.", type: "string", required: false },
  { key: "taxRate", option: "--tax-rate <tax-rate>", name: "tax_rate", description: "VAT percent, read only for an article the prices app has no price for, together with `unit_price`. A rate prices answers always wins.", type: "number", required: false },
  { key: "unitPrice", option: "--unit-price <unit-price>", name: "unit_price", description: "An agreed net unit price that overrides the resolved one. Omit it and the line carries the price the customer would see in the shop. The snapshot keeps both.", type: "number", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
cartsItems
  .command(`priced`)
  .description(`The operator's add-to-basket. The caller names an article and a quantity; the line is written with the article's name and SKU from the products catalogue and the price the prices app resolves for THIS cart's buyer — contact, organization, currency and market (the request's market, else the cart's own) — so a cart filled in a customer's name carries the prices that customer sees in the shop. This app computes no price: it asks, exactly as a storefront asks before it adds. An agreed price may be stated as \`unit_price\`; the snapshot then keeps the resolved price beside it, and notes what was agreed for how many (\`agreed_price\`, \`agreed_quantity\`), so that a buyer's app and carts.reprice let it stand. From there the line goes the way every add goes — an identical product line at the same price folds into the existing one, the line limits apply and the totals are recomputed. It fails closed: an article prices cannot price for this buyer answers 422 \`no_price\` unless an agreed price was sent, and a tax rate that cannot be resolved is a refusal, never a line at 0 %. A request acting for a contact is refused with 403.`)
  .option(`--cart-id <cart-id>`, `The cart the line belongs to, by its id. An id no cart in this tenant has answers 404 rather than an empty list, so a wrong cart is never mistaken for an empty one.`)
  .option(`--session-key <session-key>`, `For a call acting for a contact: the session key of a cart owned by no contact — a guest's, or a punchout visit's pSid. Such a cart answers 404 to a buyer who does not present its key. A contact's cart is never reached by a key. Ignored on a call acting for no contact.`)
  .option(`--product-id <product-id>`, `The catalogue product. Send this or \`sku\`.`)
  .option(`--quantity <quantity>`, `How much of it — default 1. It is also the quantity the price is resolved for, so a tier price applies.`, parseNumber)
  .option(`--sku <sku>`, `The article number, when no product id is at hand. Resolved against the products catalogue.`)
  .option(`--tax-rate <tax-rate>`, `VAT percent, read only for an article the prices app has no price for, together with \`unit_price\`. A rate prices answers always wins.`, parseNumber)
  .option(`--unit-price <unit-price>`, `An agreed net unit price that overrides the resolved one. Omit it and the line carries the price the customer would see in the shop. The snapshot keeps both.`, parseNumber)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { cartId, sessionKey, productId, quantity, sku, taxRate, unitPrice, idempotencyKey } = await promptForMissing(
          _options,
          pricedSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/carts\/{cart_id}\/items\/priced".replace("{cart_id}", encodeURIComponent(simpleValue(cartId, false, false)));
        const _query: QueryPair[] = [];
        if (sessionKey !== undefined) {
          appendQuery(_query, "session_key", sessionKey, "form", true, false);
        }
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (productId !== undefined) {
          _payload["product_id"] = productId;
        }
        if (quantity !== undefined) {
          _payload["quantity"] = quantity;
        }
        if (sku !== undefined) {
          _payload["sku"] = sku;
        }
        if (taxRate !== undefined) {
          _payload["tax_rate"] = taxRate;
        }
        if (unitPrice !== undefined) {
          _payload["unit_price"] = unitPrice;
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
registerPromptSpecs(cartsItems.commands.at(-1)!, pricedSpecs, { method: "post" });
const deleteSpecs: PromptSpec[] = [
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "The cart the line belongs to, by its id. An id no cart in this tenant has answers 404 rather than an empty list, so a wrong cart is never mistaken for an empty one.", type: "string", required: true },
  { key: "id", option: "--id <id>", name: "id", description: "The line, by its id. The cart in the path is checked too: a line that belongs to a different cart answers 404, so an id guessed from another cart never resolves here.", type: "string", required: true, resource: { listPath: "/carts/{cart_id}/items", hasLimit: true } },
  { key: "sessionKey", option: "--session-key <session-key>", name: "session_key", description: "For a call acting for a contact: the session key of a cart owned by no contact — a guest's, or a punchout visit's pSid. Such a cart answers 404 to a buyer who does not present its key. A contact's cart is never reached by a key. Ignored on a call acting for no contact.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
cartsItems
  .command(`delete`)
  .description(`Removes one line from an ACTIVE cart and recomputes the owning cart's \`item_count\` and \`subtotal\` before answering. This is how a quantity reaches zero: \`quantity\` is constrained to be greater than zero, so "none of it" is a DELETE and never an update to 0. The cart in the path is part of the address — a line belonging to a different cart answers 404 and is left where it is. Deleting the last line leaves an empty cart, not a deleted one; the cart itself goes through carts.delete, which takes every line with it in one call.`)
  .option(`--cart-id <cart-id>`, `The cart the line belongs to, by its id. An id no cart in this tenant has answers 404 rather than an empty list, so a wrong cart is never mistaken for an empty one.`)
  .option(`--id <id>`, `The line, by its id. The cart in the path is checked too: a line that belongs to a different cart answers 404, so an id guessed from another cart never resolves here.`)
  .option(`--session-key <session-key>`, `For a call acting for a contact: the session key of a cart owned by no contact — a guest's, or a punchout visit's pSid. Such a cart answers 404 to a buyer who does not present its key. A contact's cart is never reached by a key. Ignored on a call acting for no contact.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { cartId, id, sessionKey, idempotencyKey } = await promptForMissing(
          _options,
          deleteSpecs,
          _command,
        );
        await confirmDestructive(`carts-items delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/carts\/{cart_id}\/items\/{id}".replace("{cart_id}", encodeURIComponent(simpleValue(cartId, false, false))).replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        if (sessionKey !== undefined) {
          appendQuery(_query, "session_key", sessionKey, "form", true, false);
        }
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
registerPromptSpecs(cartsItems.commands.at(-1)!, deleteSpecs, { method: "delete", destructive: true });
const getSpecs: PromptSpec[] = [
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "The cart the line belongs to, by its id. An id no cart in this tenant has answers 404 rather than an empty list, so a wrong cart is never mistaken for an empty one.", type: "string", required: true },
  { key: "id", option: "--id <id>", name: "id", description: "The line, by its id. The cart in the path is checked too: a line that belongs to a different cart answers 404, so an id guessed from another cart never resolves here.", type: "string", required: true, resource: { listPath: "/carts/{cart_id}/items", hasLimit: true } },
  { key: "sessionKey", option: "--session-key <session-key>", name: "session_key", description: "For a call acting for a contact: the session key of a cart owned by no contact — a guest's, or a punchout visit's pSid. Such a cart answers 404 to a buyer who does not present its key. A contact's cart is never reached by a key. Ignored on a call acting for no contact.", type: "string", required: false },
];
cartsItems
  .command(`get`)
  .description(`One line, addressed through the cart that owns it. Both ids are checked, not just the line's: a line that exists but belongs to a different cart answers 404 rather than the row, so an id copied out of another cart never resolves here and a caller can trust that what came back is a line of the cart they asked about. The line carries both of its prices — the working \`unit_price\`, which a resync or a repricing job may have moved, and the \`snapshot\` the buyer was shown when the line was added — and its own \`line_total\`, which is never what a payload claimed. To read a whole cart's lines, list them: this route is for one known line.`)
  .option(`--cart-id <cart-id>`, `The cart the line belongs to, by its id. An id no cart in this tenant has answers 404 rather than an empty list, so a wrong cart is never mistaken for an empty one.`)
  .option(`--id <id>`, `The line, by its id. The cart in the path is checked too: a line that belongs to a different cart answers 404, so an id guessed from another cart never resolves here.`)
  .option(`--session-key <session-key>`, `For a call acting for a contact: the session key of a cart owned by no contact — a guest's, or a punchout visit's pSid. Such a cart answers 404 to a buyer who does not present its key. A contact's cart is never reached by a key. Ignored on a call acting for no contact.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { cartId, id, sessionKey } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/carts\/{cart_id}\/items\/{id}".replace("{cart_id}", encodeURIComponent(simpleValue(cartId, false, false))).replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        if (sessionKey !== undefined) {
          appendQuery(_query, "session_key", sessionKey, "form", true, false);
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
registerPromptSpecs(cartsItems.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "The cart the line belongs to, by its id. An id no cart in this tenant has answers 404 rather than an empty list, so a wrong cart is never mistaken for an empty one.", type: "string", required: true },
  { key: "id", option: "--id <id>", name: "id", description: "The line, by its id. The cart in the path is checked too: a line that belongs to a different cart answers 404, so an id guessed from another cart never resolves here.", type: "string", required: true, resource: { listPath: "/carts/{cart_id}/items", hasLimit: true } },
  { key: "sessionKey", option: "--session-key <session-key>", name: "session_key", description: "For a call acting for a contact: the session key of a cart owned by no contact — a guest's, or a punchout visit's pSid. Such a cart answers 404 to a buyer who does not present its key. A contact's cart is never reached by a key. Ignored on a call acting for no contact.", type: "string", required: false },
  { key: "configuration", option: "--configuration <configuration>", name: "configuration", description: "What was configured on this line, in the configurator's own vocabulary — this app stores it and reads nothing out of it. Its mere PRESENCE is behaviour: a line that carries a configuration never merges with another, because two differently configured units of the same article are not one line. Keys are the configurator's; the example is one shape, not the shape.", type: "object", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "Optional, and it cannot change anything: a line is read in its CART's currency and stores none of its own. Sending the cart's code (or nothing) is accepted — which is what makes an exported line re-importable — and sending a different one answers 409 `currency_mismatch` rather than being converted or quietly stored.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form data the storefront hangs on the line. Stored and returned verbatim; no key in here is read by this app.", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "What the line reads as on the cart page. Falls back to 'sku' when omitted, so a line always has something to show. From a buyer's app it is ignored: the line gets the catalogue's name.", type: "string", required: false },
  { key: "position", option: "--position <position>", name: "position", description: "Sort order within the cart, ascending. Default 0 when adding a line; in a bulk replace the payload order fills it in. From a buyer's app a new line always stands at a place of its own: at the one it names while that is free, else behind the others.", type: "integer", required: false },
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "The catalogue product, when the line comes from one. Part of the merge identity: same product, same price, one line. From a buyer's app it names the article, and a `sku` beside it is not read.", type: "string", required: false },
  { key: "quantity", option: "--quantity <quantity>", name: "quantity", description: "How much of it — default 1. Fractional is legal (2.5 m of cable); zero and negative are not. On a plain product line that merges into an existing one, this is ADDED to what is already there, and max_quantity_per_line is checked on the result.", type: "number", required: false },
  { key: "sku", option: "--sku <sku>", name: "sku", description: "The article number, exactly as the merchant knows it. Free text from the shop's own software, and part of the merge identity together with product_id and unit_price. From a buyer's app it is looked up in the catalogue when no product_id is sent. The example only shows the shape of a real article number; nothing here enforces one.", type: "string", required: false },
  { key: "snapshot", option: "--snapshot <snapshot>", name: "snapshot", description: "The product as the buyer was shown it when this line was added — the cart's own copy, so it stays honest when the catalogue moves underneath it. Free-form apart from the price and the note of an agreed one: conversion reads `unit_price` (or `price` as a fallback) and nothing else. A snapshot without a readable price leaves the line alone in both price modes, which is deliberate — a missing snapshot must never be read as \"free\".", type: "object", required: false },
  { key: "taxRate", option: "--tax-rate <tax-rate>", name: "tax_rate", description: "VAT percent for this line, as a number (19 means 19 %). Stored for the order to use — no total in this app includes tax. From a buyer's app it is ignored, like `unit_price`.", type: "number", required: false },
  { key: "type", option: "--type <type>", name: "type", description: "Line type (default 'product'). Plain product lines merge by product+price; configurations always stand alone. A buyer's app can only send 'product' (422 `article_required`).", type: "string", required: false, enum: ["product","configuration","custom"] },
  { key: "unit", option: "--unit <unit>", name: "unit", description: "The unit the quantity is counted in. Display and ERP hand-over only — this app converts nothing.", type: "string", required: false },
  { key: "unitPrice", option: "--unit-price <unit-price>", name: "unit_price", description: "Net price of one unit — line_total is always derived from it, never sent. Part of the merge identity: the same article at a different price opens a new line rather than averaging into the old one. From a buyer's app it is ignored: the line gets the price the prices app answers for the buyer.", type: "number", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
cartsItems
  .command(`update`)
  .description(`Changes one line of an ACTIVE cart — the quantity stepper on the cart page. The fields sent are merged onto the stored line and the whole line is validated again, so \`quantity\` must still be greater than zero and \`type\` still one of the three. \`line_total\` is not settable: it is recomputed as quantity × unit_price, and the cart's \`item_count\` and \`subtotal\` follow before the answer. What it will NOT do is merge — only carts.items.create folds one line into another, so giving this line the same product and price as a sibling leaves two rows standing, and the next add joins whichever it matches. \`max_quantity_per_line\` is enforced on the result (422). A quantity of zero is not the way to remove a line; the delete is. For a BUYER'S APP the line is priced anew at its quantity, as on carts.items.create. A custom or configured line the shop wrote keeps the price it holds, and the app may change its quantity, position and metadata.`)
  .option(`--cart-id <cart-id>`, `The cart the line belongs to, by its id. An id no cart in this tenant has answers 404 rather than an empty list, so a wrong cart is never mistaken for an empty one.`)
  .option(`--id <id>`, `The line, by its id. The cart in the path is checked too: a line that belongs to a different cart answers 404, so an id guessed from another cart never resolves here.`)
  .option(`--session-key <session-key>`, `For a call acting for a contact: the session key of a cart owned by no contact — a guest's, or a punchout visit's pSid. Such a cart answers 404 to a buyer who does not present its key. A contact's cart is never reached by a key. Ignored on a call acting for no contact.`)
  .option(`--configuration <configuration>`, `What was configured on this line, in the configurator's own vocabulary — this app stores it and reads nothing out of it. Its mere PRESENCE is behaviour: a line that carries a configuration never merges with another, because two differently configured units of the same article are not one line. Keys are the configurator's; the example is one shape, not the shape.`)
  .option(`--currency <currency>`, `Optional, and it cannot change anything: a line is read in its CART's currency and stores none of its own. Sending the cart's code (or nothing) is accepted — which is what makes an exported line re-importable — and sending a different one answers 409 \`currency_mismatch\` rather than being converted or quietly stored.`)
  .option(`--metadata <metadata>`, `Free-form data the storefront hangs on the line. Stored and returned verbatim; no key in here is read by this app.`)
  .option(`--name <name>`, `What the line reads as on the cart page. Falls back to 'sku' when omitted, so a line always has something to show. From a buyer's app it is ignored: the line gets the catalogue's name.`)
  .option(`--position <position>`, `Sort order within the cart, ascending. Default 0 when adding a line; in a bulk replace the payload order fills it in. From a buyer's app a new line always stands at a place of its own: at the one it names while that is free, else behind the others.`, parseInteger)
  .option(`--product-id <product-id>`, `The catalogue product, when the line comes from one. Part of the merge identity: same product, same price, one line. From a buyer's app it names the article, and a \`sku\` beside it is not read.`)
  .option(`--quantity <quantity>`, `How much of it — default 1. Fractional is legal (2.5 m of cable); zero and negative are not. On a plain product line that merges into an existing one, this is ADDED to what is already there, and max_quantity_per_line is checked on the result.`, parseNumber)
  .option(`--sku <sku>`, `The article number, exactly as the merchant knows it. Free text from the shop's own software, and part of the merge identity together with product_id and unit_price. From a buyer's app it is looked up in the catalogue when no product_id is sent. The example only shows the shape of a real article number; nothing here enforces one.`)
  .option(`--snapshot <snapshot>`, `The product as the buyer was shown it when this line was added — the cart's own copy, so it stays honest when the catalogue moves underneath it. Free-form apart from the price and the note of an agreed one: conversion reads \`unit_price\` (or \`price\` as a fallback) and nothing else. A snapshot without a readable price leaves the line alone in both price modes, which is deliberate — a missing snapshot must never be read as "free".`)
  .option(`--tax-rate <tax-rate>`, `VAT percent for this line, as a number (19 means 19 %). Stored for the order to use — no total in this app includes tax. From a buyer's app it is ignored, like \`unit_price\`.`, parseNumber)
  .option(`--type <type>`, `Line type (default 'product'). Plain product lines merge by product+price; configurations always stand alone. A buyer's app can only send 'product' (422 \`article_required\`).`)
  .option(`--unit <unit>`, `The unit the quantity is counted in. Display and ERP hand-over only — this app converts nothing.`)
  .option(`--unit-price <unit-price>`, `Net price of one unit — line_total is always derived from it, never sent. Part of the merge identity: the same article at a different price opens a new line rather than averaging into the old one. From a buyer's app it is ignored: the line gets the price the prices app answers for the buyer.`, parseNumber)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { cartId, id, sessionKey, configuration, currency, metadata, name, position, productId, quantity, sku, snapshot, taxRate, type, unit, unitPrice, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/carts\/{cart_id}\/items\/{id}".replace("{cart_id}", encodeURIComponent(simpleValue(cartId, false, false))).replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        if (sessionKey !== undefined) {
          appendQuery(_query, "session_key", sessionKey, "form", true, false);
        }
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (configuration !== undefined) {
          _payload["configuration"] = resolveBodyParam(configuration);
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (position !== undefined) {
          _payload["position"] = position;
        }
        if (productId !== undefined) {
          _payload["product_id"] = productId;
        }
        if (quantity !== undefined) {
          _payload["quantity"] = quantity;
        }
        if (sku !== undefined) {
          _payload["sku"] = sku;
        }
        if (snapshot !== undefined) {
          _payload["snapshot"] = resolveBodyParam(snapshot);
        }
        if (taxRate !== undefined) {
          _payload["tax_rate"] = taxRate;
        }
        if (type !== undefined) {
          _payload["type"] = type;
        }
        if (unit !== undefined) {
          _payload["unit"] = unit;
        }
        if (unitPrice !== undefined) {
          _payload["unit_price"] = unitPrice;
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
registerPromptSpecs(cartsItems.commands.at(-1)!, updateSpecs, { method: "put" });
