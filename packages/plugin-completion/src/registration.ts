/**
 * @author kazuya kawaguchi (a.k.a. kazupon)
 * @license MIT
 */

import { createCommandContext } from '@gunshi/plugin'
import {
  ARG_NEGATABLE_PREFIX,
  composeNegatableDescription,
  getCommandSubCommands,
  isDeprecated,
  localizable,
  makeShortLongOptionPair,
  resolveArgKey,
  resolveBuiltInKey,
  resolveCommandArgs,
  resolveDisplayName,
  resolveKey,
  resolveLazyCommand,
  resolveOptionNames
} from '@gunshi/shared'

import type { Command as TabCommand, Complete, Completion, Option, RootCommand } from '@bomb.sh/tab'
import type { Args, ArgSchema, Command, CommandContextExtension, LazyCommand } from '@gunshi/plugin'
import type { I18nExtension } from '@gunshi/plugin-i18n'
import type { CompletionConfig, CompletionOptions } from './types.ts'

/**
 * The name of the command that this plugin adds for completion.
 */
export const COMPLETE_COMMAND_NAME = 'complete'

const NOOP_HANDLER = () => {
  return [] as Completion[]
}

/**
 * The name of the command that holds the options of `hidden` arguments.
 *
 * `@bomb.sh/tab` has no notion of a hidden option, and an option that it does not know is taken
 * for one that takes a value, so it swallows the word after it (#710). A command whose name is
 * the empty string is skipped when the candidates are listed, while the arity of an option is
 * looked up in every registered command. Registering a hidden option there keeps it out of the
 * candidates without losing its arity.
 *
 * This relies on the default lookup of `@bomb.sh/tab`, which looks up the arity of an option in
 * every registered command. `optionLookupMode`, which 0.0.23 added, looks only in the commands of
 * the typed path and leaves the holder out, so it is left unset. A fix of
 * https://github.com/bombshell-dev/tab/issues/153 that scopes the default lookup in the same way
 * needs another place for these options.
 */
const HIDDEN_HOLDER_NAME = ''

/**
 * Parameters of {@linkcode registerCompletion}.
 */
export interface RegisterCompletionParams {
  /**
   * The completion root command.
   */
  t: RootCommand
  /**
   * The completion name of the command: `'entry'`, or the command path as it is typed, such as `'remote add'`.
   */
  name: string
  /**
   * The command path by the keys of the commands, which differs from `name` when a command is typed by one of its
   * aliases: `'remote add'` for `rmt add`. The completion configuration of the command is looked up by it, and
   * a lazy command without a name is named after its last key, as gunshi names it. Defaults to `name`.
   */
  keyPath?: string
  /**
   * A {@linkcode Command | command} to register.
   */
  cmd: Command | LazyCommand
  /**
   * The {@linkcode CompletionConfig | completion configurations}, keyed by `keyPath`.
   */
  config: Record<string, CompletionConfig>
  /**
   * The i18n plugin id, used as the command context extension key.
   */
  i18nPluginId: string
  /**
   * An {@linkcode I18nExtension}, when the i18n plugin is installed.
   */
  i18n?: I18nExtension
  /**
   * Whether the command is registered as the completion root.
   */
  isBombshellRoot?: boolean
  /**
   * Whether to register the name and the description only, without options and positional arguments.
   */
  shallow?: boolean
  /**
   * Whether to run the loader of a lazy command whose definition has no `args`,
   * so that the arguments of the command that the loader returns are registered.
   */
  load?: boolean
  /**
   * The global options, which gunshi merges into the arguments of the command that it runs.
   */
  globalOptions?: ReadonlyMap<string, ArgSchema>
}

/**
 * Parameters of {@linkcode registerForCompletion}.
 */
export interface RegisterForCompletionParams {
  /**
   * The completion root command.
   */
  t: RootCommand
  /**
   * The arguments to complete, as passed to `RootCommand#parse`.
   */
  args: string[]
  /**
   * The sub-commands of the CLI.
   */
  subCommands: ReadonlyMap<string, Command | LazyCommand>
  /**
   * A {@linkcode Command | command} to register as the completion root, when no entry command is found.
   */
  fallbackEntry: Command | LazyCommand
  /**
   * The {@linkcode CompletionOptions.config | completion configuration}.
   */
  config: NonNullable<CompletionOptions['config']>
  /**
   * The i18n plugin id, used as the command context extension key.
   */
  i18nPluginId: string
  /**
   * An {@linkcode I18nExtension}, when the i18n plugin is installed.
   */
  i18n?: I18nExtension
  /**
   * The global options, which gunshi merges into the arguments of the command that it runs.
   */
  globalOptions?: ReadonlyMap<string, ArgSchema>
}

/**
 * Register everything a single completion request needs.
 *
 * `RootCommand#parse` looks at the completion root, at the command it matches for the arguments
 * that are already typed, and at the direct children of that command. Commands outside of them
 * cannot change the result, so registering the whole command tree would only cost time:
 * every command resolves its arguments and loads its i18n resources.
 *
 * @param params - {@linkcode RegisterForCompletionParams | Registration parameters}
 * @returns The request as it was registered, which is what {@linkcode RootCommand.parse} has to be
 *          given so that it matches the same command
 */
export async function registerForCompletion({
  t,
  args,
  subCommands,
  fallbackEntry,
  config,
  i18nPluginId,
  i18n,
  globalOptions
}: RegisterForCompletionParams): Promise<string[]> {
  // the word being completed and the words before it, as `RootCommand#parse` splits them
  const toComplete = args.at(-1) ?? ''
  const previousArgs = args.slice(0, -1)

  // 1. the entry command, which holds the options of the CLI itself
  const entry = [...subCommands.values()].find(cmd => cmd.entry) || fallbackEntry
  const registered: TabCommand[] = [
    await registerCompletion({
      t,
      name: 'entry',
      cmd: entry,
      config,
      i18nPluginId,
      i18n,
      isBombshellRoot: true,
      load: !isFollowedBySubCommand(previousArgs, subCommands, true),
      globalOptions
    })
  ]

  // 2. the commands on the path that is already typed, following `RootCommand#matchCommand`:
  // an option consumes the next argument unless its value is inlined or it is known as a boolean option
  const subConfig = config.subCommands || {}
  // the words as they are typed, which the commands are registered under, and the keys of the commands that they find
  const path: string[] = []
  const keys: string[] = []
  const commandIndexes: number[] = []
  let level: ReadonlyMap<string, Command | LazyCommand> | undefined = subCommands
  let walked = true
  let emptyWords = 0
  for (let i = 0; i < previousArgs.length;) {
    const arg = previousArgs[i]
    /**
     * NOTE(kazupon): gunshi passes over an empty word when it looks for a command, such as an unset variable in
     * `app "$FLAG" build`. `RootCommand#matchCommand` does not: it finds no command after the word, and takes the
     * word for the command that holds the options of `hidden` arguments, whose name is empty. So the word is
     * dropped from the request, and counted: it is a positional argument when no command follows it.
     */
    if (arg === '') {
      previousArgs.splice(i, 1)
      emptyWords++
      continue
    }
    if (arg.startsWith('-')) {
      i++
      if (
        takesNextWord(t, registered, arg) &&
        i < previousArgs.length &&
        !previousArgs[i].startsWith('-')
      ) {
        i++
      }
      continue
    }
    /**
     * NOTE(kazupon): `RootCommand#matchCommand` joins the words it has matched with a space
     * before looking them up, so a single quoted word can hold a whole command path.
     */
    const resolved = resolveCommandPath(level, arg.split(' '), path.length === 0)
    if (resolved == undefined) {
      walked = false // the rest of the arguments are positional arguments
      break
    }
    const [resolvedKeys, cmd] = resolved
    path.push(arg)
    keys.push(...resolvedKeys)
    commandIndexes.push(i)
    registered.push(
      await registerCompletion({
        t,
        name: path.join(' '),
        keyPath: keys.join(' '),
        cmd,
        config: subConfig,
        i18nPluginId,
        i18n,
        load: !isFollowedBySubCommand(previousArgs.slice(i + 1), getCommandSubCommands(cmd), false),
        globalOptions
      })
    )
    level = getCommandSubCommands(cmd)
    emptyWords = 0
    i++
  }

  // the empty words after the last command are its first positional arguments, and the last one takes the words
  // after a variadic one, as in `cp [src...] <dest>`
  const positionals = registered.at(-1)!.arguments
  const names = [...positionals.keys()]
  if ([...positionals.values()].some(({ variadic }) => variadic)) {
    positionals.get(names.pop()!)!.variadic = true
  }
  for (const name of names.slice(0, emptyWords)) {
    positionals.delete(name)
  }

  alignRootShortArity(t, registered, commandIndexes, previousArgs)
  // only a CLI with hidden options compiles the function, as this runs for every request
  const holder = t.commands.get(HIDDEN_HOLDER_NAME)
  if (holder) {
    alignHiddenArity(holder, registered, commandIndexes, previousArgs)
  }

  // 3. the commands that can be completed at the cursor, with their names and descriptions only
  const lastArg = previousArgs.at(-1)
  const completesFlags =
    toComplete.startsWith('-') ||
    (!!lastArg?.startsWith('-') && takesNextWord(t, registered, lastArg))
  if (walked && !completesFlags && level) {
    for (const [name, cmd] of level) {
      if (isSkipped(name, cmd, path.length === 0) || !name.startsWith(toComplete)) {
        continue
      }
      await registerCompletion({
        t,
        name: [...path, name].join(' '),
        keyPath: [...keys, name].join(' '),
        cmd,
        config: subConfig,
        i18nPluginId,
        i18n,
        shallow: true
      })
    }
  }

  // `RootCommand#parse` drops an empty word right before the word being completed, so the ones that are left, which
  // are values and positional arguments, are given as a space
  return [...previousArgs.map(word => word || ' '), toComplete]
}

/**
 * Register a command, and unless `shallow` is set, its options and positional arguments.
 *
 * @param params - {@linkcode RegisterCompletionParams | Registration parameters}
 * @returns The registered completion command
 */
export async function registerCompletion({
  t,
  name,
  keyPath = name,
  cmd,
  config,
  i18nPluginId,
  i18n,
  isBombshellRoot = false,
  shallow = false,
  load = false,
  globalOptions
}: RegisterCompletionParams): Promise<TabCommand> {
  const resolvedCmd = await resolveCommand(
    cmd,
    // the completion root is not registered under its own name
    isBombshellRoot ? undefined : keyPath.split(' ').at(-1),
    load && !shallow
  )
  const extensions: Record<string, CommandContextExtension> = Object.create(null) as Record<
    string,
    CommandContextExtension
  >
  if (i18n) {
    extensions[i18nPluginId] = {
      key: Symbol(i18nPluginId),
      factory: () => i18n
    }
  }
  // the arguments as gunshi resolves them to run the command, with the global options merged in
  const args: Args = resolveCommandArgs(globalOptions, resolvedCmd.args, resolvedCmd.toKebab)
  const ctx = await createCommandContext({
    args,
    command: resolvedCmd,
    callMode: resolvedCmd.entry ? 'entry' : 'subCommand',
    extensions
  })
  if (i18n) {
    /**
     * NOTE(kazupon): `false` means the command has no resource of its own, which is normal.
     * A resource that fails to load is reported by the i18n plugin itself.
     */
    await i18n.loadResource(i18n.locale, ctx, resolvedCmd)
  }
  const localizeDescription = localizable(ctx, resolvedCmd, i18n ? i18n.translate : undefined)

  const commandTab = isBombshellRoot
    ? t
    : t.command(
        name,
        (await localizeDescription(resolveKey('description', ctx.name))) ||
          resolvedCmd.description ||
          ''
      )
  if (shallow) {
    return commandTab
  }

  const optionNames = resolveOptionNames(args, ctx.toKebab)

  for (const [key, schema] of Object.entries(args)) {
    // a deprecated argument is left out as a hidden one is, as the help leaves it out
    const hidden = schema.hidden === true || isDeprecated(schema.deprecated)
    if (schema.type === 'positional') {
      /**
       * NOTE(kazupon): the argument keeps its place, so that the positions of the arguments after it
       * do not shift, but a hidden one completes no values.
       */
      commandTab.argument(
        key,
        hidden ? undefined : resolveCompletionHandler(keyPath, key, config, i18n),
        schema.multiple
      )
    } else {
      /**
       * NOTE(kazupon): the option is registered with the name that gunshi parses and renders,
       * which is kebab-cased with `toKebab`. The key of the argument still looks up everything else:
       * the description, the i18n resource and the completion handler of the user's configuration.
       */
      const optionName = resolveDisplayName(key, schema, ctx.toKebab)
      const target = hidden ? resolveHiddenHolder(t) : commandTab
      const description = hidden
        ? ''
        : (await localizeDescription(resolveArgKey(key, ctx.name))) || schema.description || ''
      if (schema.type === 'boolean') {
        // no handler, which is how `Command#option` tells that the option takes no value
        target.option(optionName, description, schema.short)
        /**
         * NOTE(kazupon): an argument that answers to the name of the negated form describes itself
         * and registers itself in its own turn of this loop (#732), so the negated form of another
         * option must not take its place. The names are compared as they are rendered, because
         * `toKebab` can bring two different keys under one name (#743). The renderer leaves the
         * negated form alone in the same way.
         */
        if (schema.negatable && !optionNames.has(`${ARG_NEGATABLE_PREFIX}${optionName}`)) {
          /**
           * NOTE(kazupon): a negatable option has no resource of its own unless the user writes one.
           * `localizable()` composes the text from the `NEGATABLE` built-in resource, but only while
           * no i18n plugin is installed, because `translate()` answers first and the rest of that
           * function is then out of reach. Compose it here too, the way the renderer does.
           */
          target.option(
            `${ARG_NEGATABLE_PREFIX}${optionName}`,
            hidden
              ? ''
              : (await localizeDescription(
                  resolveArgKey(`${ARG_NEGATABLE_PREFIX}${key}`, ctx.name)
                )) ||
                  composeNegatableDescription(
                    await localizeDescription(resolveBuiltInKey('NEGATABLE'), {
                      option: makeShortLongOptionPair(schema, key, ctx.toKebab)
                    }),
                    makeShortLongOptionPair(schema, key, ctx.toKebab)
                  )
          )
        }
      } else {
        target.option(
          optionName,
          description,
          resolveCompletionHandler(keyPath, key, config, i18n),
          schema.short
        )
      }
    }
  }

  return commandTab
}

/**
 * Resolve a command for completion.
 *
 * A lazy command is resolved from the definition that is given to `lazy`, without running its loader.
 * When the definition has no `args`, they can only come from the command that the loader returns,
 * which is what gunshi resolves to run the command and to render its usage, so the loader runs if `load` is set.
 *
 * @param cmd - A command to resolve
 * @param key - The name that the command is registered with in its parent, if any
 * @param load - Whether to run the loader of a lazy command whose definition has no `args`
 * @returns The resolved command
 */
async function resolveCommand(
  cmd: Command | LazyCommand,
  key: string | undefined,
  load: boolean
): Promise<Command> {
  if (load && typeof cmd === 'function' && cmd.args == undefined) {
    // a lazy command without a definition is named after its key, like gunshi does to run it
    const commandName = cmd.commandName || key
    const lazyCmd = cmd.commandName
      ? cmd
      : (Object.assign((...args: unknown[]) => (cmd as Function)(...args), cmd, {
          commandName
        }) as unknown as LazyCommand)
    try {
      return await resolveLazyCommand(lazyCmd, commandName, true)
    } catch {
      /**
       * NOTE(kazupon): a loader that fails is reported when the command runs.
       * A completion request falls back to the definition, and stays quiet, because not every shell discards stderr.
       */
    }
  }
  return await resolveLazyCommand(cmd, key)
}

/**
 * Whether the word after a command is one of its sub-commands. The empty words between them are passed over.
 * The arguments of such a command cannot change the result: it is not the command that is completed,
 * and no option that would have to be looked up in it comes before the sub-command.
 *
 * @param rest - The words after the command
 * @param level - The sub-commands of the command
 * @param topLevel - Whether `level` is the top level of the CLI, where the completion command lives
 * @returns `true` if the word resolves to a sub-command
 */
function isFollowedBySubCommand(
  rest: string[],
  level: ReadonlyMap<string, Command | LazyCommand> | undefined,
  topLevel: boolean
): boolean {
  const next = rest.find(word => word !== '')
  return (
    next != undefined &&
    !next.startsWith('-') &&
    resolveCommandPath(level, next.split(' '), topLevel) != undefined
  )
}

/**
 * Resolve the command that holds the options of `hidden` arguments, creating it if needed.
 *
 * @param t - The completion root command
 * @returns The {@linkcode HIDDEN_HOLDER_NAME | holder} command
 */
function resolveHiddenHolder(t: RootCommand): TabCommand {
  return t.commands.get(HIDDEN_HOLDER_NAME) || t.command(HIDDEN_HOLDER_NAME, '')
}

function resolveCompletionHandler(
  name: string,
  optionOrArgKey: string,
  config: Record<string, CompletionConfig>,
  i18n?: I18nExtension
) {
  return function (complete: Complete) {
    const handler = config[name]?.args?.[optionOrArgKey]?.handler || NOOP_HANDLER
    for (const item of handler({ locale: i18n?.locale })) {
      complete(item.value, item.description || '')
    }
  }
}

/**
 * Resolve the command a sequence of command names points at.
 *
 * @param level - The sub-commands the names start from
 * @param names - The command names, from the current level downwards
 * @param topLevel - Whether `level` is the top level of the CLI, where the completion command lives
 * @returns The keys of the commands that the names find and the command, or `undefined` if a name does not resolve
 */
function resolveCommandPath(
  level: ReadonlyMap<string, Command | LazyCommand> | undefined,
  names: string[],
  topLevel: boolean
): [keys: string[], command: Command | LazyCommand] | undefined {
  let current: Command | LazyCommand | undefined
  let currentLevel = level
  const keys: string[] = []
  for (const [index, name] of names.entries()) {
    const found = findCommand(currentLevel, name)
    if (found == undefined || isSkipped(found[0], found[1], topLevel && index === 0)) {
      return undefined
    }
    keys.push(found[0])
    current = found[1]
    currentLevel = getCommandSubCommands(found[1])
  }
  return current == undefined ? undefined : [keys, current]
}

/**
 * Find a command by its key, or by one of its aliases.
 *
 * A command is found by one of its aliases too, as gunshi finds it, so that its options are completed after
 * the alias. The alias itself is never a candidate: the candidates are the names. The key of the command is
 * kept, as gunshi keeps it, so that the completion configuration of the command is looked up by its key.
 *
 * @param level - The sub-commands to look in
 * @param name - The name that is typed
 * @returns The key and the command, or `undefined` if no command answers to the name
 */
function findCommand(
  level: ReadonlyMap<string, Command | LazyCommand> | undefined,
  name: string
): [key: string, command: Command | LazyCommand] | undefined {
  const command = level?.get(name)
  if (command != undefined) {
    return [name, command]
  }
  for (const [key, candidate] of level ?? []) {
    if (Array.isArray(candidate.aliases) && candidate.aliases.includes(name)) {
      return [key, candidate]
    }
  }
  return undefined
}

function isSkipped(name: string, cmd: Command | LazyCommand, topLevel: boolean): boolean {
  // skip entry / internal / deprecated command, and the completion command itself, which only lives at the top level
  return (
    !!cmd.internal ||
    isDeprecated(cmd.deprecated) ||
    !!cmd.entry ||
    (topLevel && name === COMPLETE_COMMAND_NAME)
  )
}

/**
 * Make the completion root agree with the command about what a short name takes.
 *
 * NOTE(kazupon): `@bomb.sh/tab` keeps one arity per option for the whole request, and looks an
 * option up in the completion root before anywhere else. A short name that a command takes a value
 * under, and that a global option takes no value under, is therefore read as the global one
 * wherever it is typed (#744). The root is made to agree with the command for this request, and
 * only when the letter was typed behind that command, so that the same letter in front of a command
 * name still means the global option. A fix upstream, where the lookup would follow the command
 * that was matched, takes the place of this: https://github.com/bombshell-dev/tab/issues/153
 *
 * @param t - The completion root command
 * @param registered - The completion commands registered so far, the completion root first
 * @param commandIndexes - The index in `previousArgs` at which each command of the path was named
 * @param previousArgs - The words before the one being completed
 */
function alignRootShortArity(
  t: RootCommand,
  registered: TabCommand[],
  commandIndexes: number[],
  previousArgs: string[]
): void {
  for (const [position, command] of registered.slice(1).entries()) {
    const commandIndex = commandIndexes[position]
    for (const option of command.options.values()) {
      if (!option.alias) {
        continue
      }
      const short = `-${option.alias}`
      const rootOption = findOption(t, short)
      if (!rootOption || (rootOption.isBoolean ?? false) === (option.isBoolean ?? false)) {
        continue
      }
      const typedBehind = previousArgs.some((arg, index) => index > commandIndex && arg === short)
      if (!typedBehind) {
        continue
      }
      /**
       * NOTE(kazupon): the entry is keyed by the short name as it is typed, which is the first
       * thing `RootCommand#findOption` looks up. The option that owns the letter keeps its own
       * entry, so its long name keeps the arity it was registered with: aligning `-h` for this
       * command must not make `--help` swallow the word after it.
       */
      if (option.isBoolean) {
        t.option(short, rootOption.description ?? '')
      } else {
        t.option(short, rootOption.description ?? '', () => {})
      }
    }
  }
}

/**
 * Make the holder of the `hidden` options agree with a command about what an option of the same name takes.
 *
 * NOTE(kazupon): as {@linkcode alignRootShortArity} says, `@bomb.sh/tab` keeps one arity per option for
 * the whole request. It looks in the registered commands in order, and the holder of the hidden options of
 * the entry comes before the commands of the typed path, so a hidden boolean option would make the value of
 * an option of a command read as a command name. The holder is made to agree for this request, and only for
 * what was typed behind that command.
 *
 * @param holder - The {@linkcode HIDDEN_HOLDER_NAME | holder} of the hidden options
 * @param registered - The completion commands registered so far, the completion root first
 * @param commandIndexes - The index in `previousArgs` at which each command of the path was named
 * @param previousArgs - The words before the one being completed
 */
function alignHiddenArity(
  holder: TabCommand,
  registered: TabCommand[],
  commandIndexes: number[],
  previousArgs: string[]
): void {
  for (const [position, command] of registered.slice(1).entries()) {
    for (const arg of previousArgs.slice(commandIndexes[position] + 1)) {
      const option = arg.startsWith('-') ? findOption(command, arg) : undefined
      const hiddenOption = option && findOption(holder, arg)
      if (!hiddenOption || (hiddenOption.isBoolean ?? false) === (option.isBoolean ?? false)) {
        continue
      }
      // keyed by the word as it is typed, so that the other name of the hidden option keeps its arity
      if (option.isBoolean) {
        holder.option(arg, '')
      } else {
        holder.option(arg, '', () => {})
      }
    }
  }
}

/**
 * Whether the word after an option is its value, as `RootCommand#stripOptions` and
 * `RootCommand#shouldCompleteFlags` decide it: not when the value is inlined, as in `--config=x`,
 * and not when the option is known to take no value.
 *
 * @param t - The completion root command, which holds the options of `hidden` arguments
 * @param commands - The completion commands registered so far, the completion root first
 * @param arg - An option as it was typed, such as `--config`, `-c` or `--config=x`
 * @returns `true` if the option takes the word after it
 */
function takesNextWord(t: RootCommand, commands: TabCommand[], arg: string): boolean {
  return !arg.includes('=') && !isBooleanOption(t, commands, arg)
}

/**
 * Whether an option is known to take no value, as `RootCommand#stripOptions` decides it:
 * the completion root first, then the commands registered so far. An unknown option takes a value.
 *
 * @param t - The completion root command, which holds the options of `hidden` arguments
 * @param commands - The completion commands registered so far, the completion root first
 * @param arg - An option as it was typed, such as `--verbose` or `-v`
 * @returns `true` if the option takes no value
 */
function isBooleanOption(t: RootCommand, commands: TabCommand[], arg: string): boolean {
  for (const command of commands) {
    const option = findOption(command, arg)
    if (option) {
      return option.isBoolean ?? false
    }
  }
  /**
   * NOTE(kazupon): the options of `hidden` arguments live on the holder, which is not one of the
   * commands that are registered along the typed path. `RootCommand#stripOptions` finds them all
   * the same, so this walk has to as well: a hidden boolean option that reads as taking a value
   * swallows the word after it, and the command behind it is never registered (#710).
   */
  const holder = t.commands.get(HIDDEN_HOLDER_NAME)
  const hiddenOption = holder && findOption(holder, arg)
  return hiddenOption ? (hiddenOption.isBoolean ?? false) : false
}

/**
 * The same lookup as `RootCommand#findOption`, which is private.
 *
 * @param command - A completion command to look in
 * @param arg - An option as it was typed, such as `--verbose` or `-v`
 * @returns The option, or `undefined` if the command does not have it
 */
function findOption(command: TabCommand, arg: string): Option | undefined {
  const option = command.options.get(arg) || command.options.get(arg.replace(/^-+/, ''))
  if (option) {
    return option
  }
  for (const [, candidate] of command.options) {
    if (candidate.alias && `-${candidate.alias}` === arg) {
      return candidate
    }
  }
  return undefined
}
