/**
 * The entry for gunshi context.
 * This module is exported for the purpose of testing the command.
 *
 * @example
 * ```js
 * import { createCommandContext } from 'gunshi/context'
 * ```
 *
 * @module
 */

/**
 * @author kazuya kawaguchi (a.k.a. kazupon)
 * @license MIT
 */

import { ANONYMOUS_COMMAND_NAME, CLI_OPTIONS_DEFAULT, NOOP } from './constants.ts'
import { isFailureExitCode } from './error.ts'
import { create, deepFreeze, isLazyCommand, log, resolveJsonRequest } from './utils.ts'

import type {
  Args,
  ArgSchema,
  ArgToken,
  ArgValues,
  CliOptions,
  Command,
  CommandCallMode,
  CommandContext,
  CommandContextCore,
  CommandContextExtension,
  CommandEnvironment,
  DefaultGunshiParams,
  ExtendContext,
  ExtractArgExplicitlyProvided,
  ExtractArgs,
  GunshiParams,
  GunshiParamsConstraint,
  LazyCommand,
  SubCommandable
} from './types.ts'

/**
 * Extract extension return types from extensions record
 *
 * @internal
 */
export type ExtractExtensionValues<E extends Record<string, CommandContextExtension>> = {
  [K in keyof E]: E[K] extends CommandContextExtension<infer T> ? T : never
}

/**
 * Return type of {@link createCommandContext}
 *
 * @internal
 */
type CommandContextResult<
  G extends GunshiParamsConstraint,
  E extends Record<string, CommandContextExtension>
> =
  {} extends ExtractExtensionValues<E>
    ? Readonly<CommandContext<G>>
    : Readonly<
        CommandContext<
          GunshiParams<{ args: ExtractArgs<G>; extensions: ExtractExtensionValues<E> }>
        >
      >

/**
 * Parameters of {@link createCommandContext}
 */
export interface CommandContextParams<
  G extends GunshiParams | { args: Args } | { extensions: ExtendContext },
  V extends ArgValues<ExtractArgs<G>>,
  C extends Command<G> | LazyCommand<G> | SubCommandable = Command<G>,
  E extends Record<string, CommandContextExtension> = Record<string, CommandContextExtension>
> {
  /**
   * An arguments of target command
   */
  args?: ExtractArgs<G>

  /**
   * Explicitly provided arguments
   */
  explicit?: ExtractArgExplicitlyProvided<G>

  /**
   * A values of target command
   */
  values?: V
  /**
   * A positionals arguments, which passed to the target command
   */
  positionals?: string[]
  /**
   * A rest arguments, which passed to the target command
   */
  rest?: string[]
  /**
   * The arguments that the target command does not take, for a command with `passthrough`. An empty array if omitted.
   */
  passthrough?: string[]
  /**
   * Original command line arguments
   */
  argv?: string[]
  /**
   * Argument tokens that are parsed by the `parseArgs` function
   */
  tokens?: ArgToken[]
  /**
   * Whether the command is omitted
   */
  omitted?: boolean
  /**
   * Command call mode.
   */
  callMode?: CommandCallMode
  /**
   * The path of nested sub-commands resolved to reach the current command.
   */
  commandPath?: string[]
  /**
   * A target command
   */
  command?: C
  /**
   * Plugin extensions to apply as the command context extension.
   */
  extensions?: E
  /**
   * A command options, which is spicialized from `cli` function
   */
  cliOptions?: CliOptions<G>
  /**
   * Validation error from argument parsing.
   */
  validationError?: AggregateError
}

/**
 * Create a command context.
 *
 * @param param - A {@link CommandContextParams | parameters} to create a command context.
 * @returns A {@link CommandContext | command context}, which is readonly.
 */
export async function createCommandContext<
  G extends GunshiParamsConstraint = DefaultGunshiParams,
  V extends ArgValues<ExtractArgs<G>> = ArgValues<ExtractArgs<G>>,
  C extends Command<G> | LazyCommand<G> | SubCommandable = Command<G>,
  E extends Record<string, CommandContextExtension> = {}
>({
  args = {} as ExtractArgs<G>,
  explicit = {} as ExtractArgExplicitlyProvided<G>,
  values = {} as V,
  positionals = [],
  rest = [],
  passthrough = [],
  argv = [],
  tokens = [],
  command = {} as C,
  extensions = {} as E,
  cliOptions = {} as CliOptions<G>,
  callMode = 'entry',
  commandPath = [],
  omitted = false,
  validationError
}: CommandContextParams<G, V, C, E>): Promise<CommandContextResult<G, E>> {
  /**
   * normailize the options schema and values, to avoid prototype pollution
   */

  const _args = Object.entries(args as Args).reduce((acc, [key, value]) => {
    acc[key] = Object.assign(create<ArgSchema>(), value)
    return acc
  }, create<Args>())

  /**
   * setup the environment
   */

  const env = Object.assign(create<CommandEnvironment<G>>(), CLI_OPTIONS_DEFAULT, cliOptions)

  /**
   * NOTE(kazupon): the exit code of the validation errors is an exit code of a failure, as the `exitCode`
   * of a `CommandError` is: any other value is replaced with `1`.
   */
  if (!isFailureExitCode(env.validationErrorExitCode)) {
    env.validationErrorExitCode = 1
  }

  // the array of the caller stays as it is when the context is frozen
  if (env.plugins) {
    env.plugins = [...env.plugins]
  }

  /**
   * apply Command definition's rendering option with highest priority
   */
  if (command.rendering) {
    const { header, usage, validationErrors } = command.rendering
    // apply header renderer
    if (header !== undefined) {
      env.renderHeader = header as typeof env.renderHeader
    }
    // apply usage renderer
    if (usage !== undefined) {
      env.renderUsage = usage as typeof env.renderUsage
    }
    // apply validation errors renderer
    if (validationErrors !== undefined) {
      env.renderValidationErrors = validationErrors as typeof env.renderValidationErrors
    }
  }

  /**
   * create the command context
   */

  /**
   * NOTE(kazupon): a command that spreads `jsonArgs` and is asked for JSON prints its result as JSON, so
   * the human output of `ctx.log` is silenced, as it is with `usageSilent`. The hooks and the decorators
   * get the same context, so their `ctx.log` is silenced too. A command that does not support `--json`
   * keeps its output, and the global options plugin reports the `--json` given to it, except when the
   * plugin answers `--help` or `--version`, which it prints as JSON for such a command too. Without the
   * plugin, nothing answers them as JSON, so the output stays.
   */
  const request = resolveJsonRequest(_args, values, tokens)
  const silent =
    cliOptions.usageSilent ||
    request === 'declared' ||
    (request === 'undeclared' &&
      'g:global' in extensions &&
      ['help', 'version'].some(
        name => (values as Record<string, unknown>)[name] && env.globalOptions?.has(name)
      ))

  const core = Object.assign(create<CommandContext<G>>(), {
    name: getCommandName(command as Command),
    description: command.description,
    omitted,
    callMode,
    commandPath,
    env,
    args: _args,
    explicit,
    values,
    positionals,
    rest,
    passthrough,
    _: [...argv],
    tokens,
    toKebab: command.toKebab,
    log: silent ? NOOP : log,
    validationError
  })

  /**
   * extend the command context with extensions
   */

  if (Object.keys(extensions).length > 0) {
    const ext = create<Record<string, ReturnType<CommandContextExtension['factory']>>>(null)
    Object.defineProperty(core, 'extensions', {
      value: ext,
      writable: false,
      enumerable: true,
      configurable: true
    })
    for (const [key, extension] of Object.entries(extensions)) {
      ext[key] = await extension.factory(core as CommandContextCore, command as Command)
      if (extension.onFactory) {
        await extension.onFactory(core as CommandContext, command as Command)
      }
    }
  }
  /**
   * NOTE(kazupon): `env.entryCommand` is not frozen, like the commands in `env.subCommands`.
   * It shares the argument schemas with the command that the user defined, which must stay mutable.
   * So do the choices and the defaults in the schemas, and the values, which `parse` may return as
   * anything: a `Buffer` cannot be frozen, and an instance of a class may change its own state. The
   * schemas and the values are frozen on their own, so that the walk stops at them.
   */
  for (const schema of Object.values(_args)) {
    Object.freeze(schema)
  }
  Object.freeze(values)
  const ctx = deepFreeze(core, ['extensions', 'entryCommand'])

  return ctx as CommandContextResult<G, E>
}

function getCommandName<G extends GunshiParams>(cmd: Command<G> | LazyCommand<G>): string {
  if (isLazyCommand<G>(cmd)) {
    return cmd.commandName || cmd.name || ANONYMOUS_COMMAND_NAME
  } else if (typeof cmd === 'object') {
    return cmd.name || ANONYMOUS_COMMAND_NAME
  } else {
    return ANONYMOUS_COMMAND_NAME
  }
}
