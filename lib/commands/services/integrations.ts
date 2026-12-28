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

export const integrations = commandGroup("integrations")
  .description(
    commandDescriptions["integrations"] ??
      `Everything integration (PE-1670). Node packages under /v1/integrations/packages: their deployments and release rounds; a deployment builds the package and submits it as a release for review, and tenants can use a version once its round is approved. The Integration Studio under the rest of /v1/integrations: workflows and their runs, triggers and schedules, dead letters, templates, the node catalogue, connections (credentials) and secrets.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

const listCredentialTypesSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
integrations
  .command(`list-credential-types`)
  .description(`Returns the latest registered version of each credential type.`)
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
          listCredentialTypesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/credential-types";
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
registerPromptSpecs(integrations.commands.at(-1)!, listCredentialTypesSpecs, { method: "get" });
const getCredentialTypeSpecs: PromptSpec[] = [
  { key: "slug", option: "--slug <slug>", name: "slug", description: "Namespaced credential type slug.", type: "string", required: true, resource: { listPath: "/integrations/credential-types", hasLimit: false } },
];
integrations
  .command(`get-credential-type`)
  .description(`Returns the latest registered version of the credential type identified
by its namespaced slug.`)
  .option(`--slug <slug>`, `Namespaced credential type slug.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { slug } = await promptForMissing(
          _options,
          getCredentialTypeSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/credential-types\/{slug}".replace("{slug}", encodeURIComponent(simpleValue(slug, false, false)));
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
registerPromptSpecs(integrations.commands.at(-1)!, getCredentialTypeSpecs, { method: "get" });
const listCredentialsSpecs: PromptSpec[] = [
  { key: "type", option: "--type <type>", name: "type", description: "Filter by credential type slug.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
integrations
  .command(`list-credentials`)
  .description(`Returns the current tenant's credential instances, optionally filtered to
a single credential type via \`?type={slug}\`. Secrets are never exposed.`)
  .option(`--type <type>`, `Filter by credential type slug.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { type, filter } = await promptForMissing(
          _options,
          listCredentialsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/credentials";
        const _query: QueryPair[] = [];
        if (type !== undefined) {
          appendQuery(_query, "type", type, "form", true, false);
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
registerPromptSpecs(integrations.commands.at(-1)!, listCredentialsSpecs, { method: "get" });
const createCredentialSpecs: PromptSpec[] = [
  { key: "config", option: "--config <config>", name: "config", description: "Connection data for the credential type. The accepted fields are defined by the type manifest; stored encrypted and never returned.", type: "object", required: true },
  { key: "credentialTypeSlug", option: "--credential-type-slug <credential-type-slug>", name: "credential_type_slug", description: "Slug of a registered credential type the instance is created for. Must match an existing stored value.", type: "string", required: true },
  { key: "name", option: "--name <name>", name: "name", description: "Human-readable label, unique per tenant. Must not be greater than 191 characters.", type: "string", required: true },
  { key: "network", option: "--network <network>", name: "network", description: "How the credential reaches its system: null for the public internet, or a VPN route of the tenant. Only for a credential type that declares which fields a route replaces, and the route must be of the kind the type declares. Optional.", type: "string", required: false },
];
integrations
  .command(`create-credential`)
  .description(`Validates the submitted \`config\` against the credential type's declared
fields, then stores it encrypted. Returns 201 with the masked instance.

An optional \`network\` routes the credential through one of the tenant's
VPN routes (PO-829). It is accepted only for a type that declares which
fields a route replaces, and only for an existing route of the kind the
type declares; otherwise 422 naming \`network\`. Those fields are then not
required, because the route supplies them.`)
  .option(`--config <config>`, `Connection data for the credential type. The accepted fields are defined by the type manifest; stored encrypted and never returned.`)
  .option(`--credential-type-slug <credential-type-slug>`, `Slug of a registered credential type the instance is created for. Must match an existing stored value.`)
  .option(`--name <name>`, `Human-readable label, unique per tenant. Must not be greater than 191 characters.`)
  .option(`--network <network>`, `How the credential reaches its system: null for the public internet, or a VPN route of the tenant. Only for a credential type that declares which fields a route replaces, and the route must be of the kind the type declares. Optional.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { config, credentialTypeSlug, name, network } = await promptForMissing(
          _options,
          createCredentialSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/credentials";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (config !== undefined) {
          _payload["config"] = resolveBodyParam(config);
        }
        if (credentialTypeSlug !== undefined) {
          _payload["credential_type_slug"] = credentialTypeSlug;
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (network !== undefined) {
          _payload["network"] = network;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, createCredentialSpecs, { method: "post" });
const testCredentialDraftSpecs: PromptSpec[] = [
  { key: "config", option: "--config <config>", name: "config", description: "Inline connection data to exercise the type's connection test, before any instance is persisted.", type: "object", required: true },
  { key: "credentialTypeSlug", option: "--credential-type-slug <credential-type-slug>", name: "credential_type_slug", description: "Slug of the credential type to test the inline config against. Must match an existing stored value.", type: "string", required: true },
  { key: "network", option: "--network <network>", name: "network", description: "A VPN route to test through, of the kind the type declares; its current endpoint replaces the declared fields for this test. Optional.", type: "string", required: false },
];
integrations
  .command(`test-credential-draft`)
  .description(`Runs the broker connection test against an inline type + config, before
the instance is persisted. Non-blocking. An optional \`network\` tests
through that VPN route, checked as on create; a route that cannot be
used answers \`ok: false\` with its \`code\`.`)
  .option(`--config <config>`, `Inline connection data to exercise the type's connection test, before any instance is persisted.`)
  .option(`--credential-type-slug <credential-type-slug>`, `Slug of the credential type to test the inline config against. Must match an existing stored value.`)
  .option(`--network <network>`, `A VPN route to test through, of the kind the type declares; its current endpoint replaces the declared fields for this test. Optional.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { config, credentialTypeSlug, network } = await promptForMissing(
          _options,
          testCredentialDraftSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/credentials\/test";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (config !== undefined) {
          _payload["config"] = resolveBodyParam(config);
        }
        if (credentialTypeSlug !== undefined) {
          _payload["credential_type_slug"] = credentialTypeSlug;
        }
        if (network !== undefined) {
          _payload["network"] = network;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, testCredentialDraftSpecs, { method: "post" });
const deleteCredentialSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The ID of the credential.", type: "string", required: true, resource: { listPath: "/integrations/credentials", hasLimit: false } },
];
integrations
  .command(`delete-credential`)
  .description(`Delete a credential`)
  .option(`--id <id>`, `The ID of the credential.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          deleteCredentialSpecs,
          _command,
        );
        await confirmDestructive(`integrations delete-credential`);
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/credentials\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "text/plain",
        };
        const _response = await _client.call(
          `delete`,
          _apiPath,
          _headers,
          _payload,
          "text",
          _query,
        );
        process.stdout.write(String(_response));
      },
    ),
  );
registerPromptSpecs(integrations.commands.at(-1)!, deleteCredentialSpecs, { method: "delete", destructive: true });
const getCredentialSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The ID of the credential.", type: "string", required: true, resource: { listPath: "/integrations/credentials", hasLimit: false } },
];
integrations
  .command(`get-credential`)
  .description(`Show a credential`)
  .option(`--id <id>`, `The ID of the credential.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getCredentialSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/credentials\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(integrations.commands.at(-1)!, getCredentialSpecs, { method: "get" });
const updateCredentialSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The ID of the credential.", type: "string", required: true, resource: { listPath: "/integrations/credentials", hasLimit: false } },
  { key: "config", option: "--config <config>", name: "config", description: "Replacement connection data, re-validated against the credential type manifest. Optional; stored encrypted and never returned.", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "New human-readable label, unique per tenant. Optional. Must not be greater than 191 characters.", type: "string", required: false },
  { key: "network", option: "--network <network>", name: "network", description: "How the credential reaches its system: null for the public internet, or a VPN route of the tenant of the kind the type declares. Optional; omitted keeps the stored value.", type: "string", required: false },
];
integrations
  .command(`update-credential`)
  .description(`Updates the name, \`config\` and/or \`network\`. When \`config\` is supplied it
is re-validated against the credential type's declared fields; a
\`network\` is checked as on create, and \`null\` returns the credential to
the public internet. A secret left blank keeps the stored one — unless the
same edit changes any other value: a stored secret is only sent where it
was entered for, so that edit is refused and the secret has to be entered
again.`)
  .option(`--id <id>`, `The ID of the credential.`)
  .option(`--config <config>`, `Replacement connection data, re-validated against the credential type manifest. Optional; stored encrypted and never returned.`)
  .option(`--name <name>`, `New human-readable label, unique per tenant. Optional. Must not be greater than 191 characters.`)
  .option(`--network <network>`, `How the credential reaches its system: null for the public internet, or a VPN route of the tenant of the kind the type declares. Optional; omitted keeps the stored value.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, config, name, network } = await promptForMissing(
          _options,
          updateCredentialSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/credentials\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (config !== undefined) {
          _payload["config"] = resolveBodyParam(config);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (network !== undefined) {
          _payload["network"] = network;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        const _response = await _client.call(
          `patch`,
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
registerPromptSpecs(integrations.commands.at(-1)!, updateCredentialSpecs, { method: "patch" });
const testCredentialSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The ID of the credential.", type: "string", required: true, resource: { listPath: "/integrations/credentials", hasLimit: false } },
  { key: "config", option: "--config <config>", name: "config", description: "Edited connection data to try instead of the stored data, merged over it the way an update merges. Optional.", type: "object", required: false },
];
integrations
  .command(`test-credential`)
  .description(`Runs the credential type's connection test in the broker against the
stored config and records the outcome on the instance (\`last_test_at\`,
\`last_test_ok\`, \`last_test_message\`), so the answer to "do these
credentials actually work?" survives a reload — \`status\` cannot answer
that, it only tracks the OAuth refresh lifecycle. The stored config is
never modified.

\`message\` — answered and stored alike — is either one string or one
sentence per language (\`{"de": "…", "en": "…"}\`), as the credential type
wrote it (PO-400); the reader picks the language. Rows tested before that
hold a plain string.

An optional \`config\` tests an edit before it is saved: the stored config
with these values laid over it, exactly as an update would merge them — a
secret left blank keeps the stored one, unless the same edit changes any
other value, which is refused (422). Such a test is recorded only when
the values it tried are the stored ones; \`recorded\` says which it was. It
takes the \`update\` ability rather than \`view\`, because an overlay that
keeps a stored secret and changes where it is sent (a host, a base URL)
would otherwise hand that secret to whoever can read the credential.

A credential with a \`network\` is tested through that VPN route
(PO-829): the route's current endpoint replaces the fields the type
declares, and the stored values are left as they are. An optional
\`network\` tries another route (or \`null\`, the public internet) the way
an edit is tried. A route that cannot be used answers \`ok: false\` with
\`code\` \`VPN_UNAVAILABLE\` (its connection is not active) or
\`VPN_ROUTE_MISSING\` (it is gone), and is not recorded: it says nothing
about the access data.`)
  .option(`--id <id>`, `The ID of the credential.`)
  .option(`--config <config>`, `Edited connection data to try instead of the stored data, merged over it the way an update merges. Optional.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, config } = await promptForMissing(
          _options,
          testCredentialSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/credentials\/{id}\/test".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (config !== undefined) {
          _payload["config"] = resolveBodyParam(config);
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, testCredentialSpecs, { method: "post" });
const listDeadLettersSpecs: PromptSpec[] = [
  { key: "status", option: "--status [status...]", name: "status", description: "Restrict to firings in these handling states. One value, or several comma-separated (pending, replayed, discarded).", type: "array", required: false, enum: ["pending","replayed","discarded"] },
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflow_id", description: "Restrict to firings of one workflow. A workflow of another tenant is rejected. Must be at least 1.", type: "integer", required: false },
  { key: "since", option: "--since <since>", name: "since", description: "Only firings captured at or after this instant. Must be a valid date.", type: "string", required: false },
  { key: "until", option: "--until <until>", name: "until", description: "Only firings captured at or before this instant. Must not precede `since`. Must be a valid date. Must be a date after or equal to <code>since</code>.", type: "string", required: false },
  { key: "page", option: "--page <page>", name: "page", description: "Page number to retrieve (1-based). Defaults to 1. Must be at least 1.", type: "integer", required: false },
  { key: "perPage", option: "--per-page <per-page>", name: "per_page", description: "Firings per page. Clamped to the configured maximum (100) rather than rejected.", type: "integer", required: false },
  { key: "search", option: "--search <search>", name: "search", description: "Not accepted: missed firings are not searched by text. A request that sends a value is refused with 422.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
integrations
  .command(`list-dead-letters`)
  .description(`Every trigger firing across the tenant that never became a run, newest
first. Optionally narrowed by handling state, by workflow and by a time
window.

The sibling of \`GET /v1/runs\`: a firing that produced a run belongs
there, one that produced none belongs here. Each row names the workflow
it belongs to, which the per-workflow list can leave to the request path
and this one cannot.

No total is reported — \`GET /v1/dead-letters/summary\` answers "how many",
including the count of those still waiting.`)
  .option(`--status [status...]`, `Restrict to firings in these handling states. One value, or several comma-separated (pending, replayed, discarded).`)
  .option(`--workflow-id <workflow-id>`, `Restrict to firings of one workflow. A workflow of another tenant is rejected. Must be at least 1.`, parseInteger)
  .option(`--since <since>`, `Only firings captured at or after this instant. Must be a valid date.`)
  .option(`--until <until>`, `Only firings captured at or before this instant. Must not precede \`since\`. Must be a valid date. Must be a date after or equal to <code>since</code>.`)
  .option(`--page <page>`, `Page number to retrieve (1-based). Defaults to 1. Must be at least 1.`, parseInteger)
  .option(`--per-page <per-page>`, `Firings per page. Clamped to the configured maximum (100) rather than rejected.`, parseInteger)
  .option(`--search <search>`, `Not accepted: missed firings are not searched by text. A request that sends a value is refused with 422.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { status, workflowId, since, until, page, perPage, search, filter } = await promptForMissing(
          _options,
          listDeadLettersSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/dead-letters";
        const _query: QueryPair[] = [];
        if (status !== undefined) {
          appendQuery(_query, "status", status, "form", true, false);
        }
        if (workflowId !== undefined) {
          appendQuery(_query, "workflow_id", workflowId, "form", true, false);
        }
        if (since !== undefined) {
          appendQuery(_query, "since", since, "form", true, false);
        }
        if (until !== undefined) {
          appendQuery(_query, "until", until, "form", true, false);
        }
        if (page !== undefined) {
          appendQuery(_query, "page", page, "form", true, false);
        }
        if (perPage !== undefined) {
          appendQuery(_query, "per_page", perPage, "form", true, false);
        }
        if (search !== undefined) {
          appendQuery(_query, "search", search, "form", true, false);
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
registerPromptSpecs(integrations.commands.at(-1)!, listDeadLettersSpecs, { method: "get" });
const getDeadLettersSummarySpecs: PromptSpec[] = [
  { key: "status", option: "--status [status...]", name: "status", description: "Restrict to firings in these handling states. One value, or several comma-separated (pending, replayed, discarded).", type: "array", required: false, enum: ["pending","replayed","discarded"] },
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflow_id", description: "Restrict to firings of one workflow. A workflow of another tenant is rejected. Must be at least 1.", type: "integer", required: false },
  { key: "since", option: "--since <since>", name: "since", description: "Only firings captured at or after this instant. Must be a valid date.", type: "string", required: false },
  { key: "until", option: "--until <until>", name: "until", description: "Only firings captured at or before this instant. Must not precede `since`. Must be a valid date. Must be a date after or equal to <code>since</code>.", type: "string", required: false },
  { key: "page", option: "--page <page>", name: "page", description: "Page number to retrieve (1-based). Defaults to 1. Must be at least 1.", type: "integer", required: false },
  { key: "perPage", option: "--per-page <per-page>", name: "per_page", description: "Firings per page. Clamped to the configured maximum (100) rather than rejected.", type: "integer", required: false },
  { key: "search", option: "--search <search>", name: "search", description: "Not accepted: missed firings are not searched by text. A request that sends a value is refused with 422.", type: "string", required: false },
];
integrations
  .command(`get-dead-letters-summary`)
  .description(`How many firings never became runs, broken down by handling state, under
exactly the narrowing \`GET /v1/dead-letters\` accepts.

\`by_status.pending\` is the count the studio shows on its Missed runs tab
and on the dashboard: the firings still waiting to be sent through or put
aside. Every state appears, zeros included, so "none waiting" cannot read
as "not loaded yet".`)
  .option(`--status [status...]`, `Restrict to firings in these handling states. One value, or several comma-separated (pending, replayed, discarded).`)
  .option(`--workflow-id <workflow-id>`, `Restrict to firings of one workflow. A workflow of another tenant is rejected. Must be at least 1.`, parseInteger)
  .option(`--since <since>`, `Only firings captured at or after this instant. Must be a valid date.`)
  .option(`--until <until>`, `Only firings captured at or before this instant. Must not precede \`since\`. Must be a valid date. Must be a date after or equal to <code>since</code>.`)
  .option(`--page <page>`, `Page number to retrieve (1-based). Defaults to 1. Must be at least 1.`, parseInteger)
  .option(`--per-page <per-page>`, `Firings per page. Clamped to the configured maximum (100) rather than rejected.`, parseInteger)
  .option(`--search <search>`, `Not accepted: missed firings are not searched by text. A request that sends a value is refused with 422.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { status, workflowId, since, until, page, perPage, search } = await promptForMissing(
          _options,
          getDeadLettersSummarySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/dead-letters\/summary";
        const _query: QueryPair[] = [];
        if (status !== undefined) {
          appendQuery(_query, "status", status, "form", true, false);
        }
        if (workflowId !== undefined) {
          appendQuery(_query, "workflow_id", workflowId, "form", true, false);
        }
        if (since !== undefined) {
          appendQuery(_query, "since", since, "form", true, false);
        }
        if (until !== undefined) {
          appendQuery(_query, "until", until, "form", true, false);
        }
        if (page !== undefined) {
          appendQuery(_query, "page", page, "form", true, false);
        }
        if (perPage !== undefined) {
          appendQuery(_query, "per_page", perPage, "form", true, false);
        }
        if (search !== undefined) {
          appendQuery(_query, "search", search, "form", true, false);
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
registerPromptSpecs(integrations.commands.at(-1)!, getDeadLettersSummarySpecs, { method: "get" });
const discardDeadLetterSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The dead letter id.", type: "string", required: true, resource: { listPath: "/integrations/dead-letters", hasLimit: false, search: true } },
];
integrations
  .command(`discard-dead-letter`)
  .description(`Marks the dead letter \`discarded\` without starting a run.`)
  .option(`--id <id>`, `The dead letter id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          discardDeadLetterSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/dead-letters\/{id}\/discard".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, discardDeadLetterSpecs, { method: "post" });
const replayDeadLetterSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The dead letter id.", type: "string", required: true, resource: { listPath: "/integrations/dead-letters", hasLimit: false, search: true } },
];
integrations
  .command(`replay-dead-letter`)
  .description(`Starts a fresh run from the captured trigger payload + handle. Requires
the workflow to be runnable again; marks the dead letter \`replayed\`.`)
  .option(`--id <id>`, `The dead letter id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          replayDeadLetterSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/dead-letters\/{id}\/replay".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, replayDeadLetterSpecs, { method: "post" });
const listNodesSpecs: PromptSpec[] = [
  { key: "namespace", option: "--namespace <namespace>", name: "namespace", description: "Filter by the slug-derived namespace (e.g. `revenexx`).", type: "string", required: false },
  { key: "integrationsFields", option: "--integrations-fields <integrations-fields>", name: "fields", description: "Return a slim projection of each manifest. Only `summary` is accepted: it keeps what a listing needs to name, draw and group a node (`slug`, `version`, `category`, `name`, `description`, `icon`, `groups`, `paletteOrder`, `keywords`, `images`, `iteration`, and the ports trimmed to what an edge is drawn between) and leaves out the settings schemas — including the per-field `dynamic` / `dependsOn` / `dynamic-schema` markers, which a `config:resolve` walk has to read from the full manifest. The response then carries `\"fields\": \"summary\"` next to `data`.", type: "string", required: false },
  { key: "fieldsBody", option: "--fields-body <fields-body>", name: "fields_body", type: "string", required: false, enum: ["summary"] },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
integrations
  .command(`list-nodes`)
  .description(`Returns the registered nodes ordered by \`slug\` ascending, then
semver descending. Optionally filters to a single namespace via the
\`namespace\` query parameter.`)
  .option(`--namespace <namespace>`, `Filter by the slug-derived namespace (e.g. \`revenexx\`).`)
  .option(`--integrations-fields <integrations-fields>`, `Return a slim projection of each manifest. Only \`summary\` is accepted: it keeps what a listing needs to name, draw and group a node (\`slug\`, \`version\`, \`category\`, \`name\`, \`description\`, \`icon\`, \`groups\`, \`paletteOrder\`, \`keywords\`, \`images\`, \`iteration\`, and the ports trimmed to what an edge is drawn between) and leaves out the settings schemas — including the per-field \`dynamic\` / \`dependsOn\` / \`dynamic-schema\` markers, which a \`config:resolve\` walk has to read from the full manifest. The response then carries \`"fields": "summary"\` next to \`data\`.`)
  .option(`--fields-body <fields-body>`, ``)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { namespace, integrationsFields, fieldsBody, filter } = await promptForMissing(
          _options,
          listNodesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/nodes";
        const _query: QueryPair[] = [];
        if (namespace !== undefined) {
          appendQuery(_query, "namespace", namespace, "form", true, false);
        }
        if (integrationsFields !== undefined) {
          appendQuery(_query, "fields", integrationsFields, "form", true, false);
        }
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (fieldsBody !== undefined) {
          _payload["fields"] = fieldsBody;
        }
        for (const _filter of filter as string[]) {
          const _eq = _filter.indexOf("=");
          if (_eq <= 0) {
            throw new Error(`--filter expects column=value, got "${_filter}"`);
          }
          _query.push([_filter.slice(0, _eq), _filter.slice(_eq + 1)]);
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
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
registerPromptSpecs(integrations.commands.at(-1)!, listNodesSpecs, { method: "get" });
const listNodeVersionsSpecs: PromptSpec[] = [
  { key: "slug", option: "--slug <slug>", name: "slug", description: "Full node slug.", type: "string", required: true, resource: { listPath: "/integrations/nodes", hasLimit: false } },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
integrations
  .command(`list-node-versions`)
  .description(`Returns the registered versions for a given slug, semver-descending.
The slug must match at least one stored row, otherwise a 404 is
returned — there's no representation for "an empty list of
versions". The response intentionally only contains version
strings; callers that need the full row should follow up with
\`GET /nodes/{slug}/{version}\`.`)
  .option(`--slug <slug>`, `Full node slug.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { slug, filter } = await promptForMissing(
          _options,
          listNodeVersionsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/nodes\/{slug}\/versions".replace("{slug}", encodeURIComponent(simpleValue(slug, false, false)));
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
registerPromptSpecs(integrations.commands.at(-1)!, listNodeVersionsSpecs, { method: "get" });
const getNodeSpecs: PromptSpec[] = [
  { key: "slug", option: "--slug <slug>", name: "slug", description: "Full node slug.", type: "string", required: true, resource: { listPath: "/integrations/nodes", hasLimit: false } },
  { key: "integrationsVersion", option: "--integrations-version <integrations-version>", name: "version", description: "Semver, or the alias `latest` or `channel`.", type: "string", required: true },
];
integrations
  .command(`get-node`)
  .description(`Returns a single node by \`(slug, version)\`. The version may be the
literal string \`latest\`, in which case the highest semver registered
for the slug is returned, or \`channel\`, in which case the version the
tenant's release channel resolves to is returned — what a workflow step
pinned to \`channel\` runs.`)
  .option(`--slug <slug>`, `Full node slug.`)
  .option(`--integrations-version <integrations-version>`, `Semver, or the alias \`latest\` or \`channel\`.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { slug, integrationsVersion } = await promptForMissing(
          _options,
          getNodeSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/nodes\/{slug}\/{version}".replace("{slug}", encodeURIComponent(simpleValue(slug, false, false))).replace("{version}", encodeURIComponent(simpleValue(integrationsVersion, false, false)));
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
registerPromptSpecs(integrations.commands.at(-1)!, getNodeSpecs, { method: "get" });
const getNodeUsageSpecs: PromptSpec[] = [
  { key: "slug", option: "--slug <slug>", name: "slug", description: "Full node slug.", type: "string", required: true, resource: { listPath: "/integrations/nodes", hasLimit: false } },
  { key: "integrationsVersion", option: "--integrations-version <integrations-version>", name: "version", description: "Exact semver; the alias `latest` is rejected.", type: "string", required: true },
];
integrations
  .command(`get-node-usage`)
  .description(`Counts the workflows, across every tenant, and the templates whose
definition uses this version — as numbers only, since they belong to
other tenants. The publisher reads this before retiring a version.`)
  .option(`--slug <slug>`, `Full node slug.`)
  .option(`--integrations-version <integrations-version>`, `Exact semver; the alias \`latest\` is rejected.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { slug, integrationsVersion } = await promptForMissing(
          _options,
          getNodeUsageSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/nodes\/{slug}\/{version}\/usage".replace("{slug}", encodeURIComponent(simpleValue(slug, false, false))).replace("{version}", encodeURIComponent(simpleValue(integrationsVersion, false, false)));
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
registerPromptSpecs(integrations.commands.at(-1)!, getNodeUsageSpecs, { method: "get" });
const listPackagesSpecs: PromptSpec[] = [
  { key: "queries", option: "--queries [queries...]", name: "queries", description: "Result filters, paging and ordering. Repeat the parameter once per query — `?queries=…&queries=…` — and make each value a JSON object, e.g. `{\"method\":\"limit\",\"values\":[25]}`. The bracketed spellings `queries[]=` and `queries[0]=` are accepted too; the `limit(25)` call syntax is not. See “Query parameters” in this document's introduction. Filterable attributes, besides `$id`, `$createdAt`, `$updatedAt` and `$sequence`: name, enabled, deploymentId, buildCommand, installCommand, installationId", type: "array", required: false },
  { key: "search", option: "--search <search>", name: "search", description: "Search term to filter your list results. Max length: 256 chars.", type: "string", required: false },
  { key: "total", option: "--total <total>", name: "total", description: "When set to false, the total count returned will be 0 and will not be calculated.", type: "boolean", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
integrations
  .command(`list-packages`)
  .description(`Get a list of all the project's integration node packages. You can use the query params to filter your results.`)
  .option(`--queries [queries...]`, `Result filters, paging and ordering. Repeat the parameter once per query — \`?queries=…&queries=…\` — and make each value a JSON object, e.g. \`{"method":"limit","values":[25]}\`. The bracketed spellings \`queries[]=\` and \`queries[0]=\` are accepted too; the \`limit(25)\` call syntax is not. See “Query parameters” in this document's introduction. Filterable attributes, besides \`\$id\`, \`\$createdAt\`, \`\$updatedAt\` and \`\$sequence\`: name, enabled, deploymentId, buildCommand, installCommand, installationId`)
  .option(`--search <search>`, `Search term to filter your list results. Max length: 256 chars.`)
  .option(
    `--total [value]`,
    `When set to false, the total count returned will be 0 and will not be calculated.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { queries, search, total, filter } = await promptForMissing(
          _options,
          listPackagesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/packages";
        const _query: QueryPair[] = [];
        if (queries !== undefined) {
          appendQuery(_query, "queries", queries, "form", true, false);
        }
        if (search !== undefined) {
          appendQuery(_query, "search", search, "form", true, false);
        }
        if (total !== undefined) {
          appendQuery(_query, "total", total, "form", true, false);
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
registerPromptSpecs(integrations.commands.at(-1)!, listPackagesSpecs, { method: "get" });
const createPackageSpecs: PromptSpec[] = [
  { key: "integrationId", option: "--integration-id <integration-id>", name: "integrationId", description: "Integration ID. Choose a custom ID or generate a random ID with `ID.unique()`.", type: "string", required: true },
  { key: "name", option: "--name <name>", name: "name", description: "Integration name. Max length: 128 chars.", type: "string", required: true },
  { key: "enabled", option: "--enabled <enabled>", name: "enabled", description: "Is integration enabled?", type: "boolean", required: false },
  { key: "installationId", option: "--installation-id <installation-id>", name: "installationId", description: "Installation ID of the platform's VCS (Version Control System) integration to deploy from.", type: "string", required: false },
  { key: "logging", option: "--logging <logging>", name: "logging", description: "When disabled, build logs and errors are excluded.", type: "boolean", required: false },
  { key: "providerBranch", option: "--provider-branch <provider-branch>", name: "providerBranch", description: "Production branch for the repo linked to the integration.", type: "string", required: false },
  { key: "providerRepositoryId", option: "--provider-repository-id <provider-repository-id>", name: "providerRepositoryId", description: "Repository ID of the repo linked to the integration.", type: "string", required: false },
  { key: "providerRootDirectory", option: "--provider-root-directory <provider-root-directory>", name: "providerRootDirectory", description: "Path to the package in the linked repo.", type: "string", required: false },
  { key: "providerSilentMode", option: "--provider-silent-mode <provider-silent-mode>", name: "providerSilentMode", description: "In silent mode, no comments are made on commits and pull requests.", type: "boolean", required: false },
  { key: "vcsPreviewsEnabled", option: "--vcs-previews-enabled <vcs-previews-enabled>", name: "vcsPreviewsEnabled", description: "Whether pull request events create preview deployments and PR comments.", type: "boolean", required: false },
  { key: "vcsTriggerMode", option: "--vcs-trigger-mode <vcs-trigger-mode>", name: "vcsTriggerMode", description: "Controls when a VCS deployment is triggered. \"push\" deploys on every branch push, \"tag\" deploys only when a tag is pushed or a GitHub release is published.", type: "string", required: false, enum: ["push","tag"] },
];
integrations
  .command(`create-package`)
  .description(`Create a new integration node package.`)
  .option(`--integration-id <integration-id>`, `Integration ID. Choose a custom ID or generate a random ID with \`ID.unique()\`.`)
  .option(`--name <name>`, `Integration name. Max length: 128 chars.`)
  .option(
    `--enabled [value]`,
    `Is integration enabled?`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--installation-id <installation-id>`, `Installation ID of the platform's VCS (Version Control System) integration to deploy from.`)
  .option(
    `--logging [value]`,
    `When disabled, build logs and errors are excluded.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--provider-branch <provider-branch>`, `Production branch for the repo linked to the integration.`)
  .option(`--provider-repository-id <provider-repository-id>`, `Repository ID of the repo linked to the integration.`)
  .option(`--provider-root-directory <provider-root-directory>`, `Path to the package in the linked repo.`)
  .option(
    `--provider-silent-mode [value]`,
    `In silent mode, no comments are made on commits and pull requests.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--vcs-previews-enabled [value]`,
    `Whether pull request events create preview deployments and PR comments.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--vcs-trigger-mode <vcs-trigger-mode>`, `Controls when a VCS deployment is triggered. "push" deploys on every branch push, "tag" deploys only when a tag is pushed or a GitHub release is published.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { integrationId, name, enabled, installationId, logging, providerBranch, providerRepositoryId, providerRootDirectory, providerSilentMode, vcsPreviewsEnabled, vcsTriggerMode } = await promptForMissing(
          _options,
          createPackageSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/packages";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (enabled !== undefined) {
          _payload["enabled"] = enabled;
        }
        if (installationId !== undefined) {
          _payload["installationId"] = installationId;
        }
        if (integrationId !== undefined) {
          _payload["integrationId"] = integrationId;
        }
        if (logging !== undefined) {
          _payload["logging"] = logging;
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (providerBranch !== undefined) {
          _payload["providerBranch"] = providerBranch;
        }
        if (providerRepositoryId !== undefined) {
          _payload["providerRepositoryId"] = providerRepositoryId;
        }
        if (providerRootDirectory !== undefined) {
          _payload["providerRootDirectory"] = providerRootDirectory;
        }
        if (providerSilentMode !== undefined) {
          _payload["providerSilentMode"] = providerSilentMode;
        }
        if (vcsPreviewsEnabled !== undefined) {
          _payload["vcsPreviewsEnabled"] = vcsPreviewsEnabled;
        }
        if (vcsTriggerMode !== undefined) {
          _payload["vcsTriggerMode"] = vcsTriggerMode;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, createPackageSpecs, { method: "post" });
const deletePackageSpecs: PromptSpec[] = [
  { key: "packageId", option: "--package-id <package-id>", name: "packageId", description: "Node package ID.", type: "string", required: true, resource: { listPath: "/integrations/packages", hasLimit: false, search: true } },
];
integrations
  .command(`delete-package`)
  .description(`Delete an integration by its unique ID.`)
  .option(`--package-id <package-id>`, `Node package ID.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { packageId } = await promptForMissing(
          _options,
          deletePackageSpecs,
          _command,
        );
        await confirmDestructive(`integrations delete-package`);
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/packages\/{packageId}".replace("{packageId}", encodeURIComponent(simpleValue(packageId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, deletePackageSpecs, { method: "delete", destructive: true });
const getPackageSpecs: PromptSpec[] = [
  { key: "packageId", option: "--package-id <package-id>", name: "packageId", description: "Node package ID.", type: "string", required: true, resource: { listPath: "/integrations/packages", hasLimit: false, search: true } },
];
integrations
  .command(`get-package`)
  .description(`Get an integration by its unique ID.`)
  .option(`--package-id <package-id>`, `Node package ID.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { packageId } = await promptForMissing(
          _options,
          getPackageSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/packages\/{packageId}".replace("{packageId}", encodeURIComponent(simpleValue(packageId, false, false)));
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
registerPromptSpecs(integrations.commands.at(-1)!, getPackageSpecs, { method: "get" });
const updatePackageSpecs: PromptSpec[] = [
  { key: "packageId", option: "--package-id <package-id>", name: "packageId", description: "Node package ID.", type: "string", required: true, resource: { listPath: "/integrations/packages", hasLimit: false, search: true } },
  { key: "name", option: "--name <name>", name: "name", description: "Integration name. Max length: 128 chars.", type: "string", required: true },
  { key: "enabled", option: "--enabled <enabled>", name: "enabled", description: "Is integration enabled?", type: "boolean", required: false },
  { key: "installationId", option: "--installation-id <installation-id>", name: "installationId", description: "Installation ID of the platform's VCS (Version Control System) integration to deploy from.", type: "string", required: false },
  { key: "logging", option: "--logging <logging>", name: "logging", description: "When disabled, build logs and errors are excluded.", type: "boolean", required: false },
  { key: "providerBranch", option: "--provider-branch <provider-branch>", name: "providerBranch", description: "Production branch for the repo linked to the integration.", type: "string", required: false },
  { key: "providerRepositoryId", option: "--provider-repository-id <provider-repository-id>", name: "providerRepositoryId", description: "Repository ID of the repo linked to the integration.", type: "string", required: false },
  { key: "providerRootDirectory", option: "--provider-root-directory <provider-root-directory>", name: "providerRootDirectory", description: "Path to the package in the linked repo.", type: "string", required: false },
  { key: "providerSilentMode", option: "--provider-silent-mode <provider-silent-mode>", name: "providerSilentMode", description: "In silent mode, no comments are made on commits and pull requests.", type: "boolean", required: false },
  { key: "vcsPreviewsEnabled", option: "--vcs-previews-enabled <vcs-previews-enabled>", name: "vcsPreviewsEnabled", description: "Whether pull request events create preview deployments and PR comments.", type: "boolean", required: false },
  { key: "vcsTriggerMode", option: "--vcs-trigger-mode <vcs-trigger-mode>", name: "vcsTriggerMode", description: "Controls when a VCS deployment is triggered. \"push\" deploys on every branch push, \"tag\" deploys only when a tag is pushed or a GitHub release is published.", type: "string", required: false, enum: ["push","tag"] },
];
integrations
  .command(`update-package`)
  .description(`Update an integration by its unique ID.`)
  .option(`--package-id <package-id>`, `Node package ID.`)
  .option(`--name <name>`, `Integration name. Max length: 128 chars.`)
  .option(
    `--enabled [value]`,
    `Is integration enabled?`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--installation-id <installation-id>`, `Installation ID of the platform's VCS (Version Control System) integration to deploy from.`)
  .option(
    `--logging [value]`,
    `When disabled, build logs and errors are excluded.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--provider-branch <provider-branch>`, `Production branch for the repo linked to the integration.`)
  .option(`--provider-repository-id <provider-repository-id>`, `Repository ID of the repo linked to the integration.`)
  .option(`--provider-root-directory <provider-root-directory>`, `Path to the package in the linked repo.`)
  .option(
    `--provider-silent-mode [value]`,
    `In silent mode, no comments are made on commits and pull requests.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--vcs-previews-enabled [value]`,
    `Whether pull request events create preview deployments and PR comments.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--vcs-trigger-mode <vcs-trigger-mode>`, `Controls when a VCS deployment is triggered. "push" deploys on every branch push, "tag" deploys only when a tag is pushed or a GitHub release is published.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { packageId, name, enabled, installationId, logging, providerBranch, providerRepositoryId, providerRootDirectory, providerSilentMode, vcsPreviewsEnabled, vcsTriggerMode } = await promptForMissing(
          _options,
          updatePackageSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/packages\/{packageId}".replace("{packageId}", encodeURIComponent(simpleValue(packageId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (enabled !== undefined) {
          _payload["enabled"] = enabled;
        }
        if (installationId !== undefined) {
          _payload["installationId"] = installationId;
        }
        if (logging !== undefined) {
          _payload["logging"] = logging;
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (providerBranch !== undefined) {
          _payload["providerBranch"] = providerBranch;
        }
        if (providerRepositoryId !== undefined) {
          _payload["providerRepositoryId"] = providerRepositoryId;
        }
        if (providerRootDirectory !== undefined) {
          _payload["providerRootDirectory"] = providerRootDirectory;
        }
        if (providerSilentMode !== undefined) {
          _payload["providerSilentMode"] = providerSilentMode;
        }
        if (vcsPreviewsEnabled !== undefined) {
          _payload["vcsPreviewsEnabled"] = vcsPreviewsEnabled;
        }
        if (vcsTriggerMode !== undefined) {
          _payload["vcsTriggerMode"] = vcsTriggerMode;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, updatePackageSpecs, { method: "put" });
const listPackageDeploymentsSpecs: PromptSpec[] = [
  { key: "packageId", option: "--package-id <package-id>", name: "packageId", description: "Node package ID.", type: "string", required: true, resource: { listPath: "/integrations/packages", hasLimit: false, search: true } },
  { key: "queries", option: "--queries [queries...]", name: "queries", description: "Result filters, paging and ordering. Repeat the parameter once per query — `?queries=…&queries=…` — and make each value a JSON object, e.g. `{\"method\":\"limit\",\"values\":[25]}`. The bracketed spellings `queries[]=` and `queries[0]=` are accepted too; the `limit(25)` call syntax is not. See “Query parameters” in this document's introduction. Filterable attributes, besides `$id`, `$createdAt`, `$updatedAt` and `$sequence`: buildSize, sourceSize, totalSize, buildDuration, status, activate, type", type: "array", required: false },
  { key: "search", option: "--search <search>", name: "search", description: "Search term to filter your list results. Max length: 256 chars.", type: "string", required: false },
  { key: "total", option: "--total <total>", name: "total", description: "When set to false, the total count returned will be 0 and will not be calculated.", type: "boolean", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
integrations
  .command(`list-package-deployments`)
  .description(`Get a list of all the integration's code deployments. You can use the query params to filter your results.`)
  .option(`--package-id <package-id>`, `Node package ID.`)
  .option(`--queries [queries...]`, `Result filters, paging and ordering. Repeat the parameter once per query — \`?queries=…&queries=…\` — and make each value a JSON object, e.g. \`{"method":"limit","values":[25]}\`. The bracketed spellings \`queries[]=\` and \`queries[0]=\` are accepted too; the \`limit(25)\` call syntax is not. See “Query parameters” in this document's introduction. Filterable attributes, besides \`\$id\`, \`\$createdAt\`, \`\$updatedAt\` and \`\$sequence\`: buildSize, sourceSize, totalSize, buildDuration, status, activate, type`)
  .option(`--search <search>`, `Search term to filter your list results. Max length: 256 chars.`)
  .option(
    `--total [value]`,
    `When set to false, the total count returned will be 0 and will not be calculated.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { packageId, queries, search, total, filter } = await promptForMissing(
          _options,
          listPackageDeploymentsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/packages\/{packageId}\/deployments".replace("{packageId}", encodeURIComponent(simpleValue(packageId, false, false)));
        const _query: QueryPair[] = [];
        if (queries !== undefined) {
          appendQuery(_query, "queries", queries, "form", true, false);
        }
        if (search !== undefined) {
          appendQuery(_query, "search", search, "form", true, false);
        }
        if (total !== undefined) {
          appendQuery(_query, "total", total, "form", true, false);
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
registerPromptSpecs(integrations.commands.at(-1)!, listPackageDeploymentsSpecs, { method: "get" });
const createPackageDeploymentSpecs: PromptSpec[] = [
  { key: "packageId", option: "--package-id <package-id>", name: "packageId", description: "Node package ID.", type: "string", required: true, resource: { listPath: "/integrations/packages", hasLimit: false, search: true } },
  { key: "code", option: "--code <code>", name: "code", description: "Gzip file with the node package directory (package.json at its root). When used with the CLI, pass the path to the package directory, and the CLI will package it.", type: "file", required: true },
  { key: "activate", option: "--activate <activate>", name: "activate", description: "Automatically activate the deployment when it is finished building.", type: "boolean", required: false },
  { key: "releaseMode", option: "--release-mode <release-mode>", name: "releaseMode", description: "Release mode: `deploy` releases the version once its round is approved; `preview` makes it a candidate the vendor accepts after checking it.", type: "string", required: false, enum: ["deploy","preview"] },
];
integrations
  .command(`create-package-deployment`)
  .description(`Create a new integration deployment from a gzipped tar archive of the node package directory. The build publishes the package and registers the version in the integrations registry as a release round.`)
  .option(`--package-id <package-id>`, `Node package ID.`)
  .option(`--code <code>`, `Gzip file with the node package directory (package.json at its root). When used with the CLI, pass the path to the package directory, and the CLI will package it.`)
  .option(
    `--activate [value]`,
    `Automatically activate the deployment when it is finished building.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--release-mode <release-mode>`, `Release mode: \`deploy\` releases the version once its round is approved; \`preview\` makes it a candidate the vendor accepts after checking it.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { packageId, code, activate, releaseMode } = await promptForMissing(
          _options,
          createPackageDeploymentSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/packages\/{packageId}\/deployments".replace("{packageId}", encodeURIComponent(simpleValue(packageId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (activate !== undefined) {
          _payload["activate"] = activate;
        }
        if (code !== undefined) {
          _payload["code"] = code !== undefined ? await resolveFileParam(code) : undefined;
        }
        if (releaseMode !== undefined) {
          _payload["releaseMode"] = releaseMode;
        }
        const _headers: Record<string, string> = {
          "content-type": "multipart/form-data",
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, createPackageDeploymentSpecs, { method: "post" });
const createPackageVcsDeploymentSpecs: PromptSpec[] = [
  { key: "packageId", option: "--package-id <package-id>", name: "packageId", description: "Node package ID.", type: "string", required: true, resource: { listPath: "/integrations/packages", hasLimit: false, search: true } },
  { key: "reference", option: "--reference <reference>", name: "reference", description: "VCS reference to create deployment from. Depending on type this can be: branch name, commit hash", type: "string", required: true },
  { key: "type", option: "--type <type>", name: "type", description: "Type of reference passed. Allowed values are: branch, commit", type: "string", required: true, enum: ["branch","commit","tag"] },
  { key: "activate", option: "--activate <activate>", name: "activate", description: "Automatically activate the deployment when it is finished building.", type: "boolean", required: false },
];
integrations
  .command(`create-package-vcs-deployment`)
  .description(`Create a deployment when an integration is connected to VCS.

This endpoint lets you create a deployment from a branch or commit.`)
  .option(`--package-id <package-id>`, `Node package ID.`)
  .option(`--reference <reference>`, `VCS reference to create deployment from. Depending on type this can be: branch name, commit hash`)
  .option(`--type <type>`, `Type of reference passed. Allowed values are: branch, commit`)
  .option(
    `--activate [value]`,
    `Automatically activate the deployment when it is finished building.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { packageId, reference, type, activate } = await promptForMissing(
          _options,
          createPackageVcsDeploymentSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/packages\/{packageId}\/deployments\/vcs".replace("{packageId}", encodeURIComponent(simpleValue(packageId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (activate !== undefined) {
          _payload["activate"] = activate;
        }
        if (reference !== undefined) {
          _payload["reference"] = reference;
        }
        if (type !== undefined) {
          _payload["type"] = type;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, createPackageVcsDeploymentSpecs, { method: "post" });
const getPackageDeploymentSpecs: PromptSpec[] = [
  { key: "packageId", option: "--package-id <package-id>", name: "packageId", description: "Node package ID.", type: "string", required: true, resource: { listPath: "/integrations/packages", hasLimit: false, search: true } },
  { key: "deploymentId", option: "--deployment-id <deployment-id>", name: "deploymentId", description: "Deployment ID.", type: "string", required: true, resource: { listPath: "/integrations/packages/{packageId}/deployments", hasLimit: false, search: true } },
];
integrations
  .command(`get-package-deployment`)
  .description(`Get an integration deployment by its unique ID.`)
  .option(`--package-id <package-id>`, `Node package ID.`)
  .option(`--deployment-id <deployment-id>`, `Deployment ID.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { packageId, deploymentId } = await promptForMissing(
          _options,
          getPackageDeploymentSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/packages\/{packageId}\/deployments\/{deploymentId}".replace("{packageId}", encodeURIComponent(simpleValue(packageId, false, false))).replace("{deploymentId}", encodeURIComponent(simpleValue(deploymentId, false, false)));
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
registerPromptSpecs(integrations.commands.at(-1)!, getPackageDeploymentSpecs, { method: "get" });
const listPackageReleasesSpecs: PromptSpec[] = [
  { key: "packageId", option: "--package-id <package-id>", name: "packageId", description: "Node package ID.", type: "string", required: true, resource: { listPath: "/integrations/packages", hasLimit: false, search: true } },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
integrations
  .command(`list-package-releases`)
  .description(`List the release rounds of this integration as the
integrations registry holds them: version, round number,
state (submitted, candidate, approved, rejected), release
mode, gate results, decision deadline and rejection reason.`)
  .option(`--package-id <package-id>`, `Node package ID.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { packageId, filter } = await promptForMissing(
          _options,
          listPackageReleasesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/packages\/{packageId}\/releases".replace("{packageId}", encodeURIComponent(simpleValue(packageId, false, false)));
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
registerPromptSpecs(integrations.commands.at(-1)!, listPackageReleasesSpecs, { method: "get" });
const acceptPackageReleaseSpecs: PromptSpec[] = [
  { key: "packageId", option: "--package-id <package-id>", name: "packageId", description: "Node package ID.", type: "string", required: true, resource: { listPath: "/integrations/packages", hasLimit: false, search: true } },
  { key: "rc", option: "--rc <rc>", name: "rc", description: "Release round to accept. Defaults to the newest candidate round of the version.", type: "integer", required: false },
  { key: "integrationsVersion", option: "--integrations-version <integrations-version>", name: "version", description: "Version to accept. Defaults to the version of the latest registered deployment.", type: "string", required: false },
];
integrations
  .command(`accept-package-release`)
  .description(`Accept a preview candidate of this integration after checking
it. Without \`version\` the version of the latest registered
deployment is accepted; without \`rc\` its newest candidate
round. Only the integration's vendor can accept, and only a
candidate in preview mode.`)
  .option(`--package-id <package-id>`, `Node package ID.`)
  .option(`--rc <rc>`, `Release round to accept. Defaults to the newest candidate round of the version.`, parseInteger)
  .option(`--integrations-version <integrations-version>`, `Version to accept. Defaults to the version of the latest registered deployment.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { packageId, rc, integrationsVersion } = await promptForMissing(
          _options,
          acceptPackageReleaseSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/packages\/{packageId}\/releases\/accept".replace("{packageId}", encodeURIComponent(simpleValue(packageId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (rc !== undefined) {
          _payload["rc"] = rc;
        }
        if (integrationsVersion !== undefined) {
          _payload["version"] = integrationsVersion;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, acceptPackageReleaseSpecs, { method: "post" });
const rebuildPackageReleaseSpecs: PromptSpec[] = [
  { key: "packageId", option: "--package-id <package-id>", name: "packageId", description: "Node package ID.", type: "string", required: true, resource: { listPath: "/integrations/packages", hasLimit: false, search: true } },
  { key: "integrationsVersion", option: "--integrations-version <integrations-version>", name: "version", description: "Version to rebuild.", type: "string", required: true },
  { key: "commit", option: "--commit <commit>", name: "commit", description: "Commit SHA the round recorded (7 to 64 hex characters). Optional.", type: "string", required: false },
];
integrations
  .command(`rebuild-package-release`)
  .description(`Rebuild the source a release of this integration was built
from, so its release gates run again and a new release round
opens. Picks the newest deployment whose manifest names this
version; \`commit\` narrows it to that commit.`)
  .option(`--package-id <package-id>`, `Node package ID.`)
  .option(`--integrations-version <integrations-version>`, `Version to rebuild.`)
  .option(`--commit <commit>`, `Commit SHA the round recorded (7 to 64 hex characters). Optional.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { packageId, integrationsVersion, commit } = await promptForMissing(
          _options,
          rebuildPackageReleaseSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/packages\/{packageId}\/releases\/rebuild".replace("{packageId}", encodeURIComponent(simpleValue(packageId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (commit !== undefined) {
          _payload["commit"] = commit;
        }
        if (integrationsVersion !== undefined) {
          _payload["version"] = integrationsVersion;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, rebuildPackageReleaseSpecs, { method: "post" });
const listTenantRunsSpecs: PromptSpec[] = [
  { key: "status", option: "--status [status...]", name: "status", description: "Restrict to runs in these statuses. One value, or several comma-separated (pending, running, completed, failed, cancelled, terminated).", type: "array", required: false, enum: ["pending","running","completed","failed","cancelled","terminated"] },
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflow_id", description: "Restrict to runs of one workflow. A workflow of another tenant is rejected. Must be at least 1.", type: "integer", required: false },
  { key: "since", option: "--since <since>", name: "since", description: "Only runs created at or after this instant. Must be a valid date.", type: "string", required: false },
  { key: "until", option: "--until <until>", name: "until", description: "Only runs created at or before this instant. Must not precede `since`. Must be a valid date. Must be a date after or equal to <code>since</code>.", type: "string", required: false },
  { key: "page", option: "--page <page>", name: "page", description: "Page number to retrieve (1-based). Defaults to 1. Must be at least 1.", type: "integer", required: false },
  { key: "perPage", option: "--per-page <per-page>", name: "per_page", description: "Runs per page. Clamped to the configured maximum (100) rather than rejected.", type: "integer", required: false },
  { key: "triggerType", option: "--trigger-type <trigger-type>", name: "trigger_type", description: "Restrict to runs started by this kind of trigger (manual, schedule, webhook, event).", type: "string", required: false, enum: ["manual","schedule","webhook","event"] },
  { key: "search", option: "--search <search>", name: "search", description: "optional Narrow to runs of workflows whose name contains this text (case-insensitive).", type: "string", required: false },
  { key: "sort", option: "--sort <sort>", name: "sort", description: "Which order to read the list in (created_at, started_at, duration). Defaults to `created_at`. `duration` is the time between a run starting and finishing. A run the chosen column cannot describe — one that never started, or one still running — is listed last whichever direction is asked for. Ordering is always broken by the run id, so paging never repeats or loses a row.", type: "string", required: false, enum: ["created_at","started_at","duration"] },
  { key: "direction", option: "--direction <direction>", name: "direction", description: "Which way to read the order: `desc` (the default) or `asc`.", type: "string", required: false, enum: ["asc","desc"] },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
integrations
  .command(`list-tenant-runs`)
  .description(`Newest first, across every workflow the tenant owns, and optionally in
another order — by when a run started, or by how long it took. Optionally
narrowed by outcome, by the kind of trigger that
started the run, by workflow, and by a time window; the filters narrow
together, and the order applies to what they left.

The rows are leaner than the per-workflow list's: a run's \`result\` and
captured trigger payload are not included, because they can run to
megabytes each. Read them from \`GET /workflows/{workflowId}/runs/{runId}\`.

No total is reported. \`GET /v1/runs/summary\` answers "how many", and
answers it under the same narrowing — a page cannot, and pretending
otherwise is what made clients read every page to count.`)
  .option(`--status [status...]`, `Restrict to runs in these statuses. One value, or several comma-separated (pending, running, completed, failed, cancelled, terminated).`)
  .option(`--workflow-id <workflow-id>`, `Restrict to runs of one workflow. A workflow of another tenant is rejected. Must be at least 1.`, parseInteger)
  .option(`--since <since>`, `Only runs created at or after this instant. Must be a valid date.`)
  .option(`--until <until>`, `Only runs created at or before this instant. Must not precede \`since\`. Must be a valid date. Must be a date after or equal to <code>since</code>.`)
  .option(`--page <page>`, `Page number to retrieve (1-based). Defaults to 1. Must be at least 1.`, parseInteger)
  .option(`--per-page <per-page>`, `Runs per page. Clamped to the configured maximum (100) rather than rejected.`, parseInteger)
  .option(`--trigger-type <trigger-type>`, `Restrict to runs started by this kind of trigger (manual, schedule, webhook, event).`)
  .option(`--search <search>`, `optional Narrow to runs of workflows whose name contains this text (case-insensitive).`)
  .option(`--sort <sort>`, `Which order to read the list in (created_at, started_at, duration). Defaults to \`created_at\`. \`duration\` is the time between a run starting and finishing. A run the chosen column cannot describe — one that never started, or one still running — is listed last whichever direction is asked for. Ordering is always broken by the run id, so paging never repeats or loses a row.`)
  .option(`--direction <direction>`, `Which way to read the order: \`desc\` (the default) or \`asc\`.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { status, workflowId, since, until, page, perPage, triggerType, search, sort, direction, filter } = await promptForMissing(
          _options,
          listTenantRunsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/runs";
        const _query: QueryPair[] = [];
        if (status !== undefined) {
          appendQuery(_query, "status", status, "form", true, false);
        }
        if (workflowId !== undefined) {
          appendQuery(_query, "workflow_id", workflowId, "form", true, false);
        }
        if (since !== undefined) {
          appendQuery(_query, "since", since, "form", true, false);
        }
        if (until !== undefined) {
          appendQuery(_query, "until", until, "form", true, false);
        }
        if (page !== undefined) {
          appendQuery(_query, "page", page, "form", true, false);
        }
        if (perPage !== undefined) {
          appendQuery(_query, "per_page", perPage, "form", true, false);
        }
        if (triggerType !== undefined) {
          appendQuery(_query, "trigger_type", triggerType, "form", true, false);
        }
        if (search !== undefined) {
          appendQuery(_query, "search", search, "form", true, false);
        }
        if (sort !== undefined) {
          appendQuery(_query, "sort", sort, "form", true, false);
        }
        if (direction !== undefined) {
          appendQuery(_query, "direction", direction, "form", true, false);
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
registerPromptSpecs(integrations.commands.at(-1)!, listTenantRunsSpecs, { method: "get" });
const listLatestRunsSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
integrations
  .command(`list-latest-runs`)
  .description(`One row per workflow that has ever run — its most recent run — newest
workflow first. Workflows that have never run are absent rather than
present-and-empty.

Its own endpoint because it is a different question from the feed, not a
page of it. \`specs/workflows.md\` AC-4 promises a row says how its workflow
last ran, and that a workflow which never ran claims no outcome at all —
so reading it off the first page of the tenant's runs would make a
workflow whose last run happens to be older than a hundred others claim it
had never run, which is the mirror of the lie that criterion forbids.

Unpaged: there is at most one row per workflow, the same bound
\`GET /v1/workflows\` already lives with.`)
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
          listLatestRunsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/runs\/latest-per-workflow";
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
registerPromptSpecs(integrations.commands.at(-1)!, listLatestRunsSpecs, { method: "get" });
const getRunsSummarySpecs: PromptSpec[] = [
  { key: "status", option: "--status [status...]", name: "status", description: "Restrict to runs in these statuses. One value, or several comma-separated (pending, running, completed, failed, cancelled, terminated).", type: "array", required: false, enum: ["pending","running","completed","failed","cancelled","terminated"] },
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflow_id", description: "Restrict to runs of one workflow. A workflow of another tenant is rejected. Must be at least 1.", type: "integer", required: false },
  { key: "since", option: "--since <since>", name: "since", description: "Only runs created at or after this instant. Must be a valid date.", type: "string", required: false },
  { key: "until", option: "--until <until>", name: "until", description: "Only runs created at or before this instant. Must not precede `since`. Must be a valid date. Must be a date after or equal to <code>since</code>.", type: "string", required: false },
  { key: "page", option: "--page <page>", name: "page", description: "Page number to retrieve (1-based). Defaults to 1. Must be at least 1.", type: "integer", required: false },
  { key: "perPage", option: "--per-page <per-page>", name: "per_page", description: "Runs per page. Clamped to the configured maximum (100) rather than rejected.", type: "integer", required: false },
  { key: "triggerType", option: "--trigger-type <trigger-type>", name: "trigger_type", description: "Restrict to runs started by this kind of trigger (manual, schedule, webhook, event).", type: "string", required: false, enum: ["manual","schedule","webhook","event"] },
  { key: "search", option: "--search <search>", name: "search", description: "Restrict to runs whose workflow's name contains this text (case-insensitive). Must not be greater than 200 characters.", type: "string", required: false },
  { key: "sort", option: "--sort <sort>", name: "sort", description: "Which order to read the list in (created_at, started_at, duration). Defaults to `created_at`. `duration` is the time between a run starting and finishing. A run the chosen column cannot describe — one that never started, or one still running — is listed last whichever direction is asked for. Ordering is always broken by the run id, so paging never repeats or loses a row.", type: "string", required: false, enum: ["created_at","started_at","duration"] },
  { key: "direction", option: "--direction <direction>", name: "direction", description: "Which way to read the order: `desc` (the default) or `asc`.", type: "string", required: false, enum: ["asc","desc"] },
];
integrations
  .command(`get-runs-summary`)
  .description(`How many runs the tenant has, broken down by outcome, under exactly the
narrowing \`GET /v1/runs\` accepts — so a figure and the list beside it can
never disagree.

Separate from the list on purpose. Coupling "how many" to "which page" is
what made clients read every page to count, and a tenant-wide COUNT on a
list that refreshes itself every few seconds is the most expensive query
this surface could ask for. Asked on its own, it can be asked less often.

Every status is present, zeros included. An absent key would leave "none
of those" and "not loaded" reading alike, which is the confusion these
figures exist to remove.`)
  .option(`--status [status...]`, `Restrict to runs in these statuses. One value, or several comma-separated (pending, running, completed, failed, cancelled, terminated).`)
  .option(`--workflow-id <workflow-id>`, `Restrict to runs of one workflow. A workflow of another tenant is rejected. Must be at least 1.`, parseInteger)
  .option(`--since <since>`, `Only runs created at or after this instant. Must be a valid date.`)
  .option(`--until <until>`, `Only runs created at or before this instant. Must not precede \`since\`. Must be a valid date. Must be a date after or equal to <code>since</code>.`)
  .option(`--page <page>`, `Page number to retrieve (1-based). Defaults to 1. Must be at least 1.`, parseInteger)
  .option(`--per-page <per-page>`, `Runs per page. Clamped to the configured maximum (100) rather than rejected.`, parseInteger)
  .option(`--trigger-type <trigger-type>`, `Restrict to runs started by this kind of trigger (manual, schedule, webhook, event).`)
  .option(`--search <search>`, `Restrict to runs whose workflow's name contains this text (case-insensitive). Must not be greater than 200 characters.`)
  .option(`--sort <sort>`, `Which order to read the list in (created_at, started_at, duration). Defaults to \`created_at\`. \`duration\` is the time between a run starting and finishing. A run the chosen column cannot describe — one that never started, or one still running — is listed last whichever direction is asked for. Ordering is always broken by the run id, so paging never repeats or loses a row.`)
  .option(`--direction <direction>`, `Which way to read the order: \`desc\` (the default) or \`asc\`.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { status, workflowId, since, until, page, perPage, triggerType, search, sort, direction } = await promptForMissing(
          _options,
          getRunsSummarySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/runs\/summary";
        const _query: QueryPair[] = [];
        if (status !== undefined) {
          appendQuery(_query, "status", status, "form", true, false);
        }
        if (workflowId !== undefined) {
          appendQuery(_query, "workflow_id", workflowId, "form", true, false);
        }
        if (since !== undefined) {
          appendQuery(_query, "since", since, "form", true, false);
        }
        if (until !== undefined) {
          appendQuery(_query, "until", until, "form", true, false);
        }
        if (page !== undefined) {
          appendQuery(_query, "page", page, "form", true, false);
        }
        if (perPage !== undefined) {
          appendQuery(_query, "per_page", perPage, "form", true, false);
        }
        if (triggerType !== undefined) {
          appendQuery(_query, "trigger_type", triggerType, "form", true, false);
        }
        if (search !== undefined) {
          appendQuery(_query, "search", search, "form", true, false);
        }
        if (sort !== undefined) {
          appendQuery(_query, "sort", sort, "form", true, false);
        }
        if (direction !== undefined) {
          appendQuery(_query, "direction", direction, "form", true, false);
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
registerPromptSpecs(integrations.commands.at(-1)!, getRunsSummarySpecs, { method: "get" });
const listSchedulesSpecs: PromptSpec[] = [
  { key: "active", option: "--active <active>", name: "active", description: "Restrict to live (`true`) or paused (`false`) schedules.", type: "boolean", required: false },
  { key: "timezone", option: "--timezone <timezone>", name: "timezone", description: "Restrict to schedules that run in this timezone. Matches the effective zone, so the platform default also matches schedules that carry none. The zones actually in use are reported as `meta.timezones`.", type: "string", required: false },
  { key: "nextFireCount", option: "--next-fire-count <next-fire-count>", name: "next_fire_count", description: "How many upcoming firings each schedule reports (1–10). Defaults to 1. Must be at least 1. Must not be greater than 10.", type: "integer", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
integrations
  .command(`list-schedules`)
  .description(`Every \`schedule\` trigger across every workflow, and nothing else — a
webhook or a manual trigger is not a schedule and is not listed.

Served whole rather than paged, like the tenant's workflows and
credentials: there is one row per schedule, the page that shows them
narrows and sorts them in the browser, and a count of what is live is only
true if it covers all of them. \`meta\` therefore describes the whole
tenant, not a page.`)
  .option(
    `--active [value]`,
    `Restrict to live (\`true\`) or paused (\`false\`) schedules.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--timezone <timezone>`, `Restrict to schedules that run in this timezone. Matches the effective zone, so the platform default also matches schedules that carry none. The zones actually in use are reported as \`meta.timezones\`.`)
  .option(`--next-fire-count <next-fire-count>`, `How many upcoming firings each schedule reports (1–10). Defaults to 1. Must be at least 1. Must not be greater than 10.`, parseInteger)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { active, timezone, nextFireCount, filter } = await promptForMissing(
          _options,
          listSchedulesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/schedules";
        const _query: QueryPair[] = [];
        if (active !== undefined) {
          appendQuery(_query, "active", active, "form", true, false);
        }
        if (timezone !== undefined) {
          appendQuery(_query, "timezone", timezone, "form", true, false);
        }
        if (nextFireCount !== undefined) {
          appendQuery(_query, "next_fire_count", nextFireCount, "form", true, false);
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
registerPromptSpecs(integrations.commands.at(-1)!, listSchedulesSpecs, { method: "get" });
const listSecretsSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
integrations
  .command(`list-secrets`)
  .description(`Returns the alphabetically sorted secrets of the current tenant in \`data\` —
key plus timestamps, never the value. \`updated_at\` is when the value was
last written, which is what "when was this last rotated" asks for;
overwriting a secret with the same plaintext still counts as a write.

Replaces the earlier \`{"keys": [...]}\` envelope. Every consumer of this
endpoint is first-party and reads \`data\`.`)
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
          listSecretsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/secrets";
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
registerPromptSpecs(integrations.commands.at(-1)!, listSecretsSpecs, { method: "get" });
const createSecretSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "Env-style key, must match `^[A-Z0-9_]+$`.", type: "string", required: true },
  { key: "value", option: "--value <value>", name: "value", description: "The secret value.", type: "string", required: true },
];
integrations
  .command(`create-secret`)
  .description(`Upserts a secret value for the given key within the current tenant.
Returns 201 on creation, 200 on update. The value is never echoed back.`)
  .option(`--key <key>`, `Env-style key, must match \`^[A-Z0-9_]+\$\`.`)
  .option(`--value <value>`, `The secret value.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, value } = await promptForMissing(
          _options,
          createSecretSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/secrets";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (key !== undefined) {
          _payload["key"] = key;
        }
        if (value !== undefined) {
          _payload["value"] = value;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, createSecretSpecs, { method: "post" });
const deleteSecretSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The secret key to update.", type: "string", required: true, resource: { listPath: "/integrations/secrets", hasLimit: false } },
];
integrations
  .command(`delete-secret`)
  .description(`Removes the secret identified by \`{key}\` for the current tenant. The
lookup is explicitly scoped to the current tenant, so a key belonging
to another tenant — or one that does not exist at all — yields a 404
without leaking existence either way.`)
  .option(`--key <key>`, `The secret key to update.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key } = await promptForMissing(
          _options,
          deleteSecretSpecs,
          _command,
        );
        await confirmDestructive(`integrations delete-secret`);
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/secrets\/{key}".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "text/plain",
        };
        const _response = await _client.call(
          `delete`,
          _apiPath,
          _headers,
          _payload,
          "text",
          _query,
        );
        process.stdout.write(String(_response));
      },
    ),
  );
registerPromptSpecs(integrations.commands.at(-1)!, deleteSecretSpecs, { method: "delete", destructive: true });
const updateSecretSpecs: PromptSpec[] = [
  { key: "key", option: "--key <key>", name: "key", description: "The secret key to update.", type: "string", required: true, resource: { listPath: "/integrations/secrets", hasLimit: false } },
  { key: "value", option: "--value <value>", name: "value", description: "The new secret value.", type: "string", required: true },
];
integrations
  .command(`update-secret`)
  .description(`Replaces the value of an existing secret. The key is immutable — create
a new secret and delete the old one if you need to rename a key. Returns
404 if the key does not exist for the current tenant.`)
  .option(`--key <key>`, `The secret key to update.`)
  .option(`--value <value>`, `The new secret value.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { key, value } = await promptForMissing(
          _options,
          updateSecretSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/secrets\/{key}".replace("{key}", encodeURIComponent(simpleValue(key, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (value !== undefined) {
          _payload["value"] = value;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
        const _response = await _client.call(
          `patch`,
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
registerPromptSpecs(integrations.commands.at(-1)!, updateSecretSpecs, { method: "patch" });
const listTemplatesSpecs: PromptSpec[] = [
  { key: "include", option: "--include <include>", name: "include", description: "Add each template's `blob_version`, `definition` and `triggers`, exactly as `show` returns them. Only `definition` is accepted, and only together with `slugs`.", type: "string", required: false },
  { key: "slugs", option: "--slugs <slugs>", name: "slugs", description: "Comma-separated namespaced slugs to narrow the list to, at most 100. Required with `include=definition`; an empty value asks for nothing and answers an empty list.", type: "string", required: false },
  { key: "includeBody", option: "--include-body <include-body>", name: "include_body", type: "string", required: false, enum: ["definition"] },
  { key: "slugsBody", option: "--slugs-body <slugs-body>", name: "slugs_body", description: "`present_with` rather than `required_with`: asking for definitions\nhas to say which templates they belong to, while `slugs=` — what a\nclient building `slugs=${cards.join(',')}` sends for an empty\ngallery — asks for nothing and gets an empty list, not a 422.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
integrations
  .command(`list-templates`)
  .description(`Returns the latest registered version of each template, without the
(heavy) embedded workflow \`definition\` blob — that ships on \`show\`, or here
with \`include=definition\`.

\`include=definition\` returns each template in the same shape \`show\` does,
so a gallery can read the definitions behind several cards in one request
instead of one request per card. It has to name the templates it wants via
\`slugs\`: the definitions are the heavy part, and a batch over the whole
catalogue is the very answer this exists to avoid. A slug nobody published
is left out rather than refused, and an empty \`slugs\` is an empty answer.`)
  .option(`--include <include>`, `Add each template's \`blob_version\`, \`definition\` and \`triggers\`, exactly as \`show\` returns them. Only \`definition\` is accepted, and only together with \`slugs\`.`)
  .option(`--slugs <slugs>`, `Comma-separated namespaced slugs to narrow the list to, at most 100. Required with \`include=definition\`; an empty value asks for nothing and answers an empty list.`)
  .option(`--include-body <include-body>`, ``)
  .option(`--slugs-body <slugs-body>`, `\`present_with\` rather than \`required_with\`: asking for definitions
has to say which templates they belong to, while \`slugs=\` — what a
client building \`slugs=\${cards.join(',')}\` sends for an empty
gallery — asks for nothing and gets an empty list, not a 422.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { include, slugs, includeBody, slugsBody, filter } = await promptForMissing(
          _options,
          listTemplatesSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/templates";
        const _query: QueryPair[] = [];
        if (include !== undefined) {
          appendQuery(_query, "include", include, "form", true, false);
        }
        if (slugs !== undefined) {
          appendQuery(_query, "slugs", slugs, "form", true, false);
        }
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (includeBody !== undefined) {
          _payload["include"] = includeBody;
        }
        if (slugsBody !== undefined) {
          _payload["slugs"] = slugsBody;
        }
        for (const _filter of filter as string[]) {
          const _eq = _filter.indexOf("=");
          if (_eq <= 0) {
            throw new Error(`--filter expects column=value, got "${_filter}"`);
          }
          _query.push([_filter.slice(0, _eq), _filter.slice(_eq + 1)]);
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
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
registerPromptSpecs(integrations.commands.at(-1)!, listTemplatesSpecs, { method: "get" });
const getTemplateSpecs: PromptSpec[] = [
  { key: "slug", option: "--slug <slug>", name: "slug", description: "Namespaced template slug.", type: "string", required: true, resource: { listPath: "/integrations/templates", hasLimit: false } },
];
integrations
  .command(`get-template`)
  .description(`Returns the latest registered version of the template identified by its
namespaced slug, including the embedded workflow \`definition\` used to
instantiate a new workflow.`)
  .option(`--slug <slug>`, `Namespaced template slug.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { slug } = await promptForMissing(
          _options,
          getTemplateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/templates\/{slug}".replace("{slug}", encodeURIComponent(simpleValue(slug, false, false)));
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
registerPromptSpecs(integrations.commands.at(-1)!, getTemplateSpecs, { method: "get" });
const instantiateTemplateSpecs: PromptSpec[] = [
  { key: "slug", option: "--slug <slug>", name: "slug", description: "Namespaced template slug.", type: "string", required: true, resource: { listPath: "/integrations/templates", hasLimit: false } },
  { key: "credentialBindings", option: "--credential-bindings <credential-bindings>", name: "credential_bindings", description: "Must be a valid UUID.", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "Optional workflow name override; defaults to the template name. Must not be greater than 255 characters.", type: "string", required: false },
];
integrations
  .command(`instantiate-template`)
  .description(`Creates a new workflow (and its triggers) for the current tenant from the
template's blueprint. Trigger handles are regenerated so repeated installs
never collide; the workflow and all triggers start inactive. Returns the
created workflow.`)
  .option(`--slug <slug>`, `Namespaced template slug.`)
  .option(`--credential-bindings <credential-bindings>`, `Must be a valid UUID.`)
  .option(`--name <name>`, `Optional workflow name override; defaults to the template name. Must not be greater than 255 characters.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { slug, credentialBindings, name } = await promptForMissing(
          _options,
          instantiateTemplateSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/templates\/{slug}\/instantiate".replace("{slug}", encodeURIComponent(simpleValue(slug, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (credentialBindings !== undefined) {
          _payload["credential_bindings"] = resolveBodyParam(credentialBindings);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, instantiateTemplateSpecs, { method: "post" });
const getTemplateRequirementsSpecs: PromptSpec[] = [
  { key: "slug", option: "--slug <slug>", name: "slug", description: "Namespaced template slug.", type: "string", required: true, resource: { listPath: "/integrations/templates", hasLimit: false } },
];
integrations
  .command(`get-template-requirements`)
  .description(`Lists the credential types and secret keys the template's workflow
references, cross-referenced against the current tenant (how many
credential instances already exist, whether each secret key is stored) so
an install UI can have the user provision what is missing first.`)
  .option(`--slug <slug>`, `Namespaced template slug.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { slug } = await promptForMissing(
          _options,
          getTemplateRequirementsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/templates\/{slug}\/requirements".replace("{slug}", encodeURIComponent(simpleValue(slug, false, false)));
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
registerPromptSpecs(integrations.commands.at(-1)!, getTemplateRequirementsSpecs, { method: "get" });
const listWorkflowsSpecs: PromptSpec[] = [
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
integrations
  .command(`list-workflows`)
  .description(`Returns the workflows owned by the current tenant, ordered by name.`)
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
          listWorkflowsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows";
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
registerPromptSpecs(integrations.commands.at(-1)!, listWorkflowsSpecs, { method: "get" });
const createWorkflowSpecs: PromptSpec[] = [
  { key: "name", option: "--name <name>", name: "name", description: "Human-readable workflow name (unique per tenant). Must not be greater than 255 characters.", type: "string", required: true },
  { key: "blobDefinitionVersion", option: "--blob-definition-version <blob-definition-version>", name: "blob_definition_version", description: "Identifier of the blob schema version. See `GET /v1/schemas/workflow`.", type: "string", required: true, enum: ["v0-draft"] },
  { key: "active", option: "--active <active>", name: "active", description: "Whether the workflow is active. Defaults to true when omitted.", type: "boolean", required: false },
  { key: "blob", option: "--blob <blob>", name: "blob", description: "The workflow definition payload. Must match the schema for the supplied version.", type: "object", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "Optional free-text description.", type: "string", required: false },
  { key: "executionMode", option: "--execution-mode <execution-mode>", name: "execution_mode", description: "Execution policy for run mode resolution. One of: async_only, sync_only, caller_decides. Defaults to async_only.", type: "string", required: false, enum: ["async_only","sync_only","caller_decides"] },
  { key: "triggers", option: "--triggers <triggers>", name: "triggers", description: "Optional set of trigger rows to sync alongside the workflow.", type: "object", required: false },
];
integrations
  .command(`create-workflow`)
  .description(`Persists a new workflow under the current tenant. The \`name\` must be
unique within the tenant. The \`blob\` is validated against the schema
registered for the supplied \`blob_definition_version\`.`)
  .option(`--name <name>`, `Human-readable workflow name (unique per tenant). Must not be greater than 255 characters.`)
  .option(`--blob-definition-version <blob-definition-version>`, `Identifier of the blob schema version. See \`GET /v1/schemas/workflow\`.`)
  .option(
    `--active [value]`,
    `Whether the workflow is active. Defaults to true when omitted.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--blob <blob>`, `The workflow definition payload. Must match the schema for the supplied version.`)
  .option(`--description <description>`, `Optional free-text description.`)
  .option(`--execution-mode <execution-mode>`, `Execution policy for run mode resolution. One of: async_only, sync_only, caller_decides. Defaults to async_only.`)
  .option(`--triggers <triggers>`, `Optional set of trigger rows to sync alongside the workflow.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { name, blobDefinitionVersion, active, blob, description, executionMode, triggers } = await promptForMissing(
          _options,
          createWorkflowSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows";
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
        if (blob !== undefined) {
          _payload["blob"] = resolveBodyParam(blob);
        }
        if (blobDefinitionVersion !== undefined) {
          _payload["blob_definition_version"] = blobDefinitionVersion;
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (executionMode !== undefined) {
          _payload["execution_mode"] = executionMode;
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (triggers !== undefined) {
          _payload["triggers"] = resolveBodyParam(triggers);
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, createWorkflowSpecs, { method: "post" });
const deleteWorkflowSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
];
integrations
  .command(`delete-workflow`)
  .description(`Removes the workflow identified by \`{id}\` for the current tenant.
Associated history rows are removed via cascade.`)
  .option(`--id <id>`, `The workflow id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          deleteWorkflowSpecs,
          _command,
        );
        await confirmDestructive(`integrations delete-workflow`);
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "text/plain",
        };
        const _response = await _client.call(
          `delete`,
          _apiPath,
          _headers,
          _payload,
          "text",
          _query,
        );
        process.stdout.write(String(_response));
      },
    ),
  );
registerPromptSpecs(integrations.commands.at(-1)!, deleteWorkflowSpecs, { method: "delete", destructive: true });
const getWorkflowSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
];
integrations
  .command(`get-workflow`)
  .description(`Returns a single workflow by id within the current tenant.`)
  .option(`--id <id>`, `The workflow id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id } = await promptForMissing(
          _options,
          getWorkflowSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
registerPromptSpecs(integrations.commands.at(-1)!, getWorkflowSpecs, { method: "get" });
const updateWorkflowSpecs: PromptSpec[] = [
  { key: "id", option: "--id <id>", name: "id", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
  { key: "active", option: "--active <active>", name: "active", description: "Whether the workflow is active.", type: "boolean", required: true },
  { key: "executionMode", option: "--execution-mode <execution-mode>", name: "execution_mode", description: "Execution policy for run mode resolution. One of: async_only, sync_only, caller_decides.", type: "string", required: true, enum: ["async_only","sync_only","caller_decides"] },
  { key: "name", option: "--name <name>", name: "name", description: "Human-readable workflow name (unique per tenant). Must not be greater than 255 characters.", type: "string", required: true },
  { key: "blobDefinitionVersion", option: "--blob-definition-version <blob-definition-version>", name: "blob_definition_version", description: "Identifier of the blob schema version. See `GET /v1/schemas/workflow`.", type: "string", required: true, enum: ["v0-draft"] },
  { key: "blob", option: "--blob <blob>", name: "blob", description: "The workflow definition payload. Must match the schema for the supplied version.", type: "object", required: false },
  { key: "description", option: "--description <description>", name: "description", description: "Optional free-text description.", type: "string", required: false },
  { key: "triggers", option: "--triggers <triggers>", name: "triggers", description: "Optional set of trigger rows to sync alongside the workflow.", type: "object", required: false },
];
integrations
  .command(`update-workflow`)
  .description(`Performs a full-replace update of the workflow with the given id. All
domain fields are required. The \`revision\` counter is incremented
exactly when the supplied \`blob\` differs from the stored one, in which
case the previous revision is snapshotted into the workflow history.`)
  .option(`--id <id>`, `The workflow id.`)
  .option(`--active <active>`, `Whether the workflow is active.`, parseBool)
  .option(`--execution-mode <execution-mode>`, `Execution policy for run mode resolution. One of: async_only, sync_only, caller_decides.`)
  .option(`--name <name>`, `Human-readable workflow name (unique per tenant). Must not be greater than 255 characters.`)
  .option(`--blob-definition-version <blob-definition-version>`, `Identifier of the blob schema version. See \`GET /v1/schemas/workflow\`.`)
  .option(`--blob <blob>`, `The workflow definition payload. Must match the schema for the supplied version.`)
  .option(`--description <description>`, `Optional free-text description.`)
  .option(`--triggers <triggers>`, `Optional set of trigger rows to sync alongside the workflow.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { id, active, executionMode, name, blobDefinitionVersion, blob, description, triggers } = await promptForMissing(
          _options,
          updateWorkflowSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{id}".replace("{id}", encodeURIComponent(simpleValue(id, false, false)));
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
        if (blob !== undefined) {
          _payload["blob"] = resolveBodyParam(blob);
        }
        if (blobDefinitionVersion !== undefined) {
          _payload["blob_definition_version"] = blobDefinitionVersion;
        }
        if (description !== undefined) {
          _payload["description"] = description;
        }
        if (executionMode !== undefined) {
          _payload["execution_mode"] = executionMode;
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (triggers !== undefined) {
          _payload["triggers"] = resolveBodyParam(triggers);
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, updateWorkflowSpecs, { method: "put" });
const listWorkflowDeadLettersSpecs: PromptSpec[] = [
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflowId", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
  { key: "page", option: "--page <page>", name: "page", description: "Page number to retrieve (1-based). Defaults to 1. Must be at least 1.", type: "integer", required: false },
  { key: "perPage", option: "--per-page <per-page>", name: "per_page", description: "Number of dead letters per page (1–100). Defaults to 25. Must be at least 1. Must not be greater than 100.", type: "integer", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
integrations
  .command(`list-workflow-dead-letters`)
  .description(`Newest first. Only firings for the addressed workflow, scoped to the
authenticated tenant.`)
  .option(`--workflow-id <workflow-id>`, `The workflow id.`)
  .option(`--page <page>`, `Page number to retrieve (1-based). Defaults to 1. Must be at least 1.`, parseInteger)
  .option(`--per-page <per-page>`, `Number of dead letters per page (1–100). Defaults to 25. Must be at least 1. Must not be greater than 100.`, parseInteger)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { workflowId, page, perPage, filter } = await promptForMissing(
          _options,
          listWorkflowDeadLettersSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{workflowId}\/dead-letters".replace("{workflowId}", encodeURIComponent(simpleValue(workflowId, false, false)));
        const _query: QueryPair[] = [];
        if (page !== undefined) {
          appendQuery(_query, "page", page, "form", true, false);
        }
        if (perPage !== undefined) {
          appendQuery(_query, "per_page", perPage, "form", true, false);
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
registerPromptSpecs(integrations.commands.at(-1)!, listWorkflowDeadLettersSpecs, { method: "get" });
const listRunsSpecs: PromptSpec[] = [
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflowId", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
  { key: "page", option: "--page <page>", name: "page", description: "Page number to retrieve (1-based). Defaults to 1. Must be at least 1.", type: "integer", required: false },
  { key: "perPage", option: "--per-page <per-page>", name: "per_page", description: "Number of runs per page (1–100). Defaults to 25. Must be at least 1. Must not be greater than 100.", type: "integer", required: false },
  { key: "status", option: "--status [status...]", name: "status", description: "Restrict to runs in these statuses. One value, or several comma-separated (pending, running, completed, failed, cancelled, terminated).", type: "array", required: false, enum: ["pending","running","completed","failed","cancelled","terminated"] },
  { key: "triggerType", option: "--trigger-type <trigger-type>", name: "trigger_type", description: "Restrict to runs started by this kind of trigger (manual, schedule, webhook, event).", type: "string", required: false, enum: ["manual","schedule","webhook","event"] },
  { key: "sort", option: "--sort <sort>", name: "sort", description: "Which order to read the list in (created_at, started_at, duration). Defaults to `created_at`. `duration` is the time between a run starting and finishing. A run the chosen column cannot describe — one that never started, or one still running — is listed last whichever direction is asked for. Ordering is always broken by the run id, so paging never repeats or loses a row.", type: "string", required: false, enum: ["created_at","started_at","duration"] },
  { key: "direction", option: "--direction <direction>", name: "direction", description: "Which way to read the order: `desc` (the default) or `asc`.", type: "string", required: false, enum: ["asc","desc"] },
  { key: "workflowIdQuery", option: "--workflow-id-query <workflow-id-query>", name: "workflow_id_query", description: "Not accepted here: the path already names the workflow. A request that sends a value is refused with 422.", type: "string", required: false },
  { key: "since", option: "--since <since>", name: "since", description: "Not accepted here. A request that sends a value is refused with 422. To narrow by time, use the tenant-wide run list and set its `workflow_id`.", type: "string", required: false },
  { key: "until", option: "--until <until>", name: "until", description: "Not accepted here. A request that sends a value is refused with 422. To narrow by time, use the tenant-wide run list and set its `workflow_id`.", type: "string", required: false },
  { key: "search", option: "--search <search>", name: "search", description: "Not accepted here. A request that sends a value is refused with 422. The tenant-wide run list searches by workflow name.", type: "string", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
integrations
  .command(`list-runs`)
  .description(`Returns all runs for the workflow, newest first unless another order is
asked for — by when a run started, or by how long it took. The orders and
their names are the tenant-wide feed's (\`GET /v1/runs\`), and so is
\`trigger_type\`: the kind of trigger that started a run, null when that
trigger has since been deleted or the run predates it being recorded.
It narrows by outcome and by trigger kind with the feed's parameters too,
and the total counts what the narrowing leaves.`)
  .option(`--workflow-id <workflow-id>`, `The workflow id.`)
  .option(`--page <page>`, `Page number to retrieve (1-based). Defaults to 1. Must be at least 1.`, parseInteger)
  .option(`--per-page <per-page>`, `Number of runs per page (1–100). Defaults to 25. Must be at least 1. Must not be greater than 100.`, parseInteger)
  .option(`--status [status...]`, `Restrict to runs in these statuses. One value, or several comma-separated (pending, running, completed, failed, cancelled, terminated).`)
  .option(`--trigger-type <trigger-type>`, `Restrict to runs started by this kind of trigger (manual, schedule, webhook, event).`)
  .option(`--sort <sort>`, `Which order to read the list in (created_at, started_at, duration). Defaults to \`created_at\`. \`duration\` is the time between a run starting and finishing. A run the chosen column cannot describe — one that never started, or one still running — is listed last whichever direction is asked for. Ordering is always broken by the run id, so paging never repeats or loses a row.`)
  .option(`--direction <direction>`, `Which way to read the order: \`desc\` (the default) or \`asc\`.`)
  .option(`--workflow-id-query <workflow-id-query>`, `Not accepted here: the path already names the workflow. A request that sends a value is refused with 422.`)
  .option(`--since <since>`, `Not accepted here. A request that sends a value is refused with 422. To narrow by time, use the tenant-wide run list and set its \`workflow_id\`.`)
  .option(`--until <until>`, `Not accepted here. A request that sends a value is refused with 422. To narrow by time, use the tenant-wide run list and set its \`workflow_id\`.`)
  .option(`--search <search>`, `Not accepted here. A request that sends a value is refused with 422. The tenant-wide run list searches by workflow name.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { workflowId, page, perPage, status, triggerType, sort, direction, workflowIdQuery, since, until, search, filter } = await promptForMissing(
          _options,
          listRunsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{workflowId}\/runs".replace("{workflowId}", encodeURIComponent(simpleValue(workflowId, false, false)));
        const _query: QueryPair[] = [];
        if (page !== undefined) {
          appendQuery(_query, "page", page, "form", true, false);
        }
        if (perPage !== undefined) {
          appendQuery(_query, "per_page", perPage, "form", true, false);
        }
        if (status !== undefined) {
          appendQuery(_query, "status", status, "form", true, false);
        }
        if (triggerType !== undefined) {
          appendQuery(_query, "trigger_type", triggerType, "form", true, false);
        }
        if (sort !== undefined) {
          appendQuery(_query, "sort", sort, "form", true, false);
        }
        if (direction !== undefined) {
          appendQuery(_query, "direction", direction, "form", true, false);
        }
        if (workflowIdQuery !== undefined) {
          appendQuery(_query, "workflow_id", workflowIdQuery, "form", true, false);
        }
        if (since !== undefined) {
          appendQuery(_query, "since", since, "form", true, false);
        }
        if (until !== undefined) {
          appendQuery(_query, "until", until, "form", true, false);
        }
        if (search !== undefined) {
          appendQuery(_query, "search", search, "form", true, false);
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
registerPromptSpecs(integrations.commands.at(-1)!, listRunsSpecs, { method: "get" });
const createRunSpecs: PromptSpec[] = [
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflowId", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
  { key: "mode", option: "--mode <mode>", name: "mode", description: "optional Requested run mode. Allowed: `sync`, `async`. Resolution depends on workflow execution_mode policy.", type: "string", required: false },
  { key: "triggerHandle", option: "--trigger-handle <trigger-handle>", name: "trigger_handle", description: "UUID handle of the trigger to run as. Optional; defaults to the workflow's manual trigger. Must be a valid UUID.", type: "string", required: false },
  { key: "triggerPayload", option: "--trigger-payload <trigger-payload>", name: "trigger_payload", description: "optional Arbitrary trigger payload forwarded to the workflow.", type: "object", required: false },
];
integrations
  .command(`create-run`)
  .description(`Execution behavior depends on workflow \`execution_mode\` and optional
request \`mode\`:

- Async: starts the run and returns HTTP 202 with status \`running\`.
- Sync: waits for worker completion and returns HTTP 200/422/504/503
  with the final outcome.

For \`caller_decides\`, omitting \`mode\` defaults to async execution.`)
  .option(`--workflow-id <workflow-id>`, `The workflow id.`)
  .option(`--mode <mode>`, `optional Requested run mode. Allowed: \`sync\`, \`async\`. Resolution depends on workflow execution_mode policy.`)
  .option(`--trigger-handle <trigger-handle>`, `UUID handle of the trigger to run as. Optional; defaults to the workflow's manual trigger. Must be a valid UUID.`)
  .option(`--trigger-payload <trigger-payload>`, `optional Arbitrary trigger payload forwarded to the workflow.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { workflowId, mode, triggerHandle, triggerPayload } = await promptForMissing(
          _options,
          createRunSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{workflowId}\/runs".replace("{workflowId}", encodeURIComponent(simpleValue(workflowId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        if (cliConfig.data !== undefined) {
          const body = resolveBodyParam(cliConfig.data);
          if (typeof body !== "object" || body === null || Array.isArray(body)) {
            throw new Error("--data must be a JSON object");
          }
          Object.assign(_payload, body as RequestParams);
        }
        if (mode !== undefined) {
          _payload["mode"] = mode;
        }
        if (triggerHandle !== undefined) {
          _payload["trigger_handle"] = triggerHandle;
        }
        if (triggerPayload !== undefined) {
          _payload["trigger_payload"] = resolveBodyParam(triggerPayload);
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, createRunSpecs, { method: "post" });
const getRunSpecs: PromptSpec[] = [
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflowId", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
  { key: "runId", option: "--run-id <run-id>", name: "runId", description: "The run id.", type: "string", required: true, resource: { listPath: "/integrations/workflows/{workflowId}/runs", hasLimit: false, search: true } },
];
integrations
  .command(`get-run`)
  .description(`Returns the current state of a workflow run. If the run is still
in progress, the worker is polled for the latest Temporal status.`)
  .option(`--workflow-id <workflow-id>`, `The workflow id.`)
  .option(`--run-id <run-id>`, `The run id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { workflowId, runId } = await promptForMissing(
          _options,
          getRunSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{workflowId}\/runs\/{runId}".replace("{workflowId}", encodeURIComponent(simpleValue(workflowId, false, false))).replace("{runId}", encodeURIComponent(simpleValue(runId, false, false)));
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
registerPromptSpecs(integrations.commands.at(-1)!, getRunSpecs, { method: "get" });
const cancelRunSpecs: PromptSpec[] = [
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflowId", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
  { key: "runId", option: "--run-id <run-id>", name: "runId", description: "The run id.", type: "string", required: true, resource: { listPath: "/integrations/workflows/{workflowId}/runs", hasLimit: false, search: true } },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Optional human-readable reason recorded on the Temporal execution and in the audit trail. Must not be greater than 255 characters.", type: "string", required: false },
];
integrations
  .command(`cancel-run`)
  .description(`Requests graceful cancellation of a still-running run: Temporal delivers a
cancellation signal to the workflow, which may run cleanup before closing.
The run stays \`running\` until the next status reconcile flips it to
\`cancelled\`, so this returns HTTP 202.`)
  .option(`--workflow-id <workflow-id>`, `The workflow id.`)
  .option(`--run-id <run-id>`, `The run id.`)
  .option(`--reason <reason>`, `Optional human-readable reason recorded on the Temporal execution and in the audit trail. Must not be greater than 255 characters.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { workflowId, runId, reason } = await promptForMissing(
          _options,
          cancelRunSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{workflowId}\/runs\/{runId}\/cancel".replace("{workflowId}", encodeURIComponent(simpleValue(workflowId, false, false))).replace("{runId}", encodeURIComponent(simpleValue(runId, false, false)));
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
registerPromptSpecs(integrations.commands.at(-1)!, cancelRunSpecs, { method: "post" });
const getRunDetailsSpecs: PromptSpec[] = [
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflowId", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
  { key: "runId", option: "--run-id <run-id>", name: "runId", description: "The run id.", type: "string", required: true, resource: { listPath: "/integrations/workflows/{workflowId}/runs", hasLimit: false, search: true } },
];
integrations
  .command(`get-run-details`)
  .description(`Returns the execution description (status, timing, history length,
parent linkage) via {@see WorkflowExecutionInspector}. The inspector
transparently routes between a live Temporal call and the local
snapshot taken when the run reached a terminal status; the response
carries a \`source\` field of \`"temporal"\` or \`"snapshot"\` so clients
know which view they are seeing.`)
  .option(`--workflow-id <workflow-id>`, `The workflow id.`)
  .option(`--run-id <run-id>`, `The run id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { workflowId, runId } = await promptForMissing(
          _options,
          getRunDetailsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{workflowId}\/runs\/{runId}\/details".replace("{workflowId}", encodeURIComponent(simpleValue(workflowId, false, false))).replace("{runId}", encodeURIComponent(simpleValue(runId, false, false)));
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
registerPromptSpecs(integrations.commands.at(-1)!, getRunDetailsSpecs, { method: "get" });
const getRunHistorySpecs: PromptSpec[] = [
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflowId", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
  { key: "runId", option: "--run-id <run-id>", name: "runId", description: "The run id.", type: "string", required: true, resource: { listPath: "/integrations/workflows/{workflowId}/runs", hasLimit: false, search: true } },
  { key: "pageSize", option: "--page-size <page-size>", name: "page_size", description: "Maximum number of history events per page (1–1000). Defaults to the server-configured value. Must be at least 1. Must not be greater than 1000.", type: "integer", required: false },
  { key: "pageToken", option: "--page-token <page-token>", name: "page_token", description: "Opaque continuation token returned by the previous page. Omit for the first page. Must not be greater than 8192 characters.", type: "string", required: false, secret: true },
];
integrations
  .command(`get-run-history`)
  .description(`Returns one page of history events via {@see WorkflowExecutionInspector}.
Like the details endpoint, the response is hybrid-routed and carries
a \`source\` field. The \`next_page_token\` is opaque (source-tagged with
\`tmp:\` or \`snp:\`); pass it verbatim to the next call. Note that
switching sources mid-pagination resets to page 1 (the response's
\`source\` will change), which the client should treat as a fresh
pagination.`)
  .option(`--workflow-id <workflow-id>`, `The workflow id.`)
  .option(`--run-id <run-id>`, `The run id.`)
  .option(`--page-size <page-size>`, `Maximum number of history events per page (1–1000). Defaults to the server-configured value. Must be at least 1. Must not be greater than 1000.`, parseInteger)
  .option(`--page-token <page-token>`, `Opaque continuation token returned by the previous page. Omit for the first page. Must not be greater than 8192 characters.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { workflowId, runId, pageSize, pageToken } = await promptForMissing(
          _options,
          getRunHistorySpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{workflowId}\/runs\/{runId}\/history".replace("{workflowId}", encodeURIComponent(simpleValue(workflowId, false, false))).replace("{runId}", encodeURIComponent(simpleValue(runId, false, false)));
        const _query: QueryPair[] = [];
        if (pageToken !== undefined) {
          appendQuery(_query, "page_token", pageToken, "form", true, false);
        }
        if (pageSize !== undefined) {
          appendQuery(_query, "page_size", pageSize, "form", true, false);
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
registerPromptSpecs(integrations.commands.at(-1)!, getRunHistorySpecs, { method: "get" });
const resumeRunSpecs: PromptSpec[] = [
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflowId", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
  { key: "runId", option: "--run-id <run-id>", name: "runId", description: "The id of the failed run to resume.", type: "string", required: true, resource: { listPath: "/integrations/workflows/{workflowId}/runs", hasLimit: false, search: true } },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Optional human-readable reason recorded on the Temporal execution and in the audit trail. Must not be greater than 255 characters.", type: "string", required: false },
];
integrations
  .command(`resume-run`)
  .description(`Resets the underlying Temporal execution to the workflow-task boundary
before the failed step and re-drives it: already-completed steps keep
their results, the failed step and everything downstream re-execute. The
resumed run is tracked as a new run linked via \`resumed_from_run_id\`.`)
  .option(`--workflow-id <workflow-id>`, `The workflow id.`)
  .option(`--run-id <run-id>`, `The id of the failed run to resume.`)
  .option(`--reason <reason>`, `Optional human-readable reason recorded on the Temporal execution and in the audit trail. Must not be greater than 255 characters.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { workflowId, runId, reason } = await promptForMissing(
          _options,
          resumeRunSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{workflowId}\/runs\/{runId}\/resume".replace("{workflowId}", encodeURIComponent(simpleValue(workflowId, false, false))).replace("{runId}", encodeURIComponent(simpleValue(runId, false, false)));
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
registerPromptSpecs(integrations.commands.at(-1)!, resumeRunSpecs, { method: "post" });
const retryRunSpecs: PromptSpec[] = [
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflowId", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
  { key: "runId", option: "--run-id <run-id>", name: "runId", description: "The id of the run to re-run.", type: "string", required: true, resource: { listPath: "/integrations/workflows/{workflowId}/runs", hasLimit: false, search: true } },
];
integrations
  .command(`retry-run`)
  .description(`Starts a fresh run from the inputs (trigger payload + trigger handle) of
an existing run, linking the new run to its source via
\`retried_from_run_id\`. The source run may be in any state; the re-run
always executes against the workflow's currently-built bundle and runs
asynchronously.`)
  .option(`--workflow-id <workflow-id>`, `The workflow id.`)
  .option(`--run-id <run-id>`, `The id of the run to re-run.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { workflowId, runId } = await promptForMissing(
          _options,
          retryRunSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{workflowId}\/runs\/{runId}\/retry".replace("{workflowId}", encodeURIComponent(simpleValue(workflowId, false, false))).replace("{runId}", encodeURIComponent(simpleValue(runId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, retryRunSpecs, { method: "post" });
const getRunStackTraceSpecs: PromptSpec[] = [
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflowId", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
  { key: "runId", option: "--run-id <run-id>", name: "runId", description: "The run id.", type: "string", required: true, resource: { listPath: "/integrations/workflows/{workflowId}/runs", hasLimit: false, search: true } },
];
integrations
  .command(`get-run-stack-trace`)
  .description(`Issues the built-in \`__stack_trace\` query against the workflow worker
and returns the formatted stack trace as plain text. Only meaningful
while the run is still executing; terminal runs return 409.

This is where the *workflow* is suspended, not where a step failed. For
the latter, a failed step's \`error.frames\` on the steps endpoint names
the line the node's author wrote.`)
  .option(`--workflow-id <workflow-id>`, `The workflow id.`)
  .option(`--run-id <run-id>`, `The run id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { workflowId, runId } = await promptForMissing(
          _options,
          getRunStackTraceSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{workflowId}\/runs\/{runId}\/stack-trace".replace("{workflowId}", encodeURIComponent(simpleValue(workflowId, false, false))).replace("{runId}", encodeURIComponent(simpleValue(runId, false, false)));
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
registerPromptSpecs(integrations.commands.at(-1)!, getRunStackTraceSpecs, { method: "get" });
const listRunStepsSpecs: PromptSpec[] = [
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflowId", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
  { key: "runId", option: "--run-id <run-id>", name: "runId", description: "The run id.", type: "string", required: true, resource: { listPath: "/integrations/workflows/{workflowId}/runs", hasLimit: false, search: true } },
  { key: "includePayloads", option: "--include-payloads <include-payloads>", name: "include_payloads", description: "Whether to decode and include each step's input/config/output payloads. Defaults to true.", type: "string", required: false, enum: ["true","false","1","0"] },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
integrations
  .command(`list-run-steps`)
  .description(`Projects the run's flat Temporal history into an ordered list of node
executions (one per scheduling, so a looped node yields one step per
iteration) for the step-through replay inspector: per node the status,
timing, duration, decoded input/config/output and any error. Like the
history endpoint the response is hybrid-routed and carries a \`source\`
field (\`snapshot\` for terminal snapshotted runs, \`temporal\` for live
reads). Node ids match the workflow blob's canvas node ids.

A failed step's \`error\` carries the failure's \`code\` (as \`type\`) and a
bounded \`message\`, and never a stack trace. Where the failure came from
a node's own code it also carries \`frames\`: the author's file relative
to the package it belongs to, a 1-based line and column, and the
function name where one was recorded, innermost first. Only frames
inside a node package appear. \`frames\` is absent where the failure
produced none, or where the artifact the run executed has no source map
stored — which is the case for every run recorded before this existed.

A step skipped because a branch of a split delivered nothing — a dead
end, after which the merger closing that split and every step behind it
do not run — comes back as an entry of its own after the steps that ran:
\`status\` \`skipped\`, \`skip_reason\` \`dead_end\`, \`dead_end_branch\` the
1-based position of the dead branch among the connections leaving the
splitter port, \`dead_end_splitter\` that port as \`{node_id, port}\` (the
node id may be a trigger handle), and every other field null. Such an
entry names a node of the workflow as the run executed it, with that
node's slug from then (a node deleted or renamed since keeps its entry),
never one that also ran in the same run, and appears once the run has
completed; runs recorded before this existed have none.`)
  .option(`--workflow-id <workflow-id>`, `The workflow id.`)
  .option(`--run-id <run-id>`, `The run id.`)
  .option(`--include-payloads <include-payloads>`, `Whether to decode and include each step's input/config/output payloads. Defaults to true.`)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { workflowId, runId, includePayloads, filter } = await promptForMissing(
          _options,
          listRunStepsSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{workflowId}\/runs\/{runId}\/steps".replace("{workflowId}", encodeURIComponent(simpleValue(workflowId, false, false))).replace("{runId}", encodeURIComponent(simpleValue(runId, false, false)));
        const _query: QueryPair[] = [];
        if (includePayloads !== undefined) {
          appendQuery(_query, "include_payloads", includePayloads, "form", true, false);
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
registerPromptSpecs(integrations.commands.at(-1)!, listRunStepsSpecs, { method: "get" });
const terminateRunSpecs: PromptSpec[] = [
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflowId", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
  { key: "runId", option: "--run-id <run-id>", name: "runId", description: "The run id.", type: "string", required: true, resource: { listPath: "/integrations/workflows/{workflowId}/runs", hasLimit: false, search: true } },
  { key: "reason", option: "--reason <reason>", name: "reason", description: "Optional human-readable reason recorded on the Temporal execution and in the audit trail. Must not be greater than 255 characters.", type: "string", required: false },
];
integrations
  .command(`terminate-run`)
  .description(`Forcefully terminates a still-running run with no cleanup and flips it to
\`terminated\` immediately.`)
  .option(`--workflow-id <workflow-id>`, `The workflow id.`)
  .option(`--run-id <run-id>`, `The run id.`)
  .option(`--reason <reason>`, `Optional human-readable reason recorded on the Temporal execution and in the audit trail. Must not be greater than 255 characters.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { workflowId, runId, reason } = await promptForMissing(
          _options,
          terminateRunSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{workflowId}\/runs\/{runId}\/terminate".replace("{workflowId}", encodeURIComponent(simpleValue(workflowId, false, false))).replace("{runId}", encodeURIComponent(simpleValue(runId, false, false)));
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
registerPromptSpecs(integrations.commands.at(-1)!, terminateRunSpecs, { method: "post" });
const listTriggersSpecs: PromptSpec[] = [
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflowId", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
  { key: "nextFireCount", option: "--next-fire-count <next-fire-count>", name: "next_fire_count", description: "optional How many upcoming firings each schedule reports (1–10). Defaults to 1.", type: "integer", required: false },
  { key: "filter", option: "--filter <column=value>", name: "filter", description: "Filter rows by column equality (column=value).", type: "string", required: false },
];
integrations
  .command(`list-triggers`)
  .description(`List triggers for a workflow`)
  .option(`--workflow-id <workflow-id>`, `The workflow id.`)
  .option(`--next-fire-count <next-fire-count>`, `optional How many upcoming firings each schedule reports (1–10). Defaults to 1.`, parseInteger)
  .option(
    `--filter <column=value>`,
    `Filter rows by column equality (repeatable).`,
    (value: string, previous: string[]) => [...previous, value],
    [] as string[],
  )
  .action(
    actionRunner(
      async (_options, _command) => {
        const { workflowId, nextFireCount, filter } = await promptForMissing(
          _options,
          listTriggersSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{workflowId}\/triggers".replace("{workflowId}", encodeURIComponent(simpleValue(workflowId, false, false)));
        const _query: QueryPair[] = [];
        if (nextFireCount !== undefined) {
          appendQuery(_query, "next_fire_count", nextFireCount, "form", true, false);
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
registerPromptSpecs(integrations.commands.at(-1)!, listTriggersSpecs, { method: "get" });
const createTriggerSpecs: PromptSpec[] = [
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflowId", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
  { key: "handle", option: "--handle <handle>", name: "handle", description: "Stable UUID referenced by the workflow blob edges. Must be unique per tenant. Must be a valid UUID.", type: "string", required: true },
  { key: "type", option: "--type <type>", name: "type", description: "Trigger entry-point type.", type: "string", required: true, enum: ["manual","schedule","webhook","event"] },
  { key: "active", option: "--active <active>", name: "active", description: "Whether the trigger is enabled. Defaults to true.", type: "boolean", required: false },
  { key: "config", option: "--config <config>", name: "config", description: "Per-type trigger configuration. Fields depend on `type`: webhook → `method` (required HTTP method), optional `public` (expose via the inbound ingress, ADR-0066 — provisioning returns `inbound_secret` once), `authProfile` (ingress verification profile: none|token|basic|hmac-generic|stripe|standard-webhooks; default token) and `authConfig`, whose keys belong to the chosen profile (token: header, prefix; basic: username; hmac-generic: header, prefix, algorithm sha256|sha512, encoding hex|base64; none, stripe, standard-webhooks: none; mode enforce|annotate for all of them) — a key another profile owns is rejected. `secretRef` is deprecated — superseded by authProfile/authConfig; still accepted, and still read when a workflow template declares its required secrets, but it verifies nothing on the inbound path. schedule → `cron` (required) and optional `timezone` (IANA); manual → none.", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "Optional human-readable label.", type: "string", required: false },
];
integrations
  .command(`create-trigger`)
  .description(`Create a trigger`)
  .option(`--workflow-id <workflow-id>`, `The workflow id.`)
  .option(`--handle <handle>`, `Stable UUID referenced by the workflow blob edges. Must be unique per tenant. Must be a valid UUID.`)
  .option(`--type <type>`, `Trigger entry-point type.`)
  .option(
    `--active [value]`,
    `Whether the trigger is enabled. Defaults to true.`,
    (value: string | undefined) =>
      value === undefined ? true : parseBool(value),
  )
  .option(`--config <config>`, `Per-type trigger configuration. Fields depend on \`type\`: webhook → \`method\` (required HTTP method), optional \`public\` (expose via the inbound ingress, ADR-0066 — provisioning returns \`inbound_secret\` once), \`authProfile\` (ingress verification profile: none|token|basic|hmac-generic|stripe|standard-webhooks; default token) and \`authConfig\`, whose keys belong to the chosen profile (token: header, prefix; basic: username; hmac-generic: header, prefix, algorithm sha256|sha512, encoding hex|base64; none, stripe, standard-webhooks: none; mode enforce|annotate for all of them) — a key another profile owns is rejected. \`secretRef\` is deprecated — superseded by authProfile/authConfig; still accepted, and still read when a workflow template declares its required secrets, but it verifies nothing on the inbound path. schedule → \`cron\` (required) and optional \`timezone\` (IANA); manual → none.`)
  .option(`--name <name>`, `Optional human-readable label.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { workflowId, handle, type, active, config, name } = await promptForMissing(
          _options,
          createTriggerSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{workflowId}\/triggers".replace("{workflowId}", encodeURIComponent(simpleValue(workflowId, false, false)));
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
        if (config !== undefined) {
          _payload["config"] = resolveBodyParam(config);
        }
        if (handle !== undefined) {
          _payload["handle"] = handle;
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (type !== undefined) {
          _payload["type"] = type;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, createTriggerSpecs, { method: "post" });
const rotateTriggerSecretSpecs: PromptSpec[] = [
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflowId", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
  { key: "triggerHandle", option: "--trigger-handle <trigger-handle>", name: "triggerHandle", description: "The trigger's UUID handle.", type: "string", required: true, resource: { listPath: "/integrations/workflows/{workflowId}/triggers", hasLimit: false } },
];
integrations
  .command(`rotate-trigger-secret`)
  .description(`Generates a fresh ingest secret on the trigger's ingress endpoint. The
previous secret stops working immediately. Only available for webhook
triggers that are exposed via the inbound ingress (\`config.public\`).`)
  .option(`--workflow-id <workflow-id>`, `The workflow id.`)
  .option(`--trigger-handle <trigger-handle>`, `The trigger's UUID handle.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { workflowId, triggerHandle } = await promptForMissing(
          _options,
          rotateTriggerSecretSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{workflowId}\/triggers\/{triggerHandle}\/rotate-secret".replace("{workflowId}", encodeURIComponent(simpleValue(workflowId, false, false))).replace("{triggerHandle}", encodeURIComponent(simpleValue(triggerHandle, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, rotateTriggerSecretSpecs, { method: "post" });
const deleteTriggerSpecs: PromptSpec[] = [
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflowId", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
  { key: "triggerId", option: "--trigger-id <trigger-id>", name: "triggerId", description: "The trigger id.", type: "string", required: true, resource: { listPath: "/integrations/workflows/{workflowId}/triggers", hasLimit: false } },
];
integrations
  .command(`delete-trigger`)
  .description(`Delete a trigger`)
  .option(`--workflow-id <workflow-id>`, `The workflow id.`)
  .option(`--trigger-id <trigger-id>`, `The trigger id.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { workflowId, triggerId } = await promptForMissing(
          _options,
          deleteTriggerSpecs,
          _command,
        );
        await confirmDestructive(`integrations delete-trigger`);
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{workflowId}\/triggers\/{triggerId}".replace("{workflowId}", encodeURIComponent(simpleValue(workflowId, false, false))).replace("{triggerId}", encodeURIComponent(simpleValue(triggerId, false, false)));
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "text/plain",
        };
        const _response = await _client.call(
          `delete`,
          _apiPath,
          _headers,
          _payload,
          "text",
          _query,
        );
        process.stdout.write(String(_response));
      },
    ),
  );
registerPromptSpecs(integrations.commands.at(-1)!, deleteTriggerSpecs, { method: "delete", destructive: true });
const updateTriggerSpecs: PromptSpec[] = [
  { key: "workflowId", option: "--workflow-id <workflow-id>", name: "workflowId", description: "The workflow id.", type: "string", required: true, resource: { listPath: "/integrations/workflows", hasLimit: false } },
  { key: "triggerId", option: "--trigger-id <trigger-id>", name: "triggerId", description: "The trigger id.", type: "string", required: true, resource: { listPath: "/integrations/workflows/{workflowId}/triggers", hasLimit: false } },
  { key: "active", option: "--active <active>", name: "active", description: "Whether the trigger is enabled.", type: "boolean", required: true },
  { key: "type", option: "--type <type>", name: "type", description: "Trigger entry-point type.", type: "string", required: true, enum: ["manual","schedule","webhook","event"] },
  { key: "config", option: "--config <config>", name: "config", description: "Per-type trigger configuration. Fields depend on `type`: webhook → `method` (required HTTP method), optional `public` (expose via the inbound ingress, ADR-0066 — provisioning returns `inbound_secret` once), `authProfile` (ingress verification profile: none|token|basic|hmac-generic|stripe|standard-webhooks; default token) and `authConfig`, whose keys belong to the chosen profile (token: header, prefix; basic: username; hmac-generic: header, prefix, algorithm sha256|sha512, encoding hex|base64; none, stripe, standard-webhooks: none; mode enforce|annotate for all of them) — a key another profile owns is rejected. `secretRef` is deprecated — superseded by authProfile/authConfig; still accepted, and still read when a workflow template declares its required secrets, but it verifies nothing on the inbound path. schedule → `cron` (required) and optional `timezone` (IANA); manual → none.", type: "object", required: false },
  { key: "name", option: "--name <name>", name: "name", description: "Optional human-readable label.", type: "string", required: false },
];
integrations
  .command(`update-trigger`)
  .description(`Update a trigger`)
  .option(`--workflow-id <workflow-id>`, `The workflow id.`)
  .option(`--trigger-id <trigger-id>`, `The trigger id.`)
  .option(`--active <active>`, `Whether the trigger is enabled.`, parseBool)
  .option(`--type <type>`, `Trigger entry-point type.`)
  .option(`--config <config>`, `Per-type trigger configuration. Fields depend on \`type\`: webhook → \`method\` (required HTTP method), optional \`public\` (expose via the inbound ingress, ADR-0066 — provisioning returns \`inbound_secret\` once), \`authProfile\` (ingress verification profile: none|token|basic|hmac-generic|stripe|standard-webhooks; default token) and \`authConfig\`, whose keys belong to the chosen profile (token: header, prefix; basic: username; hmac-generic: header, prefix, algorithm sha256|sha512, encoding hex|base64; none, stripe, standard-webhooks: none; mode enforce|annotate for all of them) — a key another profile owns is rejected. \`secretRef\` is deprecated — superseded by authProfile/authConfig; still accepted, and still read when a workflow template declares its required secrets, but it verifies nothing on the inbound path. schedule → \`cron\` (required) and optional \`timezone\` (IANA); manual → none.`)
  .option(`--name <name>`, `Optional human-readable label.`)
  .action(
    actionRunner(
      async (_options, _command) => {
        const { workflowId, triggerId, active, type, config, name } = await promptForMissing(
          _options,
          updateTriggerSpecs,
          _command,
        );
        const _client = await sdkForProject();
        const _apiPath = "\/integrations\/workflows\/{workflowId}\/triggers\/{triggerId}".replace("{workflowId}", encodeURIComponent(simpleValue(workflowId, false, false))).replace("{triggerId}", encodeURIComponent(simpleValue(triggerId, false, false)));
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
        if (config !== undefined) {
          _payload["config"] = resolveBodyParam(config);
        }
        if (name !== undefined) {
          _payload["name"] = name;
        }
        if (type !== undefined) {
          _payload["type"] = type;
        }
        const _headers: Record<string, string> = {
          "content-type": "application/json",
          "accept": "application/json",
        };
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
registerPromptSpecs(integrations.commands.at(-1)!, updateTriggerSpecs, { method: "put" });
