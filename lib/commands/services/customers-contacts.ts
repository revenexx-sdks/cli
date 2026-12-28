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

export const customersContacts = commandGroup("customers-contacts")
  .description(
    commandDescriptions["customersContacts"] ??
      `The PEOPLE inside the buying companies, and everything that happens to one: the contact rows, the activity timeline (\`contact_events\` — a call, a visit, a note, plus this app's own registration decisions), the approve/reject calls that settle a pending registration, and the effective permissions a contact ends up holding. A contact is the unit that logs in — one platform user, one email, one role inside its organization — and a contact without an organization is a standalone buyer, not an error. Both routes that write a timeline entry are here, including the one addressed by an organization id, because every row is keyed by a contact.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const contactEventsListSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Filter to rows whose `id` is exactly this value. Primary key of the timeline entry.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "Filter to one person's timeline.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "Filter to one company timeline — the whole history, without fanning out over its people.", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "Filter by entry kind. One of the tenant's own activity types (GET /customers/contact-event-kinds); 'system' is the registration decision trail and is the one a caller may not file.", type: "string", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "Filter by event name — registration.submitted | registration.approved | registration.rejected | activity.<kind>. This one IS this app's own vocabulary, not the tenant's.", type: "string", required: false },
  { key: "subject", option: "--subject <subject>", name: "subject", description: "Filter to rows whose `subject` is exactly this value. One line a person can scan in a timeline. Required for an activity; a decision row carries the app's own wording.", type: "string", required: false },
  { key: "actor", option: "--actor <actor>", name: "actor", description: "Filter to rows whose `actor` is exactly this value. Who logged the entry — free text as the client supplied it (operator id or email). Null for a row the app wrote itself.", type: "string", required: false },
  { key: "occurredAt", option: "--occurred-at <occurred-at>", name: "occurred_at", description: "Exact timestamp equality on when it happened — there is no range filter on this API. Use `order=occurred_at.desc` with limit/offset to walk a timeline.", type: "string", required: false },
  { key: "dueAt", option: "--due-at <due-at>", name: "due_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When a follow-up is due. Null for an entry that is not a follow-up.", type: "string", required: false },
  { key: "assignee", option: "--assignee <assignee>", name: "assignee", description: "Filter to rows whose `assignee` is exactly this value. Who does the follow-up, as the caller named them. Null when nobody was named.", type: "string", required: false },
  { key: "doneAt", option: "--done-at <done-at>", name: "done_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the follow-up was done — set by POST /customers/contact_events/{id}/done or PUT /customers/contact_events/{id}. Null while it is open.", type: "string", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the row was written. Together with `occurred_at` this is what tells a late entry from a live one.", type: "string", required: false },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. Anything else is refused with 400.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
customersContacts
  .command(`contact-events-list`)
  .description(`A contact event is one entry on a customer's timeline: an activity somebody logged (a call, a visit, a meeting, a note) or a registration decision this app recorded itself. Every entry is keyed by a CONTACT and stamped with the organization derived from that contact, so a company's history is one indexed read rather than a join. What was filed is never edited and nothing is deleted, which is what makes it usable as evidence; only the follow-up half — due date, assignee, done — changes, through PUT /customers/contact_events/{id}. The activity feed, filtered by whichever column the question needs: \`contact_id\` for one person, \`organization_id\` for a whole company, \`kind\` for one type of activity. \`kind: "system"\` is this app's own registration decision trail (\`registration.submitted\` / \`.approved\` / \`.rejected\`), and no caller may file one of those. Paged with \`limit\`/\`offset\`/\`order\`; newest first is \`order=occurred_at.desc\`. A SALES USER is answered only the entries of the organizations in their data scope for \`revenexx.customers.activities.read\`, and the entries of a person whose \`owner_id\` is their own code: any other entry is absent from a list and its total, and a 404 at its address. A list reaches an owned person's entries outside that scope only by \`contact_id=<that person>\`; an unfiltered list is narrowed by company.`)
  .alias("customers-contact-events-list")
  .option(`--id <id>`, `Filter to rows whose \`id\` is exactly this value. Primary key of the timeline entry.`)
  .option(`--contact-id <contact-id>`, `Filter to one person's timeline.`)
  .option(`--organization-id <organization-id>`, `Filter to one company timeline — the whole history, without fanning out over its people.`)
  .option(`--kind <kind>`, `Filter by entry kind. One of the tenant's own activity types (GET /customers/contact-event-kinds); 'system' is the registration decision trail and is the one a caller may not file.`)
  .option(`--name <name>`, `Filter by event name — registration.submitted | registration.approved | registration.rejected | activity.<kind>. This one IS this app's own vocabulary, not the tenant's.`)
  .option(`--subject <subject>`, `Filter to rows whose \`subject\` is exactly this value. One line a person can scan in a timeline. Required for an activity; a decision row carries the app's own wording.`)
  .option(`--actor <actor>`, `Filter to rows whose \`actor\` is exactly this value. Who logged the entry — free text as the client supplied it (operator id or email). Null for a row the app wrote itself.`)
  .option(`--occurred-at <occurred-at>`, `Exact timestamp equality on when it happened — there is no range filter on this API. Use \`order=occurred_at.desc\` with limit/offset to walk a timeline.`)
  .option(`--due-at <due-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When a follow-up is due. Null for an entry that is not a follow-up.`)
  .option(`--assignee <assignee>`, `Filter to rows whose \`assignee\` is exactly this value. Who does the follow-up, as the caller named them. Null when nobody was named.`)
  .option(`--done-at <done-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the follow-up was done — set by POST /customers/contact_events/{id}/done or PUT /customers/contact_events/{id}. Null while it is open.`)
  .option(`--created-at <created-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the row was written. Together with \`occurred_at\` this is what tells a late entry from a live one.`)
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
        const { id, contactId, organizationId, kind, name, subject, actor, occurredAt, dueAt, assignee, doneAt, createdAt, limit, offset, order, filter } = await promptForMissing(
          _options,
          contactEventsListSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contact_events";
        const _query: QueryPair[] = [];
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (contactId !== undefined) {
          appendQuery(_query, "contact_id", contactId, "form", true, false);
        }
        if (organizationId !== undefined) {
          appendQuery(_query, "organization_id", organizationId, "form", true, false);
        }
        if (kind !== undefined) {
          appendQuery(_query, "kind", kind, "form", true, false);
        }
        if (name !== undefined) {
          appendQuery(_query, "name", name, "form", true, false);
        }
        if (subject !== undefined) {
          appendQuery(_query, "subject", subject, "form", true, false);
        }
        if (actor !== undefined) {
          appendQuery(_query, "actor", actor, "form", true, false);
        }
        if (occurredAt !== undefined) {
          appendQuery(_query, "occurred_at", occurredAt, "form", true, false);
        }
        if (dueAt !== undefined) {
          appendQuery(_query, "due_at", dueAt, "form", true, false);
        }
        if (assignee !== undefined) {
          appendQuery(_query, "assignee", assignee, "form", true, false);
        }
        if (doneAt !== undefined) {
          appendQuery(_query, "done_at", doneAt, "form", true, false);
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
registerPromptSpecs(customersContacts.commands.at(-1)!, contactEventsListSpecs, { method: "get" });
const contactEventsGetSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The contact event to read.", type: "string", required: true, resource: { listPath: "/customers/contact_events", hasLimit: true } },
];
customersContacts
  .command(`contact-events-get`)
  .description(`A contact event is one entry on a customer's timeline: an activity somebody logged (a call, a visit, a meeting, a note) or a registration decision this app recorded itself. Every entry is keyed by a CONTACT and stamped with the organization derived from that contact, so a company's history is one indexed read rather than a join. What was filed is never edited and nothing is deleted, which is what makes it usable as evidence; only the follow-up half — due date, assignee, done — changes, through PUT /customers/contact_events/{id}. One timeline entry by id. What was filed is what was recorded at the time; the due date, the assignee and the done date are as they stand now. A SALES USER is answered only the entries of the organizations in their data scope for \`revenexx.customers.activities.read\`, and the entries of a person whose \`owner_id\` is their own code: any other entry is absent from a list and its total, and a 404 at its address. A list reaches an owned person's entries outside that scope only by \`contact_id=<that person>\`; an unfiltered list is narrowed by company.`)
  .alias("customers-contact-events-get")
  .option(`--id <id>`, `The contact event to read.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          contactEventsGetSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contact_events\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersContacts.commands.at(-1)!, contactEventsGetSpecs, { method: "get" });
const listSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "Filter to exactly one person.", type: "string", required: false },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "Filter to one company's people. The company address book.", type: "string", required: false },
  { key: "email", option: "--email <email>", name: "email", description: "Filter by exact email — the one lookup that is guaranteed to return at most one person, because the address is unique per tenant.", type: "string", required: false },
  { key: "username", option: "--username <username>", name: "username", description: "Filter to rows whose `username` is exactly this value. What this person types instead of an address, unique within the tenant where it is set. Free text the shop assigns or the buyer chooses — a customer number with a name behind it, a works login, whatever the trade already says. It exists because an address is not something every B2B buyer has, and because a customer number alone names a company rather than a person.", type: "string", required: false },
  { key: "firstName", option: "--first-name <first-name>", name: "first_name", description: "Filter to rows whose `first_name` is exactly this value. Given name. Optional: an ERP import often has only a mailbox.", type: "string", required: false },
  { key: "lastName", option: "--last-name <last-name>", name: "last_name", description: "Filter to rows whose `last_name` is exactly this value. Family name. Optional for the same reason.", type: "string", required: false },
  { key: "phone", option: "--phone <phone>", name: "phone", description: "Filter to rows whose `phone` is exactly this value. Direct number of this person, as somebody typed it — free text, no format is enforced or normalized. E.164 is what an integration should send.", type: "string", required: false },
  { key: "jobTitle", option: "--job-title <job-title>", name: "job_title", description: "Filter to rows whose `job_title` is exactly this value. What this person does at the company — free text on purpose, because it is a title and not a grant. The permission ladder is `role`; overloading a job title with authority silently un-grants everyone the day the ledger is enforced.", type: "string", required: false },
  { key: "salutation", option: "--salutation <salutation>", name: "salutation", description: "Filter to rows whose `salutation` is exactly this value. How this person is addressed — free text as the storefront's form offered it (Herr, Frau, Dr., Mx.), not a code. Mail templates print it as given.", type: "string", required: false },
  { key: "role", option: "--role <role>", name: "role", description: "Filter by role. One of the tenant's own roles (GET /customers/roles) — a tenant that never edited the ledger has viewer, requester, buyer, approver, admin.", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", description: "Filter by status.", type: "string", required: false, enum: ["invited","active","blocked"] },
  { key: "shopAccess", option: "--shop-access <shop-access>", name: "shop_access", description: "Filter to rows whose `shop_access` is exactly this value. Whether this person can buy in the shop, in one word: 'can_order', 'invited' (the invitation went out), 'pending' (an application nobody decided), 'blocked' (access revoked) or 'none' (never invited, or rejected). Derived from `status`, `registration_status` and `invited_at`, never written.", type: "string", required: false, enum: ["can_order","invited","pending","blocked","none"] },
  { key: "invitedAt", option: "--invited-at <invited-at>", name: "invited_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the last shop invitation was sent. Set by POST …/invite and …/reinvite; null while none went out.", type: "string", required: false },
  { key: "accessBlockedReason", option: "--access-blocked-reason <access-blocked-reason>", name: "access_blocked_reason", description: "Filter to rows whose `access_blocked_reason` is exactly this value. Why this person's shop access was revoked, in the tenant's default language. Set by POST …/revoke-access, cleared by …/restore-access.", type: "string", required: false },
  { key: "orderApprovalMode", option: "--order-approval-mode <order-approval-mode>", name: "order_approval_mode", description: "Filter to rows whose `order_approval_mode` is exactly this value. How far `revenexx.orders.approve` is meant to reach for this person: 'none' (the default), 'limited' (up to `order_approval_limit`) or 'unlimited'. Meaningful only with a role that grants `revenexx.orders.approve`; the grant comes from the role. Recorded for the merchant and for procurement's tiered sign-off; the orders app does not read it — whoever holds revenexx.orders.approve approves or rejects a colleague's order of any amount.", type: "string", required: false, enum: ["none","limited","unlimited"] },
  { key: "orderApprovalLimit", option: "--order-approval-limit <order-approval-limit>", name: "order_approval_limit", description: "Filter to rows whose `order_approval_limit` is exactly this value. Amount ceiling for this person, in the market's currency: with the `revenexx.orders.approve` permission it is the most they are meant to sign off. Set exactly when `order_approval_mode` is 'limited', and then above 0; null otherwise. An amount, never a grant — the grant comes from the role. Recorded for the merchant and for procurement's tiered sign-off; the orders app does not read it — whoever holds revenexx.orders.approve approves or rejects a colleague's order of any amount.", type: "number", required: false },
  { key: "registrationStatus", option: "--registration-status <registration-status>", name: "registration_status", description: "Filter by registration state. `pending` IS the approval inbox — there is no second entity for it.", type: "string", required: false, enum: ["pending","approved","rejected"] },
  { key: "registrationDecidedAt", option: "--registration-decided-at <registration-decided-at>", name: "registration_decided_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When a merchant approved or rejected the application. Null while nobody has decided.", type: "string", required: false },
  { key: "registrationDecidedBy", option: "--registration-decided-by <registration-decided-by>", name: "registration_decided_by", description: "Filter to rows whose `registration_decided_by` is exactly this value. Who decided — free text as the deciding client supplied it (an operator id or an email address), not a resolvable user reference.", type: "string", required: false },
  { key: "registrationReason", option: "--registration-reason <registration-reason>", name: "registration_reason", description: "Filter to rows whose `registration_reason` is exactly this value. Why the application was declined. Always recorded here; whether the APPLICANT is ever told it is the tenant's `registration_reason_disclosed` setting, because that is a legal decision and not a template one.", type: "string", required: false },
  { key: "locale", option: "--locale <locale>", name: "locale", description: "Filter to rows whose `locale` is exactly this value. The language this person is written to in — BCP 47, and one of the store's configured locales. Null falls back to the store default.", type: "string", required: false },
  { key: "consentMarketing", option: "--consent-marketing <consent-marketing>", name: "consent_marketing", description: "Filter to rows whose `consent_marketing` is exactly this value. Whether this person may be sent marketing email. A MIRROR of the consent app (revenexx/marketing-consents): true while the person holds at least one confirmed email subscription there, written by this app from that app's events and its hourly sweep. What a contact segment for a campaign selects on. False until they say yes. Where the consent app is not installed, an import or an edit may still set it.", type: "boolean", required: false },
  { key: "lifecycleStage", option: "--lifecycle-stage <lifecycle-stage>", name: "lifecycle_stage", description: "Filter to rows whose `lifecycle_stage` is exactly this value. Where this PERSON stands in the marketing and sales funnel — a separate axis from the company's stage and from shop access. One of the tenant's contact lifecycle stages (GET /customers/contact-lifecycle-stages), seeded subscriber, lead, mql, sql, opportunity, customer. Null for a person nobody placed in the funnel. Every change is announced as `contact.lifecycle_changed`.", type: "string", required: false },
  { key: "lifecycleChangedAt", option: "--lifecycle-changed-at <lifecycle-changed-at>", name: "lifecycle_changed_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When `lifecycle_stage` last changed. Written by this app.", type: "string", required: false },
  { key: "leadSource", option: "--lead-source <lead-source>", name: "lead_source", description: "Filter to rows whose `lead_source` is exactly this value. How the person first came: form, campaign, import, trade_fair, newsletter, referral or manual. Null when nobody said.", type: "string", required: false, enum: ["form","campaign","import","trade_fair","newsletter","referral","manual"] },
  { key: "leadSourceRef", option: "--lead-source-ref <lead-source-ref>", name: "lead_source_ref", description: "Filter to rows whose `lead_source_ref` is exactly this value. What exactly they came through — a campaign id, `form:{form_id}:{submission_id}`, a fair code. Free text the caller supplied; a campaign counts a lead whose ref is its id.", type: "string", required: false },
  { key: "ownerId", option: "--owner-id <owner-id>", name: "owner_id", description: "Filter to rows whose `owner_id` is exactly this value. The sales rep who owns this person, as the rep CODE of the sales-reps app. Set by POST /customers/contacts/{contact_id}/handover, a create or an edit; a code the sales-reps app does not know is refused (`unknown_owner`), and where that app cannot be asked the code is taken as given.", type: "string", required: false },
  { key: "leadScore", option: "--lead-score <lead-score>", name: "lead_score", description: "Filter to rows whose `lead_score` is exactly this value. A score marketing writes — a whole number from 0, higher is warmer. Null until something scores the person; this app computes nothing.", type: "integer", required: false },
  { key: "consentMarketingSyncedAt", option: "--consent-marketing-synced-at <consent-marketing-synced-at>", name: "consent_marketing_synced_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the consent mirror last changed `consent_marketing`. Null while the mirror never touched the row.", type: "string", required: false },
  { key: "isPrimary", option: "--is-primary <is-primary>", name: "is_primary", description: "Filter to the primary contacts — with `organization_id`, the one person a merchant calls first at that company.", type: "boolean", required: false },
  { key: "externalUserId", option: "--external-user-id <external-user-id>", name: "external_user_id", description: "Find the contact behind a platform user id. What a storefront session resolves with when it has an auth id and needs the customer record.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "Filter to rows whose `external_id` is exactly this value. Id of this person in the system the record came from — an ERP contact number, a CRM id. Nullable, because a contact created in the shop has none and never will, and unique per tenant where it is set, which is what lets a repeated import find the row it wrote last time instead of adding a second one. Distinct from `external_user_id`, which points at the platform account: this one points OUT of the platform.", type: "string", required: false },
  { key: "sourceSyncedAt", option: "--source-synced-at <source-synced-at>", name: "source_synced_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When this row was last confirmed against its source. What a delta run asks for changes since, and what tells an operator that a feed has gone quiet — a row edited in the Cockpit does not touch it, because it says when the SOURCE was last seen, not when the row changed. Null for a row no source owns.", type: "string", required: false },
  { key: "deletedAt", option: "--deleted-at <deleted-at>", name: "deleted_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When this person was moved to the trash, or null while it is live. A person in the trash is left out of every list unless `trashed` asks for it, cannot sign in or be signed in for, and is deleted for good by a second DELETE or by the daily purge.", type: "string", required: false },
  { key: "deletedBy", option: "--deleted-by <deleted-by>", name: "deleted_by", description: "Filter to rows whose `deleted_by` is exactly this value. Who moved it to the trash, as the platform named them — an email, or `system`. Null while it is live.", type: "string", required: false },
  { key: "deletedById", option: "--deleted-by-id <deleted-by-id>", name: "deleted_by_id", description: "Filter to rows whose `deleted_by_id` is exactly this value. The platform subject of whoever moved it to the trash. Kept beside the name so the person can be pseudonymised later without losing who acted. Null while it is live, and for the system.", type: "string", required: false },
  { key: "trashBatch", option: "--trash-batch <trash-batch>", name: "trash_batch", description: "Filter to rows whose `trash_batch` is exactly this value. The trash action this record went with. An organization and the contacts it took along share one; a restore brings back exactly the records that carry it.", type: "string", required: false },
  { key: "purgeAt", option: "--purge-at <purge-at>", name: "purge_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the daily purge deletes it for good unless it is restored first: `deleted_at` plus the tenant's trash retention (30 days unless the tenant says otherwise). Null while it is live, and while the tenant has switched the automatic purge off.", type: "string", required: false },
  { key: "purgeBlockedReason", option: "--purge-blocked-reason <purge-blocked-reason>", name: "purge_blocked_reason", description: "Filter to rows whose `purge_blocked_reason` is exactly this value. Why the purge could not delete it for good — an open order, a quote, a price list another app still holds. Null when nothing stopped it. Cleared by a restore.", type: "string", required: false },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When this person record was created in this app.", type: "string", required: false },
  { key: "updatedAt", option: "--updated-at <updated-at>", name: "updated_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When any column of this row last changed.", type: "string", required: false },
  { key: "trashed", option: "--trashed <trashed>", name: "trashed", description: "Whether the trash is part of the answer. `exclude` (the default) leaves records in the trash out, `only` answers the trash itself, `include` both. A call acting for a buyer is always `exclude`.", type: "string", required: false, enum: ["exclude","only","include"] },
  { key: "limit", option: "--limit <limit>", name: "limit", description: "Page size (default 50, max 200).", type: "integer", required: false },
  { key: "offset", option: "--offset <offset>", name: "offset", description: "Row offset for pagination (default 0).", type: "integer", required: false },
  { key: "order", option: "--order <order>", name: "order", description: "Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. Anything else is refused with 400.", type: "string", required: false },
  { key: "deletionRequestedAt", option: "--deletion-requested-at <deletion-requested-at>", name: "deletion_requested_at", description: "Exact timestamp equality — this API has no range filter. To bound a period, sort with `order` and page. When the person closed their own account (POST /customers/my/account/close). They are deleted for good thirty days later at the latest, whatever the trash retention says. Null when the merchant deleted them, and cleared by a restore. Server-owned.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
customersContacts
  .command(`list`)
  .description(`A contact is a PERSON, and the unit that logs in: one platform user, one email address, one role held inside its organization. A contact without an organization is a standalone buyer rather than an error, and two people at the same company are two contacts sharing an \`organization_id\`. The people list, and the read behind an approval queue: \`registration_status=pending\` is every application waiting for a decision. Every column is a filter — \`external_user_id\` in particular is how a storefront turns a platform auth id back into a customer — and the page is \`limit\`/\`offset\`/\`order\`. A SALES USER is answered only the contacts of the organizations in their data scope for \`revenexx.customers.contacts.read\`, and the contacts whose \`owner_id\` is their own code, with or without a company: any other contact is absent from a list and its total, and a 404 at its address. A list reaches the owned contacts outside that scope only by \`owner_id=<own code>\`; an unfiltered list is narrowed by company.`)
  .option(`--id <id>`, `Filter to exactly one person.`)
  .option(`--organization-id <organization-id>`, `Filter to one company's people. The company address book.`)
  .option(`--email <email>`, `Filter by exact email — the one lookup that is guaranteed to return at most one person, because the address is unique per tenant.`)
  .option(`--username <username>`, `Filter to rows whose \`username\` is exactly this value. What this person types instead of an address, unique within the tenant where it is set. Free text the shop assigns or the buyer chooses — a customer number with a name behind it, a works login, whatever the trade already says. It exists because an address is not something every B2B buyer has, and because a customer number alone names a company rather than a person.`)
  .option(`--first-name <first-name>`, `Filter to rows whose \`first_name\` is exactly this value. Given name. Optional: an ERP import often has only a mailbox.`)
  .option(`--last-name <last-name>`, `Filter to rows whose \`last_name\` is exactly this value. Family name. Optional for the same reason.`)
  .option(`--phone <phone>`, `Filter to rows whose \`phone\` is exactly this value. Direct number of this person, as somebody typed it — free text, no format is enforced or normalized. E.164 is what an integration should send.`)
  .option(`--job-title <job-title>`, `Filter to rows whose \`job_title\` is exactly this value. What this person does at the company — free text on purpose, because it is a title and not a grant. The permission ladder is \`role\`; overloading a job title with authority silently un-grants everyone the day the ledger is enforced.`)
  .option(`--salutation <salutation>`, `Filter to rows whose \`salutation\` is exactly this value. How this person is addressed — free text as the storefront's form offered it (Herr, Frau, Dr., Mx.), not a code. Mail templates print it as given.`)
  .option(`--role <role>`, `Filter by role. One of the tenant's own roles (GET /customers/roles) — a tenant that never edited the ledger has viewer, requester, buyer, approver, admin.`)
  .option(`--status <status>`, `Filter by status.`)
  .option(`--shop-access <shop-access>`, `Filter to rows whose \`shop_access\` is exactly this value. Whether this person can buy in the shop, in one word: 'can_order', 'invited' (the invitation went out), 'pending' (an application nobody decided), 'blocked' (access revoked) or 'none' (never invited, or rejected). Derived from \`status\`, \`registration_status\` and \`invited_at\`, never written.`)
  .option(`--invited-at <invited-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the last shop invitation was sent. Set by POST …/invite and …/reinvite; null while none went out.`)
  .option(`--access-blocked-reason <access-blocked-reason>`, `Filter to rows whose \`access_blocked_reason\` is exactly this value. Why this person's shop access was revoked, in the tenant's default language. Set by POST …/revoke-access, cleared by …/restore-access.`)
  .option(`--order-approval-mode <order-approval-mode>`, `Filter to rows whose \`order_approval_mode\` is exactly this value. How far \`revenexx.orders.approve\` is meant to reach for this person: 'none' (the default), 'limited' (up to \`order_approval_limit\`) or 'unlimited'. Meaningful only with a role that grants \`revenexx.orders.approve\`; the grant comes from the role. Recorded for the merchant and for procurement's tiered sign-off; the orders app does not read it — whoever holds revenexx.orders.approve approves or rejects a colleague's order of any amount.`)
  .option(`--order-approval-limit <order-approval-limit>`, `Filter to rows whose \`order_approval_limit\` is exactly this value. Amount ceiling for this person, in the market's currency: with the \`revenexx.orders.approve\` permission it is the most they are meant to sign off. Set exactly when \`order_approval_mode\` is 'limited', and then above 0; null otherwise. An amount, never a grant — the grant comes from the role. Recorded for the merchant and for procurement's tiered sign-off; the orders app does not read it — whoever holds revenexx.orders.approve approves or rejects a colleague's order of any amount.`, parseNumber)
  .option(`--registration-status <registration-status>`, `Filter by registration state. \`pending\` IS the approval inbox — there is no second entity for it.`)
  .option(`--registration-decided-at <registration-decided-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When a merchant approved or rejected the application. Null while nobody has decided.`)
  .option(`--registration-decided-by <registration-decided-by>`, `Filter to rows whose \`registration_decided_by\` is exactly this value. Who decided — free text as the deciding client supplied it (an operator id or an email address), not a resolvable user reference.`)
  .option(`--registration-reason <registration-reason>`, `Filter to rows whose \`registration_reason\` is exactly this value. Why the application was declined. Always recorded here; whether the APPLICANT is ever told it is the tenant's \`registration_reason_disclosed\` setting, because that is a legal decision and not a template one.`)
  .option(`--locale <locale>`, `Filter to rows whose \`locale\` is exactly this value. The language this person is written to in — BCP 47, and one of the store's configured locales. Null falls back to the store default.`)
  .option(
    `--consent-marketing [value]`,
    `Filter to rows whose \`consent_marketing\` is exactly this value. Whether this person may be sent marketing email. A MIRROR of the consent app (revenexx/marketing-consents): true while the person holds at least one confirmed email subscription there, written by this app from that app's events and its hourly sweep. What a contact segment for a campaign selects on. False until they say yes. Where the consent app is not installed, an import or an edit may still set it.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--lifecycle-stage <lifecycle-stage>`, `Filter to rows whose \`lifecycle_stage\` is exactly this value. Where this PERSON stands in the marketing and sales funnel — a separate axis from the company's stage and from shop access. One of the tenant's contact lifecycle stages (GET /customers/contact-lifecycle-stages), seeded subscriber, lead, mql, sql, opportunity, customer. Null for a person nobody placed in the funnel. Every change is announced as \`contact.lifecycle_changed\`.`)
  .option(`--lifecycle-changed-at <lifecycle-changed-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When \`lifecycle_stage\` last changed. Written by this app.`)
  .option(`--lead-source <lead-source>`, `Filter to rows whose \`lead_source\` is exactly this value. How the person first came: form, campaign, import, trade_fair, newsletter, referral or manual. Null when nobody said.`)
  .option(`--lead-source-ref <lead-source-ref>`, `Filter to rows whose \`lead_source_ref\` is exactly this value. What exactly they came through — a campaign id, \`form:{form_id}:{submission_id}\`, a fair code. Free text the caller supplied; a campaign counts a lead whose ref is its id.`)
  .option(`--owner-id <owner-id>`, `Filter to rows whose \`owner_id\` is exactly this value. The sales rep who owns this person, as the rep CODE of the sales-reps app. Set by POST /customers/contacts/{contact_id}/handover, a create or an edit; a code the sales-reps app does not know is refused (\`unknown_owner\`), and where that app cannot be asked the code is taken as given.`)
  .option(`--lead-score <lead-score>`, `Filter to rows whose \`lead_score\` is exactly this value. A score marketing writes — a whole number from 0, higher is warmer. Null until something scores the person; this app computes nothing.`, parseInteger)
  .option(`--consent-marketing-synced-at <consent-marketing-synced-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the consent mirror last changed \`consent_marketing\`. Null while the mirror never touched the row.`)
  .option(
    `--is-primary [value]`,
    `Filter to the primary contacts — with \`organization_id\`, the one person a merchant calls first at that company.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--external-user-id <external-user-id>`, `Find the contact behind a platform user id. What a storefront session resolves with when it has an auth id and needs the customer record.`)
  .option(`--external-id <external-id>`, `Filter to rows whose \`external_id\` is exactly this value. Id of this person in the system the record came from — an ERP contact number, a CRM id. Nullable, because a contact created in the shop has none and never will, and unique per tenant where it is set, which is what lets a repeated import find the row it wrote last time instead of adding a second one. Distinct from \`external_user_id\`, which points at the platform account: this one points OUT of the platform.`)
  .option(`--source-synced-at <source-synced-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When this row was last confirmed against its source. What a delta run asks for changes since, and what tells an operator that a feed has gone quiet — a row edited in the Cockpit does not touch it, because it says when the SOURCE was last seen, not when the row changed. Null for a row no source owns.`)
  .option(`--deleted-at <deleted-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When this person was moved to the trash, or null while it is live. A person in the trash is left out of every list unless \`trashed\` asks for it, cannot sign in or be signed in for, and is deleted for good by a second DELETE or by the daily purge.`)
  .option(`--deleted-by <deleted-by>`, `Filter to rows whose \`deleted_by\` is exactly this value. Who moved it to the trash, as the platform named them — an email, or \`system\`. Null while it is live.`)
  .option(`--deleted-by-id <deleted-by-id>`, `Filter to rows whose \`deleted_by_id\` is exactly this value. The platform subject of whoever moved it to the trash. Kept beside the name so the person can be pseudonymised later without losing who acted. Null while it is live, and for the system.`)
  .option(`--trash-batch <trash-batch>`, `Filter to rows whose \`trash_batch\` is exactly this value. The trash action this record went with. An organization and the contacts it took along share one; a restore brings back exactly the records that carry it.`)
  .option(`--purge-at <purge-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the daily purge deletes it for good unless it is restored first: \`deleted_at\` plus the tenant's trash retention (30 days unless the tenant says otherwise). Null while it is live, and while the tenant has switched the automatic purge off.`)
  .option(`--purge-blocked-reason <purge-blocked-reason>`, `Filter to rows whose \`purge_blocked_reason\` is exactly this value. Why the purge could not delete it for good — an open order, a quote, a price list another app still holds. Null when nothing stopped it. Cleared by a restore.`)
  .option(`--created-at <created-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When this person record was created in this app.`)
  .option(`--updated-at <updated-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When any column of this row last changed.`)
  .option(`--trashed <trashed>`, `Whether the trash is part of the answer. \`exclude\` (the default) leaves records in the trash out, \`only\` answers the trash itself, \`include\` both. A call acting for a buyer is always \`exclude\`.`)
  .option(`--limit <limit>`, `Page size (default 50, max 200).`, parseInteger)
  .option(`--offset <offset>`, `Row offset for pagination (default 0).`, parseInteger)
  .option(`--order <order>`, `Sort by one column: 'column' | 'column.asc' | 'column.desc'. A bare column sorts ascending. Anything else is refused with 400.`)
  .option(`--deletion-requested-at <deletion-requested-at>`, `Exact timestamp equality — this API has no range filter. To bound a period, sort with \`order\` and page. When the person closed their own account (POST /customers/my/account/close). They are deleted for good thirty days later at the latest, whatever the trash retention says. Null when the merchant deleted them, and cleared by a restore. Server-owned.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, organizationId, email, username, firstName, lastName, phone, jobTitle, salutation, role, status, shopAccess, invitedAt, accessBlockedReason, orderApprovalMode, orderApprovalLimit, registrationStatus, registrationDecidedAt, registrationDecidedBy, registrationReason, locale, consentMarketing, lifecycleStage, lifecycleChangedAt, leadSource, leadSourceRef, ownerId, leadScore, consentMarketingSyncedAt, isPrimary, externalUserId, externalId, sourceSyncedAt, deletedAt, deletedBy, deletedById, trashBatch, purgeAt, purgeBlockedReason, createdAt, updatedAt, trashed, limit, offset, order, deletionRequestedAt, filter } = await promptForMissing(
          _options,
          listSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contacts";
        const _query: QueryPair[] = [];
        if (id !== undefined) {
          appendQuery(_query, "id", id, "form", true, false);
        }
        if (organizationId !== undefined) {
          appendQuery(_query, "organization_id", organizationId, "form", true, false);
        }
        if (email !== undefined) {
          appendQuery(_query, "email", email, "form", true, false);
        }
        if (username !== undefined) {
          appendQuery(_query, "username", username, "form", true, false);
        }
        if (firstName !== undefined) {
          appendQuery(_query, "first_name", firstName, "form", true, false);
        }
        if (lastName !== undefined) {
          appendQuery(_query, "last_name", lastName, "form", true, false);
        }
        if (phone !== undefined) {
          appendQuery(_query, "phone", phone, "form", true, false);
        }
        if (jobTitle !== undefined) {
          appendQuery(_query, "job_title", jobTitle, "form", true, false);
        }
        if (salutation !== undefined) {
          appendQuery(_query, "salutation", salutation, "form", true, false);
        }
        if (role !== undefined) {
          appendQuery(_query, "role", role, "form", true, false);
        }
        if (status !== undefined) {
          appendQuery(_query, "status", status, "form", true, false);
        }
        if (shopAccess !== undefined) {
          appendQuery(_query, "shop_access", shopAccess, "form", true, false);
        }
        if (invitedAt !== undefined) {
          appendQuery(_query, "invited_at", invitedAt, "form", true, false);
        }
        if (accessBlockedReason !== undefined) {
          appendQuery(_query, "access_blocked_reason", accessBlockedReason, "form", true, false);
        }
        if (orderApprovalMode !== undefined) {
          appendQuery(_query, "order_approval_mode", orderApprovalMode, "form", true, false);
        }
        if (orderApprovalLimit !== undefined) {
          appendQuery(_query, "order_approval_limit", orderApprovalLimit, "form", true, false);
        }
        if (registrationStatus !== undefined) {
          appendQuery(_query, "registration_status", registrationStatus, "form", true, false);
        }
        if (registrationDecidedAt !== undefined) {
          appendQuery(_query, "registration_decided_at", registrationDecidedAt, "form", true, false);
        }
        if (registrationDecidedBy !== undefined) {
          appendQuery(_query, "registration_decided_by", registrationDecidedBy, "form", true, false);
        }
        if (registrationReason !== undefined) {
          appendQuery(_query, "registration_reason", registrationReason, "form", true, false);
        }
        if (locale !== undefined) {
          appendQuery(_query, "locale", locale, "form", true, false);
        }
        if (consentMarketing !== undefined) {
          appendQuery(_query, "consent_marketing", consentMarketing, "form", true, false);
        }
        if (lifecycleStage !== undefined) {
          appendQuery(_query, "lifecycle_stage", lifecycleStage, "form", true, false);
        }
        if (lifecycleChangedAt !== undefined) {
          appendQuery(_query, "lifecycle_changed_at", lifecycleChangedAt, "form", true, false);
        }
        if (leadSource !== undefined) {
          appendQuery(_query, "lead_source", leadSource, "form", true, false);
        }
        if (leadSourceRef !== undefined) {
          appendQuery(_query, "lead_source_ref", leadSourceRef, "form", true, false);
        }
        if (ownerId !== undefined) {
          appendQuery(_query, "owner_id", ownerId, "form", true, false);
        }
        if (leadScore !== undefined) {
          appendQuery(_query, "lead_score", leadScore, "form", true, false);
        }
        if (consentMarketingSyncedAt !== undefined) {
          appendQuery(_query, "consent_marketing_synced_at", consentMarketingSyncedAt, "form", true, false);
        }
        if (isPrimary !== undefined) {
          appendQuery(_query, "is_primary", isPrimary, "form", true, false);
        }
        if (externalUserId !== undefined) {
          appendQuery(_query, "external_user_id", externalUserId, "form", true, false);
        }
        if (externalId !== undefined) {
          appendQuery(_query, "external_id", externalId, "form", true, false);
        }
        if (sourceSyncedAt !== undefined) {
          appendQuery(_query, "source_synced_at", sourceSyncedAt, "form", true, false);
        }
        if (deletedAt !== undefined) {
          appendQuery(_query, "deleted_at", deletedAt, "form", true, false);
        }
        if (deletedBy !== undefined) {
          appendQuery(_query, "deleted_by", deletedBy, "form", true, false);
        }
        if (deletedById !== undefined) {
          appendQuery(_query, "deleted_by_id", deletedById, "form", true, false);
        }
        if (trashBatch !== undefined) {
          appendQuery(_query, "trash_batch", trashBatch, "form", true, false);
        }
        if (purgeAt !== undefined) {
          appendQuery(_query, "purge_at", purgeAt, "form", true, false);
        }
        if (purgeBlockedReason !== undefined) {
          appendQuery(_query, "purge_blocked_reason", purgeBlockedReason, "form", true, false);
        }
        if (deletionRequestedAt !== undefined) {
          appendQuery(_query, "deletion_requested_at", deletionRequestedAt, "form", true, false);
        }
        if (createdAt !== undefined) {
          appendQuery(_query, "created_at", createdAt, "form", true, false);
        }
        if (updatedAt !== undefined) {
          appendQuery(_query, "updated_at", updatedAt, "form", true, false);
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
registerPromptSpecs(customersContacts.commands.at(-1)!, listSpecs, { method: "get" });
const createSpecs: PromptSpec[] = [
  { key: "email", option: "--email <email>", name: "email", description: "One of the things this person can sign in with, unique within the tenant where it is set. Changing it changes the platform login with it. It is OPTIONAL: B2B buyers without an address of their own are a routine case, and they sign in by username instead. Two people sharing one address is still not possible — a shared purchasing mailbox is one contact, not several.", type: "string", required: true },
  { key: "createdAt", option: "--created-at <created-at>", name: "created_at", description: "When this person record was created in this app. Accepted on create only from a call naming no acting contact — an operator, an import, an ERP carrying a record over with its original date. A buyer sending it, or any update changing it, is a 400 `server_owned_field`.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "Id of this person in the system the record came from — an ERP contact number, a CRM id. Nullable, because a contact created in the shop has none and never will, and unique per tenant where it is set, which is what lets a repeated import find the row it wrote last time instead of adding a second one. Distinct from `external_user_id`, which points at the platform account: this one points OUT of the platform. Writable, so a record can be adopted or a wrong id corrected — but it is the key a repeated import matches on, so changing it on a row an import owns makes the next run create a second one rather than update this.", type: "string", required: false },
  { key: "firstName", option: "--first-name <first-name>", name: "first_name", description: "Given name. Optional: an ERP import often has only a mailbox.", type: "string", required: false },
  { key: "isPrimary", option: "--is-primary <is-primary>", name: "is_primary", description: "The main contact of its organization — who a merchant calls first. At most one per company is the intent; the tenant's `primary_contact_required` setting decides whether the last one may be demoted or deleted.", type: "boolean", required: false },
  { key: "jobTitle", option: "--job-title <job-title>", name: "job_title", description: "What this person does at the company — free text on purpose, because it is a title and not a grant. The permission ladder is `role`; overloading a job title with authority silently un-grants everyone the day the ledger is enforced.", type: "string", required: false },
  { key: "lastName", option: "--last-name <last-name>", name: "last_name", description: "Family name. Optional for the same reason.", type: "string", required: false },
  { key: "locale", option: "--locale <locale>", name: "locale", description: "The language this person is written to in — BCP 47, and one of the store's configured locales. Null falls back to the store default.", type: "string", required: false },
  { key: "orderApprovalLimit", option: "--order-approval-limit <order-approval-limit>", name: "order_approval_limit", description: "Amount ceiling for this person, in the market's currency: with the `revenexx.orders.approve` permission it is the most they are meant to sign off. Set exactly when `order_approval_mode` is 'limited', and then above 0; null otherwise. An amount, never a grant — the grant comes from the role. Recorded for the merchant and for procurement's tiered sign-off; the orders app does not read it — whoever holds revenexx.orders.approve approves or rejects a colleague's order of any amount. Required with `order_approval_mode` 'limited' and refused with any other mode (400 `limited_mode_requires_limit` / `limit_requires_limited_mode`).", type: "number", required: false },
  { key: "orderApprovalMode", option: "--order-approval-mode <order-approval-mode>", name: "order_approval_mode", description: "How far `revenexx.orders.approve` is meant to reach for this person: 'none' (the default), 'limited' (up to `order_approval_limit`) or 'unlimited'. Meaningful only with a role that grants `revenexx.orders.approve`; the grant comes from the role. Recorded for the merchant and for procurement's tiered sign-off; the orders app does not read it — whoever holds revenexx.orders.approve approves or rejects a colleague's order of any amount. Default 'none'. Leaving 'limited' without sending `order_approval_limit` clears the amount.", type: "string", required: false, enum: ["none","limited","unlimited"] },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The company this person belongs to. NULL is a legitimate state, not a defect: a standalone buyer with no company behind them. Deleting the organization sets this null and keeps the person. Membership is mirrored to the platform team.", type: "string", required: false },
  { key: "phone", option: "--phone <phone>", name: "phone", description: "Direct number of this person, as somebody typed it — free text, no format is enforced or normalized. E.164 is what an integration should send.", type: "string", required: false },
  { key: "registrationStatus", option: "--registration-status <registration-status>", name: "registration_status", description: "Where this person's own application stands: 'approved' (the default, and what an open store creates), 'pending' while a merchant has yet to decide, 'rejected' once they declined. Only the approve/reject routes move it; it is ignored on an ordinary update. On CREATE only, and only to file the contact as an application: 'pending' creates the platform user disabled and routes the contact through approve/reject.", type: "string", required: false, enum: ["pending","approved"] },
  { key: "role", option: "--role <role>", name: "role", description: "The person's role INSIDE its organization, and the only thing permissions are derived from. One of the tenant's own roles (GET /customers/roles); a tenant that never edited the ledger has viewer, requester, buyer, approver, admin. Also the team role on the platform mirror. There is no global role — the same person in two companies is two contacts. A tenant that never edited the ledger has viewer, requester, buyer, approver, admin; a create without a role gets the one flagged as default, and a role the tenant does not keep is a 400.", type: "string", required: false },
  { key: "salutation", option: "--salutation <salutation>", name: "salutation", description: "How this person is addressed — free text as the storefront's form offered it (Herr, Frau, Dr., Mx.), not a code. Mail templates print it as given.", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", description: "Whether this person may act: 'invited' has been created but has not accepted, 'active' works, 'blocked' cannot log in. A create through the API defaults to 'invited'; a self-registration in an open store lands 'active'. Default 'invited' on create.", type: "string", required: false, enum: ["invited","active","blocked"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersContacts
  .command(`create`)
  .description(`A contact is a PERSON, and the unit that logs in: one platform user, one email address, one role held inside its organization. A contact without an organization is a standalone buyer rather than an error, and two people at the same company are two contacts sharing an \`organization_id\`. Creates the person and their platform login together, so a contact that exists can always sign in. \`role\` names one of this tenant's own roles and decides what they may do; \`registration_status\` may only be set to \`pending\` or \`approved\` here, because a rejection has to carry a reason and that is the reject route's job. Two rows of this tenant may not share \`email\`, \`external_user_id\` (while external_user_id IS NOT NULL), \`external_id\` (while external_id IS NOT NULL) or \`username\` (while username IS NOT NULL). A SALES USER creates a person at a company in their data scope for \`revenexx.customers.contacts.manage\` (another company is a 404), or a lead without a company under \`revenexx.customers.leads.manage\`: such a person starts at the stage \`lead\` when none is named, may not be a \`customer\`, and has no login. A person at a stage short of \`customer\` is owned by the sales user; another \`owner_id\` is refused. They may send the person's name, email, username, phone, job title, salutation, role, locale, \`is_primary\` and the pipeline fields; a registration status, an invitation, the access status, the approval limit, the consent flag, the settings, the metadata and the source keys are refused. No invitation is sent.`)
  .option(`--email <email>`, `One of the things this person can sign in with, unique within the tenant where it is set. Changing it changes the platform login with it. It is OPTIONAL: B2B buyers without an address of their own are a routine case, and they sign in by username instead. Two people sharing one address is still not possible — a shared purchasing mailbox is one contact, not several.`)
  .option(`--created-at <created-at>`, `When this person record was created in this app. Accepted on create only from a call naming no acting contact — an operator, an import, an ERP carrying a record over with its original date. A buyer sending it, or any update changing it, is a 400 \`server_owned_field\`.`)
  .option(`--external-id <external-id>`, `Id of this person in the system the record came from — an ERP contact number, a CRM id. Nullable, because a contact created in the shop has none and never will, and unique per tenant where it is set, which is what lets a repeated import find the row it wrote last time instead of adding a second one. Distinct from \`external_user_id\`, which points at the platform account: this one points OUT of the platform. Writable, so a record can be adopted or a wrong id corrected — but it is the key a repeated import matches on, so changing it on a row an import owns makes the next run create a second one rather than update this.`)
  .option(`--first-name <first-name>`, `Given name. Optional: an ERP import often has only a mailbox.`)
  .option(
    `--is-primary [value]`,
    `The main contact of its organization — who a merchant calls first. At most one per company is the intent; the tenant's \`primary_contact_required\` setting decides whether the last one may be demoted or deleted.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--job-title <job-title>`, `What this person does at the company — free text on purpose, because it is a title and not a grant. The permission ladder is \`role\`; overloading a job title with authority silently un-grants everyone the day the ledger is enforced.`)
  .option(`--last-name <last-name>`, `Family name. Optional for the same reason.`)
  .option(`--locale <locale>`, `The language this person is written to in — BCP 47, and one of the store's configured locales. Null falls back to the store default.`)
  .option(`--order-approval-limit <order-approval-limit>`, `Amount ceiling for this person, in the market's currency: with the \`revenexx.orders.approve\` permission it is the most they are meant to sign off. Set exactly when \`order_approval_mode\` is 'limited', and then above 0; null otherwise. An amount, never a grant — the grant comes from the role. Recorded for the merchant and for procurement's tiered sign-off; the orders app does not read it — whoever holds revenexx.orders.approve approves or rejects a colleague's order of any amount. Required with \`order_approval_mode\` 'limited' and refused with any other mode (400 \`limited_mode_requires_limit\` / \`limit_requires_limited_mode\`).`, parseNumber)
  .option(`--order-approval-mode <order-approval-mode>`, `How far \`revenexx.orders.approve\` is meant to reach for this person: 'none' (the default), 'limited' (up to \`order_approval_limit\`) or 'unlimited'. Meaningful only with a role that grants \`revenexx.orders.approve\`; the grant comes from the role. Recorded for the merchant and for procurement's tiered sign-off; the orders app does not read it — whoever holds revenexx.orders.approve approves or rejects a colleague's order of any amount. Default 'none'. Leaving 'limited' without sending \`order_approval_limit\` clears the amount.`)
  .option(`--organization-id <organization-id>`, `The company this person belongs to. NULL is a legitimate state, not a defect: a standalone buyer with no company behind them. Deleting the organization sets this null and keeps the person. Membership is mirrored to the platform team.`)
  .option(`--phone <phone>`, `Direct number of this person, as somebody typed it — free text, no format is enforced or normalized. E.164 is what an integration should send.`)
  .option(`--registration-status <registration-status>`, `Where this person's own application stands: 'approved' (the default, and what an open store creates), 'pending' while a merchant has yet to decide, 'rejected' once they declined. Only the approve/reject routes move it; it is ignored on an ordinary update. On CREATE only, and only to file the contact as an application: 'pending' creates the platform user disabled and routes the contact through approve/reject.`)
  .option(`--role <role>`, `The person's role INSIDE its organization, and the only thing permissions are derived from. One of the tenant's own roles (GET /customers/roles); a tenant that never edited the ledger has viewer, requester, buyer, approver, admin. Also the team role on the platform mirror. There is no global role — the same person in two companies is two contacts. A tenant that never edited the ledger has viewer, requester, buyer, approver, admin; a create without a role gets the one flagged as default, and a role the tenant does not keep is a 400.`)
  .option(`--salutation <salutation>`, `How this person is addressed — free text as the storefront's form offered it (Herr, Frau, Dr., Mx.), not a code. Mail templates print it as given.`)
  .option(`--status <status>`, `Whether this person may act: 'invited' has been created but has not accepted, 'active' works, 'blocked' cannot log in. A create through the API defaults to 'invited'; a self-registration in an open store lands 'active'. Default 'invited' on create.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { email, createdAt, externalId, firstName, isPrimary, jobTitle, lastName, locale, orderApprovalLimit, orderApprovalMode, organizationId, phone, registrationStatus, role, salutation, status, idempotencyKey } = await promptForMissing(
          _options,
          createSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contacts";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (createdAt !== undefined) {
          _payload["created_at"] = createdAt;
        }
        if (email !== undefined) {
          _payload["email"] = email;
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (firstName !== undefined) {
          _payload["first_name"] = firstName;
        }
        if (isPrimary !== undefined) {
          _payload["is_primary"] = isPrimary;
        }
        if (jobTitle !== undefined) {
          _payload["job_title"] = jobTitle;
        }
        if (lastName !== undefined) {
          _payload["last_name"] = lastName;
        }
        if (locale !== undefined) {
          _payload["locale"] = locale;
        }
        if (orderApprovalLimit !== undefined) {
          _payload["order_approval_limit"] = orderApprovalLimit;
        }
        if (orderApprovalMode !== undefined) {
          _payload["order_approval_mode"] = orderApprovalMode;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (phone !== undefined) {
          _payload["phone"] = phone;
        }
        if (registrationStatus !== undefined) {
          _payload["registration_status"] = registrationStatus;
        }
        if (role !== undefined) {
          _payload["role"] = role;
        }
        if (salutation !== undefined) {
          _payload["salutation"] = salutation;
        }
        if (status !== undefined) {
          _payload["status"] = status;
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
registerPromptSpecs(customersContacts.commands.at(-1)!, createSpecs, { method: "post" });
const setPasswordsSpecs: PromptSpec[] = [
  { key: "items", option: "--items <items>", name: "items", description: "One entry per person.", type: "object", required: true },
  { key: "actor", option: "--actor <actor>", name: "actor", description: "Who set them, for the timeline.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersContacts
  .command(`set-passwords`)
  .description(`What \`POST /customers/contacts/{contact_id}/password\` does, for up to 50 people in one call: a move from another shop, or a list of test logins. Each entry names one person by \`contact_id\`, \`external_id\`, \`email\` or \`username\` and carries \`password\` or \`password_hash\`. Each entry succeeds or fails on its own and the answer says which, in the order sent. Nobody is mailed. Merchant only.`)
  .option(`--items <items>`, `One entry per person.`)
  .option(`--actor <actor>`, `Who set them, for the timeline.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { items, actor, idempotencyKey } = await promptForMissing(
          _options,
          setPasswordsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contacts\/passwords";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["actor"] = actor;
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
registerPromptSpecs(customersContacts.commands.at(-1)!, setPasswordsSpecs, { method: "post" });
const trashEmptySpecs: PromptSpec[] = [
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersContacts
  .command(`trash-empty`)
  .description(`Deletes every contact in the trash for good, oldest first and at most fifty per call, each checked on its own exactly like a second DELETE. A contact something still blocks stays in the trash and is listed with the reason; the rest go. POST again while \`more\` is true. An administrator's right, never a buyer's.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { idempotencyKey } = await promptForMissing(
          _options,
          trashEmptySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contacts\/trash\/empty";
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
registerPromptSpecs(customersContacts.commands.at(-1)!, trashEmptySpecs, { method: "post" });
const eventsCreateSpecs: PromptSpec[] = [
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The person the entry is about. The organization is derived from them.", type: "string", required: true, resource: { listPath: "/customers/contacts", hasLimit: true } },
  { key: "subject", option: "--subject <subject>", name: "subject", description: "One line a person can scan in a timeline. Required — an entry nobody can read at a glance is not worth the row.", type: "string", required: true },
  { key: "actor", option: "--actor <actor>", name: "actor", description: "Who logged it (operator id or email). Free text; this app does not resolve it.", type: "string", required: false },
  { key: "assignee", option: "--assignee <assignee>", name: "assignee", description: "Who does the follow-up — a name or a sales-rep code, as the caller names them. Free text; this app does not resolve it.", type: "string", required: false },
  { key: "dueAt", option: "--due-at <due-at>", name: "due_at", description: "When the follow-up is due. Makes the entry a follow-up: it is listed under Follow-ups until POST /customers/contact_events/{id}/done. Null or absent: a plain entry.", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "What happened. 'system' is deliberately NOT accepted — those rows are the registration decision trail and are written by the approve/reject routes. Default 'note'.", type: "string", required: false, enum: ["note","call","email","meeting","visit","task"] },
  { key: "note", option: "--note <note>", name: "note", description: "The long form. Stored inside the event payload as `note`, not as a column of its own.", type: "string", required: false },
  { key: "occurredAt", option: "--occurred-at <occurred-at>", name: "occurred_at", description: "When it actually happened. Defaults to now — a call logged on Monday about Friday should say Friday.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersContacts
  .command(`events-create`)
  .description(`This is how a call, a visit, a meeting, an email or a plain note reaches one person's timeline. It writes a contact_events row with kind != 'system' and emits contact_event.created, so an activity travels on the same bus as a registration decision and a timeline is one query rather than a union. organization_id is DERIVED from the contact, never taken from the body — an activity cannot be filed under a company the person does not belong to. A SALES USER needs \`revenexx.customers.activities.manage\` and reaches only the people, companies and entries of the organizations in their data scope for that key, and the people they own (\`owner_id\` is their code) with their entries: any other one is a 404, and nothing is written.`)
  .option(`--contact-id <contact-id>`, `The person the entry is about. The organization is derived from them.`)
  .option(`--subject <subject>`, `One line a person can scan in a timeline. Required — an entry nobody can read at a glance is not worth the row.`)
  .option(`--actor <actor>`, `Who logged it (operator id or email). Free text; this app does not resolve it.`)
  .option(`--assignee <assignee>`, `Who does the follow-up — a name or a sales-rep code, as the caller names them. Free text; this app does not resolve it.`)
  .option(`--due-at <due-at>`, `When the follow-up is due. Makes the entry a follow-up: it is listed under Follow-ups until POST /customers/contact_events/{id}/done. Null or absent: a plain entry.`)
  .option(`--kind <kind>`, `What happened. 'system' is deliberately NOT accepted — those rows are the registration decision trail and are written by the approve/reject routes. Default 'note'.`)
  .option(`--note <note>`, `The long form. Stored inside the event payload as \`note\`, not as a column of its own.`)
  .option(`--occurred-at <occurred-at>`, `When it actually happened. Defaults to now — a call logged on Monday about Friday should say Friday.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { contactId, subject, actor, assignee, dueAt, kind, note, occurredAt, idempotencyKey } = await promptForMissing(
          _options,
          eventsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contacts\/{contact_id}\/events".replace("{contact_id}", encodeURIComponent(simpleValue(contactId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["actor"] = actor;
        }
        if (assignee !== undefined) {
          _payload["assignee"] = assignee;
        }
        if (dueAt !== undefined) {
          _payload["due_at"] = dueAt;
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (note !== undefined) {
          _payload["note"] = note;
        }
        if (occurredAt !== undefined) {
          _payload["occurred_at"] = occurredAt;
        }
        if (subject !== undefined) {
          _payload["subject"] = subject;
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
registerPromptSpecs(customersContacts.commands.at(-1)!, eventsCreateSpecs, { method: "post" });
const identitySpecs: PromptSpec[] = [
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The person whose login is missing.", type: "string", required: true, resource: { listPath: "/customers/contacts", hasLimit: true } },
  { key: "createdBy", option: "--created-by <created-by>", name: "created_by", description: "Who ordered the repair, for the timeline entry. An automated sweep names itself here.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersContacts
  .command(`identity`)
  .description(`Repair the one contact an import leaves unable to sign in. A contact created through this API is mirrored as a platform login in the same call; a contact written straight into the record by a migration or an ERP feed is not, and reads as a customer everywhere while being able to do nothing — no password, no recovery, and "no account found for that address" as the only explanation. This call creates the missing login and links it. It is idempotent: a contact that already has one is answered with it and \`created\` false, and nothing is touched, so a whole import is healed with one call per contact and is safe to re-run. It takes no password — the person is handed to \`POST /customers/auth/recovery\` and mints their own. It mirrors the state it finds: a blocked contact, or one whose registration is still pending or rejected, gets its login created DISABLED, so a repair can never hand access to somebody who was refused it. A contact in the trash gets none and is answered 409 \`in_trash\`, with the address that restores it. And it delivers nothing at all — telling the person is what the invitation is for.`)
  .option(`--contact-id <contact-id>`, `The person whose login is missing.`)
  .option(`--created-by <created-by>`, `Who ordered the repair, for the timeline entry. An automated sweep names itself here.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { contactId, createdBy, idempotencyKey } = await promptForMissing(
          _options,
          identitySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contacts\/{contact_id}\/identity".replace("{contact_id}", encodeURIComponent(simpleValue(contactId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (createdBy !== undefined) {
          _payload["created_by"] = createdBy;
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
registerPromptSpecs(customersContacts.commands.at(-1)!, identitySpecs, { method: "post" });
const inviteSpecs: PromptSpec[] = [
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The person being told. They are already a member — this only sends the message.", type: "string", required: true, resource: { listPath: "/customers/contacts", hasLimit: true } },
  { key: "invitedBy", option: "--invited-by <invited-by>", name: "invited_by", description: "Who did the inviting, as the recipient should read it. Absent, the company name is used — \"Beispiel GmbH invited you\" reads better than the name of somebody they have never heard of. Ignored on a buyer's call: the mail then names the buyer, because a name in the shop's own mail is a claim the shop makes.", type: "string", required: false },
  { key: "url", option: "--url <url>", name: "url", description: "Where the invitation points — the storefront sign-in, normally. There is no token in it: the person is already a member and only has to sign in. Absent, the shop's first link origin is used, and `invited_at` is stamped either way.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersContacts
  .command(`invite`)
  .description(`Tell somebody they were added to a company. A deliberate act rather than a side effect of creating the contact: a merchant entering a colleague from a business card is not always ready to mail them, and "added" and "told" are different decisions. No secret travels — the platform team membership is confirmed as it is created, so there is nothing to accept; the message says "you are in, here is the way in". Unlike the auth mails, a failure here IS a failure: the identity service sends nothing for this occasion, so this is the only message the person gets.`)
  .option(`--contact-id <contact-id>`, `The person being told. They are already a member — this only sends the message.`)
  .option(`--invited-by <invited-by>`, `Who did the inviting, as the recipient should read it. Absent, the company name is used — "Beispiel GmbH invited you" reads better than the name of somebody they have never heard of. Ignored on a buyer's call: the mail then names the buyer, because a name in the shop's own mail is a claim the shop makes.`)
  .option(`--url <url>`, `Where the invitation points — the storefront sign-in, normally. There is no token in it: the person is already a member and only has to sign in. Absent, the shop's first link origin is used, and \`invited_at\` is stamped either way.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { contactId, invitedBy, url, idempotencyKey } = await promptForMissing(
          _options,
          inviteSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contacts\/{contact_id}\/invite".replace("{contact_id}", encodeURIComponent(simpleValue(contactId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (invitedBy !== undefined) {
          _payload["invited_by"] = invitedBy;
        }
        if (url !== undefined) {
          _payload["url"] = url;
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
registerPromptSpecs(customersContacts.commands.at(-1)!, inviteSpecs, { method: "post" });
const setPasswordSpecs: PromptSpec[] = [
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The person whose password is set.", type: "string", required: true, resource: { listPath: "/customers/contacts", hasLimit: true } },
  { key: "actor", option: "--actor <actor>", name: "actor", description: "Who set it, for the timeline. A signed-in operator is named by the platform instead.", type: "string", required: false },
  { key: "notify", option: "--notify <notify>", name: "notify", description: "Mail the person that their password was changed. Only a person with an email address.", type: "boolean", required: false, default: "false" },
  { key: "password", option: "--password <password>", name: "password", description: "The new password, 8 to 256 characters. Exactly one of `password` and `password_hash`.", type: "string", required: false, secret: true },
  { key: "passwordHash", option: "--password-hash <password-hash>", name: "password_hash", description: "A bcrypt hash from the shop the person comes from (`$2y$`, `$2a$` or `$2b$`). Taken only for a login that has no password yet.", type: "string", required: false, secret: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersContacts
  .command(`set-password`)
  .description(`For a person a mailed reset does not reach: a login by customer number without an address, a shop whose mail is not switched on yet, a move from another shop. A person without a login gets one first. \`password\` sets or replaces the password and ends every session of the login. \`password_hash\` takes over a bcrypt hash: only for a login that has no password, so an import run twice never brings back a password its owner changed since. The state is mirrored: a blocked person can sign in with it once they are let in again. The password is never answered or written on the timeline; the timeline says who set it and when. Nobody is mailed unless \`notify\` is true, and that mail does not carry the password. Merchant only.`)
  .option(`--contact-id <contact-id>`, `The person whose password is set.`)
  .option(`--actor <actor>`, `Who set it, for the timeline. A signed-in operator is named by the platform instead.`)
  .option(
    `--notify [value]`,
    `Mail the person that their password was changed. Only a person with an email address.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--password <password>`, `The new password, 8 to 256 characters. Exactly one of \`password\` and \`password_hash\`.`)
  .option(`--password-hash <password-hash>`, `A bcrypt hash from the shop the person comes from (\`\$2y\$\`, \`\$2a\$\` or \`\$2b\$\`). Taken only for a login that has no password yet.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { contactId, actor, notify, password, passwordHash, idempotencyKey } = await promptForMissing(
          _options,
          setPasswordSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contacts\/{contact_id}\/password".replace("{contact_id}", encodeURIComponent(simpleValue(contactId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["actor"] = actor;
        }
        if (notify !== undefined) {
          _payload["notify"] = notify;
        }
        if (password !== undefined) {
          _payload["password"] = password;
        }
        if (passwordHash !== undefined) {
          _payload["password_hash"] = passwordHash;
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
registerPromptSpecs(customersContacts.commands.at(-1)!, setPasswordSpecs, { method: "post" });
const permissionsSpecs: PromptSpec[] = [
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The person whose grants are being read.", type: "string", required: true, resource: { listPath: "/customers/contacts", hasLimit: true } },
];
customersContacts
  .command(`permissions`)
  .description(`Computed from contacts.role on every call — the grants are never persisted, so this always reflects the role the contact holds right now.`)
  .option(`--contact-id <contact-id>`, `The person whose grants are being read.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { contactId } = await promptForMissing(
          _options,
          permissionsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contacts\/{contact_id}\/permissions".replace("{contact_id}", encodeURIComponent(simpleValue(contactId, false, false)));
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
registerPromptSpecs(customersContacts.commands.at(-1)!, permissionsSpecs, { method: "get" });
const registrationsApproveSpecs: PromptSpec[] = [
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The applicant. It is the CONTACT that is approved — the organization it founded is unblocked with it.", type: "string", required: true, resource: { listPath: "/customers/contacts", hasLimit: true } },
  { key: "decidedBy", option: "--decided-by <decided-by>", name: "decided_by", description: "Who approved it — recorded on the contact and carried in the event. Free text (operator id or email). An operator the gateway authenticated is recorded as themselves instead, so the Cockpit sends none.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersContacts
  .command(`registrations-approve`)
  .description(`Only reachable for a contact whose registration_status is 'pending' or 'rejected' (approving a rejection reinstates it). Enables the platform user FIRST — the password the applicant chose at submit time works immediately, no new credential is issued — then sets registration_status='approved' and status='active', and un-blocks the organization this registration itself founded. Approving an already-approved registration is a no-op that emits nothing, so a retry is safe. Writes a contact_events row named 'registration.approved'.`)
  .alias("customers-registrations-approve")
  .option(`--contact-id <contact-id>`, `The applicant. It is the CONTACT that is approved — the organization it founded is unblocked with it.`)
  .option(`--decided-by <decided-by>`, `Who approved it — recorded on the contact and carried in the event. Free text (operator id or email). An operator the gateway authenticated is recorded as themselves instead, so the Cockpit sends none.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { contactId, decidedBy, idempotencyKey } = await promptForMissing(
          _options,
          registrationsApproveSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contacts\/{contact_id}\/registration\/approve".replace("{contact_id}", encodeURIComponent(simpleValue(contactId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (decidedBy !== undefined) {
          _payload["decided_by"] = decidedBy;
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
registerPromptSpecs(customersContacts.commands.at(-1)!, registrationsApproveSpecs, { method: "post" });
const registrationsRejectSpecs: PromptSpec[] = [
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The applicant being declined.", type: "string", required: true, resource: { listPath: "/customers/contacts", hasLimit: true } },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Why the application was declined. Always stored on the contact. It only reaches the APPLICANT when the tenant's registration_reason_disclosed setting is on — the event payload then carries it, and so does the 403 the login answers.", type: "string", required: true },
  { key: "decidedBy", option: "--decided-by <decided-by>", name: "decided_by", description: "Who rejected it — recorded on the contact and carried in the event. An operator the gateway authenticated is recorded as themselves instead.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersContacts
  .command(`registrations-reject`)
  .description(`Only reachable from 'pending'. Sets registration_status='rejected' and status='blocked', keeps the platform user in place but disabled — the email must not fall free for a silent second identity, and the merchant keeps the record. Delete the contact to remove both. 'reason' is mandatory and is stored on the contact plus carried in the event payload, so the applicant can be told why. Rejecting an already-rejected registration is a no-op. Writes a contact_events row named 'registration.rejected'.`)
  .alias("customers-registrations-reject")
  .option(`--contact-id <contact-id>`, `The applicant being declined.`)
  .option(`--reason <reason>`, `Why the application was declined. Always stored on the contact. It only reaches the APPLICANT when the tenant's registration_reason_disclosed setting is on — the event payload then carries it, and so does the 403 the login answers.`)
  .option(`--decided-by <decided-by>`, `Who rejected it — recorded on the contact and carried in the event. An operator the gateway authenticated is recorded as themselves instead.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { contactId, reason, decidedBy, idempotencyKey } = await promptForMissing(
          _options,
          registrationsRejectSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contacts\/{contact_id}\/registration\/reject".replace("{contact_id}", encodeURIComponent(simpleValue(contactId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (decidedBy !== undefined) {
          _payload["decided_by"] = decidedBy;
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
registerPromptSpecs(customersContacts.commands.at(-1)!, registrationsRejectSpecs, { method: "post" });
const reinviteSpecs: PromptSpec[] = [
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The person whose invitation is sent again.", type: "string", required: true, resource: { listPath: "/customers/contacts", hasLimit: true } },
  { key: "url", option: "--url <url>", name: "url", description: "Where the invitation points. The first link origin when absent.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersContacts
  .command(`reinvite`)
  .description(`For somebody who has not taken the first invitation up: the same mail again, and \`invited_at\` moves. Only while the shop access says 'invited'. Without a \`url\` the shop's first link origin is where it points.`)
  .option(`--contact-id <contact-id>`, `The person whose invitation is sent again.`)
  .option(`--url <url>`, `Where the invitation points. The first link origin when absent.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { contactId, url, idempotencyKey } = await promptForMissing(
          _options,
          reinviteSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contacts\/{contact_id}\/reinvite".replace("{contact_id}", encodeURIComponent(simpleValue(contactId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (url !== undefined) {
          _payload["url"] = url;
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
registerPromptSpecs(customersContacts.commands.at(-1)!, reinviteSpecs, { method: "post" });
const restoreAccessSpecs: PromptSpec[] = [
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The person whose access comes back.", type: "string", required: true, resource: { listPath: "/customers/contacts", hasLimit: true } },
  { key: "actor", option: "--actor <actor>", name: "actor", description: "Who gave it back.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersContacts
  .command(`restore-access`)
  .description(`The status returns to 'active', the reason is cleared, and the login is switched on again — unless the person is an application nobody decided, whose login stays off until approval.`)
  .option(`--contact-id <contact-id>`, `The person whose access comes back.`)
  .option(`--actor <actor>`, `Who gave it back.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { contactId, actor, idempotencyKey } = await promptForMissing(
          _options,
          restoreAccessSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contacts\/{contact_id}\/restore-access".replace("{contact_id}", encodeURIComponent(simpleValue(contactId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["actor"] = actor;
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
registerPromptSpecs(customersContacts.commands.at(-1)!, restoreAccessSpecs, { method: "post" });
const revokeAccessSpecs: PromptSpec[] = [
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The person whose access is revoked.", type: "string", required: true, resource: { listPath: "/customers/contacts", hasLimit: true } },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Why the access is revoked. Stored as its words in the tenant's default language.", type: "string", required: true, enum: ["left_company","misuse","customer_request","other"] },
  { key: "actor", option: "--actor <actor>", name: "actor", description: "Who revoked it.", type: "string", required: false },
  { key: "note", option: "--note <note>", name: "note", description: "What happened, in the merchant's own words. Stored on the timeline entry.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersContacts
  .command(`revoke-access`)
  .description(`The login is switched off, the status becomes 'blocked' with the reason, and \`contact.blocked\` is published — the same as an edit to 'blocked', with the reason on the record and on the timeline. The record, the role and the history stay.`)
  .option(`--contact-id <contact-id>`, `The person whose access is revoked.`)
  .option(`--reason <reason>`, `Why the access is revoked. Stored as its words in the tenant's default language.`)
  .option(`--actor <actor>`, `Who revoked it.`)
  .option(`--note <note>`, `What happened, in the merchant's own words. Stored on the timeline entry.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { contactId, reason, actor, note, idempotencyKey } = await promptForMissing(
          _options,
          revokeAccessSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contacts\/{contact_id}\/revoke-access".replace("{contact_id}", encodeURIComponent(simpleValue(contactId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["actor"] = actor;
        }
        if (note !== undefined) {
          _payload["note"] = note;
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
registerPromptSpecs(customersContacts.commands.at(-1)!, revokeAccessSpecs, { method: "post" });
const deleteSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The contact to delete.", type: "string", required: true, resource: { listPath: "/customers/contacts", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersContacts
  .command(`delete`)
  .description(`A contact is a PERSON, and the unit that logs in: one platform user, one email address, one role held inside its organization. A contact without an organization is a standalone buyer rather than an error, and two people at the same company are two contacts sharing an \`organization_id\`. The first DELETE moves the contact to the trash: it keeps everything that points at it, leaves every list, and can no longer sign in or be signed in for. The person's platform login is switched off and every session ended, but kept — so a restore needs no new invitation. A second DELETE on a contact already in the trash deletes it for good, with its platform user — refused while another app still holds an open order, quote, purchase request or approval, an enabled punchout account, a punchout account naming the person as its fallback contact, a customer price list, an active cost centre or a personal voucher. An app that does not answer blocks too. The daily purge runs the same delete once the tenant's trash retention has run out.`)
  .option(`--id <id>`, `The contact to delete.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          deleteSpecs,
          _command,
        );
        await confirmDestructive(`customers-contacts delete`);
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contacts\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersContacts.commands.at(-1)!, deleteSpecs, { method: "delete", destructive: true });
const getSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The contact to read.", type: "string", required: true, resource: { listPath: "/customers/contacts", hasLimit: true } },
];
customersContacts
  .command(`get`)
  .description(`A contact is a PERSON, and the unit that logs in: one platform user, one email address, one role held inside its organization. A contact without an organization is a standalone buyer rather than an error, and two people at the same company are two contacts sharing an \`organization_id\`. One person by id. What they are ALLOWED to do is not in here: permissions are derived from \`role\` at read time and answered by \`GET /customers/contacts/{contact_id}/permissions\`. A SALES USER is answered only the contacts of the organizations in their data scope for \`revenexx.customers.contacts.read\`, and the contacts whose \`owner_id\` is their own code, with or without a company: any other contact is absent from a list and its total, and a 404 at its address. A list reaches the owned contacts outside that scope only by \`owner_id=<own code>\`; an unfiltered list is narrowed by company.`)
  .option(`--id <id>`, `The contact to read.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contacts\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersContacts.commands.at(-1)!, getSpecs, { method: "get" });
const updateSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The contact to update.", type: "string", required: true, resource: { listPath: "/customers/contacts", hasLimit: true } },
  { key: "email", option: "--email <email>", name: "email", description: "One of the things this person can sign in with, unique within the tenant where it is set. Changing it changes the platform login with it. It is OPTIONAL: B2B buyers without an address of their own are a routine case, and they sign in by username instead. Two people sharing one address is still not possible — a shared purchasing mailbox is one contact, not several.", type: "string", required: false },
  { key: "externalId", option: "--external-id <external-id>", name: "external_id", description: "Id of this person in the system the record came from — an ERP contact number, a CRM id. Nullable, because a contact created in the shop has none and never will, and unique per tenant where it is set, which is what lets a repeated import find the row it wrote last time instead of adding a second one. Distinct from `external_user_id`, which points at the platform account: this one points OUT of the platform. Writable, so a record can be adopted or a wrong id corrected — but it is the key a repeated import matches on, so changing it on a row an import owns makes the next run create a second one rather than update this.", type: "string", required: false },
  { key: "firstName", option: "--first-name <first-name>", name: "first_name", description: "Given name. Optional: an ERP import often has only a mailbox.", type: "string", required: false },
  { key: "isPrimary", option: "--is-primary <is-primary>", name: "is_primary", description: "The main contact of its organization — who a merchant calls first. At most one per company is the intent; the tenant's `primary_contact_required` setting decides whether the last one may be demoted or deleted.", type: "boolean", required: false },
  { key: "jobTitle", option: "--job-title <job-title>", name: "job_title", description: "What this person does at the company — free text on purpose, because it is a title and not a grant. The permission ladder is `role`; overloading a job title with authority silently un-grants everyone the day the ledger is enforced.", type: "string", required: false },
  { key: "lastName", option: "--last-name <last-name>", name: "last_name", description: "Family name. Optional for the same reason.", type: "string", required: false },
  { key: "locale", option: "--locale <locale>", name: "locale", description: "The language this person is written to in — BCP 47, and one of the store's configured locales. Null falls back to the store default.", type: "string", required: false },
  { key: "orderApprovalLimit", option: "--order-approval-limit <order-approval-limit>", name: "order_approval_limit", description: "Amount ceiling for this person, in the market's currency: with the `revenexx.orders.approve` permission it is the most they are meant to sign off. Set exactly when `order_approval_mode` is 'limited', and then above 0; null otherwise. An amount, never a grant — the grant comes from the role. Recorded for the merchant and for procurement's tiered sign-off; the orders app does not read it — whoever holds revenexx.orders.approve approves or rejects a colleague's order of any amount. Required with `order_approval_mode` 'limited' and refused with any other mode (400 `limited_mode_requires_limit` / `limit_requires_limited_mode`).", type: "number", required: false },
  { key: "orderApprovalMode", option: "--order-approval-mode <order-approval-mode>", name: "order_approval_mode", description: "How far `revenexx.orders.approve` is meant to reach for this person: 'none' (the default), 'limited' (up to `order_approval_limit`) or 'unlimited'. Meaningful only with a role that grants `revenexx.orders.approve`; the grant comes from the role. Recorded for the merchant and for procurement's tiered sign-off; the orders app does not read it — whoever holds revenexx.orders.approve approves or rejects a colleague's order of any amount. Default 'none'. Leaving 'limited' without sending `order_approval_limit` clears the amount.", type: "string", required: false, enum: ["none","limited","unlimited"] },
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The company this person belongs to. NULL is a legitimate state, not a defect: a standalone buyer with no company behind them. Deleting the organization sets this null and keeps the person. Membership is mirrored to the platform team.", type: "string", required: false },
  { key: "phone", option: "--phone <phone>", name: "phone", description: "Direct number of this person, as somebody typed it — free text, no format is enforced or normalized. E.164 is what an integration should send.", type: "string", required: false },
  { key: "role", option: "--role <role>", name: "role", description: "The person's role INSIDE its organization, and the only thing permissions are derived from. One of the tenant's own roles (GET /customers/roles); a tenant that never edited the ledger has viewer, requester, buyer, approver, admin. Also the team role on the platform mirror. There is no global role — the same person in two companies is two contacts. A tenant that never edited the ledger has viewer, requester, buyer, approver, admin; a create without a role gets the one flagged as default, and a role the tenant does not keep is a 400.", type: "string", required: false },
  { key: "salutation", option: "--salutation <salutation>", name: "salutation", description: "How this person is addressed — free text as the storefront's form offered it (Herr, Frau, Dr., Mx.), not a code. Mail templates print it as given.", type: "string", required: false },
  { key: "status", option: "--status <status>", name: "status", description: "Whether this person may act: 'invited' has been created but has not accepted, 'active' works, 'blocked' cannot log in. A create through the API defaults to 'invited'; a self-registration in an open store lands 'active'. Default 'invited' on create.", type: "string", required: false, enum: ["invited","active","blocked"] },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersContacts
  .command(`update`)
  .description(`A contact is a PERSON, and the unit that logs in: one platform user, one email address, one role held inside its organization. A contact without an organization is a standalone buyer rather than an error, and two people at the same company are two contacts sharing an \`organization_id\`. A partial update — send only what changes. \`external_user_id\` and every \`registration_*\` column are ignored: the link to platform auth is mirror-managed, and registration state is only ever moved by the approve and reject routes, which record why. Two rows of this tenant may not share \`email\`, \`external_user_id\` (while external_user_id IS NOT NULL), \`external_id\` (while external_id IS NOT NULL) or \`username\` (while username IS NOT NULL). A SALES USER reaches only the people of the organizations in their data scope for \`revenexx.customers.contacts.manage\`, and the people they own (\`owner_id\` is their code): any other person is a 404. Without that key the edit is a 403 \`permission_missing\`, and nothing is written.`)
  .option(`--id <id>`, `The contact to update.`)
  .option(`--email <email>`, `One of the things this person can sign in with, unique within the tenant where it is set. Changing it changes the platform login with it. It is OPTIONAL: B2B buyers without an address of their own are a routine case, and they sign in by username instead. Two people sharing one address is still not possible — a shared purchasing mailbox is one contact, not several.`)
  .option(`--external-id <external-id>`, `Id of this person in the system the record came from — an ERP contact number, a CRM id. Nullable, because a contact created in the shop has none and never will, and unique per tenant where it is set, which is what lets a repeated import find the row it wrote last time instead of adding a second one. Distinct from \`external_user_id\`, which points at the platform account: this one points OUT of the platform. Writable, so a record can be adopted or a wrong id corrected — but it is the key a repeated import matches on, so changing it on a row an import owns makes the next run create a second one rather than update this.`)
  .option(`--first-name <first-name>`, `Given name. Optional: an ERP import often has only a mailbox.`)
  .option(
    `--is-primary [value]`,
    `The main contact of its organization — who a merchant calls first. At most one per company is the intent; the tenant's \`primary_contact_required\` setting decides whether the last one may be demoted or deleted.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--job-title <job-title>`, `What this person does at the company — free text on purpose, because it is a title and not a grant. The permission ladder is \`role\`; overloading a job title with authority silently un-grants everyone the day the ledger is enforced.`)
  .option(`--last-name <last-name>`, `Family name. Optional for the same reason.`)
  .option(`--locale <locale>`, `The language this person is written to in — BCP 47, and one of the store's configured locales. Null falls back to the store default.`)
  .option(`--order-approval-limit <order-approval-limit>`, `Amount ceiling for this person, in the market's currency: with the \`revenexx.orders.approve\` permission it is the most they are meant to sign off. Set exactly when \`order_approval_mode\` is 'limited', and then above 0; null otherwise. An amount, never a grant — the grant comes from the role. Recorded for the merchant and for procurement's tiered sign-off; the orders app does not read it — whoever holds revenexx.orders.approve approves or rejects a colleague's order of any amount. Required with \`order_approval_mode\` 'limited' and refused with any other mode (400 \`limited_mode_requires_limit\` / \`limit_requires_limited_mode\`).`, parseNumber)
  .option(`--order-approval-mode <order-approval-mode>`, `How far \`revenexx.orders.approve\` is meant to reach for this person: 'none' (the default), 'limited' (up to \`order_approval_limit\`) or 'unlimited'. Meaningful only with a role that grants \`revenexx.orders.approve\`; the grant comes from the role. Recorded for the merchant and for procurement's tiered sign-off; the orders app does not read it — whoever holds revenexx.orders.approve approves or rejects a colleague's order of any amount. Default 'none'. Leaving 'limited' without sending \`order_approval_limit\` clears the amount.`)
  .option(`--organization-id <organization-id>`, `The company this person belongs to. NULL is a legitimate state, not a defect: a standalone buyer with no company behind them. Deleting the organization sets this null and keeps the person. Membership is mirrored to the platform team.`)
  .option(`--phone <phone>`, `Direct number of this person, as somebody typed it — free text, no format is enforced or normalized. E.164 is what an integration should send.`)
  .option(`--role <role>`, `The person's role INSIDE its organization, and the only thing permissions are derived from. One of the tenant's own roles (GET /customers/roles); a tenant that never edited the ledger has viewer, requester, buyer, approver, admin. Also the team role on the platform mirror. There is no global role — the same person in two companies is two contacts. A tenant that never edited the ledger has viewer, requester, buyer, approver, admin; a create without a role gets the one flagged as default, and a role the tenant does not keep is a 400.`)
  .option(`--salutation <salutation>`, `How this person is addressed — free text as the storefront's form offered it (Herr, Frau, Dr., Mx.), not a code. Mail templates print it as given.`)
  .option(`--status <status>`, `Whether this person may act: 'invited' has been created but has not accepted, 'active' works, 'blocked' cannot log in. A create through the API defaults to 'invited'; a self-registration in an open store lands 'active'. Default 'invited' on create.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, email, externalId, firstName, isPrimary, jobTitle, lastName, locale, orderApprovalLimit, orderApprovalMode, organizationId, phone, role, salutation, status, idempotencyKey } = await promptForMissing(
          _options,
          updateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contacts\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (email !== undefined) {
          _payload["email"] = email;
        }
        if (externalId !== undefined) {
          _payload["external_id"] = externalId;
        }
        if (firstName !== undefined) {
          _payload["first_name"] = firstName;
        }
        if (isPrimary !== undefined) {
          _payload["is_primary"] = isPrimary;
        }
        if (jobTitle !== undefined) {
          _payload["job_title"] = jobTitle;
        }
        if (lastName !== undefined) {
          _payload["last_name"] = lastName;
        }
        if (locale !== undefined) {
          _payload["locale"] = locale;
        }
        if (orderApprovalLimit !== undefined) {
          _payload["order_approval_limit"] = orderApprovalLimit;
        }
        if (orderApprovalMode !== undefined) {
          _payload["order_approval_mode"] = orderApprovalMode;
        }
        if (organizationId !== undefined) {
          _payload["organization_id"] = organizationId;
        }
        if (phone !== undefined) {
          _payload["phone"] = phone;
        }
        if (role !== undefined) {
          _payload["role"] = role;
        }
        if (salutation !== undefined) {
          _payload["salutation"] = salutation;
        }
        if (status !== undefined) {
          _payload["status"] = status;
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
registerPromptSpecs(customersContacts.commands.at(-1)!, updateSpecs, { method: "put" });
const eraseSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The person to erase.", type: "string", required: true, resource: { listPath: "/customers/contacts", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersContacts
  .command(`erase`)
  .description(`„Personendaten löschen“ — a person's erasure request under Art. 17 GDPR. It skips the trash: the contact is deleted for good right away, in the trash or not, with its platform user, its addresses and its timeline. The same checks as a final delete apply, because an open order keeps its buyer until it is closed (Art. 17(3)(b)); documents already issued keep their own snapshot in the apps that hold them. Pseudonymising the person in the record history is not done by this call yet — \`history_pseudonymised\` says so.`)
  .option(`--id <id>`, `The person to erase.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          eraseSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contacts\/{id}\/erase".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersContacts.commands.at(-1)!, eraseSpecs, { method: "post" });
const restoreSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The contact to restore.", type: "string", required: true, resource: { listPath: "/customers/contacts", hasLimit: true } },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersContacts
  .command(`restore`)
  .description(`Brings a contact back from the trash and switches its login back on unless the record itself says no (blocked, or an undecided registration). Refused while its organization is in the trash: restoring the organization brings back the contacts that went with it. Needs the same right as the delete.`)
  .option(`--id <id>`, `The contact to restore.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, idempotencyKey } = await promptForMissing(
          _options,
          restoreSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/contacts\/{id}\/restore".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(customersContacts.commands.at(-1)!, restoreSpecs, { method: "post" });
const myAccountCloseSpecs: PromptSpec[] = [
  { key: "confirm", option: "--confirm <confirm>", name: "confirm", description: "Must be `true`: the buyer was told what happens and agreed.", type: "boolean", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersContacts
  .command(`my-account-close`)
  .description(`The buyer leaves. They are signed out everywhere, cannot sign in any more and are gone from every list at once; what is stored about them is deleted for good when the tenant's trash retention runs out, thirty days later at the latest. Until then the merchant can restore the person. Their company, its orders and its documents stay. The call names nobody: it closes the account of the buyer the session belongs to.`)
  .alias("customers-my-account-close")
  .option(`--confirm <confirm>`, `Must be \`true\`: the buyer was told what happens and agreed.`, parseBool)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { confirm, idempotencyKey } = await promptForMissing(
          _options,
          myAccountCloseSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/my\/account\/close";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (confirm !== undefined) {
          _payload["confirm"] = confirm;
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
registerPromptSpecs(customersContacts.commands.at(-1)!, myAccountCloseSpecs, { method: "post" });
customersContacts
  .command(`my-preferences-get`)
  .description(`The order preferences of the buyer the session belongs to: whether every order needs a reference, what happens to missing stock, the default order list, Quick Checkout, how the listing looks and which mails they want. Personal, not the company's: a colleague keeps their own. A buyer who never saved any is answered an empty object, and the storefront applies its own defaults.`)
  .alias("customers-my-preferences-get")
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/my\/preferences";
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
const myPreferencesReplaceSpecs: PromptSpec[] = [
  { key: "preferences", option: "--preferences <preferences>", name: "preferences", description: "The buyer's own order preferences. Every key is optional: a key left out is one the buyer never chose, and the storefront applies its own default.", type: "object", required: true },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersContacts
  .command(`my-preferences-replace`)
  .description(`Replaces the whole set: a key left out is a preference the buyer no longer holds. Stored on the buyer's own contact, so the same preferences are there on every device they sign in on. Checked against the declared shape before anything is written.`)
  .alias("customers-my-preferences-replace")
  .option(`--preferences <preferences>`, `The buyer's own order preferences. Every key is optional: a key left out is one the buyer never chose, and the storefront applies its own default.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { preferences, idempotencyKey } = await promptForMissing(
          _options,
          myPreferencesReplaceSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/my\/preferences";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (preferences !== undefined) {
          _payload["preferences"] = resolveBodyParam(preferences);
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
registerPromptSpecs(customersContacts.commands.at(-1)!, myPreferencesReplaceSpecs, { method: "put" });
const organizationsEventsCreateSpecs: PromptSpec[] = [
  { key: "organizationId", option: "--organization-id <organization-id>", name: "organization_id", description: "The company the entry is filed under. A `contact_id` in the body has to belong to it.", type: "string", required: true },
  { key: "subject", option: "--subject <subject>", name: "subject", description: "One line a person can scan in a timeline. Required — an entry nobody can read at a glance is not worth the row.", type: "string", required: true },
  { key: "actor", option: "--actor <actor>", name: "actor", description: "Who logged it (operator id or email). Free text; this app does not resolve it.", type: "string", required: false },
  { key: "assignee", option: "--assignee <assignee>", name: "assignee", description: "Who does the follow-up — a name or a sales-rep code, as the caller names them. Free text; this app does not resolve it.", type: "string", required: false },
  { key: "contactId", option: "--contact-id <contact-id>", name: "contact_id", description: "The person dealt with. Must be a contact of this organization. Absent or null: an entry on the company alone.", type: "string", required: false },
  { key: "dueAt", option: "--due-at <due-at>", name: "due_at", description: "When the follow-up is due. Makes the entry a follow-up: it is listed under Follow-ups until POST /customers/contact_events/{id}/done. Null or absent: a plain entry.", type: "string", required: false },
  { key: "kind", option: "--kind <kind>", name: "kind", description: "What happened. 'system' is deliberately NOT accepted — those rows are the registration decision trail and are written by the approve/reject routes. Default 'note'.", type: "string", required: false, enum: ["note","call","email","meeting","visit","task"] },
  { key: "note", option: "--note <note>", name: "note", description: "The long form. Stored inside the event payload as `note`, not as a column of its own.", type: "string", required: false },
  { key: "occurredAt", option: "--occurred-at <occurred-at>", name: "occurred_at", description: "When it actually happened. Defaults to now — a call logged on Monday about Friday should say Friday.", type: "string", required: false },
  { key: "idempotencyKey", option: "--idempotency-key <idempotency-key>", name: "Idempotency-Key", description: "Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.\n\nThe first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked `Idempotent-Replayed: true`, and does not reach the app again. The same key with another request is `422 idempotency_key_reuse`; a call while the first is still running is `409 idempotency_key_in_use` with `Retry-After`.\n\nAnswers are kept 24 hours from the first call, for `2xx` and `4xx` only and up to 1 MB: after a `5xx` a retry with the same key runs again. The key is passed on to the app.", type: "string", required: false },
];
customersContacts
  .command(`organizations-events-create`)
  .description(`Same row as the contact route, reached from the organization. With 'contact_id' the entry is filed under that person, who must belong to THIS organization — the picker offering the contacts is not filtered, so the membership check here is what stops a call with one company being filed under someone else's person. Without 'contact_id' the entry is on the company alone and names no person: a message to a whole company, for instance (7.1.0). A SALES USER needs \`revenexx.customers.activities.manage\` and reaches only the people, companies and entries of the organizations in their data scope for that key, and the people they own (\`owner_id\` is their code) with their entries: any other one is a 404, and nothing is written.`)
  .alias("customers-organizations-events-create")
  .option(`--organization-id <organization-id>`, `The company the entry is filed under. A \`contact_id\` in the body has to belong to it.`)
  .option(`--subject <subject>`, `One line a person can scan in a timeline. Required — an entry nobody can read at a glance is not worth the row.`)
  .option(`--actor <actor>`, `Who logged it (operator id or email). Free text; this app does not resolve it.`)
  .option(`--assignee <assignee>`, `Who does the follow-up — a name or a sales-rep code, as the caller names them. Free text; this app does not resolve it.`)
  .option(`--contact-id <contact-id>`, `The person dealt with. Must be a contact of this organization. Absent or null: an entry on the company alone.`)
  .option(`--due-at <due-at>`, `When the follow-up is due. Makes the entry a follow-up: it is listed under Follow-ups until POST /customers/contact_events/{id}/done. Null or absent: a plain entry.`)
  .option(`--kind <kind>`, `What happened. 'system' is deliberately NOT accepted — those rows are the registration decision trail and are written by the approve/reject routes. Default 'note'.`)
  .option(`--note <note>`, `The long form. Stored inside the event payload as \`note\`, not as a column of its own.`)
  .option(`--occurred-at <occurred-at>`, `When it actually happened. Defaults to now — a call logged on Monday about Friday should say Friday.`)
  .option(`--idempotency-key <idempotency-key>`, `Makes a retried write safe. An opaque key of 1 to 255 visible ASCII characters, made by the caller for one request (an outbox item's id, say), unique per tenant, credential and acting person.

The first call with a key runs. A later call with the same key and the same request (method, route, query and body) is answered with the first call's answer, marked \`Idempotent-Replayed: true\`, and does not reach the app again. The same key with another request is \`422 idempotency_key_reuse\`; a call while the first is still running is \`409 idempotency_key_in_use\` with \`Retry-After\`.

Answers are kept 24 hours from the first call, for \`2xx\` and \`4xx\` only and up to 1 MB: after a \`5xx\` a retry with the same key runs again. The key is passed on to the app.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { organizationId, subject, actor, assignee, contactId, dueAt, kind, note, occurredAt, idempotencyKey } = await promptForMissing(
          _options,
          organizationsEventsCreateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/customers\/organizations\/{organization_id}\/events".replace("{organization_id}", encodeURIComponent(simpleValue(organizationId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (actor !== undefined) {
          _payload["actor"] = actor;
        }
        if (assignee !== undefined) {
          _payload["assignee"] = assignee;
        }
        if (contactId !== undefined) {
          _payload["contact_id"] = contactId;
        }
        if (dueAt !== undefined) {
          _payload["due_at"] = dueAt;
        }
        if (kind !== undefined) {
          _payload["kind"] = kind;
        }
        if (note !== undefined) {
          _payload["note"] = note;
        }
        if (occurredAt !== undefined) {
          _payload["occurred_at"] = occurredAt;
        }
        if (subject !== undefined) {
          _payload["subject"] = subject;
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
registerPromptSpecs(customersContacts.commands.at(-1)!, organizationsEventsCreateSpecs, { method: "post" });
