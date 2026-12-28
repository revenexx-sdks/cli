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

export const reviewsProducts = commandGroup("reviews-products")
  .description(
    commandDescriptions["reviewsProducts"] ??
      `What a product page shows: the published reviews of a product with its figures, per market.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const getSpecs: PromptSpec[] = [
  { key: "productId", option: "--product-id <product-id>", name: "product_id", description: "The product.", type: "string", required: true },
  { key: "market", option: "--market <market>", name: "market", description: "Only reviews written in this market, with its figures. Without it: all markets.", type: "string", required: false },
  { key: "sort", option: "--sort <sort>", name: "sort", description: "Default newest.", type: "string", required: false, enum: ["newest","oldest","rating_desc","rating_asc"] },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 10).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset.", type: "integer", required: false },
];
reviewsProducts
  .command(`get`)
  .description(`Returns the published reviews of a product with its count, average and star distribution, for one \`market\` or for all markets together. The author is named as the tenant setting \`show_reviewer_name\` says, and no contact or order id is returned. A product without reviews answers an empty list and zero figures.`)
  .option(`--product-id <product-id>`, `The product.`)
  .option(`--market <market>`, `Only reviews written in this market, with its figures. Without it: all markets.`)
  .option(`--sort <sort>`, `Default newest.`)
  .option(`--limit <limit>`, `Page size (default 10).`, parseInteger)
  .option(`--offset <offset>`, `Row offset.`, parseInteger)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { productId, market, sort, limit, offset } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/reviews\/products\/{product_id}".replace("{product_id}", encodeURIComponent(simpleValue(productId, false, false)));
        const _query: QueryPair[] = [];
        if (market !== undefined) {
          appendQuery(_query, "market", market, "form", true, false);
        }
        if (sort !== undefined) {
          appendQuery(_query, "sort", sort, "form", true, false);
        }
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
registerPromptSpecs(reviewsProducts.commands.at(-1)!, getSpecs, { method: "get" });
