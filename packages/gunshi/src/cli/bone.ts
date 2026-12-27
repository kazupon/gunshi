/**
 * @author kazuya kawaguchi (a.k.a. kazupon)
 * @license MIT
 */

import { cliCore } from './core.ts'

import type { UnknownArgKeys } from '../arg-keys.ts'
import type {
  Args,
  CliOptions,
  Command,
  CommandRunner,
  DefaultGunshiParams,
  ExtendContext,
  GunshiParams,
  LazyCommand
} from '../types.ts'
import type { CliEntry, EntryCommandable, EntryParams, NoInferParams } from './entry-types.ts'

/**
 * Run the command, without the built-in plugins: by default, `--help` and `--version` are unknown options, which make
 * `cli` reject, unless you add the plugins. To have them, use `cli` from `gunshi`.
 *
 * An object written as the entry command is typed by its `args`, as with `define`: `ctx.values` of its `run` are
 * inferred from them, and a key that an argument does not have is an error.
 *
 * @typeParam A - The type of {@linkcode Args | arguments} of the entry command, inferred from its `args`.
 *
 * @param args - Command line arguments
 * @param entry - A {@link Command | entry command}, an {@link CommandRunner | inline command runner}, or a {@link LazyCommand | lazily-loaded command}
 * @param options - A {@link CliOptions | CLI options}
 * @returns The string that the command returns, or the text of the help or of the version that the global options plugin prints, otherwise `undefined`. With {@linkcode CliOptions.usageSilent}, that text is returned without being printed.
 */
export async function cli<A extends Args = Args>(
  args: string[],
  entry:
    | (Omit<Command<EntryParams<NoInferParams<A>>>, 'args'> & {
        /**
         * Command arguments.
         * Each argument can include a description property to describe the argument in usage.
         */
        args?: A & UnknownArgKeys<NoInferParams<A>>
      })
    | CommandRunner<EntryParams<NoInferParams<A>>>
    | LazyCommand<EntryParams<NoInferParams<A>>>,
  options?: CliOptions<EntryParams<NoInferParams<A>>>
): Promise<string | undefined>

/**
 * Run the command, without the built-in plugins: by default, `--help` and `--version` are unknown options, which make
 * `cli` reject, unless you add the plugins. To have them, use `cli` from `gunshi`.
 *
 * @typeParam E - An {@linkcode ExtendContext} type to specify the shape of command and cli options.
 *
 * @param args - Command line arguments
 * @param entry - A {@link Command | entry command}, an {@link CommandRunner | inline command runner}, or a {@link LazyCommand | lazily-loaded command}
 * @param options - A {@link CliOptions | CLI options}
 * @returns The string that the command returns, or the text of the help or of the version that the global options plugin prints, otherwise `undefined`. With {@link CliOptions.usageSilent}, that text is returned without being printed.
 */
export async function cli<
  E extends ExtendContext = ExtendContext,
  G extends GunshiParams = { args: Args; extensions: E }
>(
  args: string[],
  entry: Command<G> | CommandRunner<G> | LazyCommand<G>,
  options?: CliOptions<G>
): Promise<string | undefined>

/**
 * Run the command, without the built-in plugins: by default, `--help` and `--version` are unknown options, which make
 * `cli` reject, unless you add the plugins. To have them, use `cli` from `gunshi`.
 *
 * @typeParam G - A type extending {@linkcode GunshiParams} to specify the shape of command and cli options.
 *
 * @param args - Command line arguments
 * @param entry - A {@link Command | entry command}, an {@link CommandRunner | inline command runner}, or a {@link LazyCommand | lazily-loaded command}
 * @param options - A {@link CliOptions | CLI options}
 * @returns The string that the command returns, or the text of the help or of the version that the global options plugin prints, otherwise `undefined`. With {@linkcode CliOptions.usageSilent}, that text is returned without being printed.
 */
export async function cli<G extends GunshiParams = DefaultGunshiParams>(
  args: string[],
  entry: Command<G> | CommandRunner<G> | LazyCommand<G>,
  options?: CliOptions<G>
): Promise<string | undefined>

/**
 * Run the command, without the built-in plugins: by default, `--help` and `--version` are unknown options, which make
 * `cli` reject, unless you add the plugins. To have them, use `cli` from `gunshi`.
 *
 * This overload takes a command of another copy of the types of gunshi, such as a command of `@gunshi/definition`,
 * whose types the overloads above cannot compare. `@gunshi/bone` exports no `define`, so a CLI on it defines its
 * commands with another package. Its arguments are checked as `Args`, and its runner returns what a runner returns. It
 * also takes a runner, for a choice between such a command and a runner, and so that the error of an option that is not
 * valid is at the option. It must be the last of the overloads.
 *
 * @param args - Command line arguments
 * @param entry - A command-like object (command, command runner, or lazy command)
 * @param options - A {@link CliOptions | CLI options}
 * @returns The string that the command returns, or the text of the help or of the version that the global options plugin prints, otherwise `undefined`. With {@linkcode CliOptions.usageSilent}, that text is returned without being printed.
 */
export async function cli(
  args: string[],
  entry: CliEntry,
  options?: CliOptions
): Promise<string | undefined>

/**
 * Run the command, without the built-in plugins: by default, `--help` and `--version` are unknown options, which make
 * `cli` reject, unless you add the plugins. To have them, use `cli` from `gunshi`.
 *
 * @typeParam G - A type extending {@linkcode GunshiParams} to specify the shape of command and cli options.
 *
 * @param args - Command line arguments
 * @param entry - A {@link Command | entry command}, an {@link CommandRunner | inline command runner}, or a {@link LazyCommand | lazily-loaded command}
 * @param options - A {@link CliOptions | CLI options}
 * @returns The string that the command returns, or the text of the help or of the version that the global options plugin prints, otherwise `undefined`. With {@linkcode CliOptions.usageSilent}, that text is returned without being printed.
 */
export async function cli<G extends GunshiParams = DefaultGunshiParams>(
  args: string[],
  entry: Command<G> | CommandRunner<G> | LazyCommand<G> | EntryCommandable,
  options: CliOptions<G> = {}
): Promise<string | undefined> {
  return cliCore<G>(args, entry as Command<G> | CommandRunner<G> | LazyCommand<G>, options, [])
}
