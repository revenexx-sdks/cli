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

export const health = commandGroup("health")
  .description(
    commandDescriptions["health"] ??
      `Gateway liveness and readiness probes. Public: no credential, no tenant.`,
  )
  .configureHelp({
    ...hiddenAliasHelp,
    helpWidth: process.stdout.columns || 80,
  });

health
  .command(`live`)
  .description(`Answers as long as the process is running. Never touches a dependency, so it stays 200 while the gateway is degraded — use readiness to decide whether to send traffic.`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/health\/live";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "text/plain",
        };
        const _response = await _client.anonymous().call(
          `get`,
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
health
  .command(`ready`)
  .description(`Answers 200 once the gateway's registry source is reachable, 503 until then.`)
  .action(
    actionRunner(
      async () => {
        const _client = await sdkForProject();
        const _apiPath = "\/health\/ready";
        const _query: QueryPair[] = [];
        const _payload: RequestParams = {};
        const _headers: Record<string, string> = {
          "accept": "text/plain",
        };
        const _response = await _client.anonymous().call(
          `get`,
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
