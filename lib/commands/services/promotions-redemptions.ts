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
  parseBool,
  parseInteger,
} from "../../parser.js";
import {
  promptForMissing,
  type PromptSpec,
  registerPromptSpecs,
} from "../../interactive.js";

export const promotionsRedemptions = new Command("promotions-redemptions")
  .description(
    commandDescriptions["promotionsRedemptions"] ??
      `Holding a promotion, then spending it. A hold says this cart intends to use these promotions, and from that moment the budget, the per-buyer limit and the voucher remaining value are smaller for everybody else. On placement the hold becomes a commitment against the order; on abandonment it comes back. A hold expires on its own, so correctness never waits on a scheduler, and a return credits back what the returned lines carried — or re-decides the kept goods, if the promotion says so.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const commitSpecs: PromptSpec[] = [
  { key: "orderId", option: "--order-id <order-id>", name: "order_id", description: "The order the redemptions are recorded against.", type: "string", required: true },
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "The cart whose hold is being committed.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The person buying, for a direct commitment.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "The currency, for a direct commitment.", type: "string", required: false },
  { key: "market", option: "--market <market>", name: "market", description: "The market, carried onto the published fact.", type: "string", required: false },
  { key: "orderNumber", option: "--order-number <order-number>", name: "order_number", description: "The order number, kept on the ledger rows so a list can search it.", type: "string", required: false },
  { key: "orderValue", option: "--order-value <order-value>", name: "order_value", description: "The goods value of the order after its discounts, in the order currency. Kept on every redemption committed with it and added to each promotion's `consumed_revenue`, so the list can set the revenue made with a promotion beside the discount it gave. Optional: an order committed without it adds no revenue.", type: "number", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The company, for a direct commitment.", type: "string", required: false },
  { key: "promotions", option: "--promotions [promotions...]", name: "promotions", description: "What to record, for a commitment with no prior hold.", type: "array", required: false },
  { key: "redeemedBy", option: "--redeemed-by <redeemed-by>", name: "redeemed_by", description: "The buyer name, kept on the ledger rows so a list can search it.", type: "string", required: false },
  { key: "terms", option: "--terms <terms>", name: "terms", description: "Per promotion, the effects that produced it — what a re-decided return is settled against, because an order is a snapshot everywhere else in this platform.", type: "object", required: false },
];
promotionsRedemptions
  .command(`commit`)
  .description(`The order is what survives the cart, so this is where a redemption stops pointing at something temporary. Idempotent on the order: a checkout retries a call it did not see answered, and a second commitment would count the budget twice for one sale. A caller with no prior hold may commit directly, which is what a back-office or an imported order needs.`)
  .option(`--order-id <order-id>`, `The order the redemptions are recorded against.`)
  .option(`--cart-id <cart-id>`, `The cart whose hold is being committed.`)
  .option(`--contact-id <contact-id>`, `The person buying, for a direct commitment.`)
  .option(`--currency <currency>`, `The currency, for a direct commitment.`)
  .option(`--market <market>`, `The market, carried onto the published fact.`)
  .option(`--order-number <order-number>`, `The order number, kept on the ledger rows so a list can search it.`)
  .option(`--order-value <order-value>`, `The goods value of the order after its discounts, in the order currency. Kept on every redemption committed with it and added to each promotion's \`consumed_revenue\`, so the list can set the revenue made with a promotion beside the discount it gave. Optional: an order committed without it adds no revenue.`, parseInteger)
  .option(`--organization-id <organization-id>`, `The company, for a direct commitment.`)
  .option(`--promotions [promotions...]`, `What to record, for a commitment with no prior hold.`)
  .option(`--redeemed-by <redeemed-by>`, `The buyer name, kept on the ledger rows so a list can search it.`)
  .option(`--terms <terms>`, `Per promotion, the effects that produced it — what a re-decided return is settled against, because an order is a snapshot everywhere else in this platform.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { orderId, cartId, contactId, currency, market, orderNumber, orderValue, organizationId, promotions, redeemedBy, terms } = await promptForMissing(
          _options,
          commitSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = `/promotions/commit`;
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (cartId !== undefined) {
          _payload[`cart_id`] = cartId;
        }
        if (contactId !== undefined) {
          _payload[`contact_id`] = contactId;
        }
        if (currency !== undefined) {
          _payload[`currency`] = currency;
        }
        if (market !== undefined) {
          _payload[`market`] = market;
        }
        if (orderId !== undefined) {
          _payload[`order_id`] = orderId;
        }
        if (orderNumber !== undefined) {
          _payload[`order_number`] = orderNumber;
        }
        if (orderValue !== undefined) {
          _payload[`order_value`] = orderValue;
        }
        if (organizationId !== undefined) {
          _payload[`organization_id`] = organizationId;
        }
        if (promotions !== undefined) {
          _payload[`promotions`] = promotions;
        }
        if (redeemedBy !== undefined) {
          _payload[`redeemed_by`] = redeemedBy;
        }
        if (terms !== undefined) {
          _payload[`terms`] = resolveBodyParam(terms);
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
registerPromptSpecs(promotionsRedemptions.commands.at(-1)!, commitSpecs, { method: "post" });
promotionsRedemptions
  .command(`sweep`)
  .description(`Housekeeping, and nothing depends on it: an expired hold stops counting when the promotion is next looked at, whether or not this ever runs. It publishes nothing, because an expiry is not a fact anybody wants mailed. Also the cron schedule.`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = `/promotions/holds/sweep`;
        const _payload: RequestParams = {};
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
const listSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50). Values above 200 are treated as 200: the list answers at most 200 records per page and never refuses a larger value.", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0). Page with `page.total` and `page.hasMore`.", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. The column has to be one this entity has.", type: "string", required: false },
  { key: "id", option: "--id <id>", name: "id", description: "Keep only rows whose `id` equals this.", type: "string", required: false },
  { key: "promotionId", option: "--promotion-id <promotion-id>", name: "promotion_id", description: "Keep only rows whose `promotion_id` equals this.", type: "string", required: false },
  { key: "voucherId", option: "--voucher-id <voucher-id>", name: "voucher_id", description: "Keep only rows whose `voucher_id` equals this.", type: "string", required: false },
  { key: "voucherCode", option: "--voucher-code <voucher-code>", name: "voucher_code", description: "Keep only rows whose `voucher_code` equals this.", type: "string", required: false },
  { key: "batchId", option: "--batch-id <batch-id>", name: "batch_id", description: "Keep only rows whose `batch_id` equals this.", type: "string", required: false },
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "Keep only rows whose `cart_id` equals this.", type: "string", required: false },
  { key: "orderId", option: "--order-id <order-id>", name: "order_id", description: "Keep only rows whose `order_id` equals this.", type: "string", required: false },
  { key: "orderNumber", option: "--order-number <order-number>", name: "order_number", description: "Keep only rows whose `order_number` equals this.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "Keep only rows whose `contact_id` equals this.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "Keep only rows whose `organization_id` equals this.", type: "string", required: false },
  { key: "redeemedBy", option: "--redeemed-by <redeemed-by>", name: "redeemed_by", description: "Keep only rows whose `redeemed_by` equals this.", type: "string", required: false },
  { key: "state", option: "--state <state>", name: "state", description: "Keep only rows whose `state` equals this.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
promotionsRedemptions
  .command(`list`)
  .description(`The ledger. Every row is the outcome of a hold, a commitment, a release or a return — a hand-written one would be a discount nobody gave, so this is read-only. It is the row that answers why a past order was cheaper, for support, for the margin report and for the export to a buying organisation.`)
  .option(`--limit <limit>`, `Page size (default 50). Values above 200 are treated as 200: the list answers at most 200 records per page and never refuses a larger value.`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0). Page with \`page.total\` and \`page.hasMore\`.`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. The column has to be one this entity has.`)
  .option(`--id <id>`, `Keep only rows whose \`id\` equals this.`)
  .option(`--promotion-id <promotion-id>`, `Keep only rows whose \`promotion_id\` equals this.`)
  .option(`--voucher-id <voucher-id>`, `Keep only rows whose \`voucher_id\` equals this.`)
  .option(`--voucher-code <voucher-code>`, `Keep only rows whose \`voucher_code\` equals this.`)
  .option(`--batch-id <batch-id>`, `Keep only rows whose \`batch_id\` equals this.`)
  .option(`--cart-id <cart-id>`, `Keep only rows whose \`cart_id\` equals this.`)
  .option(`--order-id <order-id>`, `Keep only rows whose \`order_id\` equals this.`)
  .option(`--order-number <order-number>`, `Keep only rows whose \`order_number\` equals this.`)
  .option(`--contact-id <contact-id>`, `Keep only rows whose \`contact_id\` equals this.`)
  .option(`--organization-id <organization-id>`, `Keep only rows whose \`organization_id\` equals this.`)
  .option(`--redeemed-by <redeemed-by>`, `Keep only rows whose \`redeemed_by\` equals this.`)
  .option(`--state <state>`, `Keep only rows whose \`state\` equals this.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, id, promotionId, voucherId, voucherCode, batchId, cartId, orderId, orderNumber, contactId, organizationId, redeemedBy, state, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = `/promotions/redemptions`;
        const _payload: RequestParams = {};
        if (limit !== undefined) {
          _payload[`limit`] = limit;
        }
        if (offset !== undefined) {
          _payload[`offset`] = offset;
        }
        if (order !== undefined) {
          _payload[`order`] = order;
        }
        if (id !== undefined) {
          _payload[`id`] = id;
        }
        if (promotionId !== undefined) {
          _payload[`promotion_id`] = promotionId;
        }
        if (voucherId !== undefined) {
          _payload[`voucher_id`] = voucherId;
        }
        if (voucherCode !== undefined) {
          _payload[`voucher_code`] = voucherCode;
        }
        if (batchId !== undefined) {
          _payload[`batch_id`] = batchId;
        }
        if (cartId !== undefined) {
          _payload[`cart_id`] = cartId;
        }
        if (orderId !== undefined) {
          _payload[`order_id`] = orderId;
        }
        if (orderNumber !== undefined) {
          _payload[`order_number`] = orderNumber;
        }
        if (contactId !== undefined) {
          _payload[`contact_id`] = contactId;
        }
        if (organizationId !== undefined) {
          _payload[`organization_id`] = organizationId;
        }
        if (redeemedBy !== undefined) {
          _payload[`redeemed_by`] = redeemedBy;
        }
        if (state !== undefined) {
          _payload[`state`] = state;
        }
        for (const _filter of filter as string[]) {
          const _eq = _filter.indexOf("=");
          if (_eq <= 0) {
            throw new Error(`--filter expects column=value, got "${_filter}"`);
          }
          _payload[_filter.slice(0, _eq)] = _filter.slice(_eq + 1);
        }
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
registerPromptSpecs(promotionsRedemptions.commands.at(-1)!, listSpecs, { method: "get" });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The row id, as it came back from the list.", type: "string", required: true, resource: { listPath: "/promotions/redemptions", hasLimit: true } },
];
promotionsRedemptions
  .command(`get`)
  .description(`Read one redemption`)
  .option(`--id <id>`, `The row id, as it came back from the list.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = `/promotions/redemptions/{id}`.replace(`{id}`, id);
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
registerPromptSpecs(promotionsRedemptions.commands.at(-1)!, getSpecs, { method: "get" });
const releaseSpecs: PromptSpec[] = [
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "Release this cart hold.", type: "string", required: false },
  { key: "orderId", option: "--order-id <order-id>", name: "order_id", description: "Release this order redemptions — a cancellation.", type: "string", required: false },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Why they came back. Carried onto the published fact.", type: "string", required: false, enum: ["cart_released","order_cancelled","returned","expired"] },
];
promotionsRedemptions
  .command(`release`)
  .description(`Abandoned carts are the majority of carts, and a hold that never came back would exhaust every campaign within a day. Releasing is not terminal: a buyer returning to a recovered cart may hold again, which is the journey every recovery mail is sent for.`)
  .option(`--cart-id <cart-id>`, `Release this cart hold.`)
  .option(`--order-id <order-id>`, `Release this order redemptions — a cancellation.`)
  .option(`--reason <reason>`, `Why they came back. Carried onto the published fact.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { cartId, orderId, reason } = await promptForMissing(
          _options,
          releaseSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = `/promotions/release`;
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (cartId !== undefined) {
          _payload[`cart_id`] = cartId;
        }
        if (orderId !== undefined) {
          _payload[`order_id`] = orderId;
        }
        if (reason !== undefined) {
          _payload[`reason`] = reason;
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
registerPromptSpecs(promotionsRedemptions.commands.at(-1)!, releaseSpecs, { method: "post" });
const reserveSpecs: PromptSpec[] = [
  { key: "cartId", option: "--cart-id <cart-id>", name: "cart_id", description: "The cart the hold is taken on.", type: "string", required: true },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The person buying.", type: "string", required: false },
  { key: "currency", option: "--currency <currency>", name: "currency", description: "The currency the amounts are stated in.", type: "string", required: false },
  { key: "fromCartId", option: "--from-cart-id <from-cart-id>", name: "from_cart_id", description: "A cart being merged into this one. Its hold is released in the same call, so the promotion is never scarcer than it really is.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The company they buy for.", type: "string", required: false },
  { key: "promotions", option: "--promotions [promotions...]", name: "promotions", description: "What this cart intends to use, as the evaluation answered it.", type: "array", required: false },
  { key: "redeemedBy", option: "--redeemed-by <redeemed-by>", name: "redeemed_by", description: "The buyer name as the caller shows it, kept on the ledger rows so a list can search it.", type: "string", required: false },
];
promotionsRedemptions
  .command(`reserve`)
  .description(`A budget nobody holds is a budget every concurrent checkout is promised, and the merchant pays the difference. The whole set is replaced rather than added to, because a buyer edits a cart until the last moment. Naming \`from_cart_id\` moves a hold instead of duplicating it, which is what a merging cart needs.`)
  .option(`--cart-id <cart-id>`, `The cart the hold is taken on.`)
  .option(`--contact-id <contact-id>`, `The person buying.`)
  .option(`--currency <currency>`, `The currency the amounts are stated in.`)
  .option(`--from-cart-id <from-cart-id>`, `A cart being merged into this one. Its hold is released in the same call, so the promotion is never scarcer than it really is.`)
  .option(`--organization-id <organization-id>`, `The company they buy for.`)
  .option(`--promotions [promotions...]`, `What this cart intends to use, as the evaluation answered it.`)
  .option(`--redeemed-by <redeemed-by>`, `The buyer name as the caller shows it, kept on the ledger rows so a list can search it.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { cartId, contactId, currency, fromCartId, organizationId, promotions, redeemedBy } = await promptForMissing(
          _options,
          reserveSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = `/promotions/reserve`;
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (cartId !== undefined) {
          _payload[`cart_id`] = cartId;
        }
        if (contactId !== undefined) {
          _payload[`contact_id`] = contactId;
        }
        if (currency !== undefined) {
          _payload[`currency`] = currency;
        }
        if (fromCartId !== undefined) {
          _payload[`from_cart_id`] = fromCartId;
        }
        if (organizationId !== undefined) {
          _payload[`organization_id`] = organizationId;
        }
        if (promotions !== undefined) {
          _payload[`promotions`] = promotions;
        }
        if (redeemedBy !== undefined) {
          _payload[`redeemed_by`] = redeemedBy;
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
registerPromptSpecs(promotionsRedemptions.commands.at(-1)!, reserveSpecs, { method: "post" });
const returnsSpecs: PromptSpec[] = [
  { key: "orderId", option: "--order-id <order-id>", name: "order_id", description: "The order goods came back from.", type: "string", required: true },
  { key: "all", option: "--all <all>", name: "all", description: "Everything came back. The same result as a cancellation, so a merchant watching campaign figures sees one answer either way.", type: "boolean", required: false },
  { key: "lines", option: "--lines [lines...]", name: "lines", description: "Which lines came back.", type: "array", required: false },
  { key: "remainingAmounts", option: "--remaining-amounts <remaining-amounts>", name: "remaining_amounts", description: "Per promotion, what the kept goods are owed — for a promotion that re-decides rather than reversing in proportion.", type: "object", required: false },
  { key: "remainingLines", option: "--remaining-lines [remaining-lines...]", name: "remaining_lines", description: "What the buyer kept. Given these, the answer says which bundles no longer form; without them it says nothing rather than guessing, because this app holds the redemption and order management holds the order.", type: "array", required: false },
  { key: "returnRef", option: "--return-ref <return-ref>", name: "return_ref", description: "The return identifier, so a repeated report credits nothing further.", type: "string", required: false },
];
promotionsRedemptions
  .command(`returns`)
  .description(`A returned line gives back the discount recorded against it, and nothing else moves — unless the promotion re-decides, which is a merchant choice and not an algorithm. Idempotent on the return reference: order management retries, and a return credited twice hands a budget back money it never spent.`)
  .option(`--order-id <order-id>`, `The order goods came back from.`)
  .option(
    `--all [value]`,
    `Everything came back. The same result as a cancellation, so a merchant watching campaign figures sees one answer either way.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--lines [lines...]`, `Which lines came back.`)
  .option(`--remaining-amounts <remaining-amounts>`, `Per promotion, what the kept goods are owed — for a promotion that re-decides rather than reversing in proportion.`)
  .option(`--remaining-lines [remaining-lines...]`, `What the buyer kept. Given these, the answer says which bundles no longer form; without them it says nothing rather than guessing, because this app holds the redemption and order management holds the order.`)
  .option(`--return-ref <return-ref>`, `The return identifier, so a repeated report credits nothing further.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { orderId, all, lines, remainingAmounts, remainingLines, returnRef } = await promptForMissing(
          _options,
          returnsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = `/promotions/returns`;
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (all !== undefined) {
          _payload[`all`] = all;
        }
        if (lines !== undefined) {
          _payload[`lines`] = lines;
        }
        if (orderId !== undefined) {
          _payload[`order_id`] = orderId;
        }
        if (remainingAmounts !== undefined) {
          _payload[`remaining_amounts`] = resolveBodyParam(remainingAmounts);
        }
        if (remainingLines !== undefined) {
          _payload[`remaining_lines`] = remainingLines;
        }
        if (returnRef !== undefined) {
          _payload[`return_ref`] = returnRef;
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
registerPromptSpecs(promotionsRedemptions.commands.at(-1)!, returnsSpecs, { method: "post" });
const revenueSpecs: PromptSpec[] = [
  { key: "from", option: "--from <from>", name: "from", description: "Only orders committed on or after this day (`YYYY-MM-DD`, from its start in UTC) or instant.", type: "string", required: false },
  { key: "to", option: "--to <to>", name: "to", description: "Only orders committed on or before this day (`YYYY-MM-DD`, to its end in UTC) or instant. A `from` after it is a 400 `invalid_value`.", type: "string", required: false },
];
promotionsRedemptions
  .command(`revenue`)
  .description(`The goods value (\`order_value\`) of the orders at least one promotion was redeemed in, each order counted ONCE however many promotions it had — unlike \`consumed_revenue\`, which counts an order with two promotions for each. Read from the redemptions that stand: an order cancelled, or returned in full for every promotion it had, no longer counts; an order committed without a value adds nothing. Per currency, because two markets' orders do not add up; \`revenue\` and \`currency\` are the currency with the most revenue. The Cockpit tile on the promotion list sums the same figure (\`order_revenue\` on the redemptions).`)
  .option(`--from <from>`, `Only orders committed on or after this day (\`YYYY-MM-DD\`, from its start in UTC) or instant.`)
  .option(`--to <to>`, `Only orders committed on or before this day (\`YYYY-MM-DD\`, to its end in UTC) or instant. A \`from\` after it is a 400 \`invalid_value\`.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { from, to } = await promptForMissing(
          _options,
          revenueSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = `/promotions/revenue`;
        const _payload: RequestParams = {};
        if (from !== undefined) {
          _payload[`from`] = from;
        }
        if (to !== undefined) {
          _payload[`to`] = to;
        }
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
registerPromptSpecs(promotionsRedemptions.commands.at(-1)!, revenueSpecs, { method: "get" });
