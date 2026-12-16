import { Command } from "commander";

/**
 * Top-level command groups by name, shared by the generated service modules
 * and the hand-written commands that add subcommands to a group (`apps
 * generate`, the `apps list` aliases).
 *
 * Hand-written code never imports a generated service module: whether that
 * module exists depends on the spec, and a CLI must build from any spec. It
 * asks for the group by name instead, and gets the generated service's
 * Command when the spec has one, or a new group that cli.ts registers.
 */
const groups = new Map<string, Command>();

export function commandGroup(name: string): Command {
  let group = groups.get(name);
  if (group === undefined) {
    group = new Command(name);
    groups.set(name, group);
  }
  return group;
}

export function commandGroups(): Command[] {
  return [...groups.values()];
}
