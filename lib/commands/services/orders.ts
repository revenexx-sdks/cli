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

export const orders = commandGroup("orders")
  .description(
    commandDescriptions["orders"] ??
      `Commerce Studio Orders App — the Order Management core. Orders are snapshots (items, addresses, buyer, payment, shipping frozen at place-time) with three independent status dimensions: lifecycle (pending→placed→in_fulfillment→completed|cancelled, plus an orthogonal on_hold flag), payment_status (fed from payments), and a fulfillment_status DERIVED from quantity-based position bookkeeping (quantity_shipped/cancelled/returned per item — partial everything). Shipments with carrier/tracking, quantity-based cancellations, a FULL returns lifecycle (registered→received→completed|rejected with per-position restock flags), internal/customer comments, configurable number ranges (format {prefix}{counter:padding}{suffix}, configurable position numbering) and the order_events table: audit trail AND domain event feed in one — every action writes an event row, the manifest emits order_event.created on insert and the row name (order.placed, order.shipment.created, order.return.completed, …) is the domain event. Beside that raw feed the app fires 14 NAMED topics — order.placed/requested, acknowledged, cancelled, item_cancelled, shipment_created, completed, payment_status_changed, held/unheld and the four return topics — each keyed to the order id, so one realtime subscription hears an order's whole life. Subscribe to those OR to order_event.created, never to both. order.placed is the event to act on rather than the entity event order.created: that one fires on the orders INSERT, before any position row exists, and fires for a quote request too. Integration boundary: the event lands on the bus — ERP workflows live in Integration Studio. Revenue leaves the app only as an ANSWER: orders.reports.customer-rollup aggregates per-organization order count, revenue, first/last order date and 30/90/365-day windows in additive form (count/sum/min/max, so partial answers merge) — the customers app materializes it into a local projection its segment rules can query, because a cross-app join is forbidden (ADR-0055).`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const listSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Filter to exactly one order. GET /orders/{id} is the direct form and answers the aggregate; this exists because the list honours it too. Primary key of the order, and the id every other route takes. Not the order number.", type: "string", required: false },
  { key: "number", option: "--number <number>", name: "number", description: "Look an order up by its NUMBER — the one filter a service desk starts from, and the way to turn the number a customer quotes into the uuid every other route wants. Exact match; there is no substring search on this API. The order number a human quotes — drawn from the tenant's order range at place-time, unique per tenant and never reused. It is NOT the id: every route addresses an order by uuid, and GET /orders?number=… is how a number becomes one.", type: "string", required: false },
  { key: "customerOrderNumber", option: "--customer-order-number <customer-order-number>", name: "customer_order_number", description: "Look an order up by the BUYER's own PO number. Not unique: the same buyer reference can legitimately sit on several orders. The BUYER's own reference — their purchase-order number. Free text, not unique, never generated here: it exists so the paperwork can carry the number the buyer's accounts payable will look for. One of the few fields PUT /orders/{id} may still change.", type: "string", required: false },
  { key: "externalRef", option: "--external-ref <external-ref>", name: "external_ref", description: "Find the order behind a reference in the fulfilling system — the ERP order number. Exact match, and null on everything not yet acknowledged. The FULFILLING system's reference for this order, typically the ERP order number. Written once by POST /orders/{id}/acknowledge and null until an integration acknowledged it.", type: "string", required: false },
  { key: "acknowledgedAt", option: "--acknowledged-at <acknowledged-at>", name: "acknowledged_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the fulfilling system took the order over. Written once. While it is null the order can still be modified here; afterwards modification goes through that system, unless the tenant sets allow_modification_after_acknowledge.", type: "string", required: false },
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "Find the order a given cart became. The reverse of the carts hand-over, and how a storefront checks whether a checkout already went through. The cart this order was placed from, when a storefront handed one over. A reference across an app boundary (the carts app), not a foreign key — nothing here checks that it resolves. Null for an order an integration or an operator created.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "Filter to one person's orders — their order history. The PERSON who ordered — a contact in the customers app. Resolved from the acting principal whenever the caller carries one, and a body value that disagrees is refused rather than silently overridden. Null for a guest checkout.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "Filter to one company's orders, across everyone who ordered for it. The B2B view, and the same attribution orders.reports.customer-rollup aggregates by. The COMPANY the order is booked on — an organization in the customers app, and the B2B half of who ordered. This is what orders.reports.customer-rollup aggregates by and what makes an order visible to a buyer's colleagues. Null on a private or guest order, which the rollup counts separately because it cannot attribute it.", type: "string", required: false },
  { key: "channelId", option: "--channel-id <channel-id>", name: "channel_id", description: "Filter to rows whose `channel_id` is exactly this value. The sales channel the order arrived through — webshop, app, phone desk, EDI. Null when the caller named none.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "Filter by ISO 4217 code. Worth remembering before summing `grand_total` over a mixed list: nothing on an order is ever converted. ISO 4217 code of EVERY amount on this order. Frozen at place-time from the market's default_currency unless the caller named one. Nothing on this order is ever converted, and the approval threshold is read in this currency — which is why the threshold is a per-market setting.", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", description: "Filter by lifecycle status. `pending` IS the approval queue — there is no second entity for it. Where the order stands in its LIFECYCLE, and one of three independent status dimensions. 'pending' = created but not placed, an order waiting for approval; 'placed' = accepted, nothing shipped; 'in_fulfillment' = part of it has gone out, or all of it has and the tenant does not close on shipment; 'completed' and 'cancelled' end it. Moved by the action routes only — it is not writable through PUT /orders/{id}.", type: "string", required: false, enum: ["pending","placed","in_fulfillment","completed","cancelled"] },
  { key: "paymentStatus", option: "--payment-status <payment-status>", name: "payment_status", description: "Filter by the payment dimension, independently of the lifecycle: `payment_status=open&status=completed` is the delivered-but-unpaid list. Whether the order is PAID, and the dimension this app does not decide: it is fed from outside through POST /orders/{id}/payment-status (the payments app or an ERP), and only seeded at place-time from payment.status. Orthogonal to the lifecycle — a completed order can still be open, and a paid one can still be pending.", type: "string", required: false, enum: ["open","pending","authorized","paid","partially_paid","refunded","failed"] },
  { key: "fulfillmentStatus", option: "--fulfillment-status <fulfillment-status>", name: "fulfillment_status", description: "Filter by the derived shipping dimension. `unfulfilled` with `status=placed` is the work queue a warehouse picks from. Whether the order has SHIPPED, and the one dimension nobody writes: it is DERIVED after every quantity change from the positions' own bookkeeping. 'fulfilled' means shipped >= ordered − cancelled across all positions, 'partial' means something went out. Sending it has no effect; ship, cancel or return something and it moves.", type: "string", required: false, enum: ["unfulfilled","partial","fulfilled"] },
  { key: "onHold", option: "--on-hold <on-hold>", name: "on_hold", description: "Filter to the held orders — the list somebody has to work through before anything of theirs can ship. A business stop, ORTHOGONAL to status: a held order keeps its lifecycle state and is refused at the guards. How far the hold reaches is the tenant's call (on_hold_blocks: shipping only, shipping and cancellation, or nothing at all).", type: "boolean", required: false },
  { key: "holdReason", option: "--hold-reason <hold-reason>", name: "hold_reason", description: "Filter to rows whose `hold_reason` is exactly this value. Why the order is held, in the words the shipping guard quotes back. Null when it is not held — releasing a hold clears it.", type: "string", required: false },
  { key: "itemCount", option: "--item-count <item-count>", name: "item_count", description: "Filter to rows whose `item_count` is exactly this value. The summed ORDERED quantity over all lines of goods — the units, rounded to a whole number; `line_count` counts the lines. A headline figure for a list, computed once at place-time. Since 3.26.0 a discount placed as a position of its own is not counted as a unit; an order stored before keeps the figure it was placed with, which counted such a position as one. It is deliberately not reduced when something is cancelled or returned; the positions carry that arithmetic.", type: "integer", required: false },
  { key: "lineCount", option: "--line-count <line-count>", name: "line_count", description: "Filter to rows whose `line_count` is exactly this value. How many lines of goods the order holds — positions, not units (`item_count` is the units). Computed once at place-time and on import; a discount position is money, not goods, and is not counted. It is not reduced when a line is cancelled or returned. Null on an order stored before 3.26.0 until POST /orders/migrations/line-count has counted it.", type: "integer", required: false },
  { key: "subtotal", option: "--subtotal <subtotal>", name: "subtotal", description: "Filter to rows whose `subtotal` is exactly this value. NET total of the positions (the sum of their line_total), COMPUTED here at place-time. In `currency`, four decimal places. A caller cannot set it.", type: "number", required: false },
  { key: "discountTotal", option: "--discount-total <discount-total>", name: "discount_total", description: "Filter to rows whose `discount_total` is exactly this value. Every discount a promotion took off this order, summed: the positions' discounts, a head-level voucher distributed across them, a discount placed as its own position, and any reduction of the shipping charge. COMPUTED here from the components the caller evaluated — a caller cannot set it. `subtotal` stays the UNDISCOUNTED sum, so the two together say what was charged and what was given away.", type: "number", required: false },
  { key: "shippingTotal", option: "--shipping-total <shipping-total>", name: "shipping_total", description: "Filter to rows whose `shipping_total` is exactly this value. NET shipping cost, taken from shipping.price or, when the snapshot carries no price, from the request's shipping_total. In `currency`. This is the price BEFORE any promotion reduced it; the reduction is a row in the discount components.", type: "number", required: false },
  { key: "shippingTaxRate", option: "--shipping-tax-rate <shipping-tax-rate>", name: "shipping_tax_rate", description: "Filter to rows whose `shipping_tax_rate` is exactly this value. The tax percentage the shipping charge was taxed at, frozen at place-time (19 means 19 %). Stored rather than only used, because otherwise nobody could say afterwards how much of tax_total was shipping — which an ERP export of a discounted shipping charge needs.", type: "number", required: false },
  { key: "shippingTaxAmount", option: "--shipping-tax-amount <shipping-tax-amount>", name: "shipping_tax_amount", description: "Filter to rows whose `shipping_tax_amount` is exactly this value. Tax on the shipping charge, computed on what is OWED after any promotion reduced it. Part of tax_total, and stored separately so the shipping line can be stated on its own.", type: "number", required: false },
  { key: "paymentFeeAmount", option: "--payment-fee-amount <payment-fee-amount>", name: "payment_fee_amount", description: "Filter to rows whose `payment_fee_amount` is exactly this value. The payment surcharge this order was placed with, NET — what the payments app computed for the chosen method (a fixed amount, or a share of the order). Zero for a method that charges nothing, which is most of them. Passed in with the payment arrangement the way the shipping price is, and stored rather than folded into the `payment` blob: a grand_total that silently included a fee nobody could point at is a reconciliation nobody can finish.", type: "number", required: false },
  { key: "paymentFeeTaxRate", option: "--payment-fee-tax-rate <payment-fee-tax-rate>", name: "payment_fee_tax_rate", description: "Filter to rows whose `payment_fee_tax_rate` is exactly this value. The rate the payment surcharge was taxed at, frozen at place-time (19 means 19 %). A surcharge is a Nebenleistung and is taxed like one.", type: "number", required: false },
  { key: "paymentFeeTaxAmount", option: "--payment-fee-tax-amount <payment-fee-tax-amount>", name: "payment_fee_tax_amount", description: "Filter to rows whose `payment_fee_tax_amount` is exactly this value. Tax on the payment surcharge, part of tax_total and stored separately so the fee can be stated on its own line of an invoice or an export.", type: "number", required: false },
  { key: "surchargeTotal", option: "--surcharge-total <surcharge-total>", name: "surcharge_total", description: "Filter to rows whose `surcharge_total` is exactly this value. What promotions ADDED to this order, NET — an energy cost levy per order, a small-quantity fee (RAD-706). The sum of the `amount` of the order's discount components that were ADDED — effect_kind 'surcharge' with metadata.direction 'add' — each of which names its promotion and its own tax rate. Part of grand_total, never of discount_total and never of subtotal: it is no article's price. Zero on an order no surcharge reached, which is most of them.", type: "number", required: false },
  { key: "surchargeTaxAmount", option: "--surcharge-tax-amount <surcharge-tax-amount>", name: "surcharge_tax_amount", description: "Filter to rows whose `surcharge_tax_amount` is exactly this value. Tax on the promotion surcharges, each taxed at the rate its component carries. Part of tax_total, and stored separately so a surcharge can be stated on its own line of an invoice or an export.", type: "number", required: false },
  { key: "taxTotal", option: "--tax-total <tax-total>", name: "tax_total", description: "Filter to rows whose `tax_total` is exactly this value. All tax on this order: the positions' tax_amount plus the tax on shipping (shipping_total × shipping.tax_rate), on the payment surcharge, on the promotion surcharges and on the booked app charges (charge_tax_amount). COMPUTED here — a caller cannot set it.", type: "number", required: false },
  { key: "grandTotal", option: "--grand-total <grand-total>", name: "grand_total", description: "Filter to rows whose `grand_total` is exactly this value. What the buyer owes: the positions' discounted totals plus the discounted shipping charge plus the payment surcharge plus the promotion surcharges (surcharge_total) plus the booked app charges (charge_total) plus tax_total, COMPUTED by this app and NEVER taken from the caller — trusting a supplied total is how inconsistent orders happened. This is the number the approval threshold is compared against and the number the revenue rollup sums.", type: "number", required: false },
  { key: "placedAt", option: "--placed-at <placed-at>", name: "placed_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the order was PLACED. Null while it is pending approval: an order awaiting sign-off exists but was never placed, and that is exactly the difference this field records.", type: "string", required: false },
  { key: "placedOn", option: "--placed-on <placed-on>", name: "placed_on", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. The UTC calendar day of placed_at, or of created_at while there is none. Generated by the database and never written: a request that sends it changes nothing. It is the column a report groups by to add orders up per day.", type: "string", required: false },
  { key: "completedAt", option: "--completed-at <completed-at>", name: "completed_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the order was closed — by a full shipment, by payment or by hand, depending on the tenant's auto_complete_on. Null until then.", type: "string", required: false },
  { key: "cancelledAt", option: "--cancelled-at <cancelled-at>", name: "cancelled_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the order was cancelled, whether by a full cancel or by the last open quantity being cancelled position by position. Null otherwise.", type: "string", required: false },
  { key: "cancellationKind", option: "--cancellation-kind <cancellation-kind>", name: "cancellation_kind", description: "Filter to rows whose `cancellation_kind` is exactly this value. How a WHOLE-order cancellation ended it: 'cancellation' — withdrawn through POST /orders/{id}/cancel — or 'rejection' — refused while pending approval through POST /orders/{id}/reject. Written in the same step as the status. Null on an order that is not cancelled, on one whose every position was cancelled one by one, on one that broke off while a checkout placed it and was taken back (order.placement_failed in its history), and on every order cancelled before 3.10.0.", type: "string", required: false, enum: ["cancellation","rejection"] },
  { key: "cancelledBy", option: "--cancelled-by <cancelled-by>", name: "cancelled_by", description: "Filter to rows whose `cancelled_by` is exactly this value. Who ended it, as order_cancellations.cancelled_by says: on a rejection the platform's word (the approver's contact id, the operator's user id, or null for a system), on a cancellation the buyer's contact id on a buyer's own call and the caller's free text otherwise. Null where cancellation_kind is.", type: "string", required: false },
  { key: "cancellationReason", option: "--cancellation-reason <cancellation-reason>", name: "cancellation_reason", description: "Filter to rows whose `cancellation_reason` is exactly this value. Why, as given with the cancellation or the rejection. Always set on a rejection. Null where cancellation_kind is.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "Filter to rows whose `external_id` is exactly this value. The key this order has in the system that OWNS it — the ERP's own handle on the sales order, which is what a write-back addresses. Distinct from `external_ref`, which is the readable ORDER NUMBER that system quotes at a human, and from `number`, which is the one this app issued. Unique per tenant where set, so a retried import that sends the same key again is refused rather than founding a second order. Null for an order the shop owns.", type: "string", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When this order was last confirmed against its source. What a delta run asks for changes since, and what tells an operator that a feed has gone quiet — an edit made here does not touch it, because it says when the SOURCE was last seen, not when the row changed. Null for a order no source owns.", type: "string", required: false },
  { key: "requestedDeliveryDate", option: "--requested-delivery-date <requested-delivery-date>", name: "requested_delivery_date", description: "The dispatch list for one day: every order the buyer asked to have on it. Exact equality on the DAY — there is no range filter here, so a week is seven calls or a sort with `order=requested_delivery_date.asc` and paging. It answers about the ORDER's date; a position that named its own is not found this way. The calendar day the BUYER asked to be delivered on, as a date and not a moment — a buyer asks for Tuesday, not for Tuesday at 14:03 in a timezone nobody named. It is a wish and nothing here judges it: a date in the past, a weekend or a day inside the lead time is stored as sent, because what is deliverable is the merchant's answer and this app reads neither stock nor carrier calendar. The positions carry their own, and A POSITION'S DATE WINS over this one — this is the proposal for every position that names none. Null on an order that asked for nothing, which is the ordinary case. It was collected in `user_data.requested_date` before this column existed and is still echoed there by callers that have not moved over; the column is what is compared, sorted and mapped.", type: "string", required: false },
  { key: "utmCampaign", option: "--utm-campaign <utm-campaign>", name: "utm_campaign", description: "Filter to the orders one utm_campaign brought in, exactly as the visitor's link spelled it. `attribution.utm_campaign`, copied into a column of its own at placement so the order list can filter by it. Never written otherwise.", type: "string", required: false },
  { key: "campaignRef", option: "--campaign-ref <campaign-ref>", name: "campaign_ref", description: "Filter to the orders attributed to one campaign of the campaigns app. `attribution.campaign_ref` — the campaign in the campaigns app — copied into a column of its own at placement so the order list can filter by it.", type: "string", required: false },
  { key: "placedByRep", option: "--placed-by-rep <placed-by-rep>", name: "placed_by_rep", description: "Filter to the orders one sales rep placed, by rep code — in a handed-over session, through a checkout from the rep portal, or as the source system recorded it. The code of the sales rep who placed the order (RAD-207), null when no rep did. On a buyer's call it is the rep who opened the handed-over session, as the gateway names it; on an app's call (procurement checking out for a rep) the body's `placed_by_rep`; on an import the source's. Written at placement and never changed after (a PUT naming another value is a 400 `placed_by_rep_frozen`). `order.placed`, `order.requested` and `order.imported` carry it.", type: "string", required: false },
  { key: "placedByRepName", option: "--placed-by-rep-name <placed-by-rep-name>", name: "placed_by_rep_name", description: "Filter to rows whose `placed_by_rep_name` is exactly this value. The rep's name as `sales-reps` held it when the order was placed — kept, because a rep may be renamed or deleted since. Null when no rep placed the order, or when the rep could not be read at placement: the order is then placed with the code alone.", type: "string", required: false },
  { key: "placedByRepExternalId", option: "--placed-by-rep-external-id <placed-by-rep-external-id>", name: "placed_by_rep_external_id", description: "Filter to rows whose `placed_by_rep_external_id` is exactly this value. The rep's number in the ERP (`external_id` in `sales-reps`) as it was when the order was placed — what an order export maps. Null like placed_by_rep_name.", type: "string", required: false },
  { key: "importedAt", option: "--imported-at <imported-at>", name: "imported_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When an import last wrote this order — set by POST /orders/import, null for every order placed here. An order carrying it is history taken over from a source system: its number, statuses, placed_at and totals are that system's, and its created_at is when it first arrived here. Never written by any other route.", type: "string", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the order row was written. For a placed order this is placed_at; for a requested one it is when the request was submitted; for an imported one it is when the import first wrote it, and placed_at is the source's.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When any column of the order last changed — every status move, every re-derived fulfillment, every modification.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200). A larger value is clamped to 200 rather than refused.", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending, the direction is lower case, and the column has to exist — the value reaches the data plane verbatim and anything else is a 400.", type: "string", required: false },
  { key: "chargeTotal", option: "--charge-total <charge-total>", name: "charge_total", description: "Filter to rows whose `charge_total` is exactly this value. What installed apps CHARGED and this order books, NET (RAD-717): a copper or alloy surcharge on a line, an energy cost levy on the order, handed in as `charges` from the cart. The sum of the rows with source 'app', effect_kind 'surcharge' and metadata.direction 'add', each taxed at its own rate. Part of grand_total, never of subtotal, discount_total or a position's price. Zero when no app charged anything.", type: "number", required: false },
  { key: "chargeTaxAmount", option: "--charge-tax-amount <charge-tax-amount>", name: "charge_tax_amount", description: "Filter to rows whose `charge_tax_amount` is exactly this value. Tax on the booked app charges, each at the rate its row carries. Part of tax_total, and stored separately so the charges can be stated on their own lines of an invoice or an export.", type: "number", required: false },
  { key: "chargeShownTotal", option: "--charge-shown-total <charge-shown-total>", name: "charge_shown_total", description: "Filter to rows whose `charge_shown_total` is exactly this value. App charges this order STATES and does not book, NET: those the merchant set to be shown only, and those the ERP calculates itself (metadata.charge.erp_calculates). Rows with metadata.direction 'none'. Part of no total — an ERP export that adds it would bill it twice.", type: "number", required: false },
  { key: "checkoutKey", option: "--checkout-key <checkout-key>", name: "checkout_key", description: "Filter to rows whose `checkout_key` is exactly this value. What the purchase was ordered under, for an order placed from a calculation this app worked out (POST /orders/checkout, or POST /orders/place with an order it prepared): the cart it came from with a fingerprint of what was in it, or the quote with a fingerprint of the accepted positions. Unique per tenant, which is what turns one state of a cart into one order however often the call is repeated. Null on every order placed another way, and on one whose placement broke off and was taken back.", type: "string", required: false },
  { key: "checkoutStep", option: "--checkout-step <checkout-step>", name: "checkout_step", description: "Filter to rows whose `checkout_step` is exactly this value. What is still to be done about an order that was placed from a calculation (vocabulary checkout-steps). 'writing' = its rows are being written: it is no order yet, and until it is one the row is cancelled and names neither buyer nor cart. 'announcing' = it is an order, and order.placed or order.requested is about to go out. 'undoing' = it broke off and became no order; what it took off is given back. 'releasing' = it was rejected or cancelled, and the same happens. Null once nothing is left to do, which is the ordinary case, and on every order placed another way.", type: "string", required: false, enum: ["writing","announcing","undoing","releasing"] },
  { key: "checkoutStepAt", option: "--checkout-step-at <checkout-step-at>", name: "checkout_step_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. Since when checkout_step is what it is, by the clock on the wall. Whoever began a step is at it for some seconds; after a minute the next call that comes across the order finishes it. Null with checkout_step.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
orders
  .command(`list`)
  .description(`The route behind every order overview: the open orders of one customer, everything on hold, everything a market placed last week, or the one order somebody is quoting a number for (?number=ORD-000123 — the number is not the id, and this is how one becomes the other). The order LIST: the order rows without their positions, shipments, returns or cancellations — read GET /orders/{id} for the aggregate of one. Every parameter below is an exact match on the column it names, and combining them is an AND. Two kinds of key are not offered: one that names NO column is not a filter — the SDK release after app-sdks#30 answers it 400 unknown_filter, and until then a mistyped ?stauts=placed is dropped and answers the whole list (compare the 'filter' echo against what you sent) — and the jsonb columns buyer, billing_address, shipping_address, payment, shipping, user_data and metadata reach the database as a text comparison and answer 400 invalid_value for anything that is not a whole JSON document. A SALES USER (a caller the rep portal or the Sales Companion asserts) is answered only the orders of the organizations in the data scope of revenexx.orders.read, as the gateway states it — their own customers, their team's or all: any other order is absent from a list and its total, and a 404 at its address.`)
  .option(`--id <id>`, `Filter to exactly one order. GET /orders/{id} is the direct form and answers the aggregate; this exists because the list honours it too. Primary key of the order, and the id every other route takes. Not the order number.`)
  .option(`--number <number>`, `Look an order up by its NUMBER — the one filter a service desk starts from, and the way to turn the number a customer quotes into the uuid every other route wants. Exact match; there is no substring search on this API. The order number a human quotes — drawn from the tenant's order range at place-time, unique per tenant and never reused. It is NOT the id: every route addresses an order by uuid, and GET /orders?number=… is how a number becomes one.`)
  .option(`--customer-order-number <customer-order-number>`, `Look an order up by the BUYER's own PO number. Not unique: the same buyer reference can legitimately sit on several orders. The BUYER's own reference — their purchase-order number. Free text, not unique, never generated here: it exists so the paperwork can carry the number the buyer's accounts payable will look for. One of the few fields PUT /orders/{id} may still change.`)
  .option(`--external-ref <external-ref>`, `Find the order behind a reference in the fulfilling system — the ERP order number. Exact match, and null on everything not yet acknowledged. The FULFILLING system's reference for this order, typically the ERP order number. Written once by POST /orders/{id}/acknowledge and null until an integration acknowledged it.`)
  .option(`--acknowledged-at <acknowledged-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the fulfilling system took the order over. Written once. While it is null the order can still be modified here; afterwards modification goes through that system, unless the tenant sets allow_modification_after_acknowledge.`)
  .option(`--cart-id <cart-id>`, `Find the order a given cart became. The reverse of the carts hand-over, and how a storefront checks whether a checkout already went through. The cart this order was placed from, when a storefront handed one over. A reference across an app boundary (the carts app), not a foreign key — nothing here checks that it resolves. Null for an order an integration or an operator created.`)
  .option(`--contact-id <contact-id>`, `Filter to one person's orders — their order history. The PERSON who ordered — a contact in the customers app. Resolved from the acting principal whenever the caller carries one, and a body value that disagrees is refused rather than silently overridden. Null for a guest checkout.`)
  .option(`--organization-id <organization-id>`, `Filter to one company's orders, across everyone who ordered for it. The B2B view, and the same attribution orders.reports.customer-rollup aggregates by. The COMPANY the order is booked on — an organization in the customers app, and the B2B half of who ordered. This is what orders.reports.customer-rollup aggregates by and what makes an order visible to a buyer's colleagues. Null on a private or guest order, which the rollup counts separately because it cannot attribute it.`)
  .option(`--channel-id <channel-id>`, `Filter to rows whose \`channel_id\` is exactly this value. The sales channel the order arrived through — webshop, app, phone desk, EDI. Null when the caller named none.`)
  .option(`--currency <currency>`, `Filter by ISO 4217 code. Worth remembering before summing \`grand_total\` over a mixed list: nothing on an order is ever converted. ISO 4217 code of EVERY amount on this order. Frozen at place-time from the market's default_currency unless the caller named one. Nothing on this order is ever converted, and the approval threshold is read in this currency — which is why the threshold is a per-market setting.`)
  .option(`--status <status>`, `Filter by lifecycle status. \`pending\` IS the approval queue — there is no second entity for it. Where the order stands in its LIFECYCLE, and one of three independent status dimensions. 'pending' = created but not placed, an order waiting for approval; 'placed' = accepted, nothing shipped; 'in_fulfillment' = part of it has gone out, or all of it has and the tenant does not close on shipment; 'completed' and 'cancelled' end it. Moved by the action routes only — it is not writable through PUT /orders/{id}.`)
  .option(`--payment-status <payment-status>`, `Filter by the payment dimension, independently of the lifecycle: \`payment_status=open&status=completed\` is the delivered-but-unpaid list. Whether the order is PAID, and the dimension this app does not decide: it is fed from outside through POST /orders/{id}/payment-status (the payments app or an ERP), and only seeded at place-time from payment.status. Orthogonal to the lifecycle — a completed order can still be open, and a paid one can still be pending.`)
  .option(`--fulfillment-status <fulfillment-status>`, `Filter by the derived shipping dimension. \`unfulfilled\` with \`status=placed\` is the work queue a warehouse picks from. Whether the order has SHIPPED, and the one dimension nobody writes: it is DERIVED after every quantity change from the positions' own bookkeeping. 'fulfilled' means shipped >= ordered − cancelled across all positions, 'partial' means something went out. Sending it has no effect; ship, cancel or return something and it moves.`)
  .option(
    `--on-hold [value]`,
    `Filter to the held orders — the list somebody has to work through before anything of theirs can ship. A business stop, ORTHOGONAL to status: a held order keeps its lifecycle state and is refused at the guards. How far the hold reaches is the tenant's call (on_hold_blocks: shipping only, shipping and cancellation, or nothing at all).`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--hold-reason <hold-reason>`, `Filter to rows whose \`hold_reason\` is exactly this value. Why the order is held, in the words the shipping guard quotes back. Null when it is not held — releasing a hold clears it.`)
  .option(`--item-count <item-count>`, `Filter to rows whose \`item_count\` is exactly this value. The summed ORDERED quantity over all lines of goods — the units, rounded to a whole number; \`line_count\` counts the lines. A headline figure for a list, computed once at place-time. Since 3.26.0 a discount placed as a position of its own is not counted as a unit; an order stored before keeps the figure it was placed with, which counted such a position as one. It is deliberately not reduced when something is cancelled or returned; the positions carry that arithmetic.`, parseInteger)
  .option(`--line-count <line-count>`, `Filter to rows whose \`line_count\` is exactly this value. How many lines of goods the order holds — positions, not units (\`item_count\` is the units). Computed once at place-time and on import; a discount position is money, not goods, and is not counted. It is not reduced when a line is cancelled or returned. Null on an order stored before 3.26.0 until POST /orders/migrations/line-count has counted it.`, parseInteger)
  .option(`--subtotal <subtotal>`, `Filter to rows whose \`subtotal\` is exactly this value. NET total of the positions (the sum of their line_total), COMPUTED here at place-time. In \`currency\`, four decimal places. A caller cannot set it.`, parseNumber)
  .option(`--discount-total <discount-total>`, `Filter to rows whose \`discount_total\` is exactly this value. Every discount a promotion took off this order, summed: the positions' discounts, a head-level voucher distributed across them, a discount placed as its own position, and any reduction of the shipping charge. COMPUTED here from the components the caller evaluated — a caller cannot set it. \`subtotal\` stays the UNDISCOUNTED sum, so the two together say what was charged and what was given away.`, parseNumber)
  .option(`--shipping-total <shipping-total>`, `Filter to rows whose \`shipping_total\` is exactly this value. NET shipping cost, taken from shipping.price or, when the snapshot carries no price, from the request's shipping_total. In \`currency\`. This is the price BEFORE any promotion reduced it; the reduction is a row in the discount components.`, parseNumber)
  .option(`--shipping-tax-rate <shipping-tax-rate>`, `Filter to rows whose \`shipping_tax_rate\` is exactly this value. The tax percentage the shipping charge was taxed at, frozen at place-time (19 means 19 %). Stored rather than only used, because otherwise nobody could say afterwards how much of tax_total was shipping — which an ERP export of a discounted shipping charge needs.`, parseNumber)
  .option(`--shipping-tax-amount <shipping-tax-amount>`, `Filter to rows whose \`shipping_tax_amount\` is exactly this value. Tax on the shipping charge, computed on what is OWED after any promotion reduced it. Part of tax_total, and stored separately so the shipping line can be stated on its own.`, parseNumber)
  .option(`--payment-fee-amount <payment-fee-amount>`, `Filter to rows whose \`payment_fee_amount\` is exactly this value. The payment surcharge this order was placed with, NET — what the payments app computed for the chosen method (a fixed amount, or a share of the order). Zero for a method that charges nothing, which is most of them. Passed in with the payment arrangement the way the shipping price is, and stored rather than folded into the \`payment\` blob: a grand_total that silently included a fee nobody could point at is a reconciliation nobody can finish.`, parseNumber)
  .option(`--payment-fee-tax-rate <payment-fee-tax-rate>`, `Filter to rows whose \`payment_fee_tax_rate\` is exactly this value. The rate the payment surcharge was taxed at, frozen at place-time (19 means 19 %). A surcharge is a Nebenleistung and is taxed like one.`, parseNumber)
  .option(`--payment-fee-tax-amount <payment-fee-tax-amount>`, `Filter to rows whose \`payment_fee_tax_amount\` is exactly this value. Tax on the payment surcharge, part of tax_total and stored separately so the fee can be stated on its own line of an invoice or an export.`, parseNumber)
  .option(`--surcharge-total <surcharge-total>`, `Filter to rows whose \`surcharge_total\` is exactly this value. What promotions ADDED to this order, NET — an energy cost levy per order, a small-quantity fee (RAD-706). The sum of the \`amount\` of the order's discount components that were ADDED — effect_kind 'surcharge' with metadata.direction 'add' — each of which names its promotion and its own tax rate. Part of grand_total, never of discount_total and never of subtotal: it is no article's price. Zero on an order no surcharge reached, which is most of them.`, parseNumber)
  .option(`--surcharge-tax-amount <surcharge-tax-amount>`, `Filter to rows whose \`surcharge_tax_amount\` is exactly this value. Tax on the promotion surcharges, each taxed at the rate its component carries. Part of tax_total, and stored separately so a surcharge can be stated on its own line of an invoice or an export.`, parseNumber)
  .option(`--tax-total <tax-total>`, `Filter to rows whose \`tax_total\` is exactly this value. All tax on this order: the positions' tax_amount plus the tax on shipping (shipping_total × shipping.tax_rate), on the payment surcharge, on the promotion surcharges and on the booked app charges (charge_tax_amount). COMPUTED here — a caller cannot set it.`, parseNumber)
  .option(`--grand-total <grand-total>`, `Filter to rows whose \`grand_total\` is exactly this value. What the buyer owes: the positions' discounted totals plus the discounted shipping charge plus the payment surcharge plus the promotion surcharges (surcharge_total) plus the booked app charges (charge_total) plus tax_total, COMPUTED by this app and NEVER taken from the caller — trusting a supplied total is how inconsistent orders happened. This is the number the approval threshold is compared against and the number the revenue rollup sums.`, parseNumber)
  .option(`--placed-at <placed-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the order was PLACED. Null while it is pending approval: an order awaiting sign-off exists but was never placed, and that is exactly the difference this field records.`)
  .option(`--placed-on <placed-on>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. The UTC calendar day of placed_at, or of created_at while there is none. Generated by the database and never written: a request that sends it changes nothing. It is the column a report groups by to add orders up per day.`)
  .option(`--completed-at <completed-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the order was closed — by a full shipment, by payment or by hand, depending on the tenant's auto_complete_on. Null until then.`)
  .option(`--cancelled-at <cancelled-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the order was cancelled, whether by a full cancel or by the last open quantity being cancelled position by position. Null otherwise.`)
  .option(`--cancellation-kind <cancellation-kind>`, `Filter to rows whose \`cancellation_kind\` is exactly this value. How a WHOLE-order cancellation ended it: 'cancellation' — withdrawn through POST /orders/{id}/cancel — or 'rejection' — refused while pending approval through POST /orders/{id}/reject. Written in the same step as the status. Null on an order that is not cancelled, on one whose every position was cancelled one by one, on one that broke off while a checkout placed it and was taken back (order.placement_failed in its history), and on every order cancelled before 3.10.0.`)
  .option(`--cancelled-by <cancelled-by>`, `Filter to rows whose \`cancelled_by\` is exactly this value. Who ended it, as order_cancellations.cancelled_by says: on a rejection the platform's word (the approver's contact id, the operator's user id, or null for a system), on a cancellation the buyer's contact id on a buyer's own call and the caller's free text otherwise. Null where cancellation_kind is.`)
  .option(`--cancellation-reason <cancellation-reason>`, `Filter to rows whose \`cancellation_reason\` is exactly this value. Why, as given with the cancellation or the rejection. Always set on a rejection. Null where cancellation_kind is.`)
  .option(`--external-id <external-id>`, `Filter to rows whose \`external_id\` is exactly this value. The key this order has in the system that OWNS it — the ERP's own handle on the sales order, which is what a write-back addresses. Distinct from \`external_ref\`, which is the readable ORDER NUMBER that system quotes at a human, and from \`number\`, which is the one this app issued. Unique per tenant where set, so a retried import that sends the same key again is refused rather than founding a second order. Null for an order the shop owns.`)
  .option(`--source-synced-at <source-synced-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When this order was last confirmed against its source. What a delta run asks for changes since, and what tells an operator that a feed has gone quiet — an edit made here does not touch it, because it says when the SOURCE was last seen, not when the row changed. Null for a order no source owns.`)
  .option(`--requested-delivery-date <requested-delivery-date>`, `The dispatch list for one day: every order the buyer asked to have on it. Exact equality on the DAY — there is no range filter here, so a week is seven calls or a sort with \`order=requested_delivery_date.asc\` and paging. It answers about the ORDER's date; a position that named its own is not found this way. The calendar day the BUYER asked to be delivered on, as a date and not a moment — a buyer asks for Tuesday, not for Tuesday at 14:03 in a timezone nobody named. It is a wish and nothing here judges it: a date in the past, a weekend or a day inside the lead time is stored as sent, because what is deliverable is the merchant's answer and this app reads neither stock nor carrier calendar. The positions carry their own, and A POSITION'S DATE WINS over this one — this is the proposal for every position that names none. Null on an order that asked for nothing, which is the ordinary case. It was collected in \`user_data.requested_date\` before this column existed and is still echoed there by callers that have not moved over; the column is what is compared, sorted and mapped.`)
  .option(`--utm-campaign <utm-campaign>`, `Filter to the orders one utm_campaign brought in, exactly as the visitor's link spelled it. \`attribution.utm_campaign\`, copied into a column of its own at placement so the order list can filter by it. Never written otherwise.`)
  .option(`--campaign-ref <campaign-ref>`, `Filter to the orders attributed to one campaign of the campaigns app. \`attribution.campaign_ref\` — the campaign in the campaigns app — copied into a column of its own at placement so the order list can filter by it.`)
  .option(`--placed-by-rep <placed-by-rep>`, `Filter to the orders one sales rep placed, by rep code — in a handed-over session, through a checkout from the rep portal, or as the source system recorded it. The code of the sales rep who placed the order (RAD-207), null when no rep did. On a buyer's call it is the rep who opened the handed-over session, as the gateway names it; on an app's call (procurement checking out for a rep) the body's \`placed_by_rep\`; on an import the source's. Written at placement and never changed after (a PUT naming another value is a 400 \`placed_by_rep_frozen\`). \`order.placed\`, \`order.requested\` and \`order.imported\` carry it.`)
  .option(`--placed-by-rep-name <placed-by-rep-name>`, `Filter to rows whose \`placed_by_rep_name\` is exactly this value. The rep's name as \`sales-reps\` held it when the order was placed — kept, because a rep may be renamed or deleted since. Null when no rep placed the order, or when the rep could not be read at placement: the order is then placed with the code alone.`)
  .option(`--placed-by-rep-external-id <placed-by-rep-external-id>`, `Filter to rows whose \`placed_by_rep_external_id\` is exactly this value. The rep's number in the ERP (\`external_id\` in \`sales-reps\`) as it was when the order was placed — what an order export maps. Null like placed_by_rep_name.`)
  .option(`--imported-at <imported-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When an import last wrote this order — set by POST /orders/import, null for every order placed here. An order carrying it is history taken over from a source system: its number, statuses, placed_at and totals are that system's, and its created_at is when it first arrived here. Never written by any other route.`)
  .option(`--created-at <created-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the order row was written. For a placed order this is placed_at; for a requested one it is when the request was submitted; for an imported one it is when the import first wrote it, and placed_at is the source's.`)
  .option(`--updated-at <updated-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When any column of the order last changed — every status move, every re-derived fulfillment, every modification.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200). A larger value is clamped to 200 rather than refused.`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending, the direction is lower case, and the column has to exist — the value reaches the data plane verbatim and anything else is a 400.`)
  .option(`--charge-total <charge-total>`, `Filter to rows whose \`charge_total\` is exactly this value. What installed apps CHARGED and this order books, NET (RAD-717): a copper or alloy surcharge on a line, an energy cost levy on the order, handed in as \`charges\` from the cart. The sum of the rows with source 'app', effect_kind 'surcharge' and metadata.direction 'add', each taxed at its own rate. Part of grand_total, never of subtotal, discount_total or a position's price. Zero when no app charged anything.`, parseNumber)
  .option(`--charge-tax-amount <charge-tax-amount>`, `Filter to rows whose \`charge_tax_amount\` is exactly this value. Tax on the booked app charges, each at the rate its row carries. Part of tax_total, and stored separately so the charges can be stated on their own lines of an invoice or an export.`, parseNumber)
  .option(`--charge-shown-total <charge-shown-total>`, `Filter to rows whose \`charge_shown_total\` is exactly this value. App charges this order STATES and does not book, NET: those the merchant set to be shown only, and those the ERP calculates itself (metadata.charge.erp_calculates). Rows with metadata.direction 'none'. Part of no total — an ERP export that adds it would bill it twice.`, parseNumber)
  .option(`--checkout-key <checkout-key>`, `Filter to rows whose \`checkout_key\` is exactly this value. What the purchase was ordered under, for an order placed from a calculation this app worked out (POST /orders/checkout, or POST /orders/place with an order it prepared): the cart it came from with a fingerprint of what was in it, or the quote with a fingerprint of the accepted positions. Unique per tenant, which is what turns one state of a cart into one order however often the call is repeated. Null on every order placed another way, and on one whose placement broke off and was taken back.`)
  .option(`--checkout-step <checkout-step>`, `Filter to rows whose \`checkout_step\` is exactly this value. What is still to be done about an order that was placed from a calculation (vocabulary checkout-steps). 'writing' = its rows are being written: it is no order yet, and until it is one the row is cancelled and names neither buyer nor cart. 'announcing' = it is an order, and order.placed or order.requested is about to go out. 'undoing' = it broke off and became no order; what it took off is given back. 'releasing' = it was rejected or cancelled, and the same happens. Null once nothing is left to do, which is the ordinary case, and on every order placed another way.`)
  .option(`--checkout-step-at <checkout-step-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. Since when checkout_step is what it is, by the clock on the wall. Whoever began a step is at it for some seconds; after a minute the next call that comes across the order finishes it. Null with checkout_step.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, number, customerOrderNumber, externalRef, acknowledgedAt, cartId, contactId, organizationId, channelId, currency, status, paymentStatus, fulfillmentStatus, onHold, holdReason, itemCount, lineCount, subtotal, discountTotal, shippingTotal, shippingTaxRate, shippingTaxAmount, paymentFeeAmount, paymentFeeTaxRate, paymentFeeTaxAmount, surchargeTotal, surchargeTaxAmount, taxTotal, grandTotal, placedAt, placedOn, completedAt, cancelledAt, cancellationKind, cancelledBy, cancellationReason, externalId, sourceSyncedAt, requestedDeliveryDate, utmCampaign, campaignRef, placedByRep, placedByRepName, placedByRepExternalId, importedAt, createdAt, updatedAt, limit, offset, order, chargeTotal, chargeTaxAmount, chargeShownTotal, checkoutKey, checkoutStep, checkoutStepAt, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders";
        const _query: QueryPair[] = [];
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (number !== undefined) {
          appendQuery(_query, "number", number, "form", true, false);
        }
        if (customerOrderNumber !== undefined) {
          appendQuery(_query, "customer_order_number", customerOrderNumber, "form", true, false);
        }
        if (externalRef !== undefined) {
          appendQuery(_query, "external_ref", externalRef, "form", true, false);
        }
        if (acknowledgedAt !== undefined) {
          appendQuery(_query, "acknowledged_at", acknowledgedAt, "form", true, false);
        }
        if (cartId !== undefined) {
          appendQuery(_query, "cart_id", cartId, "form", true, false);
        }
        if (contactId !== undefined) {
          appendQuery(_query, "contact_id", contactId, "form", true, false);
        }
        if (organizationId !== undefined) {
          appendQuery(_query, "organization_id", organizationId, "form", true, false);
        }
        if (channelId !== undefined) {
          appendQuery(_query, "channel_id", channelId, "form", true, false);
        }
        if (currency !== undefined) {
          appendQuery(_query, "currency", currency, "form", true, false);
        }
        if (status !== undefined) {
          appendQuery(_query, "status", status, "form", true, false);
        }
        if (paymentStatus !== undefined) {
          appendQuery(_query, "payment_status", paymentStatus, "form", true, false);
        }
        if (fulfillmentStatus !== undefined) {
          appendQuery(_query, "fulfillment_status", fulfillmentStatus, "form", true, false);
        }
        if (onHold !== undefined) {
          appendQuery(_query, "on_hold", onHold, "form", true, false);
        }
        if (holdReason !== undefined) {
          appendQuery(_query, "hold_reason", holdReason, "form", true, false);
        }
        if (itemCount !== undefined) {
          appendQuery(_query, "item_count", itemCount, "form", true, false);
        }
        if (lineCount !== undefined) {
          appendQuery(_query, "line_count", lineCount, "form", true, false);
        }
        if (subtotal !== undefined) {
          appendQuery(_query, "subtotal", subtotal, "form", true, false);
        }
        if (discountTotal !== undefined) {
          appendQuery(_query, "discount_total", discountTotal, "form", true, false);
        }
        if (shippingTotal !== undefined) {
          appendQuery(_query, "shipping_total", shippingTotal, "form", true, false);
        }
        if (shippingTaxRate !== undefined) {
          appendQuery(_query, "shipping_tax_rate", shippingTaxRate, "form", true, false);
        }
        if (shippingTaxAmount !== undefined) {
          appendQuery(_query, "shipping_tax_amount", shippingTaxAmount, "form", true, false);
        }
        if (paymentFeeAmount !== undefined) {
          appendQuery(_query, "payment_fee_amount", paymentFeeAmount, "form", true, false);
        }
        if (paymentFeeTaxRate !== undefined) {
          appendQuery(_query, "payment_fee_tax_rate", paymentFeeTaxRate, "form", true, false);
        }
        if (paymentFeeTaxAmount !== undefined) {
          appendQuery(_query, "payment_fee_tax_amount", paymentFeeTaxAmount, "form", true, false);
        }
        if (surchargeTotal !== undefined) {
          appendQuery(_query, "surcharge_total", surchargeTotal, "form", true, false);
        }
        if (surchargeTaxAmount !== undefined) {
          appendQuery(_query, "surcharge_tax_amount", surchargeTaxAmount, "form", true, false);
        }
        if (chargeTotal !== undefined) {
          appendQuery(_query, "charge_total", chargeTotal, "form", true, false);
        }
        if (chargeTaxAmount !== undefined) {
          appendQuery(_query, "charge_tax_amount", chargeTaxAmount, "form", true, false);
        }
        if (chargeShownTotal !== undefined) {
          appendQuery(_query, "charge_shown_total", chargeShownTotal, "form", true, false);
        }
        if (taxTotal !== undefined) {
          appendQuery(_query, "tax_total", taxTotal, "form", true, false);
        }
        if (grandTotal !== undefined) {
          appendQuery(_query, "grand_total", grandTotal, "form", true, false);
        }
        if (placedAt !== undefined) {
          appendQuery(_query, "placed_at", placedAt, "form", true, false);
        }
        if (placedOn !== undefined) {
          appendQuery(_query, "placed_on", placedOn, "form", true, false);
        }
        if (completedAt !== undefined) {
          appendQuery(_query, "completed_at", completedAt, "form", true, false);
        }
        if (cancelledAt !== undefined) {
          appendQuery(_query, "cancelled_at", cancelledAt, "form", true, false);
        }
        if (cancellationKind !== undefined) {
          appendQuery(_query, "cancellation_kind", cancellationKind, "form", true, false);
        }
        if (cancelledBy !== undefined) {
          appendQuery(_query, "cancelled_by", cancelledBy, "form", true, false);
        }
        if (cancellationReason !== undefined) {
          appendQuery(_query, "cancellation_reason", cancellationReason, "form", true, false);
        }
        if (externalId !== undefined) {
          appendQuery(_query, "external_id", externalId, "form", true, false);
        }
        if (sourceSyncedAt !== undefined) {
          appendQuery(_query, "source_synced_at", sourceSyncedAt, "form", true, false);
        }
        if (requestedDeliveryDate !== undefined) {
          appendQuery(_query, "requested_delivery_date", requestedDeliveryDate, "form", true, false);
        }
        if (utmCampaign !== undefined) {
          appendQuery(_query, "utm_campaign", utmCampaign, "form", true, false);
        }
        if (campaignRef !== undefined) {
          appendQuery(_query, "campaign_ref", campaignRef, "form", true, false);
        }
        if (placedByRep !== undefined) {
          appendQuery(_query, "placed_by_rep", placedByRep, "form", true, false);
        }
        if (placedByRepName !== undefined) {
          appendQuery(_query, "placed_by_rep_name", placedByRepName, "form", true, false);
        }
        if (placedByRepExternalId !== undefined) {
          appendQuery(_query, "placed_by_rep_external_id", placedByRepExternalId, "form", true, false);
        }
        if (checkoutKey !== undefined) {
          appendQuery(_query, "checkout_key", checkoutKey, "form", true, false);
        }
        if (checkoutStep !== undefined) {
          appendQuery(_query, "checkout_step", checkoutStep, "form", true, false);
        }
        if (checkoutStepAt !== undefined) {
          appendQuery(_query, "checkout_step_at", checkoutStepAt, "form", true, false);
        }
        if (importedAt !== undefined) {
          appendQuery(_query, "imported_at", importedAt, "form", true, false);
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
registerPromptSpecs(orders.commands.at(-1)!, listSpecs, { method: "get" });
const checkoutSpecs: PromptSpec[] = [
  { key: "calculationId", option: "--calculation-id <calculation-id>", name: "calculation_id", description: "The calculation the buyer agreed to, as POST /orders/checkout/calculate answered it.", type: "string", required: true },
  { key: "costCenter", option: "--cost-center <cost-center>", name: "cost_center", description: "The cost centre every position is booked to that names none of its own. A position that carries one from the cart keeps it.", type: "string", required: false },
  { key: "customerOrderNumber", option: "--customer-order-number <customer-order-number>", name: "customer_order_number", description: "The BUYER's own reference — their purchase-order number. Free text, not unique, never generated here: it exists so the paperwork can carry the number the buyer's accounts payable will look for. One of the few fields PUT /orders/{id} may still change.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form data belonging to the INTEGRATION side — an ERP's own bookkeeping about this order. Stored and returned untouched; nothing here reads it. Laid over nothing the cart carries: a key the cart's own metadata has keeps the cart's value, and so do the quote's id and number on an order out of a quote.", type: "object", required: false },
  { key: "placedByRep", option: "--placed-by-rep <placed-by-rep>", name: "placed_by_rep", description: "The code of the sales rep who placed the order (RAD-207), null when no rep did. On a buyer's call it is the rep who opened the handed-over session, as the gateway names it; on an app's call (procurement checking out for a rep) the body's `placed_by_rep`; on an import the source's. Written at placement and never changed after (a PUT naming another value is a 400 `placed_by_rep_frozen`). `order.placed`, `order.requested` and `order.imported` carry it. Read as on POST /orders/place: on a buyer's own call only the rep the gateway names counts, and one in the body is 400 'placed_by_rep_not_accepted'.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
  { key: "userData", option: "--user-data <user-data>", name: "user_data", description: "Free-form data belonging to the ORDERING side — carried through from the storefront or the cart and handed back untouched. One of the few fields PUT /orders/{id} may still change. One key of it is read: `requested_date`, which is where the wanted delivery date was collected before it had a column, and which is taken as the date only when `requested_delivery_date` names none. The blob itself is never rewritten by that reading.", type: "object", required: false },
];
orders
  .command(`checkout`)
  .description(`Places the order a calculation was worked out for, and takes no figure from the caller: the body names the calculation and what an order carries that costs nothing. While the calculation holds and nothing in the cart has changed, the order is placed from exactly that calculation. Otherwise the purchase is worked out again. Is it the same goods at the same total, the order goes through; is it another total, nothing is ordered and the answer is 409 'total_changed' with the new calculation in details.calculation, for the buyer to agree to. What the calculation takes off is spent on the order as soon as it exists, whether it is placed or waits for an approval, and given back when it breaks off, is rejected or is cancelled as a whole. The cart or quote is told what it became. Whether the order is placed or waits for an approval follows the rules of POST /orders/place. ONE state of a cart becomes ONE order: the call can be repeated after a lost connection and is answered with the order it made, by 200 instead of 201, and does whatever the first call did not get to (see \`unfinished\`). In a shop that has its spending approved in procurement (the setting checkout_through_procurement) a buyer's own call is 403 'use_procurement'; the shop's own systems can still order from a calculation. All of it happens in the market of the calculation, whichever one the call names.`)
  .option(`--calculation-id <calculation-id>`, `The calculation the buyer agreed to, as POST /orders/checkout/calculate answered it.`)
  .option(`--cost-center <cost-center>`, `The cost centre every position is booked to that names none of its own. A position that carries one from the cart keeps it.`)
  .option(`--customer-order-number <customer-order-number>`, `The BUYER's own reference — their purchase-order number. Free text, not unique, never generated here: it exists so the paperwork can carry the number the buyer's accounts payable will look for. One of the few fields PUT /orders/{id} may still change.`)
  .option(`--metadata <metadata>`, `Free-form data belonging to the INTEGRATION side — an ERP's own bookkeeping about this order. Stored and returned untouched; nothing here reads it. Laid over nothing the cart carries: a key the cart's own metadata has keeps the cart's value, and so do the quote's id and number on an order out of a quote.`)
  .option(`--placed-by-rep <placed-by-rep>`, `The code of the sales rep who placed the order (RAD-207), null when no rep did. On a buyer's call it is the rep who opened the handed-over session, as the gateway names it; on an app's call (procurement checking out for a rep) the body's \`placed_by_rep\`; on an import the source's. Written at placement and never changed after (a PUT naming another value is a 400 \`placed_by_rep_frozen\`). \`order.placed\`, \`order.requested\` and \`order.imported\` carry it. Read as on POST /orders/place: on a buyer's own call only the rep the gateway names counts, and one in the body is 400 'placed_by_rep_not_accepted'.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .option(`--user-data <user-data>`, `Free-form data belonging to the ORDERING side — carried through from the storefront or the cart and handed back untouched. One of the few fields PUT /orders/{id} may still change. One key of it is read: \`requested_date\`, which is where the wanted delivery date was collected before it had a column, and which is taken as the date only when \`requested_delivery_date\` names none. The blob itself is never rewritten by that reading.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { calculationId, costCenter, customerOrderNumber, metadata, placedByRep, idempotencyKey, userData } = await promptForMissing(
          _options,
          checkoutSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/checkout";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (calculationId !== undefined) {
          _payload["calculation_id"] = calculationId;
        }
        if (costCenter !== undefined) {
          _payload["cost_center"] = costCenter;
        }
        if (customerOrderNumber !== undefined) {
          _payload["customer_order_number"] = customerOrderNumber;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (placedByRep !== undefined) {
          _payload["placed_by_rep"] = placedByRep;
        }
        if (userData !== undefined) {
          _payload["user_data"] = resolveBodyParam(userData);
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
registerPromptSpecs(orders.commands.at(-1)!, checkoutSpecs, { method: "post" });
const checkoutCalculateSpecs: PromptSpec[] = [
  { key: "billingAddress", option: "--billing-address <billing-address>", name: "billing_address", description: "Where the invoice goes. Omitted, it is the shipping address.", type: "object", required: false },
  { key: "calculationId", option: "--calculation-id <calculation-id>", name: "calculation_id", description: "An earlier calculation, to have the same purchase worked out again with the same choices, for instance once the calculation has run out. Nothing else may stand beside it.", type: "string", required: false },
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "The cart to work out. On a buyer's own call it has to be theirs.", type: "string", required: false },
  { key: "payment", option: "--payment <payment>", name: "payment", description: "How it is paid. Only the method: its fee is the payments app's answer.", type: "object", required: false },
  { key: "quoteId", option: "--quote-id <quote-id>", name: "quote_id", description: "An accepted quote, or the accepted part of one that has not become an order yet. Its prices, freight and addresses were agreed and are not worked out again.", type: "string", required: false },
  { key: "requestedDeliveryDate", option: "--requested-delivery-date <requested-delivery-date>", name: "requested_delivery_date", description: "The calendar day the buyer would like the goods, 'YYYY-MM-DD'. A wish, carried onto the order and judged by nobody here.", type: "string", required: false },
  { key: "shipping", option: "--shipping <shipping>", name: "shipping", description: "How it is shipped. Only the method: what it costs is the shipping app's answer.", type: "object", required: false },
  { key: "shippingAddress", option: "--shipping-address <shipping-address>", name: "shipping_address", description: "Where the goods go. Its country decides the freight, so without it the calculation lists no shipping method and names the address as open.", type: "object", required: false },
  { key: "voucherCodes", option: "--voucher-codes [voucher-codes...]", name: "voucher_codes", description: "The voucher codes to try, at most 20. Omitted, the codes stored on the cart count; an empty list tries none. A code that does not work is no error: the calculation names it in rejected_codes.", type: "array", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`checkout-calculate`)
  .description(`What an app on a buyer's phone calls before anything is ordered, and again whenever the buyer changes a choice. It names a cart or an accepted quote and what has been chosen so far, and gets the CALCULATION: every position with its price, the ways to ship and to pay with what they cost, what promotions and vouchers take off, what installed apps add, the tax per rate and the total. All of it is looked up by this app from the shop's own apps; nothing in the calculation comes from the caller, and a body that carries an amount is refused. It happens in the market the call names, or in the shop's default one. The cart on its own is enough to begin with: what is missing is listed under \`open\`, and what keeps the shop from taking the purchase under \`blocks\`. The calculation is kept here until \`valid_until\` (the setting checkout_calculation_minutes) and POST /orders/checkout orders from it. The same cart with the same choices is answered with the same calculation while it holds. Nothing is ordered, reserved or spent by this call. An accepted quote keeps the prices, the freight and the addresses that were agreed; only the payment method is still chosen.`)
  .option(`--billing-address <billing-address>`, `Where the invoice goes. Omitted, it is the shipping address.`)
  .option(`--calculation-id <calculation-id>`, `An earlier calculation, to have the same purchase worked out again with the same choices, for instance once the calculation has run out. Nothing else may stand beside it.`)
  .option(`--cart-id <cart-id>`, `The cart to work out. On a buyer's own call it has to be theirs.`)
  .option(`--payment <payment>`, `How it is paid. Only the method: its fee is the payments app's answer.`)
  .option(`--quote-id <quote-id>`, `An accepted quote, or the accepted part of one that has not become an order yet. Its prices, freight and addresses were agreed and are not worked out again.`)
  .option(`--requested-delivery-date <requested-delivery-date>`, `The calendar day the buyer would like the goods, 'YYYY-MM-DD'. A wish, carried onto the order and judged by nobody here.`)
  .option(`--shipping <shipping>`, `How it is shipped. Only the method: what it costs is the shipping app's answer.`)
  .option(`--shipping-address <shipping-address>`, `Where the goods go. Its country decides the freight, so without it the calculation lists no shipping method and names the address as open.`)
  .option(`--voucher-codes [voucher-codes...]`, `The voucher codes to try, at most 20. Omitted, the codes stored on the cart count; an empty list tries none. A code that does not work is no error: the calculation names it in rejected_codes.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { billingAddress, calculationId, cartId, payment, quoteId, requestedDeliveryDate, shipping, shippingAddress, voucherCodes, idempotencyKey } = await promptForMissing(
          _options,
          checkoutCalculateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/checkout\/calculate";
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
        if (calculationId !== undefined) {
          _payload["calculation_id"] = calculationId;
        }
        if (cartId !== undefined) {
          _payload["cart_id"] = cartId;
        }
        if (payment !== undefined) {
          _payload["payment"] = resolveBodyParam(payment);
        }
        if (quoteId !== undefined) {
          _payload["quote_id"] = quoteId;
        }
        if (requestedDeliveryDate !== undefined) {
          _payload["requested_delivery_date"] = requestedDeliveryDate;
        }
        if (shipping !== undefined) {
          _payload["shipping"] = resolveBodyParam(shipping);
        }
        if (shippingAddress !== undefined) {
          _payload["shipping_address"] = resolveBodyParam(shippingAddress);
        }
        if (voucherCodes !== undefined) {
          _payload["voucher_codes"] = voucherCodes;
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
registerPromptSpecs(orders.commands.at(-1)!, checkoutCalculateSpecs, { method: "post" });
const checkoutCalculationsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The calculation's id, as POST /orders/checkout/calculate answered it. A calculation is found only by the buyer it was made for.", type: "string", required: true },
];
orders
  .command(`checkout-calculations-get`)
  .description(`A calculation as it was worked out, for a client that has lost it and for the app a shop has its spending approved in, which reads the figures here instead of believing whoever hands them on. The figures are the stored ones and are not looked up again, so a calculation reads the same after it has run out: \`valid_until\` says whether it still holds, and \`order_id\` whether an order was placed from it. What depends on who asks is worked out for this call: whether the order would wait for an approval, whether this account may order, and which app takes the order. A calculation is gone about a day after it ran out.`)
  .option(`--id <id>`, `The calculation's id, as POST /orders/checkout/calculate answered it. A calculation is found only by the buyer it was made for.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          checkoutCalculationsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/checkout\/calculations\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(orders.commands.at(-1)!, checkoutCalculationsGetSpecs, { method: "get" });
const checkoutPrepareSpecs: PromptSpec[] = [
  { key: "calculationId", option: "--calculation-id <calculation-id>", name: "calculation_id", description: "The calculation the buyer agreed to, as POST /orders/checkout/calculate answered it.", type: "string", required: true },
  { key: "costCenter", option: "--cost-center <cost-center>", name: "cost_center", description: "The cost centre every position is booked to that names none of its own. A position that carries one from the cart keeps it.", type: "string", required: false },
  { key: "customerOrderNumber", option: "--customer-order-number <customer-order-number>", name: "customer_order_number", description: "The BUYER's own reference — their purchase-order number. Free text, not unique, never generated here: it exists so the paperwork can carry the number the buyer's accounts payable will look for. One of the few fields PUT /orders/{id} may still change.", type: "string", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form data belonging to the INTEGRATION side — an ERP's own bookkeeping about this order. Stored and returned untouched; nothing here reads it. Laid over nothing the cart carries: a key the cart's own metadata has keeps the cart's value, and so do the quote's id and number on an order out of a quote.", type: "object", required: false },
  { key: "placedByRep", option: "--placed-by-rep <placed-by-rep>", name: "placed_by_rep", description: "The code of the sales rep who placed the order (RAD-207), null when no rep did. On a buyer's call it is the rep who opened the handed-over session, as the gateway names it; on an app's call (procurement checking out for a rep) the body's `placed_by_rep`; on an import the source's. Written at placement and never changed after (a PUT naming another value is a 400 `placed_by_rep_frozen`). `order.placed`, `order.requested` and `order.imported` carry it. Read as on POST /orders/place: on a buyer's own call only the rep the gateway names counts, and one in the body is 400 'placed_by_rep_not_accepted'.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
  { key: "userData", option: "--user-data <user-data>", name: "user_data", description: "Free-form data belonging to the ORDERING side — carried through from the storefront or the cart and handed back untouched. One of the few fields PUT /orders/{id} may still change. One key of it is read: `requested_date`, which is where the wanted delivery date was collected before it had a column, and which is taken as the date only when `requested_delivery_date` names none. The blob itself is never rewritten by that reading.", type: "object", required: false },
];
orders
  .command(`checkout-prepare`)
  .description(`What the app a shop has its spending approved in calls before it asks anybody: it names a calculation like POST /orders/checkout does, and gets the calculation and the order it would become, to the last figure, without ordering it. That app decides by the calculation, keeps the order for as long as the approval takes, and hands it to POST /orders/place unchanged once it is given. The calculation may be long gone by then: the order has the positions, line totals, discounts and total it was prepared with, and nothing is looked up again except whether a voucher or a promotion it takes off was used up meanwhile. Whatever would keep the purchase from being ordered now keeps it from being prepared, with the same answers, so nobody is asked to approve what cannot be ordered. The setting checkout_through_procurement is no reason: this call is what that road is made of. An app that names the buyer it acts for is answered what that buyer may see and do. Nothing is ordered, reserved, spent or closed.`)
  .option(`--calculation-id <calculation-id>`, `The calculation the buyer agreed to, as POST /orders/checkout/calculate answered it.`)
  .option(`--cost-center <cost-center>`, `The cost centre every position is booked to that names none of its own. A position that carries one from the cart keeps it.`)
  .option(`--customer-order-number <customer-order-number>`, `The BUYER's own reference — their purchase-order number. Free text, not unique, never generated here: it exists so the paperwork can carry the number the buyer's accounts payable will look for. One of the few fields PUT /orders/{id} may still change.`)
  .option(`--metadata <metadata>`, `Free-form data belonging to the INTEGRATION side — an ERP's own bookkeeping about this order. Stored and returned untouched; nothing here reads it. Laid over nothing the cart carries: a key the cart's own metadata has keeps the cart's value, and so do the quote's id and number on an order out of a quote.`)
  .option(`--placed-by-rep <placed-by-rep>`, `The code of the sales rep who placed the order (RAD-207), null when no rep did. On a buyer's call it is the rep who opened the handed-over session, as the gateway names it; on an app's call (procurement checking out for a rep) the body's \`placed_by_rep\`; on an import the source's. Written at placement and never changed after (a PUT naming another value is a 400 \`placed_by_rep_frozen\`). \`order.placed\`, \`order.requested\` and \`order.imported\` carry it. Read as on POST /orders/place: on a buyer's own call only the rep the gateway names counts, and one in the body is 400 'placed_by_rep_not_accepted'.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .option(`--user-data <user-data>`, `Free-form data belonging to the ORDERING side — carried through from the storefront or the cart and handed back untouched. One of the few fields PUT /orders/{id} may still change. One key of it is read: \`requested_date\`, which is where the wanted delivery date was collected before it had a column, and which is taken as the date only when \`requested_delivery_date\` names none. The blob itself is never rewritten by that reading.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { calculationId, costCenter, customerOrderNumber, metadata, placedByRep, idempotencyKey, userData } = await promptForMissing(
          _options,
          checkoutPrepareSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/checkout\/prepare";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (calculationId !== undefined) {
          _payload["calculation_id"] = calculationId;
        }
        if (costCenter !== undefined) {
          _payload["cost_center"] = costCenter;
        }
        if (customerOrderNumber !== undefined) {
          _payload["customer_order_number"] = customerOrderNumber;
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (placedByRep !== undefined) {
          _payload["placed_by_rep"] = placedByRep;
        }
        if (userData !== undefined) {
          _payload["user_data"] = resolveBodyParam(userData);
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
registerPromptSpecs(orders.commands.at(-1)!, checkoutPrepareSpecs, { method: "post" });
const importSpecs: PromptSpec[] = [
  { key: "rows", option: "--rows <rows>", name: "rows", description: "The orders, answered in this order. What a row must carry and the rules it is held to are checked by the app per row, so a row that breaks one fails alone (outcome failed, with code and field) and the batch goes on.", type: "object", required: true },
  { key: "dryRun", option: "--dry-run <dry-run>", name: "dry_run", description: "True: answer what would happen, write nothing.", type: "boolean", required: false, default: "false" },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`import`)
  .description(`Take over orders that already happened in another system — an ERP's order history, typically — with their own numbers, statuses, positions, booked quantities, totals and placement times, taken as sent. It is not a placement: no number is drawn from the tenant's range, no total is computed, and the only event is order.imported, marked imported: true — never order.placed, so nothing that reacts to a new order (stock, payment, mails, loyalty) reacts to history. placed_at is the source's and the day the order counts on follows it; created_at is when the record first arrived here, and imported_at when an import last wrote it. Repeatable by the source key: a row whose external_id an imported order carries corrects that order (positions matched by their number), a row whose source_synced_at is not newer is answered unchanged, an order placed here or moved here since its import is skipped and left alone. Each row is answered on its own, and a broken one fails alone with a code and the field; the batch frame (no rows, more than 100, a non-boolean dry_run) is the only 400. A call that runs out of time hands the rows it did not reach back as not_processed. dry_run: true judges and looks up every row exactly as a real run would and writes nothing. The platform's order.created row event still fires for an order an import founds; the row carries imported_at.`)
  .option(`--rows <rows>`, `The orders, answered in this order. What a row must carry and the rules it is held to are checked by the app per row, so a row that breaks one fails alone (outcome failed, with code and field) and the batch goes on.`)
  .option(
    `--dry-run [value]`,
    `True: answer what would happen, write nothing.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { rows, dryRun, idempotencyKey } = await promptForMissing(
          _options,
          importSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/import";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (dryRun !== undefined) {
          _payload["dry_run"] = dryRun;
        }
        if (rows !== undefined) {
          _payload["rows"] = resolveBodyParam(rows);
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
registerPromptSpecs(orders.commands.at(-1)!, importSpecs, { method: "post" });
const migrationsLineCountSpecs: PromptSpec[] = [
  { key: "cursor", option: "--cursor <cursor>", name: "cursor", description: "Continue an unfinished run: the exact value the previous call returned, the id of the last order it read. Omit it on the first call.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Orders read per page of the scan (default 200, clamped to 500). It is the page size, not a cap on the run.", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`migrations-line-count`)
  .description(`A MIGRATION rather than a feature: an order counts its lines of goods in \`line_count\` since 3.26.0, beside \`item_count\`, which counts units. The orders stored before carry no count. This counts the order lines of every order still without one (a discount position is not counted) and writes the number. Only an order with no count is read and written, so a second call writes nothing (\`filled\` 0); the platform stamps \`updated_at\` on every order it counts. A count is written only from a read of ALL the order's lines, which is paged, so an order with many lines is never counted short. The scan stops itself before the gateway's timeout and hands back a \`cursor\`; send it back unchanged until \`done\` is true. A failure half way answers 500 with code \`backfill_failed\` and \`scanned\`, \`filled\` and \`cursor\` in its details: what was counted stays counted, an order whose lines were not read keeps no count, and the cursor resumes after the last order written.`)
  .option(`--cursor <cursor>`, `Continue an unfinished run: the exact value the previous call returned, the id of the last order it read. Omit it on the first call.`)
  .option(`--limit <limit>`, `Orders read per page of the scan (default 200, clamped to 500). It is the page size, not a cap on the run.`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { cursor, limit, idempotencyKey } = await promptForMissing(
          _options,
          migrationsLineCountSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/migrations\/line-count";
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
registerPromptSpecs(orders.commands.at(-1)!, migrationsLineCountSpecs, { method: "post" });
const migrationsRequestedDeliveryDateSpecs: PromptSpec[] = [
  { key: "cursor", option: "--cursor <cursor>", name: "cursor", description: "Continue an unfinished run: the exact value the previous call returned, which is the id of the last order it read. Do not construct one — it is a resume point, not an offset. Omit it on the first call.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Orders read per page of the scan (default 500, clamped to 1000). It is the page size, not a cap on the run: the scan keeps paging until it finishes or runs out of time.", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`migrations-requested-delivery-date`)
  .description(`A one-off per tenant, and a MIGRATION rather than a feature: the day a buyer asked to be delivered on was collected long before it had a field of its own, in \`user_data.requested_date\` — a free-form blob, so the date was present and neither filterable, sortable nor visible to any ERP mapping. This copies what is already there into \`requested_delivery_date\` on every order that carries no date yet, and it is safe to run again: a second call finds nothing to fill and says so. It reads only the orders with no date, so it is cheap; \`filled\` is what it changed and \`scanned\` what it had to look at, and \`scanned\` never falls to zero, because an order that genuinely asked for no day is read by every later run. THE JSONB KEY IS LEFT WHERE IT IS: \`user_data\` belongs to the caller and is handed back untouched, so the key stays as a deprecated echo of the column — the column is what is compared, sorted and mapped from here on. Only an order that receives a day is written, and the platform stamps its \`updated_at\` — a delta reader sees each filled order once as changed; an order with nothing to lift is not written at all. A value in the key that is not a calendar day is counted under \`skipped\` and left alone rather than refusing the run. The scan stops itself before the gateway's timeout and hands back a \`cursor\`; send it back unchanged until \`done\` is true.`)
  .option(`--cursor <cursor>`, `Continue an unfinished run: the exact value the previous call returned, which is the id of the last order it read. Do not construct one — it is a resume point, not an offset. Omit it on the first call.`)
  .option(`--limit <limit>`, `Orders read per page of the scan (default 500, clamped to 1000). It is the page size, not a cap on the run: the scan keeps paging until it finishes or runs out of time.`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { cursor, limit, idempotencyKey } = await promptForMissing(
          _options,
          migrationsRequestedDeliveryDateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/migrations\/requested-delivery-date";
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
registerPromptSpecs(orders.commands.at(-1)!, migrationsRequestedDeliveryDateSpecs, { method: "post" });
const migrationsReturnPositionsSpecs: PromptSpec[] = [
  { key: "cursor", option: "--cursor <cursor>", name: "cursor", description: "Continue an unfinished run: the exact value the previous call returned, the id of the last return it read. Omit it on the first call.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Returns read per page of the scan (default 200, clamped to 500). It is the page size, not a cap on the run.", type: "integer", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`migrations-return-positions`)
  .description(`A MIGRATION rather than a feature: a return position carries the SKU and name of its order line since 3.18.0, and the returns registered before carry only the line's id. This copies the SKU and name from the order line onto every position still missing them. Only an EMPTY field is filled and only from a non-empty value of its own order line, so a name a source sent is kept, and a position whose line has no SKU (or no longer exists) is left exactly as it is — a return nothing can improve is not written at all. The platform stamps \`updated_at\` on every return it writes. Safe to run again: a second call writes nothing (\`filled\` 0). The scan stops itself before the gateway's timeout and hands back a \`cursor\`; send it back unchanged until \`done\` is true. A failure half way answers 500 with code \`backfill_failed\` and \`scanned\`, \`filled\` and \`cursor\` in its details: what was named stays named, and the cursor resumes after the last return finished. Placing an order never runs it.`)
  .option(`--cursor <cursor>`, `Continue an unfinished run: the exact value the previous call returned, the id of the last return it read. Omit it on the first call.`)
  .option(`--limit <limit>`, `Returns read per page of the scan (default 200, clamped to 500). It is the page size, not a cap on the run.`, parseInteger)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { cursor, limit, idempotencyKey } = await promptForMissing(
          _options,
          migrationsReturnPositionsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/migrations\/return-positions";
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
registerPromptSpecs(orders.commands.at(-1)!, migrationsReturnPositionsSpecs, { method: "post" });
const numberRangesListSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Filter to rows whose `id` is exactly this value. Primary key of the number range.", type: "string", required: false },
  { key: "code", option: "--code <code>", name: "code", description: "Look a range up by its code — 'order', 'delivery', 'return', or whatever a settings key points at. Which counter this is, in the app's own words: 'order' numbers orders, 'delivery' numbers delivery notes, 'return' numbers returns. Unique per tenant, and the value the order_number_range_code / delivery_number_range_code / return_number_range_code settings point at — a setting naming a code no range carries is the 422 'number_range_missing'.", type: "string", required: false },
  { key: "prefix", option: "--prefix <prefix>", name: "prefix", description: "Filter to rows whose `prefix` is exactly this value. Literal text in front of the counter: 'ORD-' turns counter 123 into ORD-000123. Empty by default.", type: "string", required: false },
  { key: "suffix", option: "--suffix <suffix>", name: "suffix", description: "Filter to rows whose `suffix` is exactly this value. Literal text after the counter — a market or year marker on merchants who number that way. Empty by default, which is what most of them use.", type: "string", required: false },
  { key: "padding", option: "--padding <padding>", name: "padding", description: "Filter to rows whose `padding` is exactly this value. How wide the counter is written, zero-padded: 6 makes 123 into 000123. 0 writes the bare number. Widening it later does not renumber what was already drawn.", type: "integer", required: false },
  { key: "counter", option: "--counter <counter>", name: "counter", description: "Filter to rows whose `counter` is exactly this value. The last number DRAWN — state, not configuration. The next draw is counter + step and writes the new value back, so moving this forward skips numbers and moving it back re-issues them (and the unique index then answers 409).", type: "integer", required: false },
  { key: "step", option: "--step <step>", name: "step", description: "Filter to rows whose `step` is exactly this value. How far the counter moves per draw. 1 is consecutive numbering; a larger step is what a merchant chooses who does not want their order volume readable off an invoice.", type: "integer", required: false },
  { key: "positionStep", option: "--position-step <position-step>", name: "position_step", description: "Filter to rows whose `position_step` is exactly this value. The gap between the position numbers of a new order: 10 numbers the lines 10, 20, 30 — room to slot a line in between later without renumbering the rest. Read from the ORDER range only.", type: "integer", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "Filter to rows whose `title` is exactly this value. The range's name, what a list and a breadcrumb show: the fallback for every locale `labels` does not carry. The three standard ranges are named 'Order numbers', 'Delivery note numbers' and 'Return numbers'; a range of the merchant's own has none until they give it one, and a screen shows the code instead.", type: "string", required: false },
  { key: "active", option: "--active <active>", name: "active", description: "Filter to rows whose `active` is exactly this value. Whether numbers may be drawn from this range. True by default. A draw that would use an inactive range is refused with 422 'number_range_inactive' rather than falling back to another range; numbers already issued stay as they are, and seeding the standard ranges never re-activates one a merchant switched off.", type: "boolean", required: false },
  { key: "channelId", option: "--channel-id <channel-id>", name: "channel_id", description: "Filter to rows whose `channel_id` is exactly this value. The sales channel this range was created for, as a label. It does NOT select the range: a draw finds the range by `code` alone, and the unique index (tenant, code) means one code is one range per tenant — so an order on another channel draws from the same range this one names. Null on the three seeded ranges, which is every tenant-wide range.", type: "string", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the range was created.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the range last changed — which includes every single number draw, because a draw writes the counter.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200). A larger value is clamped to 200 rather than refused.", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending, the direction is lower case, and the column has to exist — the value reaches the data plane verbatim and anything else is a 400.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
orders
  .command(`number-ranges-list`)
  .description(`The counters this tenant numbers its orders, delivery notes and returns from — what an operator sees on the Number ranges settings page, and what a migration reads to check the prefixes and the padding before it imports anything. Every parameter below is an exact-match filter on the column it names (?code=order finds the order counter). Two things are not: a key that names NO column is not a filter — the SDK release after app-sdks#30 answers it 400 unknown_filter, and until then it is dropped and absent from the 'filter' echo, so compare that echo against what you sent — and the jsonb column 'metadata' is honoured by the router but refused by the database (400 invalid_value) unless the value is a whole JSON document, which is why it is not offered here. It does not draw a number: \`counter\` is the last number DRAWN, and only placing an order, a shipment or a return moves it.`)
  .option(`--id <id>`, `Filter to rows whose \`id\` is exactly this value. Primary key of the number range.`)
  .option(`--code <code>`, `Look a range up by its code — 'order', 'delivery', 'return', or whatever a settings key points at. Which counter this is, in the app's own words: 'order' numbers orders, 'delivery' numbers delivery notes, 'return' numbers returns. Unique per tenant, and the value the order_number_range_code / delivery_number_range_code / return_number_range_code settings point at — a setting naming a code no range carries is the 422 'number_range_missing'.`)
  .option(`--prefix <prefix>`, `Filter to rows whose \`prefix\` is exactly this value. Literal text in front of the counter: 'ORD-' turns counter 123 into ORD-000123. Empty by default.`)
  .option(`--suffix <suffix>`, `Filter to rows whose \`suffix\` is exactly this value. Literal text after the counter — a market or year marker on merchants who number that way. Empty by default, which is what most of them use.`)
  .option(`--padding <padding>`, `Filter to rows whose \`padding\` is exactly this value. How wide the counter is written, zero-padded: 6 makes 123 into 000123. 0 writes the bare number. Widening it later does not renumber what was already drawn.`, parseInteger)
  .option(`--counter <counter>`, `Filter to rows whose \`counter\` is exactly this value. The last number DRAWN — state, not configuration. The next draw is counter + step and writes the new value back, so moving this forward skips numbers and moving it back re-issues them (and the unique index then answers 409).`, parseInteger)
  .option(`--step <step>`, `Filter to rows whose \`step\` is exactly this value. How far the counter moves per draw. 1 is consecutive numbering; a larger step is what a merchant chooses who does not want their order volume readable off an invoice.`, parseInteger)
  .option(`--position-step <position-step>`, `Filter to rows whose \`position_step\` is exactly this value. The gap between the position numbers of a new order: 10 numbers the lines 10, 20, 30 — room to slot a line in between later without renumbering the rest. Read from the ORDER range only.`, parseInteger)
  .option(`--title <title>`, `Filter to rows whose \`title\` is exactly this value. The range's name, what a list and a breadcrumb show: the fallback for every locale \`labels\` does not carry. The three standard ranges are named 'Order numbers', 'Delivery note numbers' and 'Return numbers'; a range of the merchant's own has none until they give it one, and a screen shows the code instead.`)
  .option(
    `--active [value]`,
    `Filter to rows whose \`active\` is exactly this value. Whether numbers may be drawn from this range. True by default. A draw that would use an inactive range is refused with 422 'number_range_inactive' rather than falling back to another range; numbers already issued stay as they are, and seeding the standard ranges never re-activates one a merchant switched off.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--channel-id <channel-id>`, `Filter to rows whose \`channel_id\` is exactly this value. The sales channel this range was created for, as a label. It does NOT select the range: a draw finds the range by \`code\` alone, and the unique index (tenant, code) means one code is one range per tenant — so an order on another channel draws from the same range this one names. Null on the three seeded ranges, which is every tenant-wide range.`)
  .option(`--created-at <created-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the range was created.`)
  .option(`--updated-at <updated-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the range last changed — which includes every single number draw, because a draw writes the counter.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200). A larger value is clamped to 200 rather than refused.`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending, the direction is lower case, and the column has to exist — the value reaches the data plane verbatim and anything else is a 400.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, code, prefix, suffix, padding, counter, step, positionStep, title, active, channelId, createdAt, updatedAt, limit, offset, order, filter } = await promptForMissing(
          _options,
          numberRangesListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/number-ranges";
        const _query: QueryPair[] = [];
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (code !== undefined) {
          appendQuery(_query, "code", code, "form", true, false);
        }
        if (prefix !== undefined) {
          appendQuery(_query, "prefix", prefix, "form", true, false);
        }
        if (suffix !== undefined) {
          appendQuery(_query, "suffix", suffix, "form", true, false);
        }
        if (padding !== undefined) {
          appendQuery(_query, "padding", padding, "form", true, false);
        }
        if (counter !== undefined) {
          appendQuery(_query, "counter", counter, "form", true, false);
        }
        if (step !== undefined) {
          appendQuery(_query, "step", step, "form", true, false);
        }
        if (positionStep !== undefined) {
          appendQuery(_query, "position_step", positionStep, "form", true, false);
        }
        if (title !== undefined) {
          appendQuery(_query, "title", title, "form", true, false);
        }
        if (active !== undefined) {
          appendQuery(_query, "active", active, "form", true, false);
        }
        if (channelId !== undefined) {
          appendQuery(_query, "channel_id", channelId, "form", true, false);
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
registerPromptSpecs(orders.commands.at(-1)!, numberRangesListSpecs, { method: "get" });
const numberRangesCreateSpecs: PromptSpec[] = [
  { key: "code", option: "--code <code>", name: "code", description: "Which counter this is, in the app's own words: 'order' numbers orders, 'delivery' numbers delivery notes, 'return' numbers returns. Unique per tenant, and the value the order_number_range_code / delivery_number_range_code / return_number_range_code settings point at — a setting naming a code no range carries is the 422 'number_range_missing'.", type: "string", required: true },
  { key: "active", option: "--active <active>", name: "active", description: "Whether numbers may be drawn from this range. True by default. A draw that would use an inactive range is refused with 422 'number_range_inactive' rather than falling back to another range; numbers already issued stay as they are, and seeding the standard ranges never re-activates one a merchant switched off. Defaults to true.", type: "boolean", required: false },
  { key: "channelId", option: "--channel-id <channel-id>", name: "channel_id", description: "The sales channel this range was created for, as a label. It does NOT select the range: a draw finds the range by `code` alone, and the unique index (tenant, code) means one code is one range per tenant — so an order on another channel draws from the same range this one names. Null on the three seeded ranges, which is every tenant-wide range.", type: "string", required: false },
  { key: "counter", option: "--counter <counter>", name: "counter", description: "The last number DRAWN — state, not configuration. The next draw is counter + step and writes the new value back, so moving this forward skips numbers and moving it back re-issues them (and the unique index then answers 409). Defaults to 0, so the first number drawn is step.", type: "integer", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "The name per locale, keyed by locale code. Falls back to `title` for a locale that is missing. The standard ranges carry de and en; a standard range created before names existed is given them by the next seed or draw, and a name that is already there is never overwritten.", type: "object", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form data for the caller. This app stores it and returns it, and reads nothing out of it.", type: "object", required: false },
  { key: "padding", option: "--padding <padding>", name: "padding", description: "How wide the counter is written, zero-padded: 6 makes 123 into 000123. 0 writes the bare number. Widening it later does not renumber what was already drawn. Defaults to 6.", type: "integer", required: false },
  { key: "positionStep", option: "--position-step <position-step>", name: "position_step", description: "The gap between the position numbers of a new order: 10 numbers the lines 10, 20, 30 — room to slot a line in between later without renumbering the rest. Read from the ORDER range only. Defaults to 10.", type: "integer", required: false },
  { key: "prefix", option: "--prefix <prefix>", name: "prefix", description: "Literal text in front of the counter: 'ORD-' turns counter 123 into ORD-000123. Empty by default. Defaults to ''.", type: "string", required: false },
  { key: "step", option: "--step <step>", name: "step", description: "How far the counter moves per draw. 1 is consecutive numbering; a larger step is what a merchant chooses who does not want their order volume readable off an invoice. Defaults to 1.", type: "integer", required: false },
  { key: "suffix", option: "--suffix <suffix>", name: "suffix", description: "Literal text after the counter — a market or year marker on merchants who number that way. Empty by default, which is what most of them use. Defaults to ''.", type: "string", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "The range's name, what a list and a breadcrumb show: the fallback for every locale `labels` does not carry. The three standard ranges are named 'Order numbers', 'Delivery note numbers' and 'Return numbers'; a range of the merchant's own has none until they give it one, and a screen shows the code instead.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`number-ranges-create`)
  .description(`Add a counter beyond the three a tenant is seeded with, and give it the shape a merchant's numbers actually have: {prefix}{counter padded to \`padding\`}{suffix}, moving by \`step\` per draw. A new range is what the order_number_range_code / delivery_number_range_code / return_number_range_code settings can then be pointed at — the code is the name those settings use, and a setting naming a code no range carries makes placing an order answer 422. \`code\` is unique per tenant, so this is a 409 for one that is taken rather than a second counter under the same name. It does not renumber anything that already exists, and setting \`counter\` to a value already issued re-issues those numbers, which the unique index on the order number then refuses. created_at and updated_at are the server's: a body carrying either is 400 server_owned_field.`)
  .option(`--code <code>`, `Which counter this is, in the app's own words: 'order' numbers orders, 'delivery' numbers delivery notes, 'return' numbers returns. Unique per tenant, and the value the order_number_range_code / delivery_number_range_code / return_number_range_code settings point at — a setting naming a code no range carries is the 422 'number_range_missing'.`)
  .option(
    `--active [value]`,
    `Whether numbers may be drawn from this range. True by default. A draw that would use an inactive range is refused with 422 'number_range_inactive' rather than falling back to another range; numbers already issued stay as they are, and seeding the standard ranges never re-activates one a merchant switched off. Defaults to true.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--channel-id <channel-id>`, `The sales channel this range was created for, as a label. It does NOT select the range: a draw finds the range by \`code\` alone, and the unique index (tenant, code) means one code is one range per tenant — so an order on another channel draws from the same range this one names. Null on the three seeded ranges, which is every tenant-wide range.`)
  .option(`--counter <counter>`, `The last number DRAWN — state, not configuration. The next draw is counter + step and writes the new value back, so moving this forward skips numbers and moving it back re-issues them (and the unique index then answers 409). Defaults to 0, so the first number drawn is step.`, parseInteger)
  .option(`--labels <labels>`, `The name per locale, keyed by locale code. Falls back to \`title\` for a locale that is missing. The standard ranges carry de and en; a standard range created before names existed is given them by the next seed or draw, and a name that is already there is never overwritten.`)
  .option(`--metadata <metadata>`, `Free-form data for the caller. This app stores it and returns it, and reads nothing out of it.`)
  .option(`--padding <padding>`, `How wide the counter is written, zero-padded: 6 makes 123 into 000123. 0 writes the bare number. Widening it later does not renumber what was already drawn. Defaults to 6.`, parseInteger)
  .option(`--position-step <position-step>`, `The gap between the position numbers of a new order: 10 numbers the lines 10, 20, 30 — room to slot a line in between later without renumbering the rest. Read from the ORDER range only. Defaults to 10.`, parseInteger)
  .option(`--prefix <prefix>`, `Literal text in front of the counter: 'ORD-' turns counter 123 into ORD-000123. Empty by default. Defaults to ''.`)
  .option(`--step <step>`, `How far the counter moves per draw. 1 is consecutive numbering; a larger step is what a merchant chooses who does not want their order volume readable off an invoice. Defaults to 1.`, parseInteger)
  .option(`--suffix <suffix>`, `Literal text after the counter — a market or year marker on merchants who number that way. Empty by default, which is what most of them use. Defaults to ''.`)
  .option(`--title <title>`, `The range's name, what a list and a breadcrumb show: the fallback for every locale \`labels\` does not carry. The three standard ranges are named 'Order numbers', 'Delivery note numbers' and 'Return numbers'; a range of the merchant's own has none until they give it one, and a screen shows the code instead.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { code, active, channelId, counter, labels, metadata, padding, positionStep, prefix, step, suffix, title, idempotencyKey } = await promptForMissing(
          _options,
          numberRangesCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/number-ranges";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (active !== undefined) {
          _payload["active"] = active;
        }
        if (channelId !== undefined) {
          _payload["channel_id"] = channelId;
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (counter !== undefined) {
          _payload["counter"] = counter;
        }
        if (labels !== undefined) {
          _payload["labels"] = resolveBodyParam(labels);
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (padding !== undefined) {
          _payload["padding"] = padding;
        }
        if (positionStep !== undefined) {
          _payload["position_step"] = positionStep;
        }
        if (prefix !== undefined) {
          _payload["prefix"] = prefix;
        }
        if (step !== undefined) {
          _payload["step"] = step;
        }
        if (suffix !== undefined) {
          _payload["suffix"] = suffix;
        }
        if (title !== undefined) {
          _payload["title"] = title;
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
registerPromptSpecs(orders.commands.at(-1)!, numberRangesCreateSpecs, { method: "post" });
const numberRangesDefaultsSpecs: PromptSpec[] = [
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`number-ranges-defaults`)
  .description(`Make sure the three codes this app draws from exist: 'order' (ORD-), 'delivery' (DEL-) and 'return' (RET-), each padded to six digits and stepping by one. The app runs it for you on install, so a fresh tenant needs nothing; call it by hand after a range was deleted, or to check what a tenant has. Idempotent: a code that already exists comes back under 'existing' and is left EXACTLY as it is, counter included, so a merchant who changed the prefix keeps their change. Answers 200, never 201 — it is a reconcile, not a create — and it never repairs or renames a range that is already there. It also runs one bounded pass of the return-position backfill (see return_positions); a pass that did not finish is continued with POST /orders/migrations/return-positions, and a failure of the backfill is reported there rather than failing the seed. Placing an order never runs the backfill.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { idempotencyKey } = await promptForMissing(
          _options,
          numberRangesDefaultsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/number-ranges\/defaults";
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
registerPromptSpecs(orders.commands.at(-1)!, numberRangesDefaultsSpecs, { method: "post" });
const numberRangesDeleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The number range id (uuid).", type: "string", required: true, resource: { listPath: "/orders/number-ranges", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`number-ranges-delete`)
  .description(`Remove a counter a tenant no longer numbers anything from. It touches nothing that was numbered out of it: existing orders, delivery notes and returns keep the numbers they were given, because a number is copied onto the row at place-time and is not a reference to this table. Only a range that has never drawn a number can be removed: one whose counter is above 0 answers 409 range_in_use, because a standard code would come back at 0 on the next draw and hand out numbers that already exist.`)
  .option(`--id <id>`, `The number range id (uuid).`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          numberRangesDeleteSpecs,
          _command,
        );
        await confirmDestructive(`orders number-ranges-delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/number-ranges\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(orders.commands.at(-1)!, numberRangesDeleteSpecs, { method: "delete", destructive: true });
const numberRangesGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The number range id (uuid).", type: "string", required: true, resource: { listPath: "/orders/number-ranges", hasLimit: true } },
];
orders
  .command(`number-ranges-get`)
  .description(`One counter with its whole configuration: the prefix and suffix around the number, how wide it is padded, how far each draw moves it, where it currently stands, and the position_step new order lines are numbered in. Reach for it when you hold the id — from the list, or from what a create answered — and want the row as it stands now. Reading does not draw a number and does not move \`counter\`; the id is the range's uuid, not its \`code\`, and a code is turned into a range through GET /orders/number-ranges?code=order.`)
  .option(`--id <id>`, `The number range id (uuid).`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          numberRangesGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/number-ranges\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(orders.commands.at(-1)!, numberRangesGetSpecs, { method: "get" });
const numberRangesUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The number range id (uuid).", type: "string", required: true, resource: { listPath: "/orders/number-ranges", hasLimit: true } },
  { key: "active", option: "--active <active>", name: "active", description: "Whether numbers may be drawn from this range. True by default. A draw that would use an inactive range is refused with 422 'number_range_inactive' rather than falling back to another range; numbers already issued stay as they are, and seeding the standard ranges never re-activates one a merchant switched off. Defaults to true.", type: "boolean", required: false },
  { key: "channelId", option: "--channel-id <channel-id>", name: "channel_id", description: "The sales channel this range was created for, as a label. It does NOT select the range: a draw finds the range by `code` alone, and the unique index (tenant, code) means one code is one range per tenant — so an order on another channel draws from the same range this one names. Null on the three seeded ranges, which is every tenant-wide range.", type: "string", required: false },
  { key: "code", option: "--code <code>", name: "code", description: "Which counter this is, in the app's own words: 'order' numbers orders, 'delivery' numbers delivery notes, 'return' numbers returns. Unique per tenant, and the value the order_number_range_code / delivery_number_range_code / return_number_range_code settings point at — a setting naming a code no range carries is the 422 'number_range_missing'.", type: "string", required: false },
  { key: "counter", option: "--counter <counter>", name: "counter", description: "The last number DRAWN — state, not configuration. The next draw is counter + step and writes the new value back, so moving this forward skips numbers and moving it back re-issues them (and the unique index then answers 409). Defaults to 0, so the first number drawn is step.", type: "integer", required: false },
  { key: "labels", option: "--labels <labels>", name: "labels", description: "The name per locale, keyed by locale code. Falls back to `title` for a locale that is missing. The standard ranges carry de and en; a standard range created before names existed is given them by the next seed or draw, and a name that is already there is never overwritten.", type: "object", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form data for the caller. This app stores it and returns it, and reads nothing out of it.", type: "object", required: false },
  { key: "padding", option: "--padding <padding>", name: "padding", description: "How wide the counter is written, zero-padded: 6 makes 123 into 000123. 0 writes the bare number. Widening it later does not renumber what was already drawn. Defaults to 6.", type: "integer", required: false },
  { key: "positionStep", option: "--position-step <position-step>", name: "position_step", description: "The gap between the position numbers of a new order: 10 numbers the lines 10, 20, 30 — room to slot a line in between later without renumbering the rest. Read from the ORDER range only. Defaults to 10.", type: "integer", required: false },
  { key: "prefix", option: "--prefix <prefix>", name: "prefix", description: "Literal text in front of the counter: 'ORD-' turns counter 123 into ORD-000123. Empty by default. Defaults to ''.", type: "string", required: false },
  { key: "step", option: "--step <step>", name: "step", description: "How far the counter moves per draw. 1 is consecutive numbering; a larger step is what a merchant chooses who does not want their order volume readable off an invoice. Defaults to 1.", type: "integer", required: false },
  { key: "suffix", option: "--suffix <suffix>", name: "suffix", description: "Literal text after the counter — a market or year marker on merchants who number that way. Empty by default, which is what most of them use. Defaults to ''.", type: "string", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "The range's name, what a list and a breadcrumb show: the fallback for every locale `labels` does not carry. The three standard ranges are named 'Order numbers', 'Delivery note numbers' and 'Return numbers'; a range of the merchant's own has none until they give it one, and a screen shows the code instead.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`number-ranges-update`)
  .description(`Change the format or the state of an existing counter: a new prefix or suffix, a wider padding, a different step, a different position_step for new order lines — or \`counter\` itself, which is state rather than configuration. Everything takes effect on the NEXT draw only: nothing that was already numbered is renumbered, so widening the padding leaves ORD-000123 and starts writing ORD-0000124. Moving \`counter\` forward skips numbers; moving it BACK is refused (422 counter_rewind), because it would hand out numbers orders already carry — resending the counter the range already has is fine, only a change is checked. Renaming \`code\` to one another range of this tenant already holds is a 409. updated_at is stamped by the server: any updated_at in the body is dropped, an older one from an edit form included, so the edit is saved. A created_at other than the stored one is 400 server_owned_field; one repeated as stored is dropped.`)
  .option(`--id <id>`, `The number range id (uuid).`)
  .option(
    `--active [value]`,
    `Whether numbers may be drawn from this range. True by default. A draw that would use an inactive range is refused with 422 'number_range_inactive' rather than falling back to another range; numbers already issued stay as they are, and seeding the standard ranges never re-activates one a merchant switched off. Defaults to true.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--channel-id <channel-id>`, `The sales channel this range was created for, as a label. It does NOT select the range: a draw finds the range by \`code\` alone, and the unique index (tenant, code) means one code is one range per tenant — so an order on another channel draws from the same range this one names. Null on the three seeded ranges, which is every tenant-wide range.`)
  .option(`--code <code>`, `Which counter this is, in the app's own words: 'order' numbers orders, 'delivery' numbers delivery notes, 'return' numbers returns. Unique per tenant, and the value the order_number_range_code / delivery_number_range_code / return_number_range_code settings point at — a setting naming a code no range carries is the 422 'number_range_missing'.`)
  .option(`--counter <counter>`, `The last number DRAWN — state, not configuration. The next draw is counter + step and writes the new value back, so moving this forward skips numbers and moving it back re-issues them (and the unique index then answers 409). Defaults to 0, so the first number drawn is step.`, parseInteger)
  .option(`--labels <labels>`, `The name per locale, keyed by locale code. Falls back to \`title\` for a locale that is missing. The standard ranges carry de and en; a standard range created before names existed is given them by the next seed or draw, and a name that is already there is never overwritten.`)
  .option(`--metadata <metadata>`, `Free-form data for the caller. This app stores it and returns it, and reads nothing out of it.`)
  .option(`--padding <padding>`, `How wide the counter is written, zero-padded: 6 makes 123 into 000123. 0 writes the bare number. Widening it later does not renumber what was already drawn. Defaults to 6.`, parseInteger)
  .option(`--position-step <position-step>`, `The gap between the position numbers of a new order: 10 numbers the lines 10, 20, 30 — room to slot a line in between later without renumbering the rest. Read from the ORDER range only. Defaults to 10.`, parseInteger)
  .option(`--prefix <prefix>`, `Literal text in front of the counter: 'ORD-' turns counter 123 into ORD-000123. Empty by default. Defaults to ''.`)
  .option(`--step <step>`, `How far the counter moves per draw. 1 is consecutive numbering; a larger step is what a merchant chooses who does not want their order volume readable off an invoice. Defaults to 1.`, parseInteger)
  .option(`--suffix <suffix>`, `Literal text after the counter — a market or year marker on merchants who number that way. Empty by default, which is what most of them use. Defaults to ''.`)
  .option(`--title <title>`, `The range's name, what a list and a breadcrumb show: the fallback for every locale \`labels\` does not carry. The three standard ranges are named 'Order numbers', 'Delivery note numbers' and 'Return numbers'; a range of the merchant's own has none until they give it one, and a screen shows the code instead.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, channelId, code, counter, labels, metadata, padding, positionStep, prefix, step, suffix, title, idempotencyKey } = await promptForMissing(
          _options,
          numberRangesUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/number-ranges\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (active !== undefined) {
          _payload["active"] = active;
        }
        if (channelId !== undefined) {
          _payload["channel_id"] = channelId;
        }
        if (code !== undefined) {
          _payload["code"] = code;
        }
        if (counter !== undefined) {
          _payload["counter"] = counter;
        }
        if (labels !== undefined) {
          _payload["labels"] = resolveBodyParam(labels);
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (padding !== undefined) {
          _payload["padding"] = padding;
        }
        if (positionStep !== undefined) {
          _payload["position_step"] = positionStep;
        }
        if (prefix !== undefined) {
          _payload["prefix"] = prefix;
        }
        if (step !== undefined) {
          _payload["step"] = step;
        }
        if (suffix !== undefined) {
          _payload["suffix"] = suffix;
        }
        if (title !== undefined) {
          _payload["title"] = title;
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
registerPromptSpecs(orders.commands.at(-1)!, numberRangesUpdateSpecs, { method: "put" });
const placeSpecs: PromptSpec[] = [
  { key: "items", option: "--items <items>", name: "items", description: "The order positions — at least one, and at most the tenant's max_items_per_order (500 out of the box; a longer list is a 400 naming the limit).", type: "object", required: true },
  { key: "attribution", option: "--attribution <attribution>", name: "attribution", description: "Where the order came from, as the cart carried it (see the column). Checked like the cart checks it: an unknown key or a malformed value is a 400 naming the field (`unknown_attribution_field`, `invalid_attribution`). The storefront sends the attribution of the cart it converts; omitted or null places the order without one.", type: "object", required: false },
  { key: "billingAddress", option: "--billing-address <billing-address>", name: "billing_address", description: "The invoice address, FROZEN at place-time with `formatted`, the lines it prints as, and the `source_address_id` the caller copied it from. Held to the platform address type on every write (400 naming the field otherwise); the old flat shape (street, zip, city, country) and the storefront's camelCase one are accepted and stored as the type. A read also answers the old flat keys beside the type, derived and never stored, until every client has moved. Changing the customer's address afterwards does not change what this order was billed to.", type: "object", required: false },
  { key: "buyer", option: "--buyer <buyer>", name: "buyer", description: "The ordering party as it was at place-time, FROZEN: a copy, not a reference, so the order still reads correctly after the customer record is renamed, merged or deleted. The caller decides what goes in; this app stores it and reads nothing out of it.", type: "object", required: false },
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "The cart this order was placed from, when a storefront handed one over. A reference across an app boundary (the carts app), not a foreign key — nothing here checks that it resolves. Null for an order an integration or an operator created. The carts.order hand-over sets it.", type: "string", required: false },
  { key: "channelId", option: "--channel-id <channel-id>", name: "channel_id", description: "The sales channel the order arrived through — webshop, app, phone desk, EDI. Null when the caller named none.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The PERSON who ordered — a contact in the customers app. Resolved from the acting principal whenever the caller carries one, and a body value that disagrees is refused rather than silently overridden. Null for a guest checkout. Ignored when the caller carries a principal — the RESOLVED contact wins, and a body value that disagrees is a 400 rather than a silent override.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "ISO 4217 code of EVERY amount on this order. Frozen at place-time from the market's default_currency unless the caller named one. Nothing on this order is ever converted, and the approval threshold is read in this currency — which is why the threshold is a per-market setting. Defaults to the market's default_currency setting.", type: "string", required: false },
  { key: "customerOrderNumber", option: "--customer-order-number <customer-order-number>", name: "customer_order_number", description: "The BUYER's own reference — their purchase-order number. Free text, not unique, never generated here: it exists so the paperwork can carry the number the buyer's accounts payable will look for. One of the few fields PUT /orders/{id} may still change.", type: "string", required: false },
  { key: "discounts", option: "--discounts <discounts>", name: "discounts", description: "What the promotions did to this order, step by step — the caller's evaluation, frozen onto it. At most 200 entries. Omitted or null places the order undiscounted.", type: "object", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The key this order has in the system that OWNS it — the ERP's own handle on the sales order, which is what a write-back addresses. Distinct from `external_ref`, which is the readable ORDER NUMBER that system quotes at a human, and from `number`, which is the one this app issued. Unique per tenant where set, so a retried import that sends the same key again is refused rather than founding a second order. Null for an order the shop owns. Sending it a second time is a 409, not a second order: the key is unique per tenant, which is what makes a retried import safe to run. Recover by reading the order back with GET /orders?external_id=… and correcting that one.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this order, keyed by system name — a second ERP, a procurement platform, a portal. `external_id` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document, so look the row up by `external_id` and read this off the answer.", type: "object", required: false },
  { key: "grandTotal", option: "--grand-total <grand-total>", name: "grand_total", description: "Optional, and CHECKED rather than used: the order always computes its own total from the positions, the shipping cost and the tax. Under on_unorderable_position = drop it is the total of the positions that remain. Send it as a checksum on that arithmetic — if it agrees the order is placed, and if it disagrees the call is refused with 400 naming both numbers, yours and the computed one. The comparison is at 2 decimal places (this app stores 4, ERPs work to 2, so a difference below a cent is agreement). It is never taken as the order value: the approval threshold and the revenue rollup read the computed number, which is why a total that disagrees is an error rather than an override.", type: "number", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form data belonging to the INTEGRATION side — an ERP's own bookkeeping about this order. Stored and returned untouched; nothing here reads it.", type: "object", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The COMPANY the order is booked on — an organization in the customers app, and the B2B half of who ordered. This is what orders.reports.customer-rollup aggregates by and what makes an order visible to a buyer's colleagues. Null on a private or guest order, which the rollup counts separately because it cannot attribute it. A principal's own organization wins over this when it has one.", type: "string", required: false },
  { key: "payment", option: "--payment <payment>", name: "payment", description: "The payment arrangement as it was chosen, FROZEN. This app reads exactly two keys and stores the rest untouched: 'status' seeds payment_status at place-time when it names one of the permitted values (anything else is ignored and the order starts 'open'; a buyer's own call may only send 'open'), and 'payment_id' is merged in by POST /orders/{id}/payment-status. The method itself, its provider fields and any redirect state belong to the payments app.", type: "object", required: false },
  { key: "placedByRep", option: "--placed-by-rep <placed-by-rep>", name: "placed_by_rep", description: "The code of the sales rep this order is placed for, sent by an app that places for a rep — procurement, after a rep checked out in the rep portal. Not accepted on a buyer's call (400 `placed_by_rep_not_accepted`): there the gateway names the rep who opened a handed-over session, and the order takes it from there. The name and the ERP number are read from sales-reps; a rep that cannot be read leaves the order with the code alone. 1 to 100 printable characters (400 `invalid_placed_by_rep`).", type: "string", required: false },
  { key: "requestedDeliveryDate", option: "--requested-delivery-date <requested-delivery-date>", name: "requested_delivery_date", description: "The calendar day the BUYER asked to be delivered on, as a date and not a moment — a buyer asks for Tuesday, not for Tuesday at 14:03 in a timezone nobody named. It is a wish and nothing here judges it: a date in the past, a weekend or a day inside the lead time is stored as sent, because what is deliverable is the merchant's answer and this app reads neither stock nor carrier calendar. The positions carry their own, and A POSITION'S DATE WINS over this one — this is the proposal for every position that names none. Null on an order that asked for nothing, which is the ordinary case. It was collected in `user_data.requested_date` before this column existed and is still echoed there by callers that have not moved over; the column is what is compared, sorted and mapped. 'YYYY-MM-DD'. A value that is not a day that exists is a 400. Omit it and `user_data.requested_date` is taken instead, which is where a caller written before this field existed puts it — send the field and that copy is ignored.", type: "string", required: false },
  { key: "senderCountry", option: "--sender-country <sender-country>", name: "sender_country", description: "The country the goods are sent from, ISO 3166-1 alpha-2 (DE). It decides what the frozen address lines print in capitals: a destination's capitalised fields when the order goes abroad, none at home. Omit it and the request's market counts when its code is a country's code (de, at); otherwise nothing but the country line is in capitals. Used to print, never stored. Anything that is not a country's code is a 400.", type: "string", required: false },
  { key: "shipping", option: "--shipping <shipping>", name: "shipping", description: "The shipping arrangement as it was chosen, FROZEN. Two keys are READ at place-time and feed the totals: 'price' becomes shipping_total (the shipping_total field is only the fallback when this is absent) and 'tax_rate' is what shipping is taxed at, because shipping is a Nebenleistung and is taxed too. Everything else — the carrier product, the delivery window, the pickup point — is stored untouched and belongs to the shipping app.", type: "object", required: false },
  { key: "shippingAddress", option: "--shipping-address <shipping-address>", name: "shipping_address", description: "The delivery address, FROZEN at place-time with `formatted` — the lines on the label of every shipment of this order — and held to the platform address type like the billing address. Null on an order that is never delivered (a service, a digital item, a collection).", type: "object", required: false },
  { key: "shippingTotal", option: "--shipping-total <shipping-total>", name: "shipping_total", description: "NET shipping cost, taken from shipping.price or, when the snapshot carries no price, from the request's shipping_total. In `currency`. This is the price BEFORE any promotion reduced it; the reduction is a row in the discount components. Only read when the shipping snapshot carries no 'price'. Below zero is a 400, and so is a 'shipping.price' below zero or a 'shipping.tax_rate' outside 0–100.", type: "number", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this order was last confirmed against its source. What a delta run asks for changes since, and what tells an operator that a feed has gone quiet — an edit made here does not touch it, because it says when the SOURCE was last seen, not when the row changed. Null for a order no source owns.", type: "string", required: false },
  { key: "surcharges", option: "--surcharges <surcharges>", name: "surcharges", description: "What the promotions ADDED to this order, one entry per surcharge, each with its own tax rate (RAD-706). Added to tax_total and grand_total and kept as surcharge_total; never part of subtotal or discount_total. At most 200 entries. Omitted or null places the order with none, every total exactly as before.", type: "object", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
  { key: "charges", option: "--charges <charges>", name: "charges", description: "What installed apps charged for this purchase, one entry per charge and tax rate, as the cart stored them (RAD-717). Booked ones are added to tax_total and grand_total and kept as charge_total; the rest are stated as charge_shown_total and part of no total. Every one is stored as a step, so the order snapshot an ERP export reads carries each charge and whether the ERP calculates it. At most 500 entries. Omitted or null places the order with none, every total exactly as before.", type: "object", required: false },
  { key: "checkout", option: "--checkout <checkout>", name: "checkout", description: "Only on an order POST /orders/checkout/prepare answered, and then exactly as it was answered: it names the purchase, so that one purchase becomes one order whichever way it is placed, and says what the order keeps of its calculation. The order is then placed with the line totals it was prepared with, its promotions are spent on it, and a repeated call answers the order that exists with 200. A buyer's own call that carries it is 400 'server_owned_field', and one that cannot be read a 400 naming the field. Omitted or null is an ordinary placement.", type: "object", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said about this row, kept as it said it: `{\"system\": …, \"etag\": …, \"raw\": {…}}`. The `etag` is what a write-back has to send back in `If-Match`, and there is nowhere else to keep it between two runs. `raw` holds the source fields this app does not model, so they survive a round trip instead of being lost on the first edit. Nothing here reads it, and no transition clears it.", type: "object", required: false },
  { key: "userData", option: "--user-data <user-data>", name: "user_data", description: "Free-form data belonging to the ORDERING side — carried through from the storefront or the cart and handed back untouched. One of the few fields PUT /orders/{id} may still change. One key of it is read: `requested_date`, which is where the wanted delivery date was collected before it had a column, and which is taken as the date only when `requested_delivery_date` names none. The blob itself is never rewritten by that reading.", type: "object", required: false },
];
orders
  .command(`place`)
  .description(`The way an order comes into existence — the call a checkout, a punch-out or an ERP import makes once the basket is final. The body is a SNAPSHOT: items with their product copies, plus the buyer, the addresses and the payment and shipping choices frozen as they were at this moment, so the order stays readable when the catalogue or the customer changes underneath it. The app draws the order number from the tenant's order range, numbers the positions, computes subtotal, tax and grand_total from the lines, and writes the order.placed event that carries the order onto the bus. It does not reserve stock, take payment or talk to an ERP: those are separate capabilities, and this route's job ends when the event is on the bus. Two things can turn a placement into a REQUEST awaiting approval, and both still answer 201 — with status='pending' and no placed_at: a principal holding only revenexx.orders.request, and an order worth more than the tenant's require_approval_above_value (a principal holding revenexx.orders.approve is exempt from the threshold). The order.requested event says which, in 'approval_reason'. The currency defaults to the market's default_currency setting and the position cap is the tenant's max_items_per_order. PRICES ARE THE CALLER'S: this app reads no price list, so the unit price, the tax rate, the shipping charge and the promotions a caller evaluated are taken as sent — refused only when they cannot be money (a negative price or shipping charge, a tax rate outside 0–100). Totals, tax amounts and the discount split are computed here.`)
  .option(`--items <items>`, `The order positions — at least one, and at most the tenant's max_items_per_order (500 out of the box; a longer list is a 400 naming the limit).`)
  .option(`--attribution <attribution>`, `Where the order came from, as the cart carried it (see the column). Checked like the cart checks it: an unknown key or a malformed value is a 400 naming the field (\`unknown_attribution_field\`, \`invalid_attribution\`). The storefront sends the attribution of the cart it converts; omitted or null places the order without one.`)
  .option(`--billing-address <billing-address>`, `The invoice address, FROZEN at place-time with \`formatted\`, the lines it prints as, and the \`source_address_id\` the caller copied it from. Held to the platform address type on every write (400 naming the field otherwise); the old flat shape (street, zip, city, country) and the storefront's camelCase one are accepted and stored as the type. A read also answers the old flat keys beside the type, derived and never stored, until every client has moved. Changing the customer's address afterwards does not change what this order was billed to.`)
  .option(`--buyer <buyer>`, `The ordering party as it was at place-time, FROZEN: a copy, not a reference, so the order still reads correctly after the customer record is renamed, merged or deleted. The caller decides what goes in; this app stores it and reads nothing out of it.`)
  .option(`--cart-id <cart-id>`, `The cart this order was placed from, when a storefront handed one over. A reference across an app boundary (the carts app), not a foreign key — nothing here checks that it resolves. Null for an order an integration or an operator created. The carts.order hand-over sets it.`)
  .option(`--channel-id <channel-id>`, `The sales channel the order arrived through — webshop, app, phone desk, EDI. Null when the caller named none.`)
  .option(`--contact-id <contact-id>`, `The PERSON who ordered — a contact in the customers app. Resolved from the acting principal whenever the caller carries one, and a body value that disagrees is refused rather than silently overridden. Null for a guest checkout. Ignored when the caller carries a principal — the RESOLVED contact wins, and a body value that disagrees is a 400 rather than a silent override.`)
  .option(`--currency <currency>`, `ISO 4217 code of EVERY amount on this order. Frozen at place-time from the market's default_currency unless the caller named one. Nothing on this order is ever converted, and the approval threshold is read in this currency — which is why the threshold is a per-market setting. Defaults to the market's default_currency setting.`)
  .option(`--customer-order-number <customer-order-number>`, `The BUYER's own reference — their purchase-order number. Free text, not unique, never generated here: it exists so the paperwork can carry the number the buyer's accounts payable will look for. One of the few fields PUT /orders/{id} may still change.`)
  .option(`--discounts <discounts>`, `What the promotions did to this order, step by step — the caller's evaluation, frozen onto it. At most 200 entries. Omitted or null places the order undiscounted.`)
  .option(`--external-id <external-id>`, `The key this order has in the system that OWNS it — the ERP's own handle on the sales order, which is what a write-back addresses. Distinct from \`external_ref\`, which is the readable ORDER NUMBER that system quotes at a human, and from \`number\`, which is the one this app issued. Unique per tenant where set, so a retried import that sends the same key again is refused rather than founding a second order. Null for an order the shop owns. Sending it a second time is a 409, not a second order: the key is unique per tenant, which is what makes a retried import safe to run. Recover by reading the order back with GET /orders?external_id=… and correcting that one.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this order, keyed by system name — a second ERP, a procurement platform, a portal. \`external_id\` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document, so look the row up by \`external_id\` and read this off the answer.`)
  .option(`--grand-total <grand-total>`, `Optional, and CHECKED rather than used: the order always computes its own total from the positions, the shipping cost and the tax. Under on_unorderable_position = drop it is the total of the positions that remain. Send it as a checksum on that arithmetic — if it agrees the order is placed, and if it disagrees the call is refused with 400 naming both numbers, yours and the computed one. The comparison is at 2 decimal places (this app stores 4, ERPs work to 2, so a difference below a cent is agreement). It is never taken as the order value: the approval threshold and the revenue rollup read the computed number, which is why a total that disagrees is an error rather than an override.`, parseNumber)
  .option(`--metadata <metadata>`, `Free-form data belonging to the INTEGRATION side — an ERP's own bookkeeping about this order. Stored and returned untouched; nothing here reads it.`)
  .option(`--organization-id <organization-id>`, `The COMPANY the order is booked on — an organization in the customers app, and the B2B half of who ordered. This is what orders.reports.customer-rollup aggregates by and what makes an order visible to a buyer's colleagues. Null on a private or guest order, which the rollup counts separately because it cannot attribute it. A principal's own organization wins over this when it has one.`)
  .option(`--payment <payment>`, `The payment arrangement as it was chosen, FROZEN. This app reads exactly two keys and stores the rest untouched: 'status' seeds payment_status at place-time when it names one of the permitted values (anything else is ignored and the order starts 'open'; a buyer's own call may only send 'open'), and 'payment_id' is merged in by POST /orders/{id}/payment-status. The method itself, its provider fields and any redirect state belong to the payments app.`)
  .option(`--placed-by-rep <placed-by-rep>`, `The code of the sales rep this order is placed for, sent by an app that places for a rep — procurement, after a rep checked out in the rep portal. Not accepted on a buyer's call (400 \`placed_by_rep_not_accepted\`): there the gateway names the rep who opened a handed-over session, and the order takes it from there. The name and the ERP number are read from sales-reps; a rep that cannot be read leaves the order with the code alone. 1 to 100 printable characters (400 \`invalid_placed_by_rep\`).`)
  .option(`--requested-delivery-date <requested-delivery-date>`, `The calendar day the BUYER asked to be delivered on, as a date and not a moment — a buyer asks for Tuesday, not for Tuesday at 14:03 in a timezone nobody named. It is a wish and nothing here judges it: a date in the past, a weekend or a day inside the lead time is stored as sent, because what is deliverable is the merchant's answer and this app reads neither stock nor carrier calendar. The positions carry their own, and A POSITION'S DATE WINS over this one — this is the proposal for every position that names none. Null on an order that asked for nothing, which is the ordinary case. It was collected in \`user_data.requested_date\` before this column existed and is still echoed there by callers that have not moved over; the column is what is compared, sorted and mapped. 'YYYY-MM-DD'. A value that is not a day that exists is a 400. Omit it and \`user_data.requested_date\` is taken instead, which is where a caller written before this field existed puts it — send the field and that copy is ignored.`)
  .option(`--sender-country <sender-country>`, `The country the goods are sent from, ISO 3166-1 alpha-2 (DE). It decides what the frozen address lines print in capitals: a destination's capitalised fields when the order goes abroad, none at home. Omit it and the request's market counts when its code is a country's code (de, at); otherwise nothing but the country line is in capitals. Used to print, never stored. Anything that is not a country's code is a 400.`)
  .option(`--shipping <shipping>`, `The shipping arrangement as it was chosen, FROZEN. Two keys are READ at place-time and feed the totals: 'price' becomes shipping_total (the shipping_total field is only the fallback when this is absent) and 'tax_rate' is what shipping is taxed at, because shipping is a Nebenleistung and is taxed too. Everything else — the carrier product, the delivery window, the pickup point — is stored untouched and belongs to the shipping app.`)
  .option(`--shipping-address <shipping-address>`, `The delivery address, FROZEN at place-time with \`formatted\` — the lines on the label of every shipment of this order — and held to the platform address type like the billing address. Null on an order that is never delivered (a service, a digital item, a collection).`)
  .option(`--shipping-total <shipping-total>`, `NET shipping cost, taken from shipping.price or, when the snapshot carries no price, from the request's shipping_total. In \`currency\`. This is the price BEFORE any promotion reduced it; the reduction is a row in the discount components. Only read when the shipping snapshot carries no 'price'. Below zero is a 400, and so is a 'shipping.price' below zero or a 'shipping.tax_rate' outside 0–100.`, parseNumber)
  .option(`--source-synced-at <source-synced-at>`, `When this order was last confirmed against its source. What a delta run asks for changes since, and what tells an operator that a feed has gone quiet — an edit made here does not touch it, because it says when the SOURCE was last seen, not when the row changed. Null for a order no source owns.`)
  .option(`--surcharges <surcharges>`, `What the promotions ADDED to this order, one entry per surcharge, each with its own tax rate (RAD-706). Added to tax_total and grand_total and kept as surcharge_total; never part of subtotal or discount_total. At most 200 entries. Omitted or null places the order with none, every total exactly as before.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .option(`--charges <charges>`, `What installed apps charged for this purchase, one entry per charge and tax rate, as the cart stored them (RAD-717). Booked ones are added to tax_total and grand_total and kept as charge_total; the rest are stated as charge_shown_total and part of no total. Every one is stored as a step, so the order snapshot an ERP export reads carries each charge and whether the ERP calculates it. At most 500 entries. Omitted or null places the order with none, every total exactly as before.`)
  .option(`--checkout <checkout>`, `Only on an order POST /orders/checkout/prepare answered, and then exactly as it was answered: it names the purchase, so that one purchase becomes one order whichever way it is placed, and says what the order keeps of its calculation. The order is then placed with the line totals it was prepared with, its promotions are spent on it, and a repeated call answers the order that exists with 200. A buyer's own call that carries it is 400 'server_owned_field', and one that cannot be read a 400 naming the field. Omitted or null is an ordinary placement.`)
  .option(`--source-data <source-data>`, `What the source said about this row, kept as it said it: \`{"system": …, "etag": …, "raw": {…}}\`. The \`etag\` is what a write-back has to send back in \`If-Match\`, and there is nowhere else to keep it between two runs. \`raw\` holds the source fields this app does not model, so they survive a round trip instead of being lost on the first edit. Nothing here reads it, and no transition clears it.`)
  .option(`--user-data <user-data>`, `Free-form data belonging to the ORDERING side — carried through from the storefront or the cart and handed back untouched. One of the few fields PUT /orders/{id} may still change. One key of it is read: \`requested_date\`, which is where the wanted delivery date was collected before it had a column, and which is taken as the date only when \`requested_delivery_date\` names none. The blob itself is never rewritten by that reading.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { items, attribution, billingAddress, buyer, cartId, channelId, contactId, currency, customerOrderNumber, discounts, externalId, externalRefs, grandTotal, metadata, organizationId, payment, placedByRep, requestedDeliveryDate, senderCountry, shipping, shippingAddress, shippingTotal, sourceSyncedAt, surcharges, idempotencyKey, charges, checkout, sourceData, userData } = await promptForMissing(
          _options,
          placeSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/place";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (attribution !== undefined) {
          _payload["attribution"] = resolveBodyParam(attribution);
        }
        if (billingAddress !== undefined) {
          _payload["billing_address"] = resolveBodyParam(billingAddress);
        }
        if (buyer !== undefined) {
          _payload["buyer"] = resolveBodyParam(buyer);
        }
        if (cartId !== undefined) {
          _payload["cart_id"] = cartId;
        }
        if (channelId !== undefined) {
          _payload["channel_id"] = channelId;
        }
        if (charges !== undefined) {
          _payload["charges"] = resolveBodyParam(charges);
        }
        if (checkout !== undefined) {
          _payload["checkout"] = resolveBodyParam(checkout);
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (currency !== undefined) {
          _payload["currency"] = currency;
        }
        if (customerOrderNumber !== undefined) {
          _payload["customer_order_number"] = customerOrderNumber;
        }
        if (discounts !== undefined) {
          _payload["discounts"] = resolveBodyParam(discounts);
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (grandTotal !== undefined) {
          _payload["grand_total"] = grandTotal;
        }
        if (items !== undefined) {
          _payload["items"] = resolveBodyParam(items);
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (payment !== undefined) {
          _payload["payment"] = resolveBodyParam(payment);
        }
        if (placedByRep !== undefined) {
          _payload["placed_by_rep"] = placedByRep;
        }
        if (requestedDeliveryDate !== undefined) {
          _payload["requested_delivery_date"] = requestedDeliveryDate;
        }
        if (senderCountry !== undefined) {
          _payload["sender_country"] = senderCountry;
        }
        if (shipping !== undefined) {
          _payload["shipping"] = resolveBodyParam(shipping);
        }
        if (shippingAddress !== undefined) {
          _payload["shipping_address"] = resolveBodyParam(shippingAddress);
        }
        if (shippingTotal !== undefined) {
          _payload["shipping_total"] = shippingTotal;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (surcharges !== undefined) {
          _payload["surcharges"] = resolveBodyParam(surcharges);
        }
        if (userData !== undefined) {
          _payload["user_data"] = resolveBodyParam(userData);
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
registerPromptSpecs(orders.commands.at(-1)!, placeSpecs, { method: "post" });
const reportsCustomerRollupSpecs: PromptSpec[] = [
  { key: "asOf", option: "--as-of <as-of>", name: "as_of", description: "Anchor for the rolling windows (default now). Pin it and send it back on every call of a loop, otherwise the windows drift by the duration of the loop.", type: "string", required: false },
  { key: "contactIds", option: "--contact-ids [contact-ids...]", name: "contact_ids", description: "Roll up the private orders of exactly these people: their orders that carry no organization_id. An order booked on a company stays that company's and is not counted here. The rows come back in `contacts`, keyed by contact_id, and `items` is empty. At most 200, and never together with organization_ids (400). Paged and resumed with `cursor` like the other forms.", type: "array", required: false },
  { key: "cursor", option: "--cursor <cursor>", name: "cursor", description: "Continue an unfinished scan: the exact value the previous call returned, which is the id of the last order it read. Do not construct one — it is a resume point, not an offset. Omit it on the first call. It is honoured in BOTH call shapes, organization_ids included: send the whole batch again alongside it whenever `done` came back false, or the part of the batch after the cursor is simply never read.", type: "string", required: false },
  { key: "organizationIds", option: "--organization-ids [organization-ids...]", name: "organization_ids", description: "Roll up exactly these organizations and no others — at most 200, because the ids travel to the data plane as one in.() filter. Naming them does NOT make the answer complete by itself: the scan is the same paged, time-budgeted loop either way, so a batch with more orders than one page can still stop early with `done: false` and a cursor. Small batches finish in one call, which is the normal case, but check `done` rather than assume it. Omitted = scan every order and answer for every organization that appears on one.", type: "array", required: false },
  { key: "statuses", option: "--statuses [statuses...]", name: "statuses", description: "Which lifecycle statuses count as revenue. Defaults to placed, in_fulfillment and completed: a pending order was never placed, and a cancelled one is not revenue. Widening this is how a merchant who books on approval gets their own definition of the same numbers.", type: "array", required: false, enum: ["pending","placed","in_fulfillment","completed","cancelled"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`reports-customer-rollup`)
  .description(`What each company has bought, as numbers another app can keep: order count, lifetime revenue, first and last order date, and the same count and revenue over the last 30, 90 and 365 days. This is what a customer segment like "bought for more than 100k last year" is built on, and the customers app materialises it into a local projection its segment rules query. It answers about ORGANIZATIONS — a private or guest order carries none and is counted in orders_without_organization rather than attributed to anybody — unless the caller names contact_ids, which answers the same figures per private buyer over their orders without an organization (a guest order without a contact stays unattributed). It converts nothing, so an organization that ordered in two currencies gets both listed and one summed number to read with care. Revenue lives in orders, customer segments live in the customers app, and the two may not join (ADR-0055: no cross-app FK, grant or view). This capability is the hand-over. Every number is additive (count/sum/min/max) so partial answers merge; the average order value is deliberately not returned — it is revenue_total / order_count over the merged parts. Windows are anchored at as_of, which is echoed back so a loop measures one consistent picture.`)
  .option(`--as-of <as-of>`, `Anchor for the rolling windows (default now). Pin it and send it back on every call of a loop, otherwise the windows drift by the duration of the loop.`)
  .option(`--contact-ids [contact-ids...]`, `Roll up the private orders of exactly these people: their orders that carry no organization_id. An order booked on a company stays that company's and is not counted here. The rows come back in \`contacts\`, keyed by contact_id, and \`items\` is empty. At most 200, and never together with organization_ids (400). Paged and resumed with \`cursor\` like the other forms.`)
  .option(`--cursor <cursor>`, `Continue an unfinished scan: the exact value the previous call returned, which is the id of the last order it read. Do not construct one — it is a resume point, not an offset. Omit it on the first call. It is honoured in BOTH call shapes, organization_ids included: send the whole batch again alongside it whenever \`done\` came back false, or the part of the batch after the cursor is simply never read.`)
  .option(`--organization-ids [organization-ids...]`, `Roll up exactly these organizations and no others — at most 200, because the ids travel to the data plane as one in.() filter. Naming them does NOT make the answer complete by itself: the scan is the same paged, time-budgeted loop either way, so a batch with more orders than one page can still stop early with \`done: false\` and a cursor. Small batches finish in one call, which is the normal case, but check \`done\` rather than assume it. Omitted = scan every order and answer for every organization that appears on one.`)
  .option(`--statuses [statuses...]`, `Which lifecycle statuses count as revenue. Defaults to placed, in_fulfillment and completed: a pending order was never placed, and a cancelled one is not revenue. Widening this is how a merchant who books on approval gets their own definition of the same numbers.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { asOf, contactIds, cursor, organizationIds, statuses, idempotencyKey } = await promptForMissing(
          _options,
          reportsCustomerRollupSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/reports\/customer-rollup";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (asOf !== undefined) {
          _payload["as_of"] = asOf;
        }
        if (contactIds !== undefined) {
          _payload["contact_ids"] = contactIds;
        }
        if (cursor !== undefined) {
          _payload["cursor"] = cursor;
        }
        if (organizationIds !== undefined) {
          _payload["organization_ids"] = organizationIds;
        }
        if (statuses !== undefined) {
          _payload["statuses"] = statuses;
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
registerPromptSpecs(orders.commands.at(-1)!, reportsCustomerRollupSpecs, { method: "post" });
const returnReasonsListSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Filter to rows whose `id` is exactly this value. Primary key of the reason. The {id} segment of the item route; `code` is what a return stores.", type: "string", required: false },
  { key: "code", option: "--code <code>", name: "code", description: "Look one reason up by the code a return carries. Exact match, and the way to turn a `reason_code` off a return into the row that titles it. The stable identifier a return carries in `reason_code`, and the one thing about a reason that is not a label: lowercase, starting with a letter, with digits, '-' and '_' after it. It is what a report groups by and what an ERP mapping keys on, so it is fixed once created — the title is what a merchant renames.", type: "string", required: false },
  { key: "title", option: "--title <title>", name: "title", description: "Filter to rows whose `title` is exactly this value. What an operator reads in the picker, in the tenant's own words. Renaming it rewrites no return, because a return stores the code.", type: "string", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "Filter to rows whose `description` is exactly this value. One sentence on when to pick this reason, for whoever is choosing between two that sound alike. Null where nobody wrote one.", type: "string", required: false },
  { key: "isDefault", option: "--is-default <is-default>", name: "is_default", description: "Filter to the one reason a picker preselects. Exactly one row of a tenant carries it. Exactly one reason of the tenant carries this: the one a picker preselects. It is NOT a fallback — `order_returns.reason_code` is nullable and a return registered without a code carries none, deliberately, because a default of 'Damaged in transit' would label returns that were never damaged. The seeded flag sits on 'other' for that reason. The set repairs itself on read when no row holds it.", type: "boolean", required: false },
  { key: "tone", option: "--tone <tone>", name: "tone", description: "Filter to rows whose `tone` is exactly this value. The semantic badge colour a client renders this reason in — the same five tones every vocabulary of this platform uses. The client owns what each tone looks like.", type: "string", required: false, enum: ["neutral","info","success","warning","danger"] },
  { key: "position", option: "--position <position>", name: "position", description: "Filter to rows whose `position` is exactly this value. Where the reason sits in the picker, ascending. Ties fall back to whatever the database returns, so a merchant who cares about the order gives every row its own number.", type: "integer", required: false },
  { key: "isSystem", option: "--is-system <is-system>", name: "is_system", description: "Filter to rows whose `is_system` is exactly this value. True for a reason the app seeded, and it means only 'we put it there' — not that it is protected. A merchant may rename, re-tone and reorder a seeded reason like any other; nothing here branches on this flag.", type: "boolean", required: false },
  { key: "active", option: "--active <active>", name: "active", description: "Filter to rows whose `active` is exactly this value. Whether a NEW return may be registered under this reason. True by default. An inactive reason is refused on registration with 409 'return_reason_inactive'; it stays in the set and in every read, so returns that already carry its code keep it and its title still resolves. Seeding never switches a reason back on.", type: "boolean", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the reason was created — the seed writes the nine standard ones on install.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the reason last changed.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200). A larger value is clamped to 200 rather than refused.", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending, the direction is lower case, and the column has to exist — the value reaches the data plane verbatim and anything else is a 400.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
orders
  .command(`return-reasons-list`)
  .description(`The reasons a merchant takes goods back under, in their own words and in the order a picker should offer them — what a returns dialog fills its reason select from, and what turns the \`reason_code\` on a return into a title somebody can read. It is the one vocabulary of this app the MERCHANT keeps rather than the database: why a customer sent something back differs per trade, so it is a table and a merchant gets their own without a release of this app. The set is served whole and seeds itself: a tenant that has never read it is given the nine standard reasons on the way, so this route never answers an empty select. Exactly one row carries \`is_default\` — the reason a picker preselects, repaired on read if nothing holds it — and it is deliberately 'other' rather than a real reason, because \`order_returns.reason_code\` is nullable and nothing here falls back to the flag. Every parameter below is an exact match on the column it names, and a key that names no column is 400 unknown_filter; limit, offset and order ('column.asc' | 'column.desc') page and sort it. The jsonb columns \`labels\` and \`descriptions\` are not offered, because the data plane answers 400 for anything that is not a whole JSON document. Adding, renaming and retiring a reason has no address here yet.`)
  .option(`--id <id>`, `Filter to rows whose \`id\` is exactly this value. Primary key of the reason. The {id} segment of the item route; \`code\` is what a return stores.`)
  .option(`--code <code>`, `Look one reason up by the code a return carries. Exact match, and the way to turn a \`reason_code\` off a return into the row that titles it. The stable identifier a return carries in \`reason_code\`, and the one thing about a reason that is not a label: lowercase, starting with a letter, with digits, '-' and '_' after it. It is what a report groups by and what an ERP mapping keys on, so it is fixed once created — the title is what a merchant renames.`)
  .option(`--title <title>`, `Filter to rows whose \`title\` is exactly this value. What an operator reads in the picker, in the tenant's own words. Renaming it rewrites no return, because a return stores the code.`)
  .option(`--description <description>`, `Filter to rows whose \`description\` is exactly this value. One sentence on when to pick this reason, for whoever is choosing between two that sound alike. Null where nobody wrote one.`)
  .option(
    `--is-default [value]`,
    `Filter to the one reason a picker preselects. Exactly one row of a tenant carries it. Exactly one reason of the tenant carries this: the one a picker preselects. It is NOT a fallback — \`order_returns.reason_code\` is nullable and a return registered without a code carries none, deliberately, because a default of 'Damaged in transit' would label returns that were never damaged. The seeded flag sits on 'other' for that reason. The set repairs itself on read when no row holds it.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--tone <tone>`, `Filter to rows whose \`tone\` is exactly this value. The semantic badge colour a client renders this reason in — the same five tones every vocabulary of this platform uses. The client owns what each tone looks like.`)
  .option(`--position <position>`, `Filter to rows whose \`position\` is exactly this value. Where the reason sits in the picker, ascending. Ties fall back to whatever the database returns, so a merchant who cares about the order gives every row its own number.`, parseInteger)
  .option(
    `--is-system [value]`,
    `Filter to rows whose \`is_system\` is exactly this value. True for a reason the app seeded, and it means only 'we put it there' — not that it is protected. A merchant may rename, re-tone and reorder a seeded reason like any other; nothing here branches on this flag.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--active [value]`,
    `Filter to rows whose \`active\` is exactly this value. Whether a NEW return may be registered under this reason. True by default. An inactive reason is refused on registration with 409 'return_reason_inactive'; it stays in the set and in every read, so returns that already carry its code keep it and its title still resolves. Seeding never switches a reason back on.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--created-at <created-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the reason was created — the seed writes the nine standard ones on install.`)
  .option(`--updated-at <updated-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the reason last changed.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200). A larger value is clamped to 200 rather than refused.`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending, the direction is lower case, and the column has to exist — the value reaches the data plane verbatim and anything else is a 400.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, code, title, description, isDefault, tone, position, isSystem, active, createdAt, updatedAt, limit, offset, order, filter } = await promptForMissing(
          _options,
          returnReasonsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/return-reasons";
        const _query: QueryPair[] = [];
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (code !== undefined) {
          appendQuery(_query, "code", code, "form", true, false);
        }
        if (title !== undefined) {
          appendQuery(_query, "title", title, "form", true, false);
        }
        if (description !== undefined) {
          appendQuery(_query, "description", description, "form", true, false);
        }
        if (isDefault !== undefined) {
          appendQuery(_query, "is_default", isDefault, "form", true, false);
        }
        if (tone !== undefined) {
          appendQuery(_query, "tone", tone, "form", true, false);
        }
        if (position !== undefined) {
          appendQuery(_query, "position", position, "form", true, false);
        }
        if (isSystem !== undefined) {
          appendQuery(_query, "is_system", isSystem, "form", true, false);
        }
        if (active !== undefined) {
          appendQuery(_query, "active", active, "form", true, false);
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
registerPromptSpecs(orders.commands.at(-1)!, returnReasonsListSpecs, { method: "get" });
const returnReasonsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The return reason id (uuid) — not its code. A code is turned into a row through GET /orders/return-reasons?code=damaged.", type: "string", required: true, resource: { listPath: "/orders/return-reasons", hasLimit: true } },
];
orders
  .command(`return-reasons-get`)
  .description(`One reason with its code, its title, the labels and descriptions per locale and the badge tone a client renders it in. Reach for it when you hold the id — from the list, or off a Cockpit row. Addressed by uuid and not by code: a \`reason_code\` read off a return becomes a row through GET /orders/return-reasons?code=… . Unlike the list this route does NOT seed, because an id can only have come from a set that was already read.`)
  .option(`--id <id>`, `The return reason id (uuid) — not its code. A code is turned into a row through GET /orders/return-reasons?code=damaged.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          returnReasonsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/return-reasons\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(orders.commands.at(-1)!, returnReasonsGetSpecs, { method: "get" });
const returnsListSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Filter to rows whose `id` is exactly this value. Primary key of the return. The {rid} segment of the return routes.", type: "string", required: false },
  { key: "orderId", option: "--order-id <order-id>", name: "order_id", description: "Filter to rows whose `order_id` is exactly this value. The order the goods are coming back from. A return of another order is a 404 on these routes, not a cross-order write.", type: "string", required: false },
  { key: "number", option: "--number <number>", name: "number", description: "Filter to rows whose `number` is exactly this value. The RETURN number — drawn from the tenant's return range, unique per tenant, and a third series alongside orders and delivery notes. What the customer writes on the parcel.", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", description: "Filter to rows whose `status` is exactly this value. Where the return stands: 'registered' = announced, nothing booked; 'received' = the goods are back but not yet settled; 'completed' = settled, and the only transition that books quantity_returned; 'rejected' = refused, nothing booked. The last two are final.", type: "string", required: false, enum: ["registered","received","completed","rejected"] },
  { key: "reasonCode", option: "--reason-code <reason-code>", name: "reason_code", description: "Filter to rows whose `reason_code` is exactly this value. Why the goods are coming back, as a code out of the set THIS TENANT keeps — GET /orders/return-reasons lists them. This is the field a report groups by; `reason` beside it is the sentence somebody wrote about this one return, and the two are separate because 'Damaged', 'damaged' and 'arrived broken' were one reason counted three times. Null on a return registered without one, which is allowed. There is no foreign key behind it: the registration refuses a code the tenant does not keep, and a code retired afterwards leaves the return carrying it rather than breaking it.", type: "string", required: false },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Filter to rows whose `reason` is exactly this value. Why the goods are coming back, free text as the customer or the desk stated it — the sentence beside the code, not a replacement for it. Also what /reject stores when it is given no resolution out of the published set.", type: "string", required: false },
  { key: "registeredAt", option: "--registered-at <registered-at>", name: "registered_at", description: "One bound in the data plane's own grammar — `gte.2026-10-01T00:00:00Z` (also gt., lt., lte.) — or an exact moment. The bound is an ISO 8601 moment WITH its offset (Z or ±hh:mm), or a calendar day read as UTC midnight; anything else is 400 invalid_value. One bound per column: sending the key twice is 400 invalid_value rather than a window, and an operator on any other column is 400 unsupported_filter_operator. When the return was announced. Defaults to now.", type: "string", required: false },
  { key: "receivedAt", option: "--received-at <received-at>", name: "received_at", description: "One bound in the data plane's own grammar — `gte.2026-10-01T00:00:00Z` (also gt., lt., lte.) — or an exact moment. The bound is an ISO 8601 moment WITH its offset (Z or ±hh:mm), or a calendar day read as UTC midnight; anything else is 400 invalid_value. One bound per column: sending the key twice is 400 invalid_value rather than a window, and an operator on any other column is 400 unsupported_filter_operator. When the goods physically arrived back. Null until POST …/receive — and null forever on a return that was completed straight out of registered, which is allowed.", type: "string", required: false },
  { key: "completedAt", option: "--completed-at <completed-at>", name: "completed_at", description: "Bound it to find what SETTLED in a period: `completed_at=gte.<last run>` is the sweep. One bound in the data plane's own grammar — `gte.2026-10-01T00:00:00Z` (also gt., lt., lte.) — or an exact moment. The bound is an ISO 8601 moment WITH its offset (Z or ±hh:mm), or a calendar day read as UTC midnight; anything else is 400 invalid_value. One bound per column: sending the key twice is 400 invalid_value rather than a window, and an operator on any other column is 400 unsupported_filter_operator. When the return was settled, stamped by the SERVER. Never taken from the body: a client clock records when a client thinks it acted, not when the goods were booked.", type: "string", required: false },
  { key: "rejectedAt", option: "--rejected-at <rejected-at>", name: "rejected_at", description: "One bound in the data plane's own grammar — `gte.2026-10-01T00:00:00Z` (also gt., lt., lte.) — or an exact moment. The bound is an ISO 8601 moment WITH its offset (Z or ±hh:mm), or a calendar day read as UTC midnight; anything else is 400 invalid_value. One bound per column: sending the key twice is 400 invalid_value rather than a window, and an operator on any other column is 400 unsupported_filter_operator. When the return was refused. Null unless it was.", type: "string", required: false },
  { key: "resolution", option: "--resolution <resolution>", name: "resolution", description: "Filter to rows whose `resolution` is exactly this value. How it ended, in one of the words this app publishes — the settlement words on a completion (refund, partial_refund, replacement, repair, store_credit), the refusal words on a rejection (wear_and_tear, not_returnable); GET /orders/vocabularies/return-resolutions carries both sets with the stage that accepts each. The column carries no database constraint; the ROUTES enforce the set, which is what stopped a client settling returns with a word nobody else knew. On a rejection that named no resolution, the free-text reason is stored here instead — which is the one case a value outside the two sets appears.", type: "string", required: false },
  { key: "refundMode", option: "--refund-mode <refund-mode>", name: "refund_mode", description: "Filter to rows whose `refund_mode` is exactly this value. How the money was decided: 'proportional' — the buyer gets back the share of what THEY paid, discount and all, which is what this app computes; 'recomputed' — the merchant re-decided what the kept goods are worth and sent the figures with the call. The second exists because \"buy three pay two\" with one piece returned is a judgement about the offer, and that judgement is the promotions app's, not this one's.", type: "string", required: false, enum: ["proportional","recomputed"] },
  { key: "refundTotal", option: "--refund-total <refund-total>", name: "refund_total", description: "Filter to rows whose `refund_total` is exactly this value. What is owed back, in the order currency. Computed from what the buyer actually paid for the returned quantities — line_total_discounted, not line_total, because refunding a share of the list price on a discounted order hands the buyer money the promotion already took off. This app states the figure; it moves no money.", type: "number", required: false },
  { key: "discountReturned", option: "--discount-returned <discount-returned>", name: "discount_returned", description: "Filter to rows whose `discount_returned` is exactly this value. How much of the order's discount went back with these goods, included in refund_total rather than added to it. Stated on its own because an ERP reconciling a promotion's cost needs to know what was given back as well as what was given.", type: "number", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "Filter to rows whose `external_id` is exactly this value. The key this return case has in the system that owns it — an ERP return order, an RMA portal's case handle. `number` beside it is the return number the customer writes on the parcel; this is what a write-back addresses. Unique per tenant where set. Null for a return registered here.", type: "string", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "One bound in the data plane's own grammar — `gte.2026-10-01T00:00:00Z` (also gt., lt., lte.) — or an exact moment. The bound is an ISO 8601 moment WITH its offset (Z or ±hh:mm), or a calendar day read as UTC midnight; anything else is 400 invalid_value. One bound per column: sending the key twice is 400 invalid_value rather than a window, and an operator on any other column is 400 unsupported_filter_operator. When this return was last confirmed against its source. What a delta run asks for changes since, and what tells an operator that a feed has gone quiet — an edit made here does not touch it, because it says when the SOURCE was last seen, not when the row changed. Null for a return no source owns.", type: "string", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "One bound in the data plane's own grammar — `gte.2026-10-01T00:00:00Z` (also gt., lt., lte.) — or an exact moment. The bound is an ISO 8601 moment WITH its offset (Z or ±hh:mm), or a calendar day read as UTC midnight; anything else is 400 invalid_value. One bound per column: sending the key twice is 400 invalid_value rather than a window, and an operator on any other column is 400 unsupported_filter_operator. When the return row was written.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "One bound in the data plane's own grammar — `gte.2026-10-01T00:00:00Z` (also gt., lt., lte.) — or an exact moment. The bound is an ISO 8601 moment WITH its offset (Z or ±hh:mm), or a calendar day read as UTC midnight; anything else is 400 invalid_value. One bound per column: sending the key twice is 400 invalid_value rather than a window, and an operator on any other column is 400 unsupported_filter_operator. When the return last changed — each of its transitions writes it.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "Filter to rows whose `organization_id` is exactly this value. The buyer's organization, copied from the order when the return is registered. Null on returns registered before it was recorded.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200). A larger value is clamped to 200 rather than refused.", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending, the direction is lower case, and the column has to exist — the value reaches the data plane verbatim and anything else is a 400.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
orders
  .command(`returns-list`)
  .description(`Every return of this tenant, whichever order it belongs to, oldest first — in every state, settled and rejected ones included. The read a nightly sweep makes: settling a return writes the return and the order's positions but never the order row, so an order's \`updated_at\` does not move and a sweep over orders cannot see it. Ask \`?status=completed&completed_at=gte.<last run>&order=completed_at.asc\` instead, and each row names its \`order_id\`, the \`positions\` that came back, the \`resolution\`, the \`refund_mode\` and the \`refund_total\`. Every timestamp column takes one bound (gt., gte., lt., lte.); every other parameter is an exact match on the column it names, and a key that names no column is 400 unknown_filter. The jsonb columns are not offered: the data plane answers 400 for anything that is not a whole JSON document. A sweep should start its next window a little before its last one ended: \`completed_at\` is the app's clock at the completion, taken just before the row is written, so a completion can land a moment after a read that already covered its time. Read-only — a return is registered and moved under its own order.`)
  .option(`--id <id>`, `Filter to rows whose \`id\` is exactly this value. Primary key of the return. The {rid} segment of the return routes.`)
  .option(`--order-id <order-id>`, `Filter to rows whose \`order_id\` is exactly this value. The order the goods are coming back from. A return of another order is a 404 on these routes, not a cross-order write.`)
  .option(`--number <number>`, `Filter to rows whose \`number\` is exactly this value. The RETURN number — drawn from the tenant's return range, unique per tenant, and a third series alongside orders and delivery notes. What the customer writes on the parcel.`)
  .option(`--status <status>`, `Filter to rows whose \`status\` is exactly this value. Where the return stands: 'registered' = announced, nothing booked; 'received' = the goods are back but not yet settled; 'completed' = settled, and the only transition that books quantity_returned; 'rejected' = refused, nothing booked. The last two are final.`)
  .option(`--reason-code <reason-code>`, `Filter to rows whose \`reason_code\` is exactly this value. Why the goods are coming back, as a code out of the set THIS TENANT keeps — GET /orders/return-reasons lists them. This is the field a report groups by; \`reason\` beside it is the sentence somebody wrote about this one return, and the two are separate because 'Damaged', 'damaged' and 'arrived broken' were one reason counted three times. Null on a return registered without one, which is allowed. There is no foreign key behind it: the registration refuses a code the tenant does not keep, and a code retired afterwards leaves the return carrying it rather than breaking it.`)
  .option(`--reason <reason>`, `Filter to rows whose \`reason\` is exactly this value. Why the goods are coming back, free text as the customer or the desk stated it — the sentence beside the code, not a replacement for it. Also what /reject stores when it is given no resolution out of the published set.`)
  .option(`--registered-at <registered-at>`, `One bound in the data plane's own grammar — \`gte.2026-10-01T00:00:00Z\` (also gt., lt., lte.) — or an exact moment. The bound is an ISO 8601 moment WITH its offset (Z or ±hh:mm), or a calendar day read as UTC midnight; anything else is 400 invalid_value. One bound per column: sending the key twice is 400 invalid_value rather than a window, and an operator on any other column is 400 unsupported_filter_operator. When the return was announced. Defaults to now.`)
  .option(`--received-at <received-at>`, `One bound in the data plane's own grammar — \`gte.2026-10-01T00:00:00Z\` (also gt., lt., lte.) — or an exact moment. The bound is an ISO 8601 moment WITH its offset (Z or ±hh:mm), or a calendar day read as UTC midnight; anything else is 400 invalid_value. One bound per column: sending the key twice is 400 invalid_value rather than a window, and an operator on any other column is 400 unsupported_filter_operator. When the goods physically arrived back. Null until POST …/receive — and null forever on a return that was completed straight out of registered, which is allowed.`)
  .option(`--completed-at <completed-at>`, `Bound it to find what SETTLED in a period: \`completed_at=gte.<last run>\` is the sweep. One bound in the data plane's own grammar — \`gte.2026-10-01T00:00:00Z\` (also gt., lt., lte.) — or an exact moment. The bound is an ISO 8601 moment WITH its offset (Z or ±hh:mm), or a calendar day read as UTC midnight; anything else is 400 invalid_value. One bound per column: sending the key twice is 400 invalid_value rather than a window, and an operator on any other column is 400 unsupported_filter_operator. When the return was settled, stamped by the SERVER. Never taken from the body: a client clock records when a client thinks it acted, not when the goods were booked.`)
  .option(`--rejected-at <rejected-at>`, `One bound in the data plane's own grammar — \`gte.2026-10-01T00:00:00Z\` (also gt., lt., lte.) — or an exact moment. The bound is an ISO 8601 moment WITH its offset (Z or ±hh:mm), or a calendar day read as UTC midnight; anything else is 400 invalid_value. One bound per column: sending the key twice is 400 invalid_value rather than a window, and an operator on any other column is 400 unsupported_filter_operator. When the return was refused. Null unless it was.`)
  .option(`--resolution <resolution>`, `Filter to rows whose \`resolution\` is exactly this value. How it ended, in one of the words this app publishes — the settlement words on a completion (refund, partial_refund, replacement, repair, store_credit), the refusal words on a rejection (wear_and_tear, not_returnable); GET /orders/vocabularies/return-resolutions carries both sets with the stage that accepts each. The column carries no database constraint; the ROUTES enforce the set, which is what stopped a client settling returns with a word nobody else knew. On a rejection that named no resolution, the free-text reason is stored here instead — which is the one case a value outside the two sets appears.`)
  .option(`--refund-mode <refund-mode>`, `Filter to rows whose \`refund_mode\` is exactly this value. How the money was decided: 'proportional' — the buyer gets back the share of what THEY paid, discount and all, which is what this app computes; 'recomputed' — the merchant re-decided what the kept goods are worth and sent the figures with the call. The second exists because "buy three pay two" with one piece returned is a judgement about the offer, and that judgement is the promotions app's, not this one's.`)
  .option(`--refund-total <refund-total>`, `Filter to rows whose \`refund_total\` is exactly this value. What is owed back, in the order currency. Computed from what the buyer actually paid for the returned quantities — line_total_discounted, not line_total, because refunding a share of the list price on a discounted order hands the buyer money the promotion already took off. This app states the figure; it moves no money.`, parseNumber)
  .option(`--discount-returned <discount-returned>`, `Filter to rows whose \`discount_returned\` is exactly this value. How much of the order's discount went back with these goods, included in refund_total rather than added to it. Stated on its own because an ERP reconciling a promotion's cost needs to know what was given back as well as what was given.`, parseNumber)
  .option(`--external-id <external-id>`, `Filter to rows whose \`external_id\` is exactly this value. The key this return case has in the system that owns it — an ERP return order, an RMA portal's case handle. \`number\` beside it is the return number the customer writes on the parcel; this is what a write-back addresses. Unique per tenant where set. Null for a return registered here.`)
  .option(`--source-synced-at <source-synced-at>`, `One bound in the data plane's own grammar — \`gte.2026-10-01T00:00:00Z\` (also gt., lt., lte.) — or an exact moment. The bound is an ISO 8601 moment WITH its offset (Z or ±hh:mm), or a calendar day read as UTC midnight; anything else is 400 invalid_value. One bound per column: sending the key twice is 400 invalid_value rather than a window, and an operator on any other column is 400 unsupported_filter_operator. When this return was last confirmed against its source. What a delta run asks for changes since, and what tells an operator that a feed has gone quiet — an edit made here does not touch it, because it says when the SOURCE was last seen, not when the row changed. Null for a return no source owns.`)
  .option(`--created-at <created-at>`, `One bound in the data plane's own grammar — \`gte.2026-10-01T00:00:00Z\` (also gt., lt., lte.) — or an exact moment. The bound is an ISO 8601 moment WITH its offset (Z or ±hh:mm), or a calendar day read as UTC midnight; anything else is 400 invalid_value. One bound per column: sending the key twice is 400 invalid_value rather than a window, and an operator on any other column is 400 unsupported_filter_operator. When the return row was written.`)
  .option(`--updated-at <updated-at>`, `One bound in the data plane's own grammar — \`gte.2026-10-01T00:00:00Z\` (also gt., lt., lte.) — or an exact moment. The bound is an ISO 8601 moment WITH its offset (Z or ±hh:mm), or a calendar day read as UTC midnight; anything else is 400 invalid_value. One bound per column: sending the key twice is 400 invalid_value rather than a window, and an operator on any other column is 400 unsupported_filter_operator. When the return last changed — each of its transitions writes it.`)
  .option(`--organization-id <organization-id>`, `Filter to rows whose \`organization_id\` is exactly this value. The buyer's organization, copied from the order when the return is registered. Null on returns registered before it was recorded.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200). A larger value is clamped to 200 rather than refused.`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending, the direction is lower case, and the column has to exist — the value reaches the data plane verbatim and anything else is a 400.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, orderId, number, status, reasonCode, reason, registeredAt, receivedAt, completedAt, rejectedAt, resolution, refundMode, refundTotal, discountReturned, externalId, sourceSyncedAt, createdAt, updatedAt, organizationId, limit, offset, order, filter } = await promptForMissing(
          _options,
          returnsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/returns";
        const _query: QueryPair[] = [];
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (orderId !== undefined) {
          appendQuery(_query, "order_id", orderId, "form", true, false);
        }
        if (number !== undefined) {
          appendQuery(_query, "number", number, "form", true, false);
        }
        if (status !== undefined) {
          appendQuery(_query, "status", status, "form", true, false);
        }
        if (reasonCode !== undefined) {
          appendQuery(_query, "reason_code", reasonCode, "form", true, false);
        }
        if (reason !== undefined) {
          appendQuery(_query, "reason", reason, "form", true, false);
        }
        if (registeredAt !== undefined) {
          appendQuery(_query, "registered_at", registeredAt, "form", true, false);
        }
        if (receivedAt !== undefined) {
          appendQuery(_query, "received_at", receivedAt, "form", true, false);
        }
        if (completedAt !== undefined) {
          appendQuery(_query, "completed_at", completedAt, "form", true, false);
        }
        if (rejectedAt !== undefined) {
          appendQuery(_query, "rejected_at", rejectedAt, "form", true, false);
        }
        if (resolution !== undefined) {
          appendQuery(_query, "resolution", resolution, "form", true, false);
        }
        if (refundMode !== undefined) {
          appendQuery(_query, "refund_mode", refundMode, "form", true, false);
        }
        if (refundTotal !== undefined) {
          appendQuery(_query, "refund_total", refundTotal, "form", true, false);
        }
        if (discountReturned !== undefined) {
          appendQuery(_query, "discount_returned", discountReturned, "form", true, false);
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
        if (organizationId !== undefined) {
          appendQuery(_query, "organization_id", organizationId, "form", true, false);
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
registerPromptSpecs(orders.commands.at(-1)!, returnsListSpecs, { method: "get" });
const savingsSpecs: PromptSpec[] = [
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The company whose orders count. Required unless contact_id is sent.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The person whose orders count. Required unless organization_id is sent; with both, the person's orders for that company.", type: "string", required: false },
  { key: "from", option: "--from <from>", name: "from", description: "Start of the period, inclusive: an ISO 8601 date (its start, UTC) or date-time. Omitted = no lower bound.", type: "string", required: false },
  { key: "to", option: "--to <to>", name: "to", description: "End of the period, exclusive: an ISO 8601 date (its start, UTC) or date-time. Omitted = no upper bound.", type: "string", required: false },
  { key: "reasons", option: "--reasons <reasons>", name: "reasons", description: "Comma-separated compare reasons that count toward `saved`: promotion, customer_price, rrp. Default 'promotion'.", type: "string", required: false },
];
orders
  .command(`savings`)
  .description(`What a company or a person saved with promotions over a period — the figure a customer account dashboard shows as "Gespart mit Aktionen". Two parts, both frozen on the order when it was placed and never recomputed: the compare price on each position (compare_unit_price − unit_price, per piece the buyer kept, so a returned or cancelled piece saves nothing), and what the promotions engine took off the order (its discount_total, less the line discounts of cancelled quantities and the discount every completed return gave back). \`saved\` adds the compare savings of the reasons in \`reasons\` — 'promotion' unless the call names others — to the engine's; every reason is answered on its own in compare_saved either way. Counted are placed, in_fulfillment and completed orders, dated by placed_at (created_at where there is none) and inside the period when from ≤ that moment < to. Nothing is converted: one row per currency. organization_id, contact_id or both name whose orders count. On a buyer's own call the reach is the order list's: a buyer reads the savings on their own orders, an approver (revenexx.orders.approve) the organization's or a colleague's; a contact_id or organization_id that names somebody else is 400 buyer_mismatch. \`complete\` is false when the scan stopped at its time budget — the figures are then a lower bound.`)
  .option(`--organization-id <organization-id>`, `The company whose orders count. Required unless contact_id is sent.`)
  .option(`--contact-id <contact-id>`, `The person whose orders count. Required unless organization_id is sent; with both, the person's orders for that company.`)
  .option(`--from <from>`, `Start of the period, inclusive: an ISO 8601 date (its start, UTC) or date-time. Omitted = no lower bound.`)
  .option(`--to <to>`, `End of the period, exclusive: an ISO 8601 date (its start, UTC) or date-time. Omitted = no upper bound.`)
  .option(`--reasons <reasons>`, `Comma-separated compare reasons that count toward \`saved\`: promotion, customer_price, rrp. Default 'promotion'.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { organizationId, contactId, from, to, reasons } = await promptForMissing(
          _options,
          savingsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/savings";
        const _query: QueryPair[] = [];
        if (organizationId !== undefined) {
          appendQuery(_query, "organization_id", organizationId, "form", true, false);
        }
        if (contactId !== undefined) {
          appendQuery(_query, "contact_id", contactId, "form", true, false);
        }
        if (from !== undefined) {
          appendQuery(_query, "from", from, "form", true, false);
        }
        if (to !== undefined) {
          appendQuery(_query, "to", to, "form", true, false);
        }
        if (reasons !== undefined) {
          appendQuery(_query, "reasons", reasons, "form", true, false);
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
registerPromptSpecs(orders.commands.at(-1)!, savingsSpecs, { method: "get" });
const shipmentsMarkDeliveredSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The shipment id (uuid).", type: "string", required: true },
  { key: "deliveredAt", option: "--delivered-at <delivered-at>", name: "delivered_at", description: "When the parcel arrived, if not now.", type: "string", required: false },
  { key: "note", option: "--note <note>", name: "note", description: "A sentence about the delivery, e.g. who signed for it.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`shipments-mark-delivered`)
  .description(`Where no carrier interface reports delivery, the back office records it: delivery_status becomes 'delivered', delivered_at is the given time or now, delivery_source is 'manual' and the optional note is kept. It books nothing — quantities moved when the shipment was created — and fires no topic; the order's trail records an order.shipment.delivered entry. A shipment already marked delivered answers 422.`)
  .option(`--id <id>`, `The shipment id (uuid).`)
  .option(`--delivered-at <delivered-at>`, `When the parcel arrived, if not now.`)
  .option(`--note <note>`, `A sentence about the delivery, e.g. who signed for it.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, deliveredAt, note, idempotencyKey } = await promptForMissing(
          _options,
          shipmentsMarkDeliveredSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/shipments\/{id}\/mark-delivered".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (deliveredAt !== undefined) {
          _payload["delivered_at"] = deliveredAt;
        }
        if (note !== undefined) {
          _payload["note"] = note;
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
registerPromptSpecs(orders.commands.at(-1)!, shipmentsMarkDeliveredSpecs, { method: "post" });
const vocabulariesListSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
orders
  .command(`vocabularies-list`)
  .description(`Which value sets this app will describe for you, by name — order statuses, payment statuses, fulfillment statuses, item types, return statuses, return resolutions and the names an order's history is written under, among others — so a client can discover them instead of shipping its own copy of five statuses that goes stale one release later. The values themselves are deliberately NOT here: this is the index, and each set is fetched on its own. Most sets are read from a column's CHECK constraint; two have no constraint behind them and are enforced by the routes instead — 'return-resolutions' and 'event-names' — and the set itself says which ('source'). Discovery for the vocabulary routes. Names: cancellation-kinds, cancellation-scopes, checkout-steps, comment-visibilities, compare-reasons, delivery-sources, delivery-statuses, discount-applies-to, discount-effect-kinds, discount-placements, discount-sources, discount-value-types, event-names, fulfillment-statuses, item-types, order-cancellation-kinds, payment-statuses, refund-modes, return-reason-tones, return-resolutions, return-statuses, statuses. Fetch one with GET /orders/vocabularies/{name}; a client holding the qualified pair 'orders.<name>' builds that URL from the pair alone. 'title' and 'description' are locale maps wherever somebody wrote the copy and plain strings where the fallback did — read both forms.`)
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
        const _apiPath = "\/orders\/vocabularies";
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
registerPromptSpecs(orders.commands.at(-1)!, vocabulariesListSpecs, { method: "get" });
const vocabulariesGetSpecs: PromptSpec[] = [
  { key: "name", option: "--name <name>", name: "name", description: "The vocabulary name — the part after the dot in the qualified id.", type: "string", required: true, enum: ["cancellation-kinds","cancellation-scopes","checkout-steps","comment-visibilities","compare-reasons","delivery-sources","delivery-statuses","discount-applies-to","discount-effect-kinds","discount-placements","discount-sources","discount-value-types","event-names","fulfillment-statuses","item-types","order-cancellation-kinds","payment-statuses","refund-modes","return-reason-tones","return-resolutions","return-statuses","statuses"], resource: { listPath: "/orders/vocabularies", hasLimit: false } },
];
orders
  .command(`vocabularies-get`)
  .description(`Everything a UI needs to render one of this app's value sets without knowing it: every permitted value, in order, each with a title and description in the locales somebody wrote and a badge tone to colour it. Fetch it once and a status filter, a status badge and a resolution picker all stay correct through a lifecycle change, because the set served IS the set enforced. It answers about values, not about rows — nothing here says how many orders are in a status. The values are read out of the column's CHECK constraint, so the served set IS the enforced set and the two cannot drift — a value added to the constraint appears here even before anyone labels it, titled from its own key. Values come back in constraint order, which is lifecycle order for a status, and 'final' marks the values that END the lifecycle (completed, cancelled) so a client can ask "is this order still open?" instead of matching names it guessed. Every set is exhaustive ('closed' is always true); 'source' says who enforces it — 'schema' for a CHECK constraint, 'app' for 'return-resolutions' and 'event-names', whose columns carry none and whose words the routes enforce instead. The values of 'return-resolutions' additionally carry 'stage' (complete | reject): the transition that accepts them. 'title' and 'description' are locale maps where the copy was written and plain strings where the key-derived fallback answered, on the vocabulary and on every value alike. Names: cancellation-kinds, cancellation-scopes, checkout-steps, comment-visibilities, compare-reasons, delivery-sources, delivery-statuses, discount-applies-to, discount-effect-kinds, discount-placements, discount-sources, discount-value-types, event-names, fulfillment-statuses, item-types, order-cancellation-kinds, payment-statuses, refund-modes, return-reason-tones, return-resolutions, return-statuses, statuses.`)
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
        const _apiPath = "\/orders\/vocabularies\/{name}".replace("{name}", encodeURIComponent(simpleValue(name, false, false)));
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
registerPromptSpecs(orders.commands.at(-1)!, vocabulariesGetSpecs, { method: "get" });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
];
orders
  .command(`get`)
  .description(`The single source of order information, and what an order detail screen is built from: the order row plus its positions, its shipments with the shipment_items each one booked, its returns and its cancellations — one call, no assembling five lists. A cancellation's and a return's 'positions' are ARRAYS of {order_item_id, quantity}; a return's entries additionally carry 'restock'. Two things it does not carry: the comments and the event trail, which are their own paginated routes because both grow without bound. Addressed by uuid — an order number goes through GET /orders?number=… first. The fields currency, grand_total, contact_id and status and the five statuses are read by other apps (payments checks a payment against them) and are stable from 1.0. A SALES USER (a caller the rep portal or the Sales Companion asserts) is answered only the orders of the organizations in the data scope of revenexx.orders.read, as the gateway states it — their own customers, their team's or all: any other order is absent from a list and its total, and a 404 at its address.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(orders.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
  { key: "billingAddress", option: "--billing-address <billing-address>", name: "billing_address", description: "The invoice address, FROZEN at place-time with `formatted`, the lines it prints as, and the `source_address_id` the caller copied it from. Held to the platform address type on every write (400 naming the field otherwise); the old flat shape (street, zip, city, country) and the storefront's camelCase one are accepted and stored as the type. A read also answers the old flat keys beside the type, derived and never stored, until every client has moved. Changing the customer's address afterwards does not change what this order was billed to. Replaced wholesale — send the whole address, not a patch of it.", type: "object", required: false },
  { key: "buyer", option: "--buyer <buyer>", name: "buyer", description: "The ordering party as it was at place-time, FROZEN: a copy, not a reference, so the order still reads correctly after the customer record is renamed, merged or deleted. The caller decides what goes in; this app stores it and reads nothing out of it. Replaced wholesale — send the whole snapshot, not a patch of it.", type: "object", required: false },
  { key: "customerOrderNumber", option: "--customer-order-number <customer-order-number>", name: "customer_order_number", description: "The BUYER's own reference — their purchase-order number. Free text, not unique, never generated here: it exists so the paperwork can carry the number the buyer's accounts payable will look for. One of the few fields PUT /orders/{id} may still change.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The key this order has in the system that OWNS it — the ERP's own handle on the sales order, which is what a write-back addresses. Distinct from `external_ref`, which is the readable ORDER NUMBER that system quotes at a human, and from `number`, which is the one this app issued. Unique per tenant where set, so a retried import that sends the same key again is refused rather than founding a second order. Null for an order the shop owns. Replaced wholesale, and null disowns the order — no source then answers for it. Moving it to a key another order of this tenant holds is a 409.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this order, keyed by system name — a second ERP, a procurement platform, a portal. `external_id` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document, so look the row up by `external_id` and read this off the answer. Replaced wholesale — send the whole map, not the one system that changed.", type: "object", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form data belonging to the INTEGRATION side — an ERP's own bookkeeping about this order. Stored and returned untouched; nothing here reads it. Replaced wholesale.", type: "object", required: false },
  { key: "requestedDeliveryDate", option: "--requested-delivery-date <requested-delivery-date>", name: "requested_delivery_date", description: "The calendar day the BUYER asked to be delivered on, as a date and not a moment — a buyer asks for Tuesday, not for Tuesday at 14:03 in a timezone nobody named. It is a wish and nothing here judges it: a date in the past, a weekend or a day inside the lead time is stored as sent, because what is deliverable is the merchant's answer and this app reads neither stock nor carrier calendar. The positions carry their own, and A POSITION'S DATE WINS over this one — this is the proposal for every position that names none. Null on an order that asked for nothing, which is the ordinary case. It was collected in `user_data.requested_date` before this column existed and is still echoed there by callers that have not moved over; the column is what is compared, sorted and mapped. The buyer rang up and asked for a different day. 'YYYY-MM-DD', and null withdraws the request entirely. It moves the ORDER's date only — a position that named its own keeps it, because the line wins. It is not held to any lead time here: a date the merchant cannot serve is a conversation, not a 400.", type: "string", required: false },
  { key: "senderCountry", option: "--sender-country <sender-country>", name: "sender_country", description: "The country the goods are sent from, ISO 3166-1 alpha-2 (DE). It decides what the frozen address lines print in capitals: a destination's capitalised fields when the order goes abroad, none at home. Omit it and the request's market counts when its code is a country's code (de, at); otherwise nothing but the country line is in capitals. Used to print, never stored. Read only when an address is corrected on a placed order, and not one of the modifiable columns. Anything that is not a country's code is a 400.", type: "string", required: false },
  { key: "shippingAddress", option: "--shipping-address <shipping-address>", name: "shipping_address", description: "The delivery address, FROZEN at place-time with `formatted` — the lines on the label of every shipment of this order — and held to the platform address type like the billing address. Null on an order that is never delivered (a service, a digital item, a collection). Replaced wholesale. This is the one correction that actually matters after placement: the label of every shipment still to go out is printed from it.", type: "object", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this order was last confirmed against its source. What a delta run asks for changes since, and what tells an operator that a feed has gone quiet — an edit made here does not touch it, because it says when the SOURCE was last seen, not when the row changed. Null for a order no source owns. This is where a delta run stamps the run it confirmed the order in.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said about this row, kept as it said it: `{\"system\": …, \"etag\": …, \"raw\": {…}}`. The `etag` is what a write-back has to send back in `If-Match`, and there is nowhere else to keep it between two runs. `raw` holds the source fields this app does not model, so they survive a round trip instead of being lost on the first edit. Nothing here reads it, and no transition clears it. Replaced wholesale, which is how a fresh ETag arrives: send what the source said THIS time, not a patch of what it said last time.", type: "object", required: false },
  { key: "userData", option: "--user-data <user-data>", name: "user_data", description: "Free-form data belonging to the ORDERING side — carried through from the storefront or the cart and handed back untouched. One of the few fields PUT /orders/{id} may still change. One key of it is read: `requested_date`, which is where the wanted delivery date was collected before it had a column, and which is taken as the date only when `requested_delivery_date` names none. The blob itself is never rewritten by that reading. Replaced wholesale — the `requested_date` key included, so a body that rewrites this blob without it drops that echo. The typed column is unaffected either way.", type: "object", required: false },
];
orders
  .command(`update`)
  .description(`The narrow correction window a service desk needs: the customer gave the wrong delivery address, the buyer's name is misspelled, their purchase-order number was missing. Ten columns and no others — customer_order_number, buyer, billing_address, shipping_address, user_data, metadata, and the four that say where the order came from (external_id, external_refs, source_synced_at, source_data) — and each is REPLACED whole, not merged, so send the entire address rather than the one line that changed. The last four are the only ones a delta run needs, and this is the only address that refreshes them without moving the order: a new ETag and a new confirmation time arrive here. It moves nothing: status, payment_status, fulfillment_status and the quantities belong to the action routes, and a body carrying them is accepted with those keys quietly dropped — except created_at, which is the server's and answers 400 server_owned_field when it differs from the stored one. Any updated_at is dropped: the server stamps it. The window closes when the fulfilling system acknowledges the order, because from then on the ERP holds the copy that ships — unless the tenant set allow_modification_after_acknowledge. Every accepted change writes an order.updated event naming the columns it touched.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .option(`--billing-address <billing-address>`, `The invoice address, FROZEN at place-time with \`formatted\`, the lines it prints as, and the \`source_address_id\` the caller copied it from. Held to the platform address type on every write (400 naming the field otherwise); the old flat shape (street, zip, city, country) and the storefront's camelCase one are accepted and stored as the type. A read also answers the old flat keys beside the type, derived and never stored, until every client has moved. Changing the customer's address afterwards does not change what this order was billed to. Replaced wholesale — send the whole address, not a patch of it.`)
  .option(`--buyer <buyer>`, `The ordering party as it was at place-time, FROZEN: a copy, not a reference, so the order still reads correctly after the customer record is renamed, merged or deleted. The caller decides what goes in; this app stores it and reads nothing out of it. Replaced wholesale — send the whole snapshot, not a patch of it.`)
  .option(`--customer-order-number <customer-order-number>`, `The BUYER's own reference — their purchase-order number. Free text, not unique, never generated here: it exists so the paperwork can carry the number the buyer's accounts payable will look for. One of the few fields PUT /orders/{id} may still change.`)
  .option(`--external-id <external-id>`, `The key this order has in the system that OWNS it — the ERP's own handle on the sales order, which is what a write-back addresses. Distinct from \`external_ref\`, which is the readable ORDER NUMBER that system quotes at a human, and from \`number\`, which is the one this app issued. Unique per tenant where set, so a retried import that sends the same key again is refused rather than founding a second order. Null for an order the shop owns. Replaced wholesale, and null disowns the order — no source then answers for it. Moving it to a key another order of this tenant holds is a 409.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this order, keyed by system name — a second ERP, a procurement platform, a portal. \`external_id\` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document, so look the row up by \`external_id\` and read this off the answer. Replaced wholesale — send the whole map, not the one system that changed.`)
  .option(`--metadata <metadata>`, `Free-form data belonging to the INTEGRATION side — an ERP's own bookkeeping about this order. Stored and returned untouched; nothing here reads it. Replaced wholesale.`)
  .option(`--requested-delivery-date <requested-delivery-date>`, `The calendar day the BUYER asked to be delivered on, as a date and not a moment — a buyer asks for Tuesday, not for Tuesday at 14:03 in a timezone nobody named. It is a wish and nothing here judges it: a date in the past, a weekend or a day inside the lead time is stored as sent, because what is deliverable is the merchant's answer and this app reads neither stock nor carrier calendar. The positions carry their own, and A POSITION'S DATE WINS over this one — this is the proposal for every position that names none. Null on an order that asked for nothing, which is the ordinary case. It was collected in \`user_data.requested_date\` before this column existed and is still echoed there by callers that have not moved over; the column is what is compared, sorted and mapped. The buyer rang up and asked for a different day. 'YYYY-MM-DD', and null withdraws the request entirely. It moves the ORDER's date only — a position that named its own keeps it, because the line wins. It is not held to any lead time here: a date the merchant cannot serve is a conversation, not a 400.`)
  .option(`--sender-country <sender-country>`, `The country the goods are sent from, ISO 3166-1 alpha-2 (DE). It decides what the frozen address lines print in capitals: a destination's capitalised fields when the order goes abroad, none at home. Omit it and the request's market counts when its code is a country's code (de, at); otherwise nothing but the country line is in capitals. Used to print, never stored. Read only when an address is corrected on a placed order, and not one of the modifiable columns. Anything that is not a country's code is a 400.`)
  .option(`--shipping-address <shipping-address>`, `The delivery address, FROZEN at place-time with \`formatted\` — the lines on the label of every shipment of this order — and held to the platform address type like the billing address. Null on an order that is never delivered (a service, a digital item, a collection). Replaced wholesale. This is the one correction that actually matters after placement: the label of every shipment still to go out is printed from it.`)
  .option(`--source-synced-at <source-synced-at>`, `When this order was last confirmed against its source. What a delta run asks for changes since, and what tells an operator that a feed has gone quiet — an edit made here does not touch it, because it says when the SOURCE was last seen, not when the row changed. Null for a order no source owns. This is where a delta run stamps the run it confirmed the order in.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .option(`--source-data <source-data>`, `What the source said about this row, kept as it said it: \`{"system": …, "etag": …, "raw": {…}}\`. The \`etag\` is what a write-back has to send back in \`If-Match\`, and there is nowhere else to keep it between two runs. \`raw\` holds the source fields this app does not model, so they survive a round trip instead of being lost on the first edit. Nothing here reads it, and no transition clears it. Replaced wholesale, which is how a fresh ETag arrives: send what the source said THIS time, not a patch of what it said last time.`)
  .option(`--user-data <user-data>`, `Free-form data belonging to the ORDERING side — carried through from the storefront or the cart and handed back untouched. One of the few fields PUT /orders/{id} may still change. One key of it is read: \`requested_date\`, which is where the wanted delivery date was collected before it had a column, and which is taken as the date only when \`requested_delivery_date\` names none. The blob itself is never rewritten by that reading. Replaced wholesale — the \`requested_date\` key included, so a body that rewrites this blob without it drops that echo. The typed column is unaffected either way.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, billingAddress, buyer, customerOrderNumber, externalId, externalRefs, metadata, requestedDeliveryDate, senderCountry, shippingAddress, sourceSyncedAt, idempotencyKey, sourceData, userData } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
        if (buyer !== undefined) {
          _payload["buyer"] = resolveBodyParam(buyer);
        }
        if (customerOrderNumber !== undefined) {
          _payload["customer_order_number"] = customerOrderNumber;
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (requestedDeliveryDate !== undefined) {
          _payload["requested_delivery_date"] = requestedDeliveryDate;
        }
        if (senderCountry !== undefined) {
          _payload["sender_country"] = senderCountry;
        }
        if (shippingAddress !== undefined) {
          _payload["shipping_address"] = resolveBodyParam(shippingAddress);
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (userData !== undefined) {
          _payload["user_data"] = resolveBodyParam(userData);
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
registerPromptSpecs(orders.commands.at(-1)!, updateSpecs, { method: "put" });
const acknowledgeSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The key this order has in the system that OWNS it — the ERP's own handle on the sales order, which is what a write-back addresses. Distinct from `external_ref`, which is the readable ORDER NUMBER that system quotes at a human, and from `number`, which is the one this app issued. Unique per tenant where set, so a retried import that sends the same key again is refused rather than founding a second order. Null for an order the shop owns. The key beside the document number, and the one a write-back addresses. Keeps the existing value when omitted; a key another order of this tenant already holds is a 409.", type: "string", required: false },
  { key: "externalRef", option: "--external-ref <external-ref>", name: "external_ref", description: "The FULFILLING system's reference for this order, typically the ERP order number. Written once by POST /orders/{id}/acknowledge and null until an integration acknowledged it. Keeps the existing value when omitted.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this order, keyed by system name — a second ERP, a procurement platform, a portal. `external_id` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document, so look the row up by `external_id` and read this off the answer. Keeps the existing value when omitted.", type: "object", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this order was last confirmed against its source. What a delta run asks for changes since, and what tells an operator that a feed has gone quiet — an edit made here does not touch it, because it says when the SOURCE was last seen, not when the row changed. Null for a order no source owns. Keeps the existing value when omitted — the acknowledgement itself is stamped in acknowledged_at, which is a different fact.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said about this row, kept as it said it: `{\"system\": …, \"etag\": …, \"raw\": {…}}`. The `etag` is what a write-back has to send back in `If-Match`, and there is nowhere else to keep it between two runs. `raw` holds the source fields this app does not model, so they survive a round trip instead of being lost on the first edit. Nothing here reads it, and no transition clears it. Where the ETag of the handover belongs. Keeps the existing value when omitted.", type: "object", required: false },
];
orders
  .command(`acknowledge`)
  .description(`The return channel for whatever fulfils the order. An Integration Studio workflow picks up order.placed, books the order into the ERP, and calls this with what the ERP gave it — the readable order number in external_ref, the ERP's own key in external_id, and the token a later write-back has to hand back in source_data. That is what makes the two systems mutually findable, and an external_id another order of this tenant already holds is a 409 rather than a silent second claim on the same ERP record. It stamps acknowledged_at from the server's clock, and that timestamp is what closes the correction window: PUT /orders/{id} refuses afterwards, because the copy that ships now lives elsewhere. It is a handshake and nothing more — it does not change status, payment_status or fulfillment_status, and it does not ship anything. Once only: a second call is a 422 rather than a silent overwrite of the first system's reference.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .option(`--external-id <external-id>`, `The key this order has in the system that OWNS it — the ERP's own handle on the sales order, which is what a write-back addresses. Distinct from \`external_ref\`, which is the readable ORDER NUMBER that system quotes at a human, and from \`number\`, which is the one this app issued. Unique per tenant where set, so a retried import that sends the same key again is refused rather than founding a second order. Null for an order the shop owns. The key beside the document number, and the one a write-back addresses. Keeps the existing value when omitted; a key another order of this tenant already holds is a 409.`)
  .option(`--external-ref <external-ref>`, `The FULFILLING system's reference for this order, typically the ERP order number. Written once by POST /orders/{id}/acknowledge and null until an integration acknowledged it. Keeps the existing value when omitted.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this order, keyed by system name — a second ERP, a procurement platform, a portal. \`external_id\` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document, so look the row up by \`external_id\` and read this off the answer. Keeps the existing value when omitted.`)
  .option(`--source-synced-at <source-synced-at>`, `When this order was last confirmed against its source. What a delta run asks for changes since, and what tells an operator that a feed has gone quiet — an edit made here does not touch it, because it says when the SOURCE was last seen, not when the row changed. Null for a order no source owns. Keeps the existing value when omitted — the acknowledgement itself is stamped in acknowledged_at, which is a different fact.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .option(`--source-data <source-data>`, `What the source said about this row, kept as it said it: \`{"system": …, "etag": …, "raw": {…}}\`. The \`etag\` is what a write-back has to send back in \`If-Match\`, and there is nowhere else to keep it between two runs. \`raw\` holds the source fields this app does not model, so they survive a round trip instead of being lost on the first edit. Nothing here reads it, and no transition clears it. Where the ETag of the handover belongs. Keeps the existing value when omitted.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, externalId, externalRef, externalRefs, sourceSyncedAt, idempotencyKey, sourceData } = await promptForMissing(
          _options,
          acknowledgeSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}\/acknowledge".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRef !== undefined) {
          _payload["external_ref"] = externalRef;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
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
registerPromptSpecs(orders.commands.at(-1)!, acknowledgeSpecs, { method: "post" });
const approveSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`approve`)
  .description(`The way out of the approval queue: a pending order becomes 'placed', placed_at is stamped now, and order.placed goes onto the bus carrying exactly what a direct placement carries, plus approved_by and the approval_reason (and threshold) the order.requested event named. approved_by is who the platform says is acting — the buyer's contact, or the operator the gateway names — and null for a system calling as itself; there is no body, and one sent is not read. Downstream sees one order.placed per order either way. A retry is safe: when an approval died after placing the order but before it was announced, the retry announces it and answers 200 rather than 422 — the event id is derived from the order, so a second publish is absorbed. Rejecting is POST /orders/{id}/reject. A hold survives approval: it stops fulfilment, not placement. The back office approves any pending order. A buyer's own call needs revenexx.orders.approve, reaches only orders of the buyer's own organization, and never the buyer's own order. There is no amount limit per approver — tiered sign-off is procurement's.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          approveSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}\/approve".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(orders.commands.at(-1)!, approveSpecs, { method: "post" });
const cancelSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
  { key: "cancelledBy", option: "--cancelled-by <cancelled-by>", name: "cancelled_by", description: "Who cancelled, as the caller reported it. The Cockpit writes one of 'customer', 'merchant' or 'support', or the text of cancelled_by_other; an API caller may send any text, and this app does not resolve it against a user directory. On a rejection it is NOT the caller's word but the platform's: the approver's contact id on a buyer's own call, the operator's user id when the gateway names one, otherwise null.", type: "string", required: false },
  { key: "cancelledByOther", option: "--cancelled-by-other <cancelled-by-other>", name: "cancelled_by_other", description: "Who cancelled, in words, when none of the Cockpit's three fits. Filled, it wins over cancelled_by and is stored as written; cancelled_by 'other' without it is a 400.", type: "string", required: false },
  { key: "dryRun", option: "--dry-run <dry-run>", name: "dry_run", description: "True runs every check of the cancellation and answers what it would do, writing nothing: no order, position, cancellation or trail row, no event, and no unfinished cancellation finished. It refuses exactly where the cancellation refuses. Anything but true or false is a 400.", type: "boolean", required: false, default: "false" },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Why it was cancelled, free text. Mandatory when the tenant sets cancel_requires_reason — for those merchants an unexplained cancellation is refused with a 400.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`cancel`)
  .description(`Call the whole order off: every position's full quantity is booked as cancelled, the order moves to 'cancelled', a cancellation record is written with the reason and who gave it, and an order.cancelled event goes onto the bus. Only while NOTHING has shipped — once a single position has gone out the order is partly real and this answers 422; take the remaining quantities off with POST /orders/{id}/items/cancel instead, and handle what already shipped as a return. It refunds nothing and returns nothing to stock: payment travels through /payment-status and restocking is an explicit inventories call by the orchestrator. The answer names what it took off (cancellation). With dry_run true it writes and sends nothing and answers what it would do, without cancelled_at and updated_at. A tenant may require a reason (cancel_requires_reason), and a hold may block it (on_hold_blocks = 'shipping_and_cancel'). A pending order may be cancelled. A BUYER's own call reaches further back only: the buyer cancels while the order is pending or placed, not acknowledged by a fulfilling system and with nothing shipped — otherwise 422 order_not_cancellable, and the merchant decides.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .option(`--cancelled-by <cancelled-by>`, `Who cancelled, as the caller reported it. The Cockpit writes one of 'customer', 'merchant' or 'support', or the text of cancelled_by_other; an API caller may send any text, and this app does not resolve it against a user directory. On a rejection it is NOT the caller's word but the platform's: the approver's contact id on a buyer's own call, the operator's user id when the gateway names one, otherwise null.`)
  .option(`--cancelled-by-other <cancelled-by-other>`, `Who cancelled, in words, when none of the Cockpit's three fits. Filled, it wins over cancelled_by and is stored as written; cancelled_by 'other' without it is a 400.`)
  .option(
    `--dry-run [value]`,
    `True runs every check of the cancellation and answers what it would do, writing nothing: no order, position, cancellation or trail row, no event, and no unfinished cancellation finished. It refuses exactly where the cancellation refuses. Anything but true or false is a 400.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--reason <reason>`, `Why it was cancelled, free text. Mandatory when the tenant sets cancel_requires_reason — for those merchants an unexplained cancellation is refused with a 400.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, cancelledBy, cancelledByOther, dryRun, reason, idempotencyKey } = await promptForMissing(
          _options,
          cancelSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}\/cancel".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (cancelledBy !== undefined) {
          _payload["cancelled_by"] = cancelledBy;
        }
        if (cancelledByOther !== undefined) {
          _payload["cancelled_by_other"] = cancelledByOther;
        }
        if (dryRun !== undefined) {
          _payload["dry_run"] = dryRun;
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
registerPromptSpecs(orders.commands.at(-1)!, cancelSpecs, { method: "post" });
const commentsListSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
  { key: "idQuery", option: "--id-query <id-query>", name: "id_query", description: "Filter to rows whose `id` is exactly this value. Primary key of the comment.", type: "string", required: false },
  { key: "body", option: "--body <body>", name: "body", description: "Filter to rows whose `body` is exactly this value. The comment itself. Plain text; this app neither renders nor sanitizes it.", type: "string", required: false },
  { key: "visibility", option: "--visibility <visibility>", name: "visibility", description: "Filter to internal notes or to the customer-visible ones. `visibility=customer` is what a customer order view should read. Who may see it: 'internal' is a note between operators, 'customer' is meant to be shown in the customer's order view. Nothing here enforces that — this app labels the comment and the client showing it decides. Defaults to the tenant's default_comment_visibility.", type: "string", required: false, enum: ["internal","customer"] },
  { key: "author", option: "--author <author>", name: "author", description: "Filter by exact author, as it was reported. Free text — this is not resolved against a user directory, so it matches only what was written. Who wrote it, as the caller reported it. Free text; not resolved against a user directory.", type: "string", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the comment was written. Comments come back oldest first.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200). A larger value is clamped to 200 rather than refused.", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending, the direction is lower case, and the column has to exist — the value reaches the data plane verbatim and anything else is a 400.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
orders
  .command(`comments-list`)
  .description(`What people have written about this order, oldest first: the service desk's own notes and the messages meant for the customer, in one list. Filter by ?visibility=customer to build the version a customer may see, and by ?visibility=internal for the desk's own — on a back-office call the route does NOT decide that for you; on a buyer's own call it does, and only the customer-visible ones exist (asking for ?visibility=internal is 403 buyer_not_permitted). Comments are prose about the order and never move it; the lifecycle lives in the event trail. Every parameter below is an exact match on the column it names. \`order_id\` is deliberately absent: the route fixes it from the path AFTER the query filter is read, so sending one is accepted and then overwritten — it filters nothing.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .option(`--id-query <id-query>`, `Filter to rows whose \`id\` is exactly this value. Primary key of the comment.`)
  .option(`--body <body>`, `Filter to rows whose \`body\` is exactly this value. The comment itself. Plain text; this app neither renders nor sanitizes it.`)
  .option(`--visibility <visibility>`, `Filter to internal notes or to the customer-visible ones. \`visibility=customer\` is what a customer order view should read. Who may see it: 'internal' is a note between operators, 'customer' is meant to be shown in the customer's order view. Nothing here enforces that — this app labels the comment and the client showing it decides. Defaults to the tenant's default_comment_visibility.`)
  .option(`--author <author>`, `Filter by exact author, as it was reported. Free text — this is not resolved against a user directory, so it matches only what was written. Who wrote it, as the caller reported it. Free text; not resolved against a user directory.`)
  .option(`--created-at <created-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the comment was written. Comments come back oldest first.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200). A larger value is clamped to 200 rather than refused.`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending, the direction is lower case, and the column has to exist — the value reaches the data plane verbatim and anything else is a 400.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idQuery, body, visibility, author, createdAt, limit, offset, order, filter } = await promptForMissing(
          _options,
          commentsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}\/comments".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        if (idQuery !== undefined) {
          appendQuery(_query, "id", idQuery, "form", true, false);
        }
        if (body !== undefined) {
          appendQuery(_query, "body", body, "form", true, false);
        }
        if (visibility !== undefined) {
          appendQuery(_query, "visibility", visibility, "form", true, false);
        }
        if (author !== undefined) {
          appendQuery(_query, "author", author, "form", true, false);
        }
        if (createdAt !== undefined) {
          appendQuery(_query, "created_at", createdAt, "form", true, false);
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
registerPromptSpecs(orders.commands.at(-1)!, commentsListSpecs, { method: "get" });
const commentsCreateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
  { key: "body", option: "--body <body>", name: "body", description: "The comment itself. Plain text; this app neither renders nor sanitizes it.", type: "string", required: true },
  { key: "author", option: "--author <author>", name: "author", description: "Who wrote it, as the caller reported it. Free text; not resolved against a user directory.", type: "string", required: false },
  { key: "visibility", option: "--visibility <visibility>", name: "visibility", description: "Who may see it: 'internal' is a note between operators, 'customer' is meant to be shown in the customer's order view. Nothing here enforces that — this app labels the comment and the client showing it decides. Defaults to the tenant's default_comment_visibility. Defaults to the tenant's default_comment_visibility setting, which is 'internal' out of the box.", type: "string", required: false, enum: ["internal","customer"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`comments-create`)
  .description(`Write down what happened that the state machine cannot record: what the customer said on the phone, why an exception was made, what the warehouse found in the box. \`visibility\` decides who the note is for — 'internal' for the service desk, 'customer' for text meant to be shown to the buyer — and it defaults to the tenant's default_comment_visibility, which is 'internal' out of the box, so a note is never accidentally customer-facing. Adding one writes an order.comment.added event, so the trail shows that a note was made and its visibility, without copying the text onto the bus. It changes nothing about the order, and it sends nothing to anybody: this stores a comment, it does not email the customer. On a buyer's own call the note is always 'customer' — a buyer writes to the merchant, not into the desk's internal notes, and asking for 'internal' is 403 buyer_not_permitted. A SALES USER (a caller the rep portal or the Sales Companion asserts) may write a comment when they hold revenexx.orders.comments.create, and only on an order of a customer in the data scope of that key, as the gateway states it: any other order is a 404, as an unknown one is. The note is the merchant's side, so either visibility may be chosen. The author is recorded as rep:<code> — the platform's word — and an \`author\` in the body that names anybody else is 400 server_owned_field. The order.comment.added history row names the same reference as its actor.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .option(`--body <body>`, `The comment itself. Plain text; this app neither renders nor sanitizes it.`)
  .option(`--author <author>`, `Who wrote it, as the caller reported it. Free text; not resolved against a user directory.`)
  .option(`--visibility <visibility>`, `Who may see it: 'internal' is a note between operators, 'customer' is meant to be shown in the customer's order view. Nothing here enforces that — this app labels the comment and the client showing it decides. Defaults to the tenant's default_comment_visibility. Defaults to the tenant's default_comment_visibility setting, which is 'internal' out of the box.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, body, author, visibility, idempotencyKey } = await promptForMissing(
          _options,
          commentsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}\/comments".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (author !== undefined) {
          _payload["author"] = author;
        }
        if (body !== undefined) {
          _payload["body"] = body;
        }
        if (visibility !== undefined) {
          _payload["visibility"] = visibility;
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
registerPromptSpecs(orders.commands.at(-1)!, commentsCreateSpecs, { method: "post" });
const completeSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
  { key: "checkOpen", option: "--check-open <check-open>", name: "check_open", description: "Ask before closing: true refuses with 409 `order_not_fulfilled` while positions are not shipped in full or the payment is not settled (paid or refunded), with a sentence naming what is open and the counts in `details`. Left out or false, the order is closed as it stands — the answer to that question.", type: "boolean", required: false },
  { key: "completedBy", option: "--completed-by <completed-by>", name: "completed_by", description: "Who closed the order, as the caller reports it. Not stored on the order: it is carried in the order.completed event's payload, which is where the audit trail keeps who did what. Free text, not resolved against a user directory.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`complete`)
  .description(`Declare the order finished, whatever the quantities say — the service was delivered, the download was fetched, or an operator has decided the rest is not coming. status moves to 'completed' and completed_at is stamped from the server's clock. It does NOT ship anything or change the quantities, so fulfillment_status stays whatever the positions make it, and an order completed with lines still open shows exactly that. A completed order is final: modification, shipping and cancellation all refuse afterwards, and only a return may still be registered against it. The counterpart of auto_complete_on = 'payment' | 'manual': something has to close an order that shipping no longer closes by itself, and it is also the honest end for a service or digital order that never ships. Writes an order_events row 'order.completed' with via='manual'.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .option(
    `--check-open [value]`,
    `Ask before closing: true refuses with 409 \`order_not_fulfilled\` while positions are not shipped in full or the payment is not settled (paid or refunded), with a sentence naming what is open and the counts in \`details\`. Left out or false, the order is closed as it stands — the answer to that question.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--completed-by <completed-by>`, `Who closed the order, as the caller reports it. Not stored on the order: it is carried in the order.completed event's payload, which is where the audit trail keeps who did what. Free text, not resolved against a user directory.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, checkOpen, completedBy, idempotencyKey } = await promptForMissing(
          _options,
          completeSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}\/complete".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (checkOpen !== undefined) {
          _payload["check_open"] = checkOpen;
        }
        if (completedBy !== undefined) {
          _payload["completed_by"] = completedBy;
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
registerPromptSpecs(orders.commands.at(-1)!, completeSpecs, { method: "post" });
const eventsListSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
  { key: "idQuery", option: "--id-query <id-query>", name: "id_query", description: "Filter to rows whose `id` is exactly this value. Primary key of the event row.", type: "string", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "Filter the trail to one kind of event — `order.shipment.created` for the dispatch history, `order.return.completed` for the settled returns. WHAT happened, and this is the domain event: the manifest emits order_event.created on insert and this value is the event name on the bus. The names this app writes are order.placed, order.requested, order.updated, order.acknowledged, order.cancelled, order.item.cancelled, order.shipment.created, order.completed, order.held, order.unheld, order.payment_status.changed, order.comment.added, order.return.registered, order.return.received, order.return.completed and order.return.rejected. One name stands on this trail and is no topic of its own: order.placement_failed, for a placement that broke off before the order was whole and was taken back. No topic announced that order; order.created and order_event.created did, as they follow every row, so a consumer of those reads this name as: that order never was.", type: "string", required: false },
  { key: "actor", option: "--actor <actor>", name: "actor", description: "Filter to the events one principal caused. Only order.placed and order.requested carry an actor, so this filters to those two names by construction. Who caused it: the resolved contact id of the acting principal. Only order.placed and order.requested carry one today — every other row is null — so filtering on it filters to those two names. The database constrains nothing here (the column is text); the uuid shape is what this app WRITES, which is also why no example is published: no id an app invents names a row a tenant holds.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "idempotency_key", description: "Filter to rows whose `idempotency_key` is exactly this value. Set only on an entry that must exist once per order — today `order.cancelled:<order_id>` on the whole-order cancellation (3.10.0) — so two calls finishing the same order at once write one entry, and `placement:<order_id>` on the entry that ends the placement of an order from a calculation, so an order is either placed or taken back and never both; a unique index holds it. Null on every other entry and on every entry written before 3.10.0.", type: "string", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When it happened. The trail comes back oldest first, which is the order a human reads a history in.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200). A larger value is clamped to 200 rather than refused.", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending, the direction is lower case, and the column has to exist — the value reaches the data plane verbatim and anything else is a 400.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
orders
  .command(`events-list`)
  .description(`Everything that has ever happened to this order, oldest first: placed or requested, updated, acknowledged, shipped, held, paid, returned, completed, cancelled — each with the payload the action carried. This is the audit trail an operator reads to answer "why is this order in this state", and it is the same row the platform publishes as a domain event, so what a workflow reacted to and what a person sees here cannot diverge. It is append-only and this route is read-only: rows are written by the action routes and there is no way to add, edit or remove one. An order's trail grows for as long as the order lives, so it is paginated like every other list — 'page.hasMore' says whether more of it exists. Every parameter below is an exact match on the column it names; \`order_id\` is deliberately absent, because the route fixes it from the path after the query filter is read and a value sent for it is overwritten rather than honoured. The jsonb column 'payload' is not offered for the same reason it is not offered on the order list: the data plane answers 400 for anything that is not a whole JSON document.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .option(`--id-query <id-query>`, `Filter to rows whose \`id\` is exactly this value. Primary key of the event row.`)
  .option(`--name <name>`, `Filter the trail to one kind of event — \`order.shipment.created\` for the dispatch history, \`order.return.completed\` for the settled returns. WHAT happened, and this is the domain event: the manifest emits order_event.created on insert and this value is the event name on the bus. The names this app writes are order.placed, order.requested, order.updated, order.acknowledged, order.cancelled, order.item.cancelled, order.shipment.created, order.completed, order.held, order.unheld, order.payment_status.changed, order.comment.added, order.return.registered, order.return.received, order.return.completed and order.return.rejected. One name stands on this trail and is no topic of its own: order.placement_failed, for a placement that broke off before the order was whole and was taken back. No topic announced that order; order.created and order_event.created did, as they follow every row, so a consumer of those reads this name as: that order never was.`)
  .option(`--actor <actor>`, `Filter to the events one principal caused. Only order.placed and order.requested carry an actor, so this filters to those two names by construction. Who caused it: the resolved contact id of the acting principal. Only order.placed and order.requested carry one today — every other row is null — so filtering on it filters to those two names. The database constrains nothing here (the column is text); the uuid shape is what this app WRITES, which is also why no example is published: no id an app invents names a row a tenant holds.`)
  .option(`--idempotency-key <idempotency-key>`, `Filter to rows whose \`idempotency_key\` is exactly this value. Set only on an entry that must exist once per order — today \`order.cancelled:<order_id>\` on the whole-order cancellation (3.10.0) — so two calls finishing the same order at once write one entry, and \`placement:<order_id>\` on the entry that ends the placement of an order from a calculation, so an order is either placed or taken back and never both; a unique index holds it. Null on every other entry and on every entry written before 3.10.0.`)
  .option(`--created-at <created-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When it happened. The trail comes back oldest first, which is the order a human reads a history in.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200). A larger value is clamped to 200 rather than refused.`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending, the direction is lower case, and the column has to exist — the value reaches the data plane verbatim and anything else is a 400.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idQuery, name, actor, idempotencyKey, createdAt, limit, offset, order, filter } = await promptForMissing(
          _options,
          eventsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}\/events".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        if (idQuery !== undefined) {
          appendQuery(_query, "id", idQuery, "form", true, false);
        }
        if (name !== undefined) {
          appendQuery(_query, "name", name, "form", true, false);
        }
        if (actor !== undefined) {
          appendQuery(_query, "actor", actor, "form", true, false);
        }
        if (idempotencyKey !== undefined) {
          appendQuery(_query, "idempotency_key", idempotencyKey, "form", true, false);
        }
        if (createdAt !== undefined) {
          appendQuery(_query, "created_at", createdAt, "form", true, false);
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
registerPromptSpecs(orders.commands.at(-1)!, eventsListSpecs, { method: "get" });
const holdSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Why the order is held, in the words the shipping guard quotes back. Null when it is not held — releasing a hold clears it.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`hold`)
  .description(`Stop an order from moving while a human sorts something out — a credit check, a suspected fraud, an address nobody can deliver to. It sets a flag with the reason attached, and the flag is deliberately ORTHOGONAL to the lifecycle: the order keeps its status, its payment status and its quantities, and appears on a worklist as 'held' rather than being pushed into a state it will have to come back out of. How far the hold reaches is the tenant's setting on_hold_blocks: shipping only, shipping and cancellation (the credit-check case, where the order must move in neither direction), or nothing at all, which leaves the flag advisory. Holding an order twice is allowed and simply replaces the reason; releasing it is POST /orders/{id}/unhold.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .option(`--reason <reason>`, `Why the order is held, in the words the shipping guard quotes back. Null when it is not held — releasing a hold clears it.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, reason, idempotencyKey } = await promptForMissing(
          _options,
          holdSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}\/hold".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(orders.commands.at(-1)!, holdSpecs, { method: "post" });
const itemsCancelSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
  { key: "positions", option: "--positions <positions>", name: "positions", description: "The quantities to take off the order. Required here, unlike on /ship and /return: cancelling everything by default is not a thing anybody should be able to do by omission — that is what /cancel is for.", type: "object", required: true },
  { key: "cancelledBy", option: "--cancelled-by <cancelled-by>", name: "cancelled_by", description: "Who cancelled, as the caller reported it. The Cockpit writes one of 'customer', 'merchant' or 'support', or the text of cancelled_by_other; an API caller may send any text, and this app does not resolve it against a user directory. On a rejection it is NOT the caller's word but the platform's: the approver's contact id on a buyer's own call, the operator's user id when the gateway names one, otherwise null.", type: "string", required: false },
  { key: "cancelledByOther", option: "--cancelled-by-other <cancelled-by-other>", name: "cancelled_by_other", description: "Who cancelled, in words, when none of the Cockpit's three fits. Filled, it wins over cancelled_by and is stored as written; cancelled_by 'other' without it is a 400.", type: "string", required: false },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Why it was cancelled, free text. Mandatory when the tenant sets cancel_requires_reason — for those merchants an unexplained cancellation is refused with a 400.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`items-cancel`)
  .description(`Take quantities off an order that is otherwise going ahead — three of the ten are discontinued, one line is out of stock and the customer would rather not wait. Each named quantity is booked onto its position as cancelled and guarded against the OPEN quantity (ordered − shipped − cancelled), so nothing already shipped can be cancelled away underneath a shipment. The order's fulfillment_status is re-derived afterwards, and when every position ends up fully cancelled the order itself moves to 'cancelled' — which is how this becomes a full cancel by arithmetic rather than by a second call. Positions are REQUIRED here, unlike on /ship and /return: cancelling an entire order by omitting a field is not something anybody should be able to do by accident; that is what POST /orders/{id}/cancel is for. Read GET /orders/{id}/shippable for the open quantity per position before calling.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .option(`--positions <positions>`, `The quantities to take off the order. Required here, unlike on /ship and /return: cancelling everything by default is not a thing anybody should be able to do by omission — that is what /cancel is for.`)
  .option(`--cancelled-by <cancelled-by>`, `Who cancelled, as the caller reported it. The Cockpit writes one of 'customer', 'merchant' or 'support', or the text of cancelled_by_other; an API caller may send any text, and this app does not resolve it against a user directory. On a rejection it is NOT the caller's word but the platform's: the approver's contact id on a buyer's own call, the operator's user id when the gateway names one, otherwise null.`)
  .option(`--cancelled-by-other <cancelled-by-other>`, `Who cancelled, in words, when none of the Cockpit's three fits. Filled, it wins over cancelled_by and is stored as written; cancelled_by 'other' without it is a 400.`)
  .option(`--reason <reason>`, `Why it was cancelled, free text. Mandatory when the tenant sets cancel_requires_reason — for those merchants an unexplained cancellation is refused with a 400.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, positions, cancelledBy, cancelledByOther, reason, idempotencyKey } = await promptForMissing(
          _options,
          itemsCancelSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}\/items\/cancel".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (cancelledBy !== undefined) {
          _payload["cancelled_by"] = cancelledBy;
        }
        if (cancelledByOther !== undefined) {
          _payload["cancelled_by_other"] = cancelledByOther;
        }
        if (positions !== undefined) {
          _payload["positions"] = resolveBodyParam(positions);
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
registerPromptSpecs(orders.commands.at(-1)!, itemsCancelSpecs, { method: "post" });
const paymentStatusUpdateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
  { key: "status", option: "--status <status>", name: "status", description: "The new value of the payment dimension. Whether the order is PAID, and the dimension this app does not decide: it is fed from outside through POST /orders/{id}/payment-status (the payments app or an ERP), and only seeded at place-time from payment.status. Orthogonal to the lifecycle — a completed order can still be open, and a paid one can still be pending.", type: "string", required: true, enum: ["open","pending","authorized","paid","partially_paid","refunded","failed"] },
  { key: "paymentId", option: "--payment-id <payment-id>", name: "payment_id", description: "The older name of 'transaction_reference', still accepted and treated the same. Sending both with different values is a 400.", type: "string", required: false },
  { key: "transactionReference", option: "--transaction-reference <transaction-reference>", name: "transaction_reference", description: "The payment provider's reference for the payment, e.g. its transaction number. MERGED into the order's payment snapshot under 'payment_id' — the rest of the snapshot is left alone — and carried in the order.payment_status.changed event as 'payment_id'. Omitted leaves the snapshot untouched.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`payment-status-update`)
  .description(`Payment is the one status dimension this app does not decide for itself: it is FED IN from whatever took the money — the payments app, a PSP webhook relayed by a workflow, or a finance clerk marking an invoice settled. This route writes that word onto the order and records the change as an order.payment_status.changed event carrying the previous value, so the trail shows the sequence and not just the current state. Optionally attach the provider's reference for the transaction it came from as transaction_reference (payment_id, the older name, is still accepted). It takes no money, refunds none and validates nothing about the amount — it records a fact somebody else established, and any of the seven words may follow any other. The other half of auto_complete_on = 'payment': an order that has shipped in full is completed by this call when the status becomes 'paid'.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .option(`--status <status>`, `The new value of the payment dimension. Whether the order is PAID, and the dimension this app does not decide: it is fed from outside through POST /orders/{id}/payment-status (the payments app or an ERP), and only seeded at place-time from payment.status. Orthogonal to the lifecycle — a completed order can still be open, and a paid one can still be pending.`)
  .option(`--payment-id <payment-id>`, `The older name of 'transaction_reference', still accepted and treated the same. Sending both with different values is a 400.`)
  .option(`--transaction-reference <transaction-reference>`, `The payment provider's reference for the payment, e.g. its transaction number. MERGED into the order's payment snapshot under 'payment_id' — the rest of the snapshot is left alone — and carried in the order.payment_status.changed event as 'payment_id'. Omitted leaves the snapshot untouched.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, status, paymentId, transactionReference, idempotencyKey } = await promptForMissing(
          _options,
          paymentStatusUpdateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}\/payment-status".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (paymentId !== undefined) {
          _payload["payment_id"] = paymentId;
        }
        if (status !== undefined) {
          _payload["status"] = status;
        }
        if (transactionReference !== undefined) {
          _payload["transaction_reference"] = transactionReference;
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
registerPromptSpecs(orders.commands.at(-1)!, paymentStatusUpdateSpecs, { method: "post" });
const rejectSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Why the order is not approved, for the requester to read. Blank is a 400.", type: "string", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`reject`)
  .description(`The other way out of the approval queue, and not a cancellation by another name: /cancel is a buyer or the merchant withdrawing an order, this is an approver saying no to one that waited. A pending order becomes 'cancelled' with every position cancelled in full, a cancellation record of kind 'rejection' is written with the reason and the rejecting person, and order.cancelled goes onto the bus with rejected_by and rejection_reason added. The reason is required. Who rejected is the platform's to state — the buyer's contact, or the operator the gateway names, or null for a system calling as itself — and is never read from the body. The same people may reject as may approve: the back office any pending order; a buyer's own call needs revenexx.orders.approve, reaches only orders of the buyer's own organization, and never the buyer's own order (that one they cancel). A hold does not stop it, and it freezes the addresses as an approval does. A retry is safe: one that died after the order was cancelled but before it was announced finishes the announcement and answers 200, naming whoever rejected it; any caller allowed to reject finishes such an order from what it says, and only its rejecter is then answered 200 — anybody else gets 422 order_not_pending. A second click by the same rejecter while the first is still finishing is answered 200; once finished, rejecting again is 422 order_not_pending. Only an order this route cancelled is finished that way — the order's cancellation_kind says so, written in the same step as the status — and one withdrawn through /cancel or cut down position by position is 422 order_not_pending.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .option(`--reason <reason>`, `Why the order is not approved, for the requester to read. Blank is a 400.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, reason, idempotencyKey } = await promptForMissing(
          _options,
          rejectSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}\/reject".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(orders.commands.at(-1)!, rejectSpecs, { method: "post" });
const returnSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The key this return case has in the system that owns it — an ERP return order, an RMA portal's case handle. `number` beside it is the return number the customer writes on the parcel; this is what a write-back addresses. Unique per tenant where set. Null for a return registered here. Send it when the case was opened in an RMA portal or an ERP — that system then finds this return again by its own key. The three transitions below do not take it: a return is registered once, and its provenance is set there.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this return, keyed by system name — a second ERP, a procurement platform, a portal. `external_id` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document, so look the row up by `external_id` and read this off the answer.", type: "object", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form data for the caller — the returns portal's own reference. Stored and returned untouched.", type: "object", required: false },
  { key: "positions", option: "--positions <positions>", name: "positions", description: "What is coming back. Omitted = every position with a returnable (shipped, not yet returned) quantity, in full.", type: "object", required: false },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Why the goods are coming back, free text as the customer or the desk stated it — the sentence beside the code, not a replacement for it. Also what /reject stores when it is given no resolution out of the published set.", type: "string", required: false },
  { key: "reasonCode", option: "--reason-code <reason-code>", name: "reason_code", description: "Why the goods are coming back, as a code out of the set THIS TENANT keeps — GET /orders/return-reasons lists them. This is the field a report groups by; `reason` beside it is the sentence somebody wrote about this one return, and the two are separate because 'Damaged', 'damaged' and 'arrived broken' were one reason counted three times. Null on a return registered without one, which is allowed. There is no foreign key behind it: the registration refuses a code the tenant does not keep, and a code retired afterwards leaves the return carrying it rather than breaking it. Read the codes from GET /orders/return-reasons. Lowercased on the way in. A code this tenant does not keep is a 400 that names the ones it does; omit it and the return is registered without a code, which is allowed. Send `reason` beside it for the sentence — the two are not alternatives.", type: "string", required: false },
  { key: "restock", option: "--restock <restock>", name: "restock", description: "The default restock flag for positions that carry none of their own — and the only way to say \"put it all back into stock\" when the positions are defaulted. It does not restock anything itself: it decides what the completion REPORTS for the orchestrator's inventories.restock call.", type: "boolean", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this return was last confirmed against its source. What a delta run asks for changes since, and what tells an operator that a feed has gone quiet — an edit made here does not touch it, because it says when the SOURCE was last seen, not when the row changed. Null for a return no source owns.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said about this row, kept as it said it: `{\"system\": …, \"etag\": …, \"raw\": {…}}`. The `etag` is what a write-back has to send back in `If-Match`, and there is nowhere else to keep it between two runs. `raw` holds the source fields this app does not model, so they survive a round trip instead of being lost on the first edit. Nothing here reads it, and no transition clears it.", type: "object", required: false },
];
orders
  .command(`return`)
  .description(`Open a return case: the customer has announced goods are coming back, and this is where that becomes a tracked thing with a return number of its own, drawn from the tenant's return range. Positions are guarded against what actually SHIPPED and is neither back nor already claimed by another open return, so two returns cannot claim the same pieces. Each position carries a \`restock\` flag saying whether the item is expected to be sellable again — recorded now, acted on only when the return completes. Omitting \`positions\` registers everything still returnable, the 'the customer sent the whole delivery back' case. Nothing is booked yet: quantity_returned stays where it is and the order does not move — the return starts as 'registered' and travels through receive and complete or reject. Allowed on a completed order, refused on a cancelled one.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .option(`--external-id <external-id>`, `The key this return case has in the system that owns it — an ERP return order, an RMA portal's case handle. \`number\` beside it is the return number the customer writes on the parcel; this is what a write-back addresses. Unique per tenant where set. Null for a return registered here. Send it when the case was opened in an RMA portal or an ERP — that system then finds this return again by its own key. The three transitions below do not take it: a return is registered once, and its provenance is set there.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this return, keyed by system name — a second ERP, a procurement platform, a portal. \`external_id\` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document, so look the row up by \`external_id\` and read this off the answer.`)
  .option(`--metadata <metadata>`, `Free-form data for the caller — the returns portal's own reference. Stored and returned untouched.`)
  .option(`--positions <positions>`, `What is coming back. Omitted = every position with a returnable (shipped, not yet returned) quantity, in full.`)
  .option(`--reason <reason>`, `Why the goods are coming back, free text as the customer or the desk stated it — the sentence beside the code, not a replacement for it. Also what /reject stores when it is given no resolution out of the published set.`)
  .option(`--reason-code <reason-code>`, `Why the goods are coming back, as a code out of the set THIS TENANT keeps — GET /orders/return-reasons lists them. This is the field a report groups by; \`reason\` beside it is the sentence somebody wrote about this one return, and the two are separate because 'Damaged', 'damaged' and 'arrived broken' were one reason counted three times. Null on a return registered without one, which is allowed. There is no foreign key behind it: the registration refuses a code the tenant does not keep, and a code retired afterwards leaves the return carrying it rather than breaking it. Read the codes from GET /orders/return-reasons. Lowercased on the way in. A code this tenant does not keep is a 400 that names the ones it does; omit it and the return is registered without a code, which is allowed. Send \`reason\` beside it for the sentence — the two are not alternatives.`)
  .option(
    `--restock [value]`,
    `The default restock flag for positions that carry none of their own — and the only way to say "put it all back into stock" when the positions are defaulted. It does not restock anything itself: it decides what the completion REPORTS for the orchestrator's inventories.restock call.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--source-synced-at <source-synced-at>`, `When this return was last confirmed against its source. What a delta run asks for changes since, and what tells an operator that a feed has gone quiet — an edit made here does not touch it, because it says when the SOURCE was last seen, not when the row changed. Null for a return no source owns.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .option(`--source-data <source-data>`, `What the source said about this row, kept as it said it: \`{"system": …, "etag": …, "raw": {…}}\`. The \`etag\` is what a write-back has to send back in \`If-Match\`, and there is nowhere else to keep it between two runs. \`raw\` holds the source fields this app does not model, so they survive a round trip instead of being lost on the first edit. Nothing here reads it, and no transition clears it.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, externalId, externalRefs, metadata, positions, reason, reasonCode, restock, sourceSyncedAt, idempotencyKey, sourceData } = await promptForMissing(
          _options,
          returnSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}\/return".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (positions !== undefined) {
          _payload["positions"] = resolveBodyParam(positions);
        }
        if (reason !== undefined) {
          _payload["reason"] = reason;
        }
        if (reasonCode !== undefined) {
          _payload["reason_code"] = reasonCode;
        }
        if (restock !== undefined) {
          _payload["restock"] = restock;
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
registerPromptSpecs(orders.commands.at(-1)!, returnSpecs, { method: "post" });
const returnableSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
];
orders
  .command(`returnable`)
  .description(`What a return dialog needs before it can offer anything: per position, what shipped, what came back, what open returns already claim and what is left to take back, plus one boolean saying whether a return would be accepted at all. Reach for it to offer a line and quantity selection for a partial return instead of subtracting the quantities client-side. It changes nothing and books nothing — it is the question POST /orders/{id}/return answers with an action. The read half of orders.return: the budget per position (shipped − returned − claimed by registered or received returns) and the two guards (cancelled order, pending approval) are the SAME code the return route runs, so what this answers and what that accepts cannot drift. A completed order still answers positions, because goods come back after the sale is over. A discount placed as a position of its own is money, not goods, and is not listed.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          returnableSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}\/returnable".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(orders.commands.at(-1)!, returnableSpecs, { method: "get" });
const returnsCompleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
  { key: "rid", option: "--rid <rid>", name: "rid", description: "The return id (uuid). It must belong to the order in {id} — a return of another order is a 404, not a cross-order write.", type: "string", required: true },
  { key: "resolution", option: "--resolution <resolution>", name: "resolution", description: "How the return was settled. Omitted = settled without recording how.", type: "string", required: false, enum: ["refund","partial_refund","replacement","repair","store_credit"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`returns-complete`)
  .description(`Accept the return and close the case: the goods are taken back on the order's books and the settlement is recorded as one of the published words — refunded, credited, replaced and so on. This is the step a refund or a credit note hangs off, and the only step that moves quantity_returned. It does not refund money and does not put stock back itself: the answer's 'restock' array names what the orchestrator should hand to inventories.restock, and payment travels through /payment-status. Once completed the return is final — receive, complete and reject all refuse afterwards. The goods accounting moves here and nowhere else: quantity_returned is booked onto each position, completed_at is stamped by the SERVER, and positions flagged restock are reported back in the answer's 'restock' array for the orchestrator's inventories.restock call. 'resolution' is validated against the settlement words this app publishes (refund, partial_refund, replacement, repair, store_credit — see GET /orders/vocabularies/return-resolutions); anything else is refused rather than stored as a word no reader knows. It is checked before the positions are booked, so a rejected value leaves nothing behind. The refunds of all completed returns of one order together never exceed its grand_total: a refund_total that would cross it is 422 refund_exceeds_order, checked before anything is booked.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .option(`--rid <rid>`, `The return id (uuid). It must belong to the order in {id} — a return of another order is a 404, not a cross-order write.`)
  .option(`--resolution <resolution>`, `How the return was settled. Omitted = settled without recording how.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, rid, resolution, idempotencyKey } = await promptForMissing(
          _options,
          returnsCompleteSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}\/returns\/{rid}\/complete".replace("{id}", encodeURIComponent(simpleValue(id, false, false))).replace("{rid}", encodeURIComponent(simpleValue(rid, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (resolution !== undefined) {
          _payload["resolution"] = resolution;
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
registerPromptSpecs(orders.commands.at(-1)!, returnsCompleteSpecs, { method: "post" });
const returnsReceiveSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
  { key: "rid", option: "--rid <rid>", name: "rid", description: "The return id (uuid). It must belong to the order in {id} — a return of another order is a 404, not a cross-order write.", type: "string", required: true },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`returns-receive`)
  .description(`The goods-in scan: the parcel is physically back, warehouse staff have it in their hands, and nobody has decided yet whether the customer gets their money. It moves the return from 'registered' to 'received' and stamps received_at, which is what separates 'announced' from 'here' on a returns worklist. It books nothing — quantity_returned is written by the complete step and by nothing else — so a return that arrives damaged can still be rejected afterwards. Only a registered return can be received; a second call, or one against a settled return, is a 422. This step is skippable: a return may be completed straight from 'registered' where a merchant does not scan goods in.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .option(`--rid <rid>`, `The return id (uuid). It must belong to the order in {id} — a return of another order is a 404, not a cross-order write.`)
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
        const { id, rid, body, idempotencyKey } = await promptForMissing(
          _options,
          returnsReceiveSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}\/returns\/{rid}\/receive".replace("{id}", encodeURIComponent(simpleValue(id, false, false))).replace("{rid}", encodeURIComponent(simpleValue(rid, false, false)));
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
registerPromptSpecs(orders.commands.at(-1)!, returnsReceiveSpecs, { method: "post" });
const returnsRejectSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
  { key: "rid", option: "--rid <rid>", name: "rid", description: "The return id (uuid). It must belong to the order in {id} — a return of another order is a 404, not a cross-order write.", type: "string", required: true },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Free-text fallback for 'resolution' — a sentence about this one return, not a value out of the set.", type: "string", required: false },
  { key: "resolution", option: "--resolution <resolution>", name: "resolution", description: "Why the return was refused.", type: "string", required: false, enum: ["wear_and_tear","not_returnable"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`returns-reject`)
  .description(`Close the case against the customer: the goods came back used, outside the window, or were never covered in the first place. The return moves to 'rejected', rejected_at is stamped, and the refusal is recorded either as one of the published refusal words or as a sentence somebody wrote about this one return. The order is untouched — the quantities still count as shipped and not returned, which is the point: a rejected return must leave the books exactly as they were. Rejection is final, and it says nothing about where the physical goods go. Nothing is booked onto the positions. 'resolution' is validated against the refusal words (wear_and_tear, not_returnable); 'reason' stays free text — a sentence about this one return rather than a value out of a set — and is what is stored when no resolution is named.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .option(`--rid <rid>`, `The return id (uuid). It must belong to the order in {id} — a return of another order is a 404, not a cross-order write.`)
  .option(`--reason <reason>`, `Free-text fallback for 'resolution' — a sentence about this one return, not a value out of the set.`)
  .option(`--resolution <resolution>`, `Why the return was refused.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, rid, reason, resolution, idempotencyKey } = await promptForMissing(
          _options,
          returnsRejectSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}\/returns\/{rid}\/reject".replace("{id}", encodeURIComponent(simpleValue(id, false, false))).replace("{rid}", encodeURIComponent(simpleValue(rid, false, false)));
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
        if (resolution !== undefined) {
          _payload["resolution"] = resolution;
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
registerPromptSpecs(orders.commands.at(-1)!, returnsRejectSpecs, { method: "post" });
const shipSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
  { key: "carrier", option: "--carrier <carrier>", name: "carrier", description: "Who is carrying it, by name — what an ERP or a customer notification reads. Free text: this app neither validates it nor knows the carrier's API. Older and imported shipments carry only this.", type: "string", required: false },
  { key: "carrierCode", option: "--carrier-code <carrier-code>", name: "carrier_code", description: "The carrier's code as the shipping app keeps it (its carriers' `code`), so shipments can be grouped and named by carrier however the name was spelled. Stored as given: this app does not read the shipping app, so it cannot check that the code exists. Null on shipments booked before the code was recorded, and on any a caller booked with a name only. Send it beside `carrier`: the code is what groups shipments by carrier, the name is what a person and an external system read.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "The key this shipment has in the system that issued it — the ERP's or the warehouse's handle on the delivery. `number` beside it is the DELIVERY NOTE number, which is what a customer asking after their parcel quotes; this is what a write-back addresses. Unique per tenant where set. Null for a shipment booked here. Send it when the delivery was issued elsewhere — `number` then carries that system's delivery-note number and this carries its key. A key another shipment of this tenant holds is a 409.", type: "string", required: false },
  { key: "externalRefs", option: "--external-refs <external-refs>", name: "external_refs", description: "Every OTHER system that knows this shipment, keyed by system name — a second ERP, a procurement platform, a portal. `external_id` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document, so look the row up by `external_id` and read this off the answer.", type: "object", required: false },
  { key: "metadata", option: "--metadata <metadata>", name: "metadata", description: "Free-form data for the caller — the warehouse system's own reference for this handover. Stored and returned untouched.", type: "object", required: false },
  { key: "number", option: "--number <number>", name: "number", description: "The DELIVERY NOTE number — drawn from the tenant's delivery range, unique per tenant, and a different series from the order number. A caller may supply its own when the number is issued by the warehouse system instead. Drawn from the 'delivery' range when omitted; supply one only when the number is issued elsewhere.", type: "string", required: false },
  { key: "positions", option: "--positions <positions>", name: "positions", description: "What this shipment carries. Omitted = every position with an open quantity, in full. GET /orders/{id}/shippable answers exactly the budget each one is guarded against.", type: "object", required: false },
  { key: "shippedAt", option: "--shipped-at <shipped-at>", name: "shipped_at", description: "When the goods actually left. Defaults to now, and a caller may backdate it — a shipment booked on Monday for a Friday handover says Friday.", type: "string", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "When this shipment was last confirmed against its source. What a delta run asks for changes since, and what tells an operator that a feed has gone quiet — an edit made here does not touch it, because it says when the SOURCE was last seen, not when the row changed. Null for a shipment no source owns.", type: "string", required: false },
  { key: "trackingCode", option: "--tracking-code <tracking-code>", name: "tracking_code", description: "The consignment number the carrier issued. Free text: every carrier formats it differently and this app stores whatever it is given.", type: "string", required: false },
  { key: "trackingUrl", option: "--tracking-url <tracking-url>", name: "tracking_url", description: "Where a human can follow the parcel. Supplied by the caller — this app does not build it, because only the caller knows the carrier's tracking address.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
  { key: "sourceData", option: "--source-data <source-data>", name: "source_data", description: "What the source said about this row, kept as it said it: `{\"system\": …, \"etag\": …, \"raw\": {…}}`. The `etag` is what a write-back has to send back in `If-Match`, and there is nowhere else to keep it between two runs. `raw` holds the source fields this app does not model, so they survive a round trip instead of being lost on the first edit. Nothing here reads it, and no transition clears it.", type: "object", required: false },
];
orders
  .command(`ship`)
  .description(`Book goods out: which positions and how much of each, with the carrier and the tracking code that go to the customer. It draws a delivery-note number from the tenant's delivery range, books quantity_shipped onto every named position, re-derives the order's fulfillment_status from the arithmetic (unfulfilled → partial → fulfilled) and emits order.shipment.created. Omitting \`positions\` means everything still open, in full, which is the ordinary 'send the rest' case and the only one a UI without a line editor can express; the answer always names the quantities that actually went out. It does not print a label, buy postage or notify anybody — a shipping workflow reacts to the event. Whether a full shipment CLOSES the order is the tenant's call (setting auto_complete_on): 'shipment' completes it here, 'payment' leaves it in_fulfillment until payment_status becomes paid, 'manual' waits for orders.complete. The order.completed event follows the order, so it is only emitted when the order actually completed.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .option(`--carrier <carrier>`, `Who is carrying it, by name — what an ERP or a customer notification reads. Free text: this app neither validates it nor knows the carrier's API. Older and imported shipments carry only this.`)
  .option(`--carrier-code <carrier-code>`, `The carrier's code as the shipping app keeps it (its carriers' \`code\`), so shipments can be grouped and named by carrier however the name was spelled. Stored as given: this app does not read the shipping app, so it cannot check that the code exists. Null on shipments booked before the code was recorded, and on any a caller booked with a name only. Send it beside \`carrier\`: the code is what groups shipments by carrier, the name is what a person and an external system read.`)
  .option(`--external-id <external-id>`, `The key this shipment has in the system that issued it — the ERP's or the warehouse's handle on the delivery. \`number\` beside it is the DELIVERY NOTE number, which is what a customer asking after their parcel quotes; this is what a write-back addresses. Unique per tenant where set. Null for a shipment booked here. Send it when the delivery was issued elsewhere — \`number\` then carries that system's delivery-note number and this carries its key. A key another shipment of this tenant holds is a 409.`)
  .option(`--external-refs <external-refs>`, `Every OTHER system that knows this shipment, keyed by system name — a second ERP, a procurement platform, a portal. \`external_id\` is the leading system; this is the rest. Not a query parameter: a jsonb column is compared as a whole document, so look the row up by \`external_id\` and read this off the answer.`)
  .option(`--metadata <metadata>`, `Free-form data for the caller — the warehouse system's own reference for this handover. Stored and returned untouched.`)
  .option(`--number <number>`, `The DELIVERY NOTE number — drawn from the tenant's delivery range, unique per tenant, and a different series from the order number. A caller may supply its own when the number is issued by the warehouse system instead. Drawn from the 'delivery' range when omitted; supply one only when the number is issued elsewhere.`)
  .option(`--positions <positions>`, `What this shipment carries. Omitted = every position with an open quantity, in full. GET /orders/{id}/shippable answers exactly the budget each one is guarded against.`)
  .option(`--shipped-at <shipped-at>`, `When the goods actually left. Defaults to now, and a caller may backdate it — a shipment booked on Monday for a Friday handover says Friday.`)
  .option(`--source-synced-at <source-synced-at>`, `When this shipment was last confirmed against its source. What a delta run asks for changes since, and what tells an operator that a feed has gone quiet — an edit made here does not touch it, because it says when the SOURCE was last seen, not when the row changed. Null for a shipment no source owns.`)
  .option(`--tracking-code <tracking-code>`, `The consignment number the carrier issued. Free text: every carrier formats it differently and this app stores whatever it is given.`)
  .option(`--tracking-url <tracking-url>`, `Where a human can follow the parcel. Supplied by the caller — this app does not build it, because only the caller knows the carrier's tracking address.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .option(`--source-data <source-data>`, `What the source said about this row, kept as it said it: \`{"system": …, "etag": …, "raw": {…}}\`. The \`etag\` is what a write-back has to send back in \`If-Match\`, and there is nowhere else to keep it between two runs. \`raw\` holds the source fields this app does not model, so they survive a round trip instead of being lost on the first edit. Nothing here reads it, and no transition clears it.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, carrier, carrierCode, externalId, externalRefs, metadata, number, positions, shippedAt, sourceSyncedAt, trackingCode, trackingUrl, idempotencyKey, sourceData } = await promptForMissing(
          _options,
          shipSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}\/ship".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (carrier !== undefined) {
          _payload["carrier"] = carrier;
        }
        if (carrierCode !== undefined) {
          _payload["carrier_code"] = carrierCode;
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (externalRefs !== undefined) {
          _payload["external_refs"] = resolveBodyParam(externalRefs);
        }
        if (metadata !== undefined) {
          _payload["metadata"] = resolveBodyParam(metadata);
        }
        if (number !== undefined) {
          _payload["number"] = number;
        }
        if (positions !== undefined) {
          _payload["positions"] = resolveBodyParam(positions);
        }
        if (shippedAt !== undefined) {
          _payload["shipped_at"] = shippedAt;
        }
        if (sourceData !== undefined) {
          _payload["source_data"] = resolveBodyParam(sourceData);
        }
        if (sourceSyncedAt !== undefined) {
          _payload["source_synced_at"] = sourceSyncedAt;
        }
        if (trackingCode !== undefined) {
          _payload["tracking_code"] = trackingCode;
        }
        if (trackingUrl !== undefined) {
          _payload["tracking_url"] = trackingUrl;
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
registerPromptSpecs(orders.commands.at(-1)!, shipSpecs, { method: "post" });
const shippableSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
];
orders
  .command(`shippable`)
  .description(`What a shipment dialog needs before it can offer anything: the open quantity per position, and one boolean saying whether a shipment would be accepted at all. Reach for it to fill a picking screen or to decide whether a 'create shipment' button is enabled, instead of subtracting the quantities client-side. It changes nothing and books nothing — it is the question POST /orders/{id}/ship answers with an action. The read half of orders.ship. The open quantity per position and the two guards (cancelled/completed order, hold) are the SAME code the ship route runs, so what this answers and what that accepts cannot drift — a client subtracting the quantities itself eventually offers a shipment the server refuses, or one it should have refused. 'shippable' is false with a 'blocked_reason' when the order is held, cancelled, completed, still pending approval or has nothing open. A discount placed as a position of its own is money, not goods, and is not listed.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          shippableSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}\/shippable".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(orders.commands.at(-1)!, shippableSpecs, { method: "get" });
const unholdSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.", type: "string", required: true, resource: { listPath: "/orders", hasLimit: true } },
  { key: "body", option: "--body <body>", name: "data", description: "Request body", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
orders
  .command(`unhold`)
  .description(`The whole of the release: the flag comes off, the reason is cleared, and an order.unheld event says the order may move again. Whatever the hold was blocking — shipping, and cancellation on tenants configured that way — is accepted from this call on. It restores nothing else and skips nothing: the order continues from exactly the status and quantities it had when it was held, and any shipping that was due meanwhile still has to be done by hand. An order that is not on hold answers 422 rather than pretending to release one, so this is safe to give to a worklist and not to a loop that calls it blindly.`)
  .option(`--id <id>`, `The order id (uuid). This segment reaches a uuid column: an order NUMBER is not accepted here — filter GET /orders by ?number= to resolve one.`)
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
          unholdSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/orders\/{id}\/unhold".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(orders.commands.at(-1)!, unholdSpecs, { method: "post" });
