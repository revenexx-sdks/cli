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

export const pagesDelivery = commandGroup("pages-delivery")
  .description(
    commandDescriptions["pagesDelivery"] ??
      `What a storefront calls, and the group to start in if you are building a theme. Six read-only routes, no editorial concepts in any of them: resolve one published page by slug or id into a ready-to-render block tree, list the published pages for routing and sitemaps, read the navigation menus, read the site settings the theme styles itself with, find the page a product or category renders as its template, and resolve a share token into the CURRENT unpublished state for a preview link. The page routes serve the published revision — not the live rows — with the requested language filled in from its fallback chain, block-level publish windows applied and library references expanded, so a renderer needs no second call and no knowledge of how any of it was authored.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const menusSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. A column this entity does not have, or any other shape, is refused with 400.", type: "string", required: false },
  { key: "site", option: "--site <site>", name: "site", description: "The site whose menus are answered: `shop` (the default) or `sales-portal`. Any other value is refused with 400.", type: "string", required: false, enum: ["shop","sales-portal"] },
];
pagesDelivery
  .command(`menus`)
  .description(`One call gives a theme its whole chrome: header, footer and account navigation, each under the key the theme looks it up by — of one site, the shop unless \`site\` says \`sales-portal\`. Fetch all of them once and index by \`id\`. A Sales Portal menu answers its typed items: a \`page\` item carries \`page\` (\`id\`, \`title\`, \`slug\`, \`route\`) while that page is published in the portal and is left out while it is not; \`builtin\` and \`link\` items come as stored, \`hidden\` included, so the portal shows its screens in the tenant's order and leaves out the hidden ones. A tenant without a \`main\` menu gets no entry, which is the portal's cue to show its own default navigation.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. A column this entity does not have, or any other shape, is refused with 400.`)
  .option(`--site <site>`, `The site whose menus are answered: \`shop\` (the default) or \`sales-portal\`. Any other value is refused with 400.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, site } = await promptForMissing(
          _options,
          menusSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/delivery\/menus";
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
        if (site !== undefined) {
          appendQuery(_query, "site", site, "form", true, false);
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
registerPromptSpecs(pagesDelivery.commands.at(-1)!, menusSpecs, { method: "get" });
const pageSpecs: PromptSpec[] = [
  { key: "slug", option: "--slug <slug>", name: "slug", description: "The page slug, or the slug of one of its translations, without a leading slash — the path segment the storefront routes. Either this or `id`.", type: "string", required: false },
  { key: "id", option: "--id <id>", name: "id", description: "The page id, for a storefront that already holds one (from `GET /pages/delivery/pages`). Either this or `slug`.", type: "string", required: false },
  { key: "route", option: "--route <route>", name: "route", description: "The route the page is served at — `/` for the home, as `route` on the page says. Either this, `slug` or `id`.", type: "string", required: false },
  { key: "site", option: "--site <site>", name: "site", description: "The site the page is read from: `shop` (the default) or `sales-portal`. Any other value is refused with 400.", type: "string", required: false, enum: ["shop","sales-portal"] },
  { key: "langcode", option: "--langcode <langcode>", name: "langcode", description: "Language to resolve the tree for, e.g. `de`. Falls back to the page's source language per field, so a partly translated page still renders whole.", type: "string", required: false },
  { key: "audiences", option: "--audiences <audiences>", name: "audiences", description: "Comma-separated audience codes the visitor belongs to, as the storefront resolved them for a signed-in contact (`POST /v1/audiences/memberships`). Absent means an anonymous visitor: only blocks naming no audience are shown.", type: "string", required: false },
  { key: "consents", option: "--consents <consents>", name: "consents", description: "Comma-separated consent purposes the consent manager holds for the visitor. A block or pop-up that names a `consent_purpose` is shown only when it is in this list.", type: "string", required: false },
];
pagesDelivery
  .command(`page`)
  .description(`What a storefront calls to render a URL: \`GET /pages/delivery/page?slug=about-us&langcode=de\`. Send exactly one selector — \`slug\`, \`route\` or \`id\`. \`slug\` is matched against the page and then against its translations, so a localized URL resolves to its page; \`route\` finds the page served at a route, \`/\` being the home. Only pages of one site are answered — the shop unless \`site\` says \`sales-portal\` — so the shop never serves a portal page, by any selector. The portal reads its home page "Heute" as \`?site=sales-portal&route=/\`; its block fields are the regions the tenant edits around the fixed parts of that screen. Only the PUBLISHED revision is served, so an edit in progress never leaks. What comes back is finished rather than raw: \`langcode\` is resolved field by field with the page's source language behind it, blocks whose publish window has not opened or has already closed are left out, and every library reference is expanded into the subtree it points at — so a renderer walks the tree it is given and makes no second call for any of it.`)
  .option(`--slug <slug>`, `The page slug, or the slug of one of its translations, without a leading slash — the path segment the storefront routes. Either this or \`id\`.`)
  .option(`--id <id>`, `The page id, for a storefront that already holds one (from \`GET /pages/delivery/pages\`). Either this or \`slug\`.`)
  .option(`--route <route>`, `The route the page is served at — \`/\` for the home, as \`route\` on the page says. Either this, \`slug\` or \`id\`.`)
  .option(`--site <site>`, `The site the page is read from: \`shop\` (the default) or \`sales-portal\`. Any other value is refused with 400.`)
  .option(`--langcode <langcode>`, `Language to resolve the tree for, e.g. \`de\`. Falls back to the page's source language per field, so a partly translated page still renders whole.`)
  .option(`--audiences <audiences>`, `Comma-separated audience codes the visitor belongs to, as the storefront resolved them for a signed-in contact (\`POST /v1/audiences/memberships\`). Absent means an anonymous visitor: only blocks naming no audience are shown.`)
  .option(`--consents <consents>`, `Comma-separated consent purposes the consent manager holds for the visitor. A block or pop-up that names a \`consent_purpose\` is shown only when it is in this list.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { slug, id, route, site, langcode, audiences, consents } = await promptForMissing(
          _options,
          pageSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/delivery\/page";
        const _query: QueryPair[] = [];
        if (slug !== undefined) {
          appendQuery(_query, "slug", slug, "form", true, false);
        }
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (route !== undefined) {
          appendQuery(_query, "route", route, "form", true, false);
        }
        if (site !== undefined) {
          appendQuery(_query, "site", site, "form", true, false);
        }
        if (langcode !== undefined) {
          appendQuery(_query, "langcode", langcode, "form", true, false);
        }
        if (audiences !== undefined) {
          appendQuery(_query, "audiences", audiences, "form", true, false);
        }
        if (consents !== undefined) {
          appendQuery(_query, "consents", consents, "form", true, false);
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
registerPromptSpecs(pagesDelivery.commands.at(-1)!, pageSpecs, { method: "get" });
const pagesSpecs: PromptSpec[] = [
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 100, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. A column this entity does not have, or any other shape, is refused with 400.", type: "string", required: false },
  { key: "bundle", option: "--bundle <bundle>", name: "bundle", description: "Exact page type — how a theme asks for just its landing pages. The value set belongs to the active theme.", type: "string", required: false },
  { key: "updatedSince", option: "--updated-since <updated-since>", name: "updated_since", description: "Only pages whose record changed at or after this moment (`updated_at`). A publish, a status change and a restore all change it. Anything that is not an ISO 8601 date-time is refused with 400.", type: "string", required: false },
  { key: "site", option: "--site <site>", name: "site", description: "The site whose published pages are listed — a shop sitemap leaves it out and lists the shop only: `shop` (the default) or `sales-portal`. Any other value is refused with 400.", type: "string", required: false, enum: ["shop","sales-portal"] },
];
pagesDelivery
  .command(`pages`)
  .description(`The route a sitemap, a static build or a link picker is generated from. Only pages that can be delivered — published AND pointing at the revision a publish wrote, so a page created under a "published" default and never published is not listed — and never a soft-deleted one; \`filter\` echoes the predicates the route applies on its own. A \`?status=\` of your own is ignored: this route is the published view by definition. Each page comes with its addresses in every language, the storefront route it is served at when that is not its slug, when it went live, whether it may be indexed, and whether it renders as another record's template. \`?updated_since=\` keeps a rebuild to the pages that changed. A page that stops being published drops out of this list; that is announced as \`page.unpublished\`, \`page.archived\` or \`page.trashed\`, and a page deleted outright as \`page.deleted\`, each with the page id as \`topic_id\`.`)
  .option(`--limit <limit>`, `Page size (default 100, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. A column this entity does not have, or any other shape, is refused with 400.`)
  .option(`--bundle <bundle>`, `Exact page type — how a theme asks for just its landing pages. The value set belongs to the active theme.`)
  .option(`--updated-since <updated-since>`, `Only pages whose record changed at or after this moment (\`updated_at\`). A publish, a status change and a restore all change it. Anything that is not an ISO 8601 date-time is refused with 400.`)
  .option(`--site <site>`, `The site whose published pages are listed — a shop sitemap leaves it out and lists the shop only: \`shop\` (the default) or \`sales-portal\`. Any other value is refused with 400.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { limit, offset, order, bundle, updatedSince, site } = await promptForMissing(
          _options,
          pagesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/delivery\/pages";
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
        if (bundle !== undefined) {
          appendQuery(_query, "bundle", bundle, "form", true, false);
        }
        if (updatedSince !== undefined) {
          appendQuery(_query, "updated_since", updatedSince, "form", true, false);
        }
        if (site !== undefined) {
          appendQuery(_query, "site", site, "form", true, false);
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
registerPromptSpecs(pagesDelivery.commands.at(-1)!, pagesSpecs, { method: "get" });
const popupsSpecs: PromptSpec[] = [
  { key: "langcode", option: "--langcode <langcode>", name: "langcode", description: "Language to resolve the content for. Falls back to the source language.", type: "string", required: false },
  { key: "audiences", option: "--audiences <audiences>", name: "audiences", description: "Comma-separated audience codes the visitor belongs to, as the storefront resolved them for a signed-in contact (`POST /v1/audiences/memberships`). Absent means an anonymous visitor: only blocks naming no audience are shown.", type: "string", required: false },
  { key: "consents", option: "--consents <consents>", name: "consents", description: "Comma-separated consent purposes the consent manager holds for the visitor. A block or pop-up that names a `consent_purpose` is shown only when it is in this list.", type: "string", required: false },
];
pagesDelivery
  .command(`popups`)
  .description(`What a storefront asks on every page: the pop-ups switched on, inside their window and visible to this visitor — \`audiences\` and \`consents\` as for a page; anonymous sees only those naming no audience — with their content resolved in \`langcode\`. The storefront applies the trigger and the frequency and posts impressions and clicks to the campaigns app (\`POST /v1/campaigns/touches\`).`)
  .option(`--langcode <langcode>`, `Language to resolve the content for. Falls back to the source language.`)
  .option(`--audiences <audiences>`, `Comma-separated audience codes the visitor belongs to, as the storefront resolved them for a signed-in contact (\`POST /v1/audiences/memberships\`). Absent means an anonymous visitor: only blocks naming no audience are shown.`)
  .option(`--consents <consents>`, `Comma-separated consent purposes the consent manager holds for the visitor. A block or pop-up that names a \`consent_purpose\` is shown only when it is in this list.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { langcode, audiences, consents } = await promptForMissing(
          _options,
          popupsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/delivery\/popups";
        const _query: QueryPair[] = [];
        if (langcode !== undefined) {
          appendQuery(_query, "langcode", langcode, "form", true, false);
        }
        if (audiences !== undefined) {
          appendQuery(_query, "audiences", audiences, "form", true, false);
        }
        if (consents !== undefined) {
          appendQuery(_query, "consents", consents, "form", true, false);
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
registerPromptSpecs(pagesDelivery.commands.at(-1)!, popupsSpecs, { method: "get" });
const previewSpecs: PromptSpec[] = [
  { key: "previewToken", option: "--preview-token <preview-token>", name: "token", description: "The token handed out by POST /pages/editor/{page_id}/preview-grant.", type: "string", required: true, secret: true },
  { key: "langcode", option: "--langcode <langcode>", name: "langcode", description: "Language to resolve the tree for. Falls back to the page's source language, per field.", type: "string", required: false },
];
pagesDelivery
  .command(`preview`)
  .description(`The same shape \`GET /pages/delivery/page\` answers, built from the UNPUBLISHED working copy instead of the published revision — so a reviewer without an editor account sees exactly what the storefront would render.`)
  .option(`--preview-token <preview-token>`, `The token handed out by POST /pages/editor/{page_id}/preview-grant.`)
  .option(`--langcode <langcode>`, `Language to resolve the tree for. Falls back to the page's source language, per field.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { previewToken, langcode } = await promptForMissing(
          _options,
          previewSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/delivery\/preview\/{token}".replace("{token}", encodeURIComponent(simpleValue(previewToken, false, false)));
        const _query: QueryPair[] = [];
        if (langcode !== undefined) {
          appendQuery(_query, "langcode", langcode, "form", true, false);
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
registerPromptSpecs(pagesDelivery.commands.at(-1)!, previewSpecs, { method: "get" });
const siteSettingsSpecs: PromptSpec[] = [
  { key: "site", option: "--site <site>", name: "site", description: "The site whose settings are answered: `shop` (the default) or `sales-portal`. Any other value is refused with 400.", type: "string", required: false, enum: ["shop","sales-portal"] },
];
pagesDelivery
  .command(`site-settings`)
  .description(`What a theme styles the whole storefront with, in one object keyed by setting name, for one site — the shop unless \`site\` says \`sales-portal\`. \`appearance\`, \`design\` and \`customCss\` are always present — \`null\` when the tenant has not set them, which is the theme's cue to use its own default — and any other key the tenant set is answered alongside them.`)
  .option(`--site <site>`, `The site whose settings are answered: \`shop\` (the default) or \`sales-portal\`. Any other value is refused with 400.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { site } = await promptForMissing(
          _options,
          siteSettingsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/delivery\/site-settings";
        const _query: QueryPair[] = [];
        if (site !== undefined) {
          appendQuery(_query, "site", site, "form", true, false);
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
registerPromptSpecs(pagesDelivery.commands.at(-1)!, siteSettingsSpecs, { method: "get" });
const templateSpecs: PromptSpec[] = [
  { key: "type", option: "--type <type>", name: "type", description: "The kind of record: `product`, `category`, …", type: "string", required: false },
  { key: "id", option: "--id <id>", name: "id", description: "The record's id in the app that owns it.", type: "string", required: false },
];
pagesDelivery
  .command(`template`)
  .description(`Which page a product or a category renders with: \`GET /pages/delivery/template?type=product&id=5137\` answers \`{ "slug": "product-detail" }\`, and the theme then renders that page through \`GET /pages/delivery/page\`. 404 means "use the default template" — no page is assigned, or the one assigned is hidden or not published, so a visitor is never sent to a page delivery would refuse.`)
  .option(`--type <type>`, `The kind of record: \`product\`, \`category\`, …`)
  .option(`--id <id>`, `The record's id in the app that owns it.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { type, id } = await promptForMissing(
          _options,
          templateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/delivery\/template";
        const _query: QueryPair[] = [];
        if (type !== undefined) {
          appendQuery(_query, "type", type, "form", true, false);
        }
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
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
registerPromptSpecs(pagesDelivery.commands.at(-1)!, templateSpecs, { method: "get" });
pagesDelivery
  .command(`version`)
  .description(`One value that changes after every write that could change what the other delivery reads answer: a publish, a page hidden or deleted, a menu, a library item, a site setting or a template assignment written. A storefront that keeps delivery answers in its own memory polls this every few seconds and drops them when the value changes. Editor steps short of publishing leave it as it was. \`"0"\` until the tenant first wrote anything.`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/pages\/delivery\/version";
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
