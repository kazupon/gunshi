/**
 * @author kazuya kawaguchi (a.k.a. kazupon)
 * @license MIT
 */

import { create, kebabnize } from '../utils.ts'

import type { Args, ArgSchema } from '../types.ts'

/**
 * Resolve the arguments of a command, the way gunshi parses and renders them.
 *
 * The global options belong to no command definition, so they are merged into the arguments of the
 * command that runs. An argument of the command shadows the global option of the same name, as it is
 * written on the command line, and it shadows the same way by short name: a global option gives up its
 * short name to an argument of the command that claims the same letter, and keeps its long name. Among
 * the arguments of the command, the first one that declares a short name keeps it. Of two global
 * options that are written the same, the later one is left out only when exactly one of them is a
 * boolean, so a pair that both take a value, or neither does, both stay.
 *
 * NOTE(kazupon): this is not exported from the entry points. `@gunshi/plugin-completion` completes
 * the arguments the same way with the copy in `@gunshi/shared`, and the tests of that copy pin it
 * to the results of this one, so a change here has to be made there too.
 *
 * @param globalOptions - The global options that plugins registered with `addGlobalOption`
 * @param args - The arguments that the command declares
 * @param toKebab - Whether the command converts its names to kebab-case
 * @param command - The name of the command, only for the one that runs: two of its arguments that are written
 *   the same on the command line are reported. The other commands are resolved too, to route the command line,
 *   and a mistake in one of them must not stop the one that runs.
 * @returns The merged arguments
 */
export function resolveCommandArgs<A extends Args = Args>(
  globalOptions?: ReadonlyMap<string, ArgSchema>,
  args?: A,
  toKebab?: boolean,
  command?: string
): A {
  const own: Args = Object.assign(create<Args>(), args)
  // the arguments of the command, by the names that they are written under on the command line
  const optionNames = new Map<string, string>()
  const shortNames = new Map<string, string>()
  for (const [name, schema] of Object.entries(own)) {
    if (schema.type === 'positional') {
      continue
    }
    const optionName = resolveOptionName(name, schema, toKebab)
    if (command && optionNames.has(optionName)) {
      throw new TypeError(
        `Arguments '${optionNames.get(optionName)}' and '${name}' of the command '${command}' are both '--${optionName}': rename one of them`
      )
    }
    optionNames.set(optionName, name)
    if (!schema.short) {
      continue
    }
    const taken = shortNames.get(schema.short)
    if (taken === undefined) {
      shortNames.set(schema.short, name)
      continue
    }
    // a copy, because the schema belongs to the definition of the command
    own[name] = { ...schema, short: undefined }
    if (command) {
      console.warn(
        `Short name '-${schema.short}' of the argument '${name}' of the command '${command}' is already used by '${taken}'. ` +
          `Argument '${name}' is used without it.`
      )
    }
  }

  const resolved = create<Args>()
  // the first global option that stays under each name that it is written under on the command line
  const firstGlobals = new Map<string, { name: string; schema: ArgSchema }>()
  for (const [name, schema] of globalOptions ?? []) {
    /**
     * NOTE(kazupon): `toKebab` can bring two different keys under one name on the command line, such as
     * `dryRun` and `dry-run`, and the command owns that name too, so the global option is left out. One
     * with the same key as an argument of the command is replaced where it is merged.
     */
    const optionName = resolveOptionName(name, schema, toKebab)
    if (optionNames.has(optionName) && !Object.hasOwn(own, name)) {
      continue
    }
    /**
     * Two global options can be written the same too, as `configFile` with `toKebab`
     * and `config-file` are, and a long name cannot be given up the way a short name is. The later
     * one is left out only when exactly one of the two is a boolean, as that is the pair that cannot
     * be read: a pair that both take a value, or neither does, both stay, so `--dry-run` still
     * turns on both a `dryRun` and a `dry-run` boolean. One that an argument of the command
     * replaces by key does not claim the name, as the argument that replaces it is written under
     * its own name, which may be another one.
     */
    const first =
      schema.type === 'positional' || Object.hasOwn(own, name)
        ? undefined
        : firstGlobals.get(optionName)
    if (first !== undefined && (first.schema.type === 'boolean') !== (schema.type === 'boolean')) {
      if (command) {
        console.warn(
          `Long name '--${optionName}' of the global option '${name}' is already used by '${first.name}'. ` +
            `Global option '${name}' is left out.`
        )
      }
      continue
    }
    if (first === undefined && schema.type !== 'positional' && !Object.hasOwn(own, name)) {
      firstGlobals.set(optionName, { name, schema })
    }
    /**
     * NOTE(kazupon): a copy, because the schema is the one that the plugin registered, which every
     * command of the CLI shares. Only this command gives up the short name.
     */
    resolved[name] =
      schema.short && shortNames.has(schema.short) ? { ...schema, short: undefined } : schema
  }

  return Object.assign(resolved, own) as A
}

/**
 * Resolve the name that an option is written under on the command line.
 *
 * @param name - The key of the option
 * @param schema - The schema of the option
 * @param toKebab - Whether the command converts its names to kebab-case
 * @returns The name, in kebab-case when `toKebab` asks for it
 */
export function resolveOptionName(name: string, schema: ArgSchema, toKebab?: boolean): string {
  return toKebab || schema.toKebab ? kebabnize(name) : name
}
