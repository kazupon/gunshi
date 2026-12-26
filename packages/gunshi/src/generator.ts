/**
 * The entry for usage generator.
 *
 * @example
 * ```js
 * import { generate } from 'gunshi/generator'
 * ```
 *
 * @module
 */

/**
 * @author kazuya kawaguchi (a.k.a. kazupon)
 * @license MIT
 */

import { cliUsage } from './cli/builtin.ts'
import { create } from './utils.ts'

import type { EntryCommandable } from './cli/entry-types.ts'
import type {
  CliOptions,
  Command,
  DefaultGunshiParams,
  GunshiParamsConstraint,
  LazyCommand
} from './types.ts'

/**
 * generate options of `generate` function.
 *
 * @typeParam G - A type extending {@linkcode GunshiParams} to specify the shape of {@linkcode CliOptions}.
 */
export type GenerateOptions<G extends GunshiParamsConstraint = DefaultGunshiParams> = CliOptions<G>

/**
 * Generate the command usage.
 *
 * @typeParam G - A type extending {@linkcode GunshiParams} to specify the shape of command parameters.
 *
 * @param command - usage generate command, if you want to generate the usage of the default command where there are target commands and sub-commands, specify `null`.
 * @param entry - A {@linkcode Command | entry command}
 * @param options - A {@linkcode GenerateOptions | cli options}
 * @returns A rendered usage.
 */
export async function generate<G extends GunshiParamsConstraint = DefaultGunshiParams>(
  command: string | string[] | null,
  entry: Command<G> | LazyCommand<G>,
  options?: GenerateOptions<G>
): Promise<string>

/**
 * Generate the command usage.
 *
 * This overload takes any command, such as one of another package or one of several commands, as the last overload of
 * `cli()` does.
 *
 * @typeParam G - A type extending {@linkcode GunshiParams} to specify the shape of command parameters.
 *
 * @param command - usage generate command, if you want to generate the usage of the default command where there are target commands and sub-commands, specify `null`.
 * @param entry - A {@linkcode Command | entry command} or a {@linkcode LazyCommand | lazy command}
 * @param options - A {@linkcode GenerateOptions | cli options}
 * @returns A rendered usage.
 */
export async function generate<G extends GunshiParamsConstraint = DefaultGunshiParams>(
  command: string | string[] | null,
  entry: Command<G> | LazyCommand<G> | EntryCommandable,
  options?: GenerateOptions<G>
): Promise<string>

export async function generate<G extends GunshiParamsConstraint = DefaultGunshiParams>(
  command: string | string[] | null,
  entry: Command<G> | LazyCommand<G> | EntryCommandable,
  options: GenerateOptions<G> = {}
): Promise<string> {
  const args: string[] = []
  if (command != null) {
    const parts = Array.isArray(command) ? command : command.split(' ')
    args.push(...parts)
  }
  return (
    (await cliUsage(args, entry as Command<G> | LazyCommand<G>, {
      ...create<GenerateOptions<G>>(), // default options
      ...options, // caller-supplied overrides
      usageSilent: true // force silent usage
    })) || ''
  )
}
