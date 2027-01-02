/**
 * @author kazuya kawaguchi (a.k.a. kazupon)
 * @license MIT
 */

import {
  ArgsValidationError,
  ArgsValidationErrorKeys,
  isArgsValidationError,
  parseArgs,
  resolveArgs
} from 'args-tokens'
import { ANONYMOUS_COMMAND_NAME, CLI_OPTIONS_DEFAULT, NOOP } from '../constants.ts'
import { createCommandContext } from '../context.ts'
import { createDecorators } from '../decorators.ts'
import {
  CommandNotFoundError,
  CommandNotFoundErrorKeys,
  CommandResolutionError,
  CommandResolutionErrorKeys,
  hasPriorityValidationError
} from '../error.ts'
import { createPluginContext } from '../plugin/context.ts'
import { resolveDependencies } from '../plugin/dependency.ts'
import { create, getCommandSubCommands, isLazyCommand, resolveLazyCommand } from '../utils.ts'
import { resolveCommandArgs, resolveOptionName } from './args.ts'

import type { Decorators } from '../decorators.ts'
import type { Plugin, PluginContext } from '../plugin.ts'
import type {
  Args,
  ArgSchema,
  ArgToken,
  ArgValues,
  Awaitable,
  CliOptions,
  Command,
  CommandCallMode,
  CommandContext,
  CommandContextExtension,
  CommandDecorator,
  CommandRunner,
  DefaultGunshiParams,
  ExtractArgExplicitlyProvided,
  ExtractArgs,
  GunshiParamsConstraint,
  JsonResult,
  LazyCommand
} from '../types.ts'

import type { CommandResolutionErrorCode } from '../error.ts'

type InternalCliOptions<G extends GunshiParamsConstraint> = Omit<CliOptions<G>, 'subCommands'> & {
  // Internal type uses Command<G> | LazyCommand<G> for proper type safety within the implementation
  subCommands: Map<string, Command<G> | LazyCommand<G>>
  // The entry command, which is exposed as `CommandEnvironment.entryCommand`
  entryCommand: Command<G> | LazyCommand<G> | undefined
  // The global options in effect, which are exposed as `CommandEnvironment.globalOptions`
  globalOptions?: ReadonlyMap<string, ArgSchema>
}

/**
 * Run the command.
 *
 * @typeParam G - A type extending {@linkcode GunshiParams} to specify the shape of command and cli options.
 *
 * @param argv - Command line arguments
 * @param entry - A {@link Command | entry command}, an {@link CommandRunner | inline command runner}, or a {@link LazyCommand | lazily-loaded command}
 * @param options - A {@link CliOptions | CLI options}
 * @param plugins - An array of {@link Plugin | plugins} to be applied
 * @param usageOnly - Whether to render the usage of the command instead of running it, which is what `generate` of `gunshi/generator` asks for
 * @returns The string that the command returns, or the text of the help or of the version that the global options plugin prints, otherwise `undefined`. With {@link CliOptions.usageSilent}, that text is returned without being printed.
 */
export async function cliCore<G extends GunshiParamsConstraint = DefaultGunshiParams>(
  argv: string[],
  entry: Command<G> | CommandRunner<G> | LazyCommand<G>,
  options: CliOptions<G>,
  plugins: Plugin[],
  usageOnly: boolean = false
): Promise<string | undefined> {
  const decorators = createDecorators<G>()

  /**
   * NOTE(kazupon): the decorator goes on before any plugin, which makes it the outermost one, so
   * that the usage is rendered whatever the command declares and the runner is never reached.
   */
  if (usageOnly) {
    decorators.addCommandDecorator(usageOnlyDecorator<G>())
  }

  const entryCommand = createEntryCommand(entry)

  const initialSubCommands = createInitialSubCommands(options, entry, entryCommand)

  const pluginContext = createPluginContext<G>(decorators, initialSubCommands)

  const resolvedPlugins = await applyPlugins(pluginContext, [
    ...plugins,
    ...(options.plugins || [])
  ])

  const cliOptions = normalizeCliOptions(options, decorators, pluginContext, entryCommand)

  /**
   * NOTE(kazupon): a CLI whose user declares no sub-commands has no command tree of its own,
   * so a positional argument must not become a command name just because a plugin added a command.
   * The user can still opt out with an explicit `fallbackToEntry: false`.
   * An entry command without `run` has nothing to run with the argument: the commands that the plugins
   * add are the commands of the CLI, so an argument that is not one of them is reported, as when the
   * user declares them (#874). A lazy entry command and a runner given to `cli()` have something to run.
   */
  if (
    initialSubCommands.size === 0 &&
    cliOptions.subCommands.size > 0 &&
    options.fallbackToEntry === undefined &&
    (typeof entry === 'function' || entry.run != null)
  ) {
    cliOptions.fallbackToEntry = true
  }

  const tokens = parseArgs(argv)

  // Keep the declaration tree used for the routing. The rendering environment below intentionally
  // exposes only the current level, so it must not become the routing root.
  const routingOptions = Object.assign(create<InternalCliOptions<G>>(), cliOptions, {
    subCommands: new Map(cliOptions.subCommands)
  }) as InternalCliOptions<G>

  /**
   * NOTE(kazupon): an entry command without `run` only groups the sub-commands given to `cli()`, so its name leads
   * to them, as when it declares them itself. They are put under it in the tree of the routing only: a plugin that
   * walks the commands of the CLI would find each of them twice.
   */
  if (
    initialSubCommands.size > 0 &&
    typeof entryCommand === 'object' &&
    entryCommand.run == null &&
    !entryCommand.subCommands
  ) {
    const entryName = resolveEntryName(entryCommand)
    const subCommands = new Map(initialSubCommands)
    subCommands.delete(entryName)
    routingOptions.subCommands.set(
      entryName,
      Object.assign(create<Command<G>>(), entryCommand, { subCommands }) as Command<G>
    )
  }

  const selection = resolveCommandSelection(
    tokens,
    entry,
    routingOptions,
    pluginContext.globalOptions
  )
  const resolved = selection.context
  const { commandName: name, command, callMode, commandPath, depth, levelSubCommands } = resolved
  if (commandPath.length > 0) {
    assertNoChildWithParentName(commandPath, routingOptions.subCommands)
  }

  let targetCommand = command
  let targetCommandName = name
  let targetCallMode = callMode
  let targetCommandPath = commandPath
  let targetDepth = depth
  let targetOmitted = resolved.omitted
  let targetLevelSubCommands = levelSubCommands
  const additionalValidationErrors: Error[] = selection.error ? [selection.error] : []

  if (!targetCommand) {
    if (!resolved.parentCommand || !resolved.unresolvedCommandName) {
      throw new Error(`Command not found: ${name || ''}`)
    }

    targetCommand = resolved.parentCommand
    targetCommandName = resolved.parentCommandName
    targetCommandPath = resolved.parentCommandPath || []
    targetDepth = targetCommandPath.length
    targetCallMode = targetDepth > 0 ? 'subCommand' : 'entry'
    targetOmitted = false
    targetLevelSubCommands = resolved.parentSubCommands
    additionalValidationErrors.push(createCommandNotFoundError(resolved))
  }

  // override subCommands with level-specific sub-commands for rendering
  if (targetLevelSubCommands && targetLevelSubCommands !== routingOptions.subCommands) {
    cliOptions.subCommands = targetLevelSubCommands
  }

  /**
   * NOTE(kazupon): a lazy command is loaded before the arguments are parsed, so that the arguments of the
   * loaded command are used. An error of the loading, such as one that the loader throws, is thrown where the
   * command would run, after the decorators, as an error of `run` is (#885): the global options plugin prints a
   * `CommandError` with its exit code, and the failure as JSON with `--json`, and `onErrorCommand` sees it.
   * Until then, the definition given to `lazy` stands for the command, so that its arguments are parsed, and
   * `--help` prints its usage.
   */
  let resolvedCommand: Command<G>
  let loadFailure: { error: unknown } | undefined
  if (isLazyCommand<G>(targetCommand)) {
    try {
      resolvedCommand = await resolveLazyCommand<G>(targetCommand, targetCommandName, true)
    } catch (error: unknown) {
      loadFailure = { error }
      resolvedCommand = await resolveLazyCommand<G>(targetCommand, targetCommandName)
    }
  } else {
    resolvedCommand = targetCommand
  }

  if (selection.error == null && isLazyCommand<G>(targetCommand) && loadFailure === undefined) {
    const loadedPositionals = getRoutingPositionals(
      tokens,
      pluginContext.globalOptions,
      resolvedCommand
    )
    const loaded = resolveCommandTreeFromPositionals(loadedPositionals, entry, routingOptions)
    if (!sameCommandPath(loaded.commandPath, targetCommandPath)) {
      additionalValidationErrors.push(
        createLazySchemaMismatchError(targetCommandPath, loaded.commandPath)
      )
    }
  }

  const commandArgs = getCommandArgs(resolvedCommand)
  const args = resolveCommandArgs<ExtractArgs<G>>(
    pluginContext.globalOptions,
    commandArgs,
    resolvedCommand.toKebab,
    // no command runs when the command line does not tell which one, and that is the error to report
    additionalValidationErrors.length === 0
      ? resolvedCommand.name || targetCommandName || ANONYMOUS_COMMAND_NAME
      : undefined
  )

  /**
   * NOTE(kazupon): a plugin cannot tell on its own whether the global option it registered survived
   * the merge, so the core says which ones are in effect for this command (#745).
   */
  cliOptions.globalOptions = resolveEffectiveGlobalOptions(
    pluginContext.globalOptions,
    commandArgs,
    args
  )

  // skipPositional: the index of the last positional argument to skip, which is the last command name
  const skipPositional = resolveSkipPositional(
    tokens,
    pluginContext.globalOptions,
    resolvedCommand,
    targetDepth
  )

  /**
   * NOTE(kazupon): a command with `passthrough` passes the arguments that it does not take on to another program,
   * so they are not errors. args-tokens tells which ones they are, as only the resolver knows which arguments the
   * options take as their values, and gives their indexes in `argv`, which keep them as they were given: a short
   * option group with an option that the command does not declare, such as `-qk`, is passed on whole. The
   * `passthrough` of the command is read once, so that the arguments and the mark for the plugins agree.
   */
  const passthroughOfCommand = resolvedCommand.passthrough
  const passthrough = isPassthrough(passthroughOfCommand)
  const diagnostic = selection.diagnostic === true
  const parsed = diagnostic
    ? {
        explicit: create<ExtractArgExplicitlyProvided<G>>(),
        values: create<ArgValues<ExtractArgs<G>>>(),
        positionals: [],
        rest: [],
        error: undefined
      }
    : resolveArgs(args, tokens, {
        shortGrouping: true,
        toKebab: resolvedCommand.toKebab,
        skipPositional,
        passthrough
      })
  const { explicit, values, positionals, rest, error, passthroughIndices } = parsed
  const validationError = mergeValidationErrors(error, [
    ...additionalValidationErrors,
    ...(cliOptions.strict && !diagnostic && !passthrough
      ? createUnknownOptionErrors(
          findUnknownOptions(args, tokens, {
            toKebab: resolvedCommand.toKebab,
            suggestedValues: findSuggestedValues(args, argv, tokens, error, {
              toKebab: resolvedCommand.toKebab
            })
          })
        )
      : []),
    /**
     * NOTE(kazupon): after a command that could not be resolved, the positional argument is the name of the
     * command that was not found, which is reported already.
     */
    ...(cliOptions.strictPositionals &&
    !diagnostic &&
    !passthrough &&
    additionalValidationErrors.length === 0
      ? createUnexpectedPositionalErrors(
          findUnexpectedPositionals(args, positionals, skipPositional)
        )
      : [])
  ])

  const commandContext = await createCommandContext({
    args,
    explicit,
    values,
    positionals,
    rest,
    passthrough: passthroughIndices?.map(index => argv[index]) ?? [],
    argv,
    tokens,
    omitted: targetOmitted,
    callMode: targetCallMode,
    commandPath: targetCommandPath,
    command: resolvedCommand,
    extensions: getPluginExtensions(resolvedPlugins),
    validationError,
    cliOptions: cliOptions
  })
  markDeprecatedCommands(
    commandContext,
    collectDeprecatedCommands(routingOptions.subCommands, targetCommandPath, resolvedCommand)
  )
  markPassthrough(commandContext, passthroughOfCommand)

  const reported = trackReported(commandContext)
  let fallbackRunner: () => void = NOOP
  if (loadFailure !== undefined) {
    // the command whose loading failed is not a command without `run`: it runs, and throws the error
    const { error } = loadFailure
    fallbackRunner = () => {
      throw error
    }
  } else if (resolvedCommand.run == null) {
    markWithoutRun(commandContext)
    /**
     * NOTE(kazupon): a command without `run` and without sub-commands has nothing to run, which is a
     * mistake in its definition, such as a `run` left out (#879). It throws a `TypeError` where the command
     * would run, after the decorators, so that `--help` still prints its usage. So does a lazy command whose
     * loader returns a command without `run` (#885). A command with sub-commands needs no runner, as before.
     * The sub-commands are the ones that the command line was resolved with: a lazy command is resolved before it
     * is loaded, so the ones that only the loaded command has are never found, and running nothing would hide it
     * (#1046).
     */
    if (!targetLevelSubCommands) {
      const commandName = resolvedCommand.name || targetCommandName || ANONYMOUS_COMMAND_NAME
      const message = getCommandSubCommands<G>(resolvedCommand)
        ? `The sub-commands of '${commandName}' are only in the command that its loader returns: give 'subCommands' to lazy()`
        : `'run' is required in command: ${commandName}`
      fallbackRunner = () => {
        throw new TypeError(message)
      }
    }
  }
  try {
    return await executeCommand(
      resolvedCommand,
      commandContext,
      decorators.commandDecorators,
      fallbackRunner
    )
  } catch (error: unknown) {
    /**
     * NOTE(kazupon): a plugin that has reported the validation errors to the user marks them, as the
     * global options plugin does after it prints them to stderr and sets the exit code. They have been
     * dealt with, and `onErrorCommand` has seen them in `executeCommand`, so `cli()` ends without
     * rejecting. Errors that nobody reported, such as when the app renders the validation errors itself
     * or an error thrown by a command, reject as before.
     */
    if (reported.has(error)) {
      return
    }
    throw error
  }
}

/**
 * The key of the registry that maps the command context of a run to the set of the errors that a plugin
 * has reported to the user during the run. The global options plugin uses the same registered symbol,
 * since `gunshi` and the plugins bundle their own copies.
 */
const REPORTED = Symbol.for('gunshi.reported')

/**
 * Prepare the set of the errors that a plugin reports to the user during a run. The set belongs to the
 * command context of the run, so a report counts for this run only: not for a nested `cli()` in a hook,
 * nor for a later run in which the same error is thrown again.
 *
 * @param ctx - The command context of the run
 * @returns The set of the errors that have been reported during the run
 */
function trackReported(ctx: object): Set<unknown> {
  const registry = globalThis as unknown as Record<
    symbol,
    WeakMap<object, Set<unknown>> | undefined
  >
  // not a `WeakSet`, as a command can throw a value that is not an object
  const reported = new Set<unknown>()
  ;(registry[REPORTED] ??= new WeakMap()).set(ctx, reported)
  return reported
}

/**
 * The key of the registry of the command contexts whose command has no `run`. The global options plugin
 * and the usage renderer plugin read it with `isWithoutRun` of `@gunshi/shared`, by the same registered
 * symbol, since `gunshi` and the plugins bundle their own copies. Neither is in the public API.
 */
const WITHOUT_RUN = Symbol.for('gunshi.withoutRun')

/**
 * Mark the command context of a run whose command has no `run`.
 *
 * NOTE(kazupon): the global options plugin prints the usage of a command that has sub-commands and no
 * `run`, when it runs without a sub-command, as `--help` does. The plugin cannot tell it from the context,
 * nor from the runner that it decorates, which the core always wraps, so the core tells it. The command
 * is checked once it is loaded, so a lazy command whose loader returns a command without `run` is marked
 * too. The registry is weak, and holds the context of this run only: a nested `cli()` in a hook has a
 * context of its own.
 *
 * @param ctx - The command context of the run
 */
function markWithoutRun(ctx: object): void {
  const registry = globalThis as unknown as Record<symbol, WeakSet<object> | undefined>
  ;(registry[WITHOUT_RUN] ??= new WeakSet()).add(ctx)
}

/**
 * The key of the registry of the deprecated commands on the path of a run. The global options plugin and the
 * usage renderer plugin read it with `getDeprecatedCommands` of `@gunshi/shared`, by the same registered
 * symbol, since `gunshi` and the plugins bundle their own copies. Neither is in the public API.
 */
const DEPRECATED_COMMANDS = Symbol.for('gunshi.deprecatedCommands')

/**
 * A deprecated command on the path of a run: its path, and its `deprecated`.
 */
interface DeprecatedCommandMark {
  commandPath: string[]
  deprecated: true | string
}

/**
 * Check whether the `deprecated` of a command or an argument marks it as deprecated.
 *
 * @param deprecated - The `deprecated` of a command or an argument
 * @returns `true` for `true` or a text
 */
function isDeprecated(deprecated: unknown): deprecated is true | string {
  return deprecated === true || typeof deprecated === 'string'
}

/**
 * Collect the deprecated commands on the path of a run, root first.
 *
 * NOTE(kazupon): the command that runs is the loaded one, whose `deprecated` wins over the one of the definition
 * given to `lazy`. The commands above it are the definitions of the tree, as the routing found them. The entry
 * command is not on the path.
 *
 * @param root - The sub-commands at the top level
 * @param commandPath - The names of the commands on the path
 * @param resolvedCommand - The command that runs
 * @returns The deprecated commands, with their paths
 */
function collectDeprecatedCommands<G extends GunshiParamsConstraint>(
  root: Map<string, Command<G> | LazyCommand<G>>,
  commandPath: string[],
  resolvedCommand: Command<G>
): DeprecatedCommandMark[] {
  const marks: DeprecatedCommandMark[] = []
  let level: Map<string, Command<G> | LazyCommand<G>> | undefined = root
  for (const [index, name] of commandPath.entries()) {
    const last = index === commandPath.length - 1
    const declared: Command<G> | LazyCommand<G> | undefined = level?.get(name)
    const command = last ? resolvedCommand : declared
    if (command == null) {
      break
    }
    if (isDeprecated(command.deprecated)) {
      marks.push({ commandPath: commandPath.slice(0, index + 1), deprecated: command.deprecated })
    }
    level = declared == null ? undefined : getCommandSubCommands<G>(declared)
  }
  return marks
}

/**
 * Mark the command context of a run with the deprecated commands on its path.
 *
 * NOTE(kazupon): the context has the command that runs, and not the commands above it, such as the old name of a
 * renamed group, so the core, which walks the path, tells the plugins which of them are deprecated. The global
 * options plugin warns of them, and the usage renderer plugin says so in the help. The registry is weak, and
 * holds the context of this run only.
 *
 * @param ctx - The command context of the run
 * @param marks - The deprecated commands on the path
 */
function markDeprecatedCommands(ctx: object, marks: DeprecatedCommandMark[]): void {
  if (marks.length === 0) {
    return
  }
  const registry = globalThis as unknown as Record<
    symbol,
    WeakMap<object, readonly DeprecatedCommandMark[]> | undefined
  >
  ;(registry[DEPRECATED_COMMANDS] ??= new WeakMap()).set(ctx, marks)
}

/**
 * The key of the registry of the command contexts whose command passes the arguments that it does not take on to
 * another program, with its `passthrough`. The global options plugin and the usage renderer plugin read it with
 * `getPassthrough` of `@gunshi/shared`, by the same registered symbol, since `gunshi` and the plugins bundle their
 * own copies. Neither is in the public API.
 */
const PASSTHROUGH = Symbol.for('gunshi.passthrough')

/**
 * Check whether the `passthrough` of a command makes it pass the arguments that it does not take on.
 *
 * @param passthrough - The `passthrough` of a command
 * @returns `true` for `true` or a text
 */
function isPassthrough(passthrough: unknown): passthrough is true | string {
  return passthrough === true || typeof passthrough === 'string'
}

/**
 * Mark the command context of a run whose command passes the arguments that it does not take on, with its
 * `passthrough`.
 *
 * NOTE(kazupon): the context has the arguments that the command passes on, and not whether it passes them on,
 * which its help and the help as JSON tell even when there are none, so the core tells the plugins. The command is
 * checked once it is loaded, so a lazy command is marked by the `passthrough` of the loaded command. The registry is
 * weak, and holds the context of this run only.
 *
 * @param ctx - The command context of the run
 * @param passthrough - The `passthrough` of the command that runs
 */
function markPassthrough(ctx: object, passthrough: unknown): void {
  if (!isPassthrough(passthrough)) {
    return
  }
  const registry = globalThis as unknown as Record<
    symbol,
    WeakMap<object, true | string> | undefined
  >
  ;(registry[PASSTHROUGH] ??= new WeakMap()).set(ctx, passthrough)
}

/**
 * Create the decorator that renders the usage of the command instead of running it.
 *
 * NOTE(kazupon): `generate()` of `gunshi/generator` asks the core for a usage. It used to ask by
 * adding `-h` to the arguments, which made the answer depend on what the command calls its own
 * arguments: a command that declares one named `help` takes the schema of the global option, and
 * the usage was never rendered. A decorator is not an argument, so no command can take it away.
 *
 * @returns A {@linkcode CommandDecorator | command decorator} that renders the usage
 */
function usageOnlyDecorator<G extends GunshiParamsConstraint>(): CommandDecorator<G> {
  return () => async ctx => {
    if (hasPriorityValidationError(ctx.validationError)) {
      throw ctx.validationError!
    }

    const buf: string[] = []
    if (ctx.env.renderHeader != null) {
      const header = await ctx.env.renderHeader(ctx)
      if (header) {
        buf.push(header)
      }
    }

    if (ctx.env.renderUsage == null) {
      return
    }
    const usage = await ctx.env.renderUsage(ctx)
    if (!usage) {
      return
    }

    buf.push(usage)
    return buf.join('\n')
  }
}

async function applyPlugins<G extends GunshiParamsConstraint>(
  pluginContext: PluginContext<G>,
  plugins: Plugin[]
): Promise<Plugin[]> {
  const sortedPlugins = resolveDependencies(plugins)
  for (const plugin of sortedPlugins) {
    try {
      /**
       * NOTE(kazupon):
       * strictly `Args` are not required for plugin installation.
       * because the strictly `Args` required by each plugin are unknown,
       * and the plugin side can not know what the user will specify.
       */
      await plugin(pluginContext as unknown as PluginContext<DefaultGunshiParams>)
    } catch (error: unknown) {
      /**
       * NOTE(kazupon): a plugin that cannot be installed leaves the CLI without the options, the
       * commands and the decorators it was written to add, and the plugins behind it are not
       * installed either, while their context extensions are handed to the command all the same.
       * `resolveDependencies()` already ends the run for a circular or a missing dependency, so a
       * `setup` that throws ends it too, naming the plugin rather than leaving the failure to
       * surface somewhere else.
       */
      throw new Error(`Failed to install the plugin \`${plugin.id}\``, { cause: error })
    }
  }

  return sortedPlugins
}

/**
 * Resolve the global options that are in effect for the command being executed.
 *
 * A global option is in effect unless the command declares an argument of its own under the same
 * name, which replaces it, or {@linkcode resolveCommandArgs} leaves it out of the merged arguments,
 * because an argument of the command or another global option is written the same on the command
 * line. The schema is taken from the merged arguments, so it is the one in effect.
 *
 * @param globalOptions - The global options that plugins registered with `addGlobalOption`
 * @param commandArgs - The arguments that the command declares
 * @param args - The merged arguments
 * @returns The global options in effect, keyed by name
 */
function resolveEffectiveGlobalOptions<G extends GunshiParamsConstraint>(
  globalOptions: ReadonlyMap<string, ArgSchema>,
  commandArgs: ExtractArgs<G>,
  args: ExtractArgs<G>
): ReadonlyMap<string, ArgSchema> {
  const effective = new Map<string, ArgSchema>()
  for (const name of globalOptions.keys()) {
    // an own property only: a command declares its arguments, it does not inherit them
    if (!Object.hasOwn(commandArgs, name) && Object.hasOwn(args, name)) {
      effective.set(name, args[name])
    }
  }
  return effective
}

function getCommandArgs<G extends GunshiParamsConstraint>(
  cmd?: Command<G> | LazyCommand<G>
): ExtractArgs<G> {
  if (isLazyCommand<G>(cmd)) {
    return cmd.args || create<ExtractArgs<G>>()
  } else if (typeof cmd === 'object') {
    return cmd.args || create<ExtractArgs<G>>()
  } else {
    return create<ExtractArgs<G>>()
  }
}

type UnknownOption = {
  rawName: string
  name: string
  candidates: readonly string[]
}

type StrictOptionValidationOptions = {
  toKebab?: boolean
  /**
   * The indexes of the arguments that an error of a missing value suggests as the value of its option, which are
   * not reported as unknown options (see {@link findSuggestedValues}).
   */
  suggestedValues?: ReadonlySet<number>
}

const NEGATABLE_OPTION_PREFIX = 'no-'

function findUnknownOptions(
  args: Args,
  tokens: ArgToken[],
  options: StrictOptionValidationOptions
): UnknownOption[] {
  const knownLongOptions = new Set<string>()
  const knownShortOptions = new Set<string>()
  const knownNegatableOptions = new Set<string>()
  const knownLongOptionCandidates = new Set<string>()
  const longOptionCandidates: string[] = []

  function addLongOptionCandidate(name: string): void {
    const candidate = `--${name}`
    if (knownLongOptionCandidates.has(candidate)) {
      return
    }
    knownLongOptionCandidates.add(candidate)
    longOptionCandidates.push(candidate)
  }

  for (const [name, schema] of Object.entries(args)) {
    if (schema.type === 'positional') {
      continue
    }

    const optionName = resolveOptionName(name, schema, options.toKebab)
    knownLongOptions.add(optionName)
    /**
     * NOTE(kazupon): a hidden option is still accepted, so it stays a known option. It is left out
     * of the candidates, which are what `@gunshi/plugin-suggestion` offers as "Did you mean". So is a
     * deprecated option, which the help leaves out too, and so is the negated form of either.
     */
    const offered = !schema.hidden && !isDeprecated(schema.deprecated)
    if (offered) {
      addLongOptionCandidate(optionName)
    }

    if (schema.short) {
      knownShortOptions.add(schema.short)
    }

    if (schema.type === 'boolean' && schema.negatable) {
      const negatableOptionName = `${NEGATABLE_OPTION_PREFIX}${optionName}`
      knownNegatableOptions.add(negatableOptionName)
      if (offered) {
        addLongOptionCandidate(negatableOptionName)
      }
    }
  }

  const unknownOptions: UnknownOption[] = []
  for (const token of tokens) {
    if (token.kind === 'option-terminator') {
      break
    }

    if (token.kind !== 'option' || !token.name || !token.rawName) {
      continue
    }

    if (options.suggestedValues?.has(token.index)) {
      continue
    }

    const isLongOption = token.rawName.startsWith('--')
    if (isLongOption) {
      if (knownLongOptions.has(token.name) || knownNegatableOptions.has(token.name)) {
        continue
      }
    } else if (knownShortOptions.has(token.name)) {
      continue
    }

    unknownOptions.push({
      rawName: token.rawName,
      name: token.name,
      candidates: isLongOption ? longOptionCandidates : []
    })
  }

  return unknownOptions
}

/**
 * Find the arguments that the errors of a missing value suggest as the values of their options, such as `-5` in
 * `--port -5`: args-tokens reads `-5` as an option, and its error says to write `--port=-5`. Such an argument is
 * not reported as an unknown option too.
 *
 * NOTE(kazupon): args-tokens suggests the argument right after an option that is given without a value, when the
 * tokens of that argument are options that are not all declared and the option may take it as a value, and gives
 * it in `values.next` of the error. An error without `next` suggests nothing, and its next argument is reported as
 * before. The same argument elsewhere on the command line is reported too.
 *
 * @param args - The arguments of the command
 * @param argv - The command line arguments, which the indexes of the tokens point into
 * @param tokens - The tokens of the command line arguments
 * @param error - The argument validation errors of args-tokens
 * @param options - How the option names are written
 * @returns The indexes of the suggested arguments
 */
function findSuggestedValues(
  args: Args,
  argv: string[],
  tokens: ArgToken[],
  error: AggregateError | undefined,
  options: StrictOptionValidationOptions
): Set<number> {
  const indexes = new Set<number>()
  for (const cause of error?.errors ?? []) {
    if (!isArgsValidationError(cause) || cause.code !== ArgsValidationErrorKeys.missingValue) {
      continue
    }

    const { name, next } = cause.values
    if (typeof name !== 'string' || typeof next !== 'string' || !Object.hasOwn(args, name)) {
      continue
    }

    const schema = args[name]
    const optionName = resolveOptionName(name, schema, options.toKebab)
    for (const token of tokens) {
      if (token.kind !== 'option' || !token.rawName || token.value !== undefined) {
        continue
      }

      const named = token.rawName.startsWith('--')
        ? token.name === optionName
        : token.name === schema.short
      if (named && argv[token.index + 1] === next) {
        indexes.add(token.index + 1)
      }
    }
  }
  return indexes
}

function createUnknownOptionErrors(unknownOptions: UnknownOption[]): ArgsValidationError[] {
  return unknownOptions.map(({ rawName, name, candidates }) => {
    return new ArgsValidationError(`Unknown option: ${rawName}`, {
      code: ArgsValidationErrorKeys.unknownOption,
      values: {
        rawName,
        name,
        candidates
      }
    })
  })
}

/**
 * Find the positional arguments that the command does not take: the ones after its command path that its
 * positional arguments do not take. A positional argument with `multiple` takes all of them.
 *
 * NOTE(kazupon): args-tokens gives the positional arguments after the command path to the positional
 * arguments of the command in the order they are declared, so the declared ones take the first of them,
 * as many as they are, an optional one included, and the rest are left over.
 *
 * @param args - The arguments of the command
 * @param positionals - The positional arguments, the command path included
 * @param skipPositional - The index of the last command name in `positionals`
 * @returns The positional arguments that are left over
 */
function findUnexpectedPositionals(
  args: Args,
  positionals: string[],
  skipPositional: number
): string[] {
  const declared = Object.values(args).filter(schema => schema.type === 'positional')
  if (declared.some(schema => schema.multiple)) {
    return []
  }
  return positionals.slice(skipPositional + 1 + declared.length)
}

function createUnexpectedPositionalErrors(positionals: string[]): ArgsValidationError[] {
  return positionals.map(
    rawName =>
      new ArgsValidationError(`Unexpected positional argument: ${rawName}`, {
        code: ArgsValidationErrorKeys.unexpectedPositional,
        values: { rawName }
      })
  )
}

function mergeValidationErrors(
  error: AggregateError | undefined,
  additionalErrors: Error[]
): AggregateError | undefined {
  if (additionalErrors.length === 0) {
    return error
  }

  return new AggregateError(
    error ? [...error.errors, ...additionalErrors] : additionalErrors,
    error?.message || additionalErrors[0]?.message
  )
}

/**
 * Create the entry command that sub-commands and plugins can see.
 * The user-provided entry is copied, so that marking it with `entry: true` does not mutate it.
 *
 * @param entryCmd - The entry that is passed to `cli`
 * @returns The entry command marked with `entry: true`, or `undefined` if the entry is not a command
 */
function createEntryCommand<G extends GunshiParamsConstraint>(
  entryCmd: Command<G> | CommandRunner<G> | LazyCommand<G>
): Command<G> | LazyCommand<G> | undefined {
  if (isLazyCommand<G>(entryCmd)) {
    // for lazy command - copy properties onto a new function to avoid mutating the original
    return Object.assign((...args: unknown[]) => (entryCmd as Function)(...args), entryCmd, {
      entry: true
    }) as unknown as LazyCommand<G>
  } else if (typeof entryCmd === 'object') {
    // for command object - shallow copy to avoid mutating the user-provided object
    return Object.assign(create<Command<G>>(), entryCmd, { entry: true }) as Command<G>
  } else if (typeof entryCmd === 'function') {
    // for command runner
    return { run: entryCmd, name: entryCmd.name || ANONYMOUS_COMMAND_NAME, entry: true }
  }
  return undefined
}

function createInitialSubCommands<G extends GunshiParamsConstraint>(
  options: CliOptions<G>,
  entry: Command<G> | CommandRunner<G> | LazyCommand<G>,
  entryCommand: Command<G> | LazyCommand<G> | undefined
): Map<string, Command<G> | LazyCommand<G>> {
  // NOTE(kazupon): SubCommandable is intentionally loose to accept any command type from user code.
  // The sub-commands of the options are normalized as the nested ones of a command are,
  // so that an array of commands is keyed by their names here too.
  const subCommands = new Map<string, Command<G> | LazyCommand<G>>(
    getCommandSubCommands<G>({ subCommands: options.subCommands } as Command<G>) ?? []
  )
  const hasSubCommands = subCommands.size > 0

  /**
   * NOTE(kazupon): `subCommands` works for any command definition, the entry included.
   * Without sub-commands in the options, the sub-commands of the entry are the top-level ones.
   */
  if (!hasSubCommands && entryCommand) {
    for (const [name, cmd] of getCommandSubCommands<G>(entryCommand) ?? []) {
      subCommands.set(name, cmd)
    }
  }

  // add entry command to sub commands if there are sub commands
  if (subCommands.size > 0 && entryCommand) {
    const entryName = resolveEntryName(entryCommand)
    const declared = subCommands.get(entryName)
    /**
     * NOTE(kazupon): a name is the key of the translations and the examples of a command and of its row
     * in the help, so two commands cannot share it. The entry would replace the other command here.
     */
    if (declared && isAnotherCommand(declared, entry)) {
      throw new TypeError(
        `Sub-command '${entryName}' has the same name as the entry command: rename one of them`
      )
    }
    subCommands.set(entryName, entryCommand)
  }

  return subCommands
}

/**
 * Check whether a command that is declared under a name is certainly another command than the one
 * that has the name, so that a CLI that works is not rejected for what cannot be told:
 *
 * - a copy shares what the command runs and declares, such as the one that `withI18nResource()` makes
 * - a runner declares no name: it goes by the name of its function, which a minifier changes
 * - a loader, or a lazy command next to a command object, may load that same command
 * - a command marked as an entry is the entry of another `cli()`, given with its environment
 *
 * @param declared - The command that is declared under the name
 * @param command - The command that has the name
 * @returns `true` if they are different commands
 */
function isAnotherCommand<G extends GunshiParamsConstraint>(
  declared: Command<G> | LazyCommand<G>,
  command: Command<G> | CommandRunner<G> | LazyCommand<G>
): boolean {
  if (declared === command || declared.entry || typeof declared !== typeof command) {
    return false
  }
  if (
    typeof declared === 'function' &&
    !(isLazyCommand<G>(declared) && isLazyCommand<G>(command))
  ) {
    return false
  }
  if (typeof declared !== 'function' && typeof declared !== 'object') {
    return false
  }
  const [a, b] = [declared, command] as (Partial<Command<G>> & { commandName?: string })[]
  return (
    a.run !== b.run ||
    a.commandName !== b.commandName ||
    a.description !== b.description ||
    a.args !== b.args ||
    a.examples !== b.examples ||
    a.toKebab !== b.toKebab ||
    a.internal !== b.internal ||
    a.aliases !== b.aliases ||
    a.deprecated !== b.deprecated ||
    a.passthrough !== b.passthrough ||
    a.rendering !== b.rendering ||
    a.subCommands !== b.subCommands
  )
}

/**
 * Reject a sub-command that has the name of the command it belongs to, on the path of the command line.
 *
 * NOTE(kazupon): only the path is checked, as walking every command would cost each startup. The names
 * of the top level are checked with the entry command in {@linkcode createInitialSubCommands}.
 *
 * @param commandPath - The names of the commands on the path
 * @param subCommands - The top-level sub-commands
 */
function assertNoChildWithParentName<G extends GunshiParamsConstraint>(
  commandPath: string[],
  subCommands: Map<string, Command<G> | LazyCommand<G>>
): void {
  let level: Map<string, Command<G> | LazyCommand<G>> | undefined = subCommands
  for (const name of commandPath) {
    const command: Command<G> | LazyCommand<G> | undefined = level?.get(name)
    level = command && getCommandSubCommands<G>(command)
    const child = level?.get(name)
    if (command && child && isAnotherCommand(child, command)) {
      throw new TypeError(
        `Sub-command '${name}' has the same name as its parent command: rename one of them`
      )
    }
  }
}

function normalizeCliOptions<G extends GunshiParamsConstraint>(
  options: CliOptions<G>,
  decorators: Decorators<G>,
  pluginContext: PluginContext<G>,
  entryCommand: Command<G> | LazyCommand<G> | undefined
): InternalCliOptions<G> {
  // get the latest sub commands from plugin context (already includes entry command)
  const subCommands = new Map(pluginContext.subCommands)

  const resolvedOptions = Object.assign(
    create<CliOptions<G>>(),
    CLI_OPTIONS_DEFAULT,
    options
  ) as InternalCliOptions<G>

  /**
   * NOTE(kazupon): an option that is `undefined` counts as not given, and keeps its default, so that
   * `{ strict: isLegacy ? false : undefined }` leaves `strict` on. Only the options that are given are
   * looked at, since this runs at every startup.
   */
  for (const key in options) {
    if (options[key as keyof CliOptions<G>] === undefined) {
      ;(resolvedOptions as Record<string, unknown>)[key] = (
        CLI_OPTIONS_DEFAULT as Record<string, unknown>
      )[key]
    }
  }

  /**
   * NOTE(kazupon): the entry command is part of `subCommands` only when the user passes sub-commands,
   * so it is exposed on its own for the plugins that add commands to a CLI without sub-commands.
   */
  resolvedOptions.subCommands = subCommands
  resolvedOptions.entryCommand = entryCommand

  // set default renderers if not provided via cli options
  if (resolvedOptions.renderHeader === undefined) {
    resolvedOptions.renderHeader = decorators.getHeaderRenderer()
  }
  if (resolvedOptions.renderUsage === undefined) {
    resolvedOptions.renderUsage = decorators.getUsageRenderer()
  }
  if (resolvedOptions.renderValidationErrors === undefined) {
    resolvedOptions.renderValidationErrors = decorators.getValidationErrorsRenderer()
  }

  return resolvedOptions
}

function getPositionalTokens(tokens: ArgToken[]): string[] {
  const positionals: string[] = []
  for (const token of tokens) {
    if (token.kind === 'option-terminator') {
      break
    }
    if (token.kind === 'positional' && token.value) {
      positionals.push(token.value)
    }
  }
  return positionals
}

type ResolveCommandContext<G extends GunshiParamsConstraint = DefaultGunshiParams> = {
  commandName?: string | undefined
  command?: Command<G> | LazyCommand<G> | undefined
  callMode: CommandCallMode
  commandPath: string[]
  depth: number
  omitted: boolean
  levelSubCommands: Map<string, Command<G> | LazyCommand<G>> | undefined
  unresolvedCommandName?: string | undefined
  parentCommand?: Command<G> | LazyCommand<G> | undefined
  parentCommandName?: string | undefined
  parentCommandPath?: string[] | undefined
  parentSubCommands?: Map<string, Command<G> | LazyCommand<G>> | undefined
}

function resolveCommandTree<G extends GunshiParamsConstraint>(
  tokens: ArgToken[],
  entry: Command<G> | CommandRunner<G> | LazyCommand<G>,
  options: InternalCliOptions<G>
): ResolveCommandContext<G> {
  return resolveCommandTreeFromPositionals(getPositionalTokens(tokens), entry, options)
}

function resolveCommandTreeFromPositionals<G extends GunshiParamsConstraint>(
  positionals: string[],
  entry: Command<G> | CommandRunner<G> | LazyCommand<G>,
  options: InternalCliOptions<G>
): ResolveCommandContext<G> {
  function resolveAsEntry(): ResolveCommandContext<G> {
    if (typeof entry === 'function') {
      if (isLazyCommand<G>(entry)) {
        // lazy command
        return {
          commandName: resolveEntryName(entry),
          command: entry,
          callMode: 'entry',
          commandPath: [],
          depth: 0,
          omitted: options.subCommands.size > 0 && !positionals[0],
          levelSubCommands: options.subCommands.size > 0 ? options.subCommands : undefined
        }
      } else {
        // inline command (command runner)
        return {
          command: { run: entry as CommandRunner<G>, entry: true } as Command<G>,
          callMode: 'entry',
          commandPath: [],
          depth: 0,
          omitted: options.subCommands.size > 0 && !positionals[0],
          levelSubCommands: options.subCommands.size > 0 ? options.subCommands : undefined
        }
      }
    } else if (typeof entry === 'object') {
      // command object
      return {
        commandName: resolveEntryName(entry),
        command: entry,
        callMode: 'entry',
        commandPath: [],
        depth: 0,
        omitted: options.subCommands.size > 0 && !positionals[0],
        levelSubCommands: options.subCommands.size > 0 ? options.subCommands : undefined
      }
    } else {
      return {
        callMode: 'unexpected',
        commandPath: [],
        depth: 0,
        omitted: false,
        levelSubCommands: undefined
      }
    }
  }

  // no positionals or no top-level subCommands → resolve as entry
  if (positionals.length === 0 || options.subCommands.size === 0) {
    return resolveAsEntry()
  }

  // walk the command tree
  let currentSubCommands: Map<string, Command<G> | LazyCommand<G>> = options.subCommands
  let resolvedCommand: Command<G> | LazyCommand<G> | undefined
  let resolvedName: string | undefined
  const commandPath: string[] = []
  let depth = 0

  for (let i = 0; i < positionals.length; i++) {
    const token = positionals[i]
    const found = findSubCommand(currentSubCommands, token)

    if (found == null) {
      if (depth === 0) {
        // no match at top level
        if (options.fallbackToEntry) {
          return resolveAsEntry()
        }
        const parent = resolveAsEntry()
        return {
          commandName: token,
          callMode: 'unexpected',
          commandPath: [],
          depth: 0,
          omitted: false,
          levelSubCommands: undefined,
          unresolvedCommandName: token,
          parentCommand: parent.command,
          parentCommandName: parent.commandName,
          parentCommandPath: [],
          parentSubCommands: options.subCommands
        }
      }
      return {
        commandName: token,
        callMode: 'unexpected',
        commandPath: [...commandPath],
        depth,
        omitted: false,
        levelSubCommands: undefined,
        unresolvedCommandName: token,
        parentCommand: resolvedCommand,
        parentCommandName: resolvedName,
        parentCommandPath: [...commandPath],
        parentSubCommands: currentSubCommands
      }
    }

    // the name of the command is its key, also when the user typed one of its aliases
    const [key, cmd] = found

    // resolve command name if missing - shallow copy to avoid mutating user objects
    let resolved: Command<G> | LazyCommand<G> = cmd
    if (typeof cmd === 'function' && (cmd as any).commandName == null) {
      const copy = Object.assign((...args: unknown[]) => (cmd as Function)(...args), cmd, {
        commandName: key
      }) as unknown as LazyCommand<G>
      resolved = copy
    } else if (typeof cmd === 'object' && cmd.name == null) {
      resolved = Object.assign(create<Command<G>>(), cmd, { name: key }) as Command<G>
    }

    resolvedCommand = resolved
    resolvedName = key
    commandPath.push(key)
    depth++

    // check if the matched command has its own nested subCommands
    const nestedSubCommands = getCommandSubCommands<G>(cmd)
    if (nestedSubCommands && nestedSubCommands.size > 0) {
      currentSubCommands = nestedSubCommands
      // continue to next positional to check for deeper nesting
    } else {
      // leaf command, stop exploring
      break
    }
  }

  if (!resolvedCommand) {
    return resolveAsEntry()
  }

  // determine omitted: resolved command has children but no more positional matched any child
  const resolvedSubCommands = getCommandSubCommands<G>(resolvedCommand)
  const omitted = resolvedSubCommands != null && resolvedSubCommands.size > 0

  // build levelSubCommands for the resolved level
  let levelSubCommands: Map<string, Command<G> | LazyCommand<G>> | undefined
  if (omitted && resolvedSubCommands) {
    levelSubCommands = new Map(resolvedSubCommands)
    // add a shallow copy of the resolved command as entry to avoid mutating the original
    let entryCopy: Command<G> | LazyCommand<G>
    if (typeof resolvedCommand === 'function') {
      // lazy command - create a delegating wrapper to preserve callable nature
      entryCopy = Object.assign(
        (...args: unknown[]) => (resolvedCommand as Function)(...args),
        resolvedCommand,
        { entry: true }
      ) as unknown as LazyCommand<G>
    } else {
      // command object
      entryCopy = Object.assign(create<Command<G>>(), resolvedCommand, {
        entry: true
      }) as Command<G>
    }
    levelSubCommands.set(resolvedName || resolveEntryName(entryCopy), entryCopy)
  }

  return {
    commandName: resolvedName,
    command: resolvedCommand,
    callMode: depth > 0 ? 'subCommand' : 'entry',
    commandPath,
    depth,
    omitted,
    levelSubCommands
  }
}

type RoutingCandidate<G extends GunshiParamsConstraint> = {
  path: string[]
  command: Command<G> | LazyCommand<G>
}

type RoutingEvaluation<G extends GunshiParamsConstraint> = RoutingCandidate<G> & {
  positionals: string[]
  result: ResolveCommandContext<G>
}

type CommandSelectionResult<G extends GunshiParamsConstraint> = {
  context: ResolveCommandContext<G>
  error?: CommandResolutionError
  diagnostic?: boolean
}

/**
 * Select a command while accounting for option values that args-tokens removes during resolution.
 *
 * The routing pass deliberately projects each candidate's schemas down to the metadata needed to
 * classify tokens. It never copies `parse`, defaults, required checks, or other user code. A
 * candidate is accepted only when routing its own declaration reaches the same Map-key path in the
 * declaration tree.
 *
 * @param tokens - Tokenized command-line arguments
 * @param entry - Entry command definition or runner
 * @param options - Internal CLI options with the declared sub-command tree
 * @param globalOptions - Global option schemas used during candidate classification
 * @returns The selected command context or a diagnostic resolution error
 */
function resolveCommandSelection<G extends GunshiParamsConstraint>(
  tokens: ArgToken[],
  entry: Command<G> | CommandRunner<G> | LazyCommand<G>,
  options: InternalCliOptions<G>,
  globalOptions: ReadonlyMap<string, ArgSchema>
): CommandSelectionResult<G> {
  const rawPositionals = getPositionalTokens(tokens)
  const legacy = resolveCommandTree(tokens, entry, options)

  // The common path with no option tokens is the overwhelmingly frequent case. It also avoids
  // walking declarations that cannot affect routing when args-tokens already gives us the final
  // positional sequence.
  if (!tokens.some(token => token.kind === 'option')) {
    return { context: legacy }
  }

  const candidates = collectRoutingCandidates(rawPositionals, options.subCommands)
  const evaluations = candidates.map(candidate => evaluateRoutingCandidate(candidate))
  const validExplicit = evaluations.filter(
    evaluation =>
      evaluation.result.command != null &&
      evaluation.result.unresolvedCommandName == null &&
      sameCommandPath(evaluation.result.commandPath, evaluation.path) &&
      evaluation.path.length > 0
  )

  // Preserve a legacy explicit choice whenever that choice also survives candidate routing. This
  // is what keeps an existing command that owns a colliding option from being displaced.
  if (
    legacy.command != null &&
    legacy.unresolvedCommandName == null &&
    legacy.commandPath.length > 0
  ) {
    const legacyMatch = validExplicit.find(evaluation =>
      sameCommandPath(evaluation.path, legacy.commandPath)
    )
    if (legacyMatch) {
      return { context: legacyMatch.result }
    }
  }

  if (validExplicit.length === 1) {
    return { context: validExplicit[0].result }
  }

  if (validExplicit.length > 1) {
    return createCommandResolutionResult(
      options,
      entry,
      CommandResolutionErrorKeys.ambiguous,
      validExplicit.map(evaluation => evaluation.path)
    )
  }

  const entryEvaluation = evaluateRoutingCandidate({
    path: [],
    command: getEntryRoutingCommand(entry, options)
  })
  const entrySuccess =
    entryEvaluation.result.command != null &&
    entryEvaluation.result.unresolvedCommandName == null &&
    entryEvaluation.result.commandPath.length === 0
  if (entrySuccess) {
    return { context: entryEvaluation.result }
  }

  // An option-aware interpretation may still produce an ordinary unknown command. Keep the
  // existing parent metadata, selecting the deepest declaration that consistently explains the
  // failure. A failure from a candidate is only relevant when that candidate is on the failing
  // parent path; an option value must not manufacture a diagnostic for an unrelated branch.
  const failures = evaluations
    .filter(evaluation => {
      const { result } = evaluation
      if (!result.unresolvedCommandName) {
        return false
      }
      const parentPath = result.parentCommandPath || []
      return isPathPrefix(evaluation.path, parentPath)
    })
    .map(evaluation => evaluation.result)
  if (entryEvaluation.result.unresolvedCommandName) {
    failures.push(entryEvaluation.result)
  }

  const deepestFailures = selectDeepestFailures(failures)
  if (deepestFailures.length === 1) {
    return { context: deepestFailures[0] }
  }
  if (deepestFailures.length > 1) {
    const paths = deepestFailures.map(result => result.parentCommandPath || [])
    return createCommandResolutionResult(
      options,
      entry,
      CommandResolutionErrorKeys.ambiguous,
      paths
    )
  }

  return createCommandResolutionResult(
    options,
    entry,
    CommandResolutionErrorKeys.inconsistentOptions,
    candidates.map(candidate => candidate.path)
  )

  function evaluateRoutingCandidate(candidate: RoutingCandidate<G>): RoutingEvaluation<G> {
    const positionals = getRoutingPositionals(tokens, globalOptions, candidate.command)
    return {
      ...candidate,
      positionals,
      result: resolveCommandTreeFromPositionals(positionals, entry, options)
    }
  }
}

function collectRoutingCandidates<G extends GunshiParamsConstraint>(
  rawPositionals: string[],
  root: Map<string, Command<G> | LazyCommand<G>>
): RoutingCandidate<G>[] {
  const candidates: RoutingCandidate<G>[] = []
  const seen = new Set<string>()

  function collect(
    commands: Map<string, Command<G> | LazyCommand<G>>,
    offset: number,
    parentPath: string[]
  ): void {
    for (let index = offset; index < rawPositionals.length; index++) {
      const found = findSubCommand(commands, rawPositionals[index])
      if (found == null) {
        continue
      }

      // the path has the names of the commands, as the routing of each candidate resolves them
      const [name, command] = found
      const path = [...parentPath, name]
      const key = JSON.stringify(path)
      const normalized = normalizeCommandReference(command, name)
      if (!seen.has(key)) {
        seen.add(key)
        candidates.push({ path, command: normalized })
      }

      const nested = getCommandSubCommands<G>(normalized)
      if (nested && nested.size > 0) {
        collect(nested, index + 1, path)
      }
    }
  }

  collect(root, 0, [])
  return candidates
}

/**
 * Find the sub-command that a word of the command line names: the sub-command whose name is the word, or else the
 * one that has the word among its {@linkcode Command.aliases | aliases}.
 *
 * NOTE(kazupon): a name wins over an alias, so that an alias never hides a sub-command. A lazy command has the
 * aliases of its definition, as it is not loaded yet. Two sub-commands that give the same alias are a mistake in
 * their definitions, which is thrown as a `TypeError`, as a name given twice in an array of `subCommands` is.
 *
 * @param commands - The sub-commands of a level, by their names
 * @param word - The word of the command line
 * @returns The name of the sub-command and the sub-command, or `undefined` when no sub-command is named so
 */
function findSubCommand<G extends GunshiParamsConstraint>(
  commands: Map<string, Command<G> | LazyCommand<G>>,
  word: string
): [string, Command<G> | LazyCommand<G>] | undefined {
  const command = commands.get(word)
  if (command != null) {
    return [word, command]
  }

  let found: [string, Command<G> | LazyCommand<G>] | undefined
  for (const [name, candidate] of commands) {
    const aliases: unknown = candidate.aliases
    if (!Array.isArray(aliases) || !aliases.includes(word)) {
      continue
    }
    if (found) {
      throw new TypeError(
        `Alias '${word}' is given to more than one command: '${found[0]}' and '${name}'`
      )
    }
    found = [name, candidate]
  }
  return found
}

function normalizeCommandReference<G extends GunshiParamsConstraint>(
  command: Command<G> | LazyCommand<G>,
  name: string
): Command<G> | LazyCommand<G> {
  if (typeof command === 'function' && (command as any).commandName == null) {
    return Object.assign((...args: unknown[]) => (command as Function)(...args), command, {
      commandName: name
    }) as unknown as LazyCommand<G>
  }
  if (typeof command === 'object' && command.name == null) {
    return Object.assign(create<Command<G>>(), command, { name }) as Command<G>
  }
  return command
}

function getEntryRoutingCommand<G extends GunshiParamsConstraint>(
  entry: Command<G> | CommandRunner<G> | LazyCommand<G>,
  options: InternalCliOptions<G>
): Command<G> | LazyCommand<G> {
  if (options.entryCommand) {
    return options.entryCommand
  }
  if (typeof entry === 'function' && !isLazyCommand<G>(entry)) {
    return { run: entry as CommandRunner<G>, entry: true }
  }
  return entry as Command<G> | LazyCommand<G>
}

function getRoutingPositionals<G extends GunshiParamsConstraint>(
  tokens: ArgToken[],
  globalOptions: ReadonlyMap<string, ArgSchema>,
  command: Command<G> | LazyCommand<G>
): string[] {
  /**
   * NOTE(kazupon): an empty argument is never a command name. `getPositionalTokens()` skips it when it
   * collects the candidates, and the routing of each candidate must skip it too; otherwise the routing
   * looks for a sub-command named `''`, and fails with `inconsistent-options` (#781).
   */
  return readPositionals(tokens, globalOptions, command).filter(value => value !== '')
}

/**
 * Read the positional arguments as `resolveArgs()` reads them for a command, empty ones included.
 *
 * The schemas are projected down to the metadata that classifies the tokens, so no code of the user,
 * such as `parse`, runs.
 *
 * @param tokens - Tokenized command-line arguments
 * @param globalOptions - Global option schemas
 * @param command - The command whose arguments classify the tokens
 * @returns The positional arguments, in the order that `skipPositional` of args-tokens counts them
 */
function readPositionals<G extends GunshiParamsConstraint>(
  tokens: ArgToken[],
  globalOptions: ReadonlyMap<string, ArgSchema>,
  command: Command<G> | LazyCommand<G>
): string[] {
  const effective = resolveCommandArgs<ExtractArgs<G>>(
    globalOptions,
    getCommandArgs(command),
    command.toKebab
  )
  const routingArgs = create<Args>()
  for (const [name, schema] of Object.entries(effective)) {
    if (schema.type === 'positional') {
      continue
    }
    routingArgs[name] = {
      type: schema.type === 'boolean' ? 'boolean' : 'string',
      short: schema.short,
      negatable: schema.negatable,
      toKebab: schema.toKebab
    }
  }
  return resolveArgs(routingArgs, tokens, {
    shortGrouping: true,
    toKebab: command.toKebab
  }).positionals
}

/**
 * Resolve `skipPositional` of args-tokens: the index of the last positional argument to skip.
 *
 * NOTE(kazupon): the command names are the first positional arguments that are not empty, and the
 * last one is at `depth - 1` only when no empty argument comes before it. `skipPositional` counts every
 * positional argument, the empty ones too, so `app '' build x` gave `build` to the first positional
 * argument of `build` (#793). The index is found in the reading of `resolveArgs()`, in which the values
 * of the options are already taken out, so that an empty value of an option is not counted.
 *
 * @param tokens - Tokenized command-line arguments
 * @param globalOptions - Global option schemas
 * @param command - The command whose arguments are resolved
 * @param depth - The number of command names
 * @returns The index of the last command name among the positional arguments, or `-1` for the entry
 */
function resolveSkipPositional<G extends GunshiParamsConstraint>(
  tokens: ArgToken[],
  globalOptions: ReadonlyMap<string, ArgSchema>,
  command: Command<G> | LazyCommand<G>,
  depth: number
): number {
  if (depth === 0) {
    return -1
  }

  // without an empty argument, the command names are the first positional arguments
  if (!tokens.some(token => token.kind === 'positional' && token.value === '')) {
    return depth - 1
  }

  let names = 0
  for (const [index, value] of readPositionals(tokens, globalOptions, command).entries()) {
    if (value === '') {
      continue
    }
    names++
    if (names === depth) {
      return index
    }
  }
  return depth - 1
}

function sameCommandPath(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((name, index) => name === right[index])
}

function isPathPrefix(prefix: readonly string[], path: readonly string[]): boolean {
  return prefix.length <= path.length && prefix.every((name, index) => name === path[index])
}

function selectDeepestFailures<G extends GunshiParamsConstraint>(
  failures: ResolveCommandContext<G>[]
): ResolveCommandContext<G>[] {
  const unique = new Map<string, ResolveCommandContext<G>>()
  for (const failure of failures) {
    const path = failure.parentCommandPath || []
    const key = JSON.stringify(path)
    unique.set(key, failure)
  }
  const deepest = Math.max(
    -1,
    ...[...unique.values()].map(failure => (failure.parentCommandPath || []).length)
  )
  return [...unique.values()].filter(
    failure => (failure.parentCommandPath || []).length === deepest
  )
}

function createCommandResolutionResult<G extends GunshiParamsConstraint>(
  options: InternalCliOptions<G>,
  entry: Command<G> | CommandRunner<G> | LazyCommand<G>,
  code: CommandResolutionErrorCode,
  candidatePaths: readonly (readonly string[])[]
): CommandSelectionResult<G> {
  const normalizedPaths = candidatePaths.map(path => [...path])
  const commandPath = commonCommandPath(normalizedPaths)
  const parent = resolveCommandTreeFromPositionals(commandPath, entry, options)
  const command = createDiagnosticCommand(parent.command, commandPath.at(-1))
  const context: ResolveCommandContext<G> = {
    ...parent,
    command,
    commandPath,
    depth: commandPath.length,
    commandName: parent.commandName || commandPath.at(-1),
    callMode: commandPath.length > 0 ? 'subCommand' : 'entry',
    omitted: false
  }
  const formattedPaths = normalizedPaths.map(path => path.join(' ')).join(', ')
  const formattedPath = commandPath.join(' ')
  const values = {
    commandPath: formattedPath,
    candidatePaths: formattedPaths,
    candidates: formattedPaths
  }
  const message = createCommandResolutionMessage(code, formattedPath, formattedPaths)
  const error = new CommandResolutionError(message, {
    code,
    values,
    commandPath,
    candidatePaths: normalizedPaths
  })
  return { context, error, diagnostic: true }
}

function commonCommandPath(paths: readonly (readonly string[])[]): string[] {
  if (paths.length === 0) {
    return []
  }
  const common = [...paths[0]]
  for (const path of paths.slice(1)) {
    let length = 0
    while (length < common.length && length < path.length && common[length] === path[length]) {
      length++
    }
    common.length = length
  }
  return common
}

function createDiagnosticCommand<G extends GunshiParamsConstraint>(
  command: Command<G> | LazyCommand<G> | undefined,
  name?: string
): Command<G> {
  if (typeof command === 'function') {
    return Object.assign(create<Command<G>>(), command, {
      name: command.commandName || name,
      run: undefined
    }) as Command<G>
  }
  return Object.assign(create<Command<G>>(), command || {}, {
    name: command?.name || name,
    run: undefined
  }) as Command<G>
}

function createCommandResolutionMessage(
  code: CommandResolutionErrorCode,
  commandPath: string,
  candidatePaths: string
): string {
  switch (code) {
    case CommandResolutionErrorKeys.ambiguous:
      return `Ambiguous command resolution. Move options after the command name: ${candidatePaths}`
    case CommandResolutionErrorKeys.lazySchemaMismatch:
      return `Lazy command schema mismatch at ${commandPath}. Declare leading options in the lazy definition or move options after the command name.`
    default:
      return 'The options do not identify a consistent command. Move options after the command name.'
  }
}

function createLazySchemaMismatchError(
  commandPath: readonly string[],
  loadedPath: readonly string[]
): CommandResolutionError {
  const expected = [...commandPath]
  const actual = [...loadedPath]
  return new CommandResolutionError(
    `Lazy command schema mismatch at ${expected.join(' ')}. Declare leading options in the lazy definition or move options after the command name.`,
    {
      code: CommandResolutionErrorKeys.lazySchemaMismatch,
      values: {
        commandPath: expected.join(' '),
        loadedCommandPath: actual.join(' ')
      },
      commandPath: expected,
      candidatePaths: [expected, actual]
    }
  )
}

function createCommandNotFoundError<G extends GunshiParamsConstraint>(
  resolved: ResolveCommandContext<G>
): CommandNotFoundError {
  const commandName = resolved.unresolvedCommandName || resolved.commandName || ''
  return new CommandNotFoundError(`Command not found: ${commandName}`, {
    code: CommandNotFoundErrorKeys.notFound,
    values: {
      commandName
    },
    commandName,
    /**
     * NOTE(kazupon): the candidates are what `@gunshi/plugin-suggestion` offers as "Did you mean". An internal
     * command is left out of them, as the help, shell completion and the help as JSON leave it out: it still
     * runs when it is typed, but nothing shows it to the user. So is a deprecated command, whose replacement is
     * what to offer. So is an entry command without a name, which has no name to type.
     */
    candidates: [...(resolved.parentSubCommands || [])]
      .filter(
        ([name, command]) =>
          name !== ANONYMOUS_COMMAND_NAME && !command.internal && !isDeprecated(command.deprecated)
      )
      .map(([name]) => name),
    commandPath: resolved.parentCommandPath || []
  })
}

function resolveEntryName<G extends GunshiParamsConstraint>(
  entry: Command<G> | LazyCommand<G>
): string {
  return isLazyCommand<G>(entry)
    ? entry.commandName || ANONYMOUS_COMMAND_NAME
    : entry.name || ANONYMOUS_COMMAND_NAME
}

function getPluginExtensions(plugins: Plugin[]): Record<string, CommandContextExtension> {
  const extensions = create<Record<string, CommandContextExtension>>()
  for (const plugin of plugins) {
    if (plugin.extension) {
      const key = plugin.id
      if (extensions[key]) {
        console.warn(
          `Plugin "${key}" is already installed. Ignore it for command context extending.`
        )
      } else {
        extensions[key] = plugin.extension
      }
    }
  }
  return extensions
}

async function executeCommand<G extends GunshiParamsConstraint = DefaultGunshiParams>(
  cmd: Command<G>,
  ctx: Readonly<CommandContext<G>>,
  decorators: Readonly<CommandDecorator<G>[]>,
  fallbackRunner: () => void = NOOP
): Promise<string | undefined> {
  const commandRunner = cmd.run || fallbackRunner
  const baseRunner = (ctx: Readonly<CommandContext<G>>): Awaitable<string | void | JsonResult> => {
    if (hasPriorityValidationError(ctx.validationError)) {
      throw ctx.validationError
    }
    return commandRunner(ctx)
  }

  // apply plugin decorators
  const decoratedRunner = decorators.reduceRight(
    (runner, decorator) => decorator(runner),
    baseRunner
  )

  try {
    // execute onBeforeCommand hook
    if (ctx.env.onBeforeCommand) {
      await ctx.env.onBeforeCommand(ctx)
    }

    // execute decorated runner
    const result = await decoratedRunner(ctx)

    // execute onAfterCommand hook only on success
    if (ctx.env.onAfterCommand) {
      await ctx.env.onAfterCommand(ctx, typeof result === 'string' ? result : undefined)
    }

    // return string if one was returned
    return typeof result === 'string' ? result : undefined
  } catch (error) {
    // execute onErrorCommand hook
    if (ctx.env.onErrorCommand) {
      try {
        await ctx.env.onErrorCommand(ctx, error as Error)
      } catch (hookError) {
        // log but don't swallow the original error
        console.error('Error in onErrorCommand hook:', hookError)
      }
    }
    throw error
  }
}
