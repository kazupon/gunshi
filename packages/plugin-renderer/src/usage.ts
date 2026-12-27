/**
 * @author kazuya kawaguchi (a.k.a. kazupon)
 * @license MIT
 */

import { ANONYMOUS_COMMAND_NAME } from '@gunshi/plugin'
import {
  ARG_NEGATABLE_PREFIX,
  COMMON_ARGS,
  composeNegatableDescription,
  getPassthrough,
  isDeprecated,
  isWithoutRun,
  resolveExamples as _resolvedExamples,
  makeShortLongOptionPair,
  orderGlobalOptionsLast,
  renderDeprecatedCommands,
  resolveArgKey,
  resolveBuiltInKey,
  resolveDisplayName,
  resolveKey,
  resolveOptionNames
} from '@gunshi/shared'
import { isResolvedFromContext, isResolvedWithoutRun } from './runner.ts'
import { pluginId } from './types.ts'
import { displayWidth, padEndToWidth } from './width.ts'

import type {
  ArgSchema,
  Args,
  Command,
  CommandContext,
  DefaultGunshiParams,
  GunshiParams
} from '@gunshi/plugin'
import type { PluginId, UsageRendererExtension } from './types.ts'

type Extensions = Record<PluginId, UsageRendererExtension>

const COMMON_ARGS_KEYS = Object.keys(COMMON_ARGS)

function isHiddenArg(schema: ArgSchema): boolean {
  return (schema as { hidden?: boolean }).hidden === true || isDeprecated(schema.deprecated)
}

function getVisibleOptionalArgs(args: Args): [string, ArgSchema][] {
  return Object.entries(args).filter(
    ([, schema]) => schema.type !== 'positional' && !isHiddenArg(schema)
  )
}

function getVisiblePositionalArgs(args: Args): [string, ArgSchema][] {
  return Object.entries(args).filter(
    ([, schema]) => schema.type === 'positional' && !isHiddenArg(schema)
  )
}

/**
 * Render the usage.
 *
 * @param ctx - A {@link CommandContext | command context}
 * @returns A rendered usage.
 */
export async function renderUsage<G extends GunshiParams = DefaultGunshiParams>(
  ctx: Readonly<CommandContext<G>>
): Promise<string> {
  const messages: string[] = []

  // render description section (sub command executed only)
  if (ctx.callMode === 'subCommand') {
    /**
     * NOTE(kazupon): the help of a deprecated command, and of a command under a deprecated group, says so after
     * the description, with what to use instead, as the warning does when it runs. The lists leave it out.
     */
    const lines = [await resolveDescription(ctx), ...(await renderDeprecatedCommands(ctx))].filter(
      Boolean
    )
    if (lines.length > 0) {
      messages.push(...lines, '')
    }
  }

  // render usage section
  messages.push(...(await renderUsageSection(ctx)), '')

  /**
   * NOTE(kazupon): the sections after the commands section are rendered before it, as the description of the
   * command is: the section localizes the description of each command that it lists, which loads the resource
   * of that command under its name. A runnable entry is listed as its definition, so its definition would
   * otherwise replace the translations of the command that runs.
   */
  const sections: string[] = []

  // render positional arguments section, with the row of the arguments that a command with `passthrough`
  // passes on, when they have a description
  const passthroughDescription = await resolvePassthroughDescription(ctx)
  if (hasPositionalArgs(ctx.args) || passthroughDescription) {
    sections.push(...(await renderPositionalArgsSection(ctx, passthroughDescription)), '')
  }

  // render optional arguments section
  if (hasOptionalArgs(ctx.args)) {
    sections.push(...(await renderOptionalArgsSection(ctx)), '')
  }

  // render examples section
  const examples = await renderExamplesSection(ctx)
  if (examples.length > 0) {
    sections.push(...examples, '')
  }

  // render commands section
  if (await listsCommands(ctx)) {
    messages.push(...(await renderCommandsSection(ctx)), '')
  }

  return [...messages, ...sections].join('\n')
}

/**
 * Render the positional arguments section
 *
 * @param ctx - A {@link CommandContext | command context}
 * @param passthroughDescription - The description of the arguments that the command passes on, for its row
 * @returns A rendered arguments section
 */
async function renderPositionalArgsSection<
  G extends GunshiParams<{
    args: Args
    extensions: Extensions
  }>
>(ctx: Readonly<CommandContext<G>>, passthroughDescription: string): Promise<string[]> {
  const messages: string[] = []
  messages.push(`${await ctx.extensions[pluginId].text(resolveBuiltInKey('ARGUMENTS'))}:`)
  messages.push(await generatePositionalArgsUsage(ctx, passthroughDescription))
  return messages
}

/**
 * Resolve the description of the arguments that a command with `passthrough` passes on to another program.
 *
 * NOTE(kazupon): the core marks the context of such a command with its `passthrough`, as the context has the
 * arguments that it passes on, and not whether it passes them on. The description is a translation of the key
 * `passthrough` of the command first, as for its description, and then the text of `passthrough`. `true` has no
 * text, so the help shows the arguments in the usage only, unless there is a translation.
 *
 * @param ctx - A {@link CommandContext | command context}
 * @returns The description, or an empty string for a command without `passthrough`, or without a description
 */
async function resolvePassthroughDescription<
  G extends GunshiParams<{
    args: Args
    extensions: Extensions
  }>
>(ctx: Readonly<CommandContext<G>>): Promise<string> {
  const passthrough = getPassthrough(ctx)
  if (passthrough === undefined) {
    return ''
  }
  return (
    (await ctx.extensions[pluginId].text(resolveKey('passthrough', ctx.name))) ||
    (typeof passthrough === 'string' ? passthrough.trim() && passthrough : '')
  )
}

/**
 * Render the optional arguments section
 *
 * @param ctx - A {@link CommandContext | command context}
 * @returns A rendered options section
 */
async function renderOptionalArgsSection<
  G extends GunshiParams<{
    args: Args
    extensions: Extensions
  }>
>(ctx: Readonly<CommandContext<G>>): Promise<string[]> {
  const messages: string[] = []
  messages.push(`${await ctx.extensions[pluginId].text(resolveBuiltInKey('OPTIONS'))}:`)
  messages.push(await generateOptionalArgsUsage(ctx, getOptionalArgsPairs(ctx)))
  return messages
}

/**
 * Render the examples section
 *
 * @param ctx - A {@link CommandContext | command context}
 * @returns A rendered examples section
 */
async function renderExamplesSection<
  G extends GunshiParams<{
    args: Args
    extensions: Extensions
  }>
>(ctx: Readonly<CommandContext<G>>): Promise<string[]> {
  const messages: string[] = []

  const resolvedExamples = await resolveExamples(ctx)
  if (resolvedExamples) {
    /**
     * NOTE(kazupon): an empty line of the examples, such as the one between two examples, is not
     * indented, so that it does not end with spaces (#893). A line is padded only for what follows
     * it, as a row without a description is (#727, #872). The lines are split at a CRLF line break
     * too, so that a blank line of examples written with CRLF is empty as well.
     */
    const examples = resolvedExamples
      .split(/\r?\n/)
      .map((example: string) =>
        example === '' ? example : example.padStart(ctx.env.leftMargin + example.length)
      )
    messages.push(
      `${await ctx.extensions[pluginId].text(resolveBuiltInKey('EXAMPLES'))}:`,
      ...examples
    )
  }

  return messages
}

/**
 * Render the usage section
 *
 * @param ctx - A {@link CommandContext | command context}
 * @returns A rendered usage section
 */
async function renderUsageSection<
  G extends GunshiParams<{
    args: Args
    extensions: Extensions
  }>
>(ctx: Readonly<CommandContext<G>>): Promise<string[]> {
  const messages: string[] = [`${await ctx.extensions[pluginId].text(resolveBuiltInKey('USAGE'))}:`]
  const usageStr = await makeUsageSymbols(ctx)
  messages.push(usageStr.padStart(ctx.env.leftMargin + usageStr.length))
  return messages
}

async function makeUsageSymbols<
  G extends GunshiParams<{
    args: Args
    extensions: Extensions
  }>
>(ctx: Readonly<CommandContext<G>>): Promise<string> {
  const messages = [await resolveEntry(ctx)]
  /**
   * NOTE(kazupon): the usage line of a sub-command names its full path, a group run without a
   * sub-command included: `demo records`, not `demo`, which reads as if the sub-commands of the group
   * were the commands of the CLI. `[COMMANDS]` goes with the commands section (see `listsCommands`).
   */
  if (ctx.callMode === 'subCommand') {
    messages.push(` ${await resolveSubCommand(ctx)}`)
  }
  if (await listsCommands(ctx)) {
    messages.push(` [${await ctx.extensions[pluginId].text(resolveBuiltInKey('COMMANDS'))}]`)
  }
  const optionsSymbols = await generateOptionsSymbols(ctx, ctx.args, ctx.toKebab)
  if (optionsSymbols) {
    messages.push(' ', optionsSymbols)
  }
  const positionalSymbols = generatePositionalSymbols(ctx.args)
  if (positionalSymbols) {
    messages.push(' ', positionalSymbols)
  }
  /**
   * NOTE(kazupon): a command with `passthrough` takes the arguments that it does not declare, to pass them on to
   * another program, after its own: `[ARGUMENTS ...]`, with the heading of the ARGUMENTS section, in the form of
   * a positional argument that takes any number.
   */
  if (getPassthrough(ctx) !== undefined) {
    messages.push(` [${await ctx.extensions[pluginId].text(resolveBuiltInKey('ARGUMENTS'))} ...]`)
  }
  return messages.join('')
}

/**
 * Render the commands section
 *
 * @param ctx - A {@link CommandContext | command context}
 * @returns A rendered commands section
 */
async function renderCommandsSection<
  G extends GunshiParams<{
    args: Args
    extensions: Extensions
  }>
>(ctx: Readonly<CommandContext<G>>): Promise<string[]> {
  const messages: string[] = [
    `${await ctx.extensions[pluginId].text(resolveBuiltInKey('COMMANDS'))}:`
  ]
  const loadedCommands = ((await ctx.extensions?.[pluginId].loadCommands<G>()) || []).filter(
    cmd => !isEntryWithoutRun(ctx, cmd)
  )
  const commandSymbols = await Promise.all(
    loadedCommands.map(async cmd => await makeCommandSymbol(ctx, cmd))
  )
  const symbolMaxLength = Math.max(...commandSymbols.map(symbol => displayWidth(symbol)))
  const descriptions = await Promise.all(
    loadedCommands.map(async cmd => await ctx.extensions[pluginId].localizeCommandDescription(cmd))
  )
  const commandsStr = descriptions.map((desc, index) => {
    const commandStr = commandSymbols[index]
    const command = desc
      ? `${padEndToWidth(commandStr, symbolMaxLength + ctx.env.middleMargin)}${desc}`
      : commandStr
    return `${command.padStart(ctx.env.leftMargin + command.length)}`
  })
  messages.push(
    ...commandsStr,
    '',
    `${await ctx.extensions[pluginId].text(resolveBuiltInKey('FORMORE'))}:`
  )
  /**
   * NOTE(kazupon): the commands are pointed to with one line, a placeholder in place of the name of the
   * command, not with a line for each command of the section above: those lines named the same commands
   * again, and grew with them. The CLI is named the same way the usage line and the entry row of the
   * section above name it, because `CliOptions.name` is optional and the line would otherwise invite the
   * reader to run `undefined <COMMAND> --help`.
   */
  const entry = await resolveEntry(ctx)
  const basePath =
    ctx.commandPath && ctx.commandPath.length > 0 ? `${entry} ${ctx.commandPath.join(' ')}` : entry
  const placeholder = await ctx.extensions[pluginId].text(resolveBuiltInKey('COMMAND'))
  const commandHelp = `${basePath} <${placeholder}> --help`
  messages.push(commandHelp.padStart(ctx.env.leftMargin + commandHelp.length))
  return messages
}

async function makeCommandSymbol<
  G extends GunshiParams<{
    args: Args
    extensions: Extensions
  }>
>(ctx: CommandContext<G>, cmd: Command): Promise<string> {
  /**
   * NOTE(kazupon): the row describes `cmd`, so its symbols come from what `cmd` declares.
   * A lazy command is described by the definition that is given to `lazy`, since the command
   * list does not run the loader.
   */
  const args = cmd.args || {}
  const optionSymbol = await generateOptionsSymbols(ctx, args, cmd.toKebab)
  const positionalSymbol = generatePositionalSymbols(args)
  let commandStr = cmd.entry
    ? cmd.name === undefined || cmd.name === ANONYMOUS_COMMAND_NAME
      ? `[${await resolveEntry(ctx)}]`
      : `[${cmd.name}]`
    : cmd.name || ''
  if (optionSymbol) {
    if (commandStr) {
      commandStr += ' '
    }
    commandStr += `${optionSymbol}`
  }
  if (positionalSymbol) {
    if (commandStr) {
      commandStr += ' '
    }
    commandStr += `${positionalSymbol}`
  }
  return commandStr
}

/**
 * Resolve the entry command name
 *
 * @param ctx - A {@link CommandContext | command context}
 * @returns The entry command name
 */
async function resolveEntry<
  G extends GunshiParams<{
    args: Args
    extensions: Extensions
  }>
>(ctx: CommandContext<G>): Promise<string> {
  return ctx.env.name || (await ctx.extensions[pluginId].text(resolveBuiltInKey('COMMAND')))
}

/**
 * Resolve the sub command name
 *
 * @param ctx - A {@link CommandContext | command context}
 * @returns The sub command name
 */
async function resolveSubCommand<
  G extends GunshiParams<{
    args: Args
    extensions: Extensions
  }>
>(ctx: Readonly<CommandContext<G>>): Promise<string> {
  if (ctx.commandPath && ctx.commandPath.length > 0) {
    return ctx.commandPath.join(' ')
  }
  return ctx.name || (await ctx.extensions[pluginId].text(resolveBuiltInKey('SUBCOMMAND')))
}

/**
 * Resolve the command description
 *
 * @param ctx - A {@link CommandContext | command context}
 * @returns resolved command description
 */
async function resolveDescription<
  G extends GunshiParams<{
    args: Args
    extensions: Extensions
  }>
>(ctx: CommandContext<G>): Promise<string> {
  return (
    (await ctx.extensions[pluginId].text(resolveKey('description', ctx.name))) ||
    ctx.description ||
    ''
  )
}

/**
 * Resolve the command examples
 *
 * @param ctx - A {@link CommandContext | command context}
 * @returns resolved command examples, if not resolved, return empty string
 */
async function resolveExamples<
  G extends GunshiParams<{
    args: Args
    extensions: Extensions
  }>
>(ctx: CommandContext<G>): Promise<string> {
  const ret = await ctx.extensions[pluginId].text(resolveKey('examples', ctx.name))
  if (ret) {
    return ret
  }
  const command = ctx.env.subCommands?.get(ctx.name || '') as Command<G> | undefined
  return await _resolvedExamples(ctx, command?.examples)
}

/**
 * Check if a row of the commands section is an entry command without `run`
 *
 * NOTE(kazupon): the core lists the command itself among its sub-commands, marked with `entry`, for the
 * command that runs when no sub-command is given. A command without `run` runs nothing then, so its row
 * would name a command that does not exist. Each row is checked against its own command, which
 * `loadCommands` records. `loadCommands` does not run the loader of a lazy command, which may return a
 * command without `run` too, so the row that comes from the command of the context, which `loadCommands`
 * records as well, is checked by the mark of the core too, which loaded the command and prints its usage
 * when it runs. The other rows marked with `entry`, such as a command that a plugin adds, even with the same
 * name, are checked against their own commands.
 *
 * @param ctx - A {@link CommandContext | command context}
 * @param cmd - A command from `loadCommands`
 * @returns True if the row is an entry command, and the command has no `run`
 */
function isEntryWithoutRun(ctx: Readonly<CommandContext>, cmd: Command): boolean {
  return (
    cmd.entry === true &&
    (isResolvedWithoutRun(cmd) || (isResolvedFromContext(cmd) && isWithoutRun(ctx)))
  )
}

/**
 * Check if the command has sub commands
 *
 * NOTE(kazupon): the list has the command itself too, unless the command is internal, so it has
 * sub-commands with two or more rows, or with a row that is not an entry: a lone entry is the command
 * itself. The rows of the entry commands without `run` are left out of the section, so it is rendered
 * only when a row is left, and no empty section and no `[COMMANDS]` are rendered.
 *
 * @param ctx - A {@link CommandContext | command context}
 * @returns True if the command has sub commands
 */
async function hasCommands<
  G extends GunshiParams<{
    args: Args
    extensions: Extensions
  }>
>(ctx: CommandContext<G>): Promise<boolean> {
  const loadedCommands = (await ctx.extensions?.[pluginId].loadCommands<G>()) || []
  return (
    (loadedCommands.length > 1 || loadedCommands.some(cmd => !cmd.entry)) &&
    loadedCommands.some(cmd => !isEntryWithoutRun(ctx, cmd))
  )
}

/**
 * Check if the usage lists commands: the commands section, and `[COMMANDS]` in the usage line
 *
 * NOTE(kazupon): the section and `[COMMANDS]` go together, at every level, so that the usage line
 * takes a command whenever the section lists one, and the rows read as the commands that follow the
 * path, not as the commands of the CLI (#870). Where the commands come from does not matter: a command
 * that a plugin adds runs as one that the CLI declares (#768, #869). Both parts ask this one function,
 * so that a change to one of them does not leave the other behind.
 *
 * @param ctx - A {@link CommandContext | command context}
 * @returns True if the usage lists commands
 */
async function listsCommands<
  G extends GunshiParams<{
    args: Args
    extensions: Extensions
  }>
>(ctx: Readonly<CommandContext<G>>): Promise<boolean> {
  return ctx.omitted && (await hasCommands(ctx))
}

/**
 * Check if the command has optional arguments
 *
 * @param args - A {@link Args | command optional arguments}
 * @returns True if the command has options
 */
function hasOptionalArgs(args: Args): boolean {
  return getVisibleOptionalArgs(args).length > 0
}

/**
 * Check if the command has positional arguments
 *
 * @param args - A {@link Args | command positional arguments}
 * @returns True if the command has options
 */
function hasPositionalArgs(args: Args): boolean {
  return getVisiblePositionalArgs(args).length > 0
}

/**
 * Make the symbol of the value that an option takes
 *
 * NOTE(kazupon): the value is in angle brackets whether the option has a default or not, because the
 * value must follow the option whenever the option is given: the default is shown as
 * `(default: VALUE)`. Square brackets would read as a value that may be left out, as in other CLIs.
 * The value is named by the option, not by the `metavar` of the schema: the combinators give every
 * schema a `metavar`, the name of its type such as `string` and `custom`, which would name the values
 * of the options that they build unlike those of the others.
 *
 * @param name - The name of the option
 * @param schema - The {@link ArgSchema | schema} of the option
 * @param toKebab - Whether the name is converted to kebab-case
 * @returns The symbol of the value
 */
function makeValueSymbol(name: string, schema: ArgSchema, toKebab?: boolean): string {
  return `<${resolveDisplayName(name, schema, toKebab)}>`
}

/**
 * Generate options symbols for usage
 *
 * NOTE(kazupon): `[OPTIONS]` stands for the options that may be left out, as in the usage of other CLIs,
 * and each required option is spelled out after it, as a required positional argument is, so that the
 * usage tells what a command needs. An option with a default, and a boolean, is required only when its
 * schema says so. `<OPTIONS>`, which meant that an option had no default, said nothing that the reader
 * could act on: the `--help` and `--version` of the global options have none.
 *
 * @param ctx - A {@link CommandContext | command context}
 * @param args - {@link Args | command arguments}
 * @param toKebab - Whether the names of the options are converted to kebab-case
 * @returns Options symbols for usage
 */
async function generateOptionsSymbols<
  G extends GunshiParams<{
    args: Args
    extensions: Extensions
  }>
>(ctx: CommandContext<G>, args: Args, toKebab?: boolean): Promise<string> {
  const visibleOptionalArgs = getVisibleOptionalArgs(args)
  const symbols: string[] = []
  if (visibleOptionalArgs.some(([, schema]) => !schema.required)) {
    symbols.push(`[${await ctx.extensions[pluginId].text(resolveBuiltInKey('OPTIONS'))}]`)
  }
  for (const [name, schema] of visibleOptionalArgs) {
    if (!schema.required) {
      continue
    }
    const option = `--${resolveDisplayName(name, schema, toKebab)}`
    symbols.push(
      schema.type === 'boolean' ? option : `${option} ${makeValueSymbol(name, schema, toKebab)}`
    )
  }
  return symbols.join(' ')
}

/**
 * Get the visible optional arguments in the order of the options section: the options of the command
 * first, and the global options in effect after them, as the help as JSON lists them too (see
 * {@linkcode orderGlobalOptionsLast})
 *
 * @param ctx - A {@link CommandContext | command context}
 * @returns The visible optional arguments, the options of the command first
 */
function getOrderedOptionalArgs<G extends GunshiParams>(
  ctx: Readonly<CommandContext<G>>
): [string, ArgSchema][] {
  return orderGlobalOptionsLast(getVisibleOptionalArgs(ctx.args), ctx.env.globalOptions)
}

/**
 * Get optional arguments pairs for usage
 *
 * @param ctx - A {@link CommandContext | command context}
 * @returns Options pairs for usage
 */
function getOptionalArgsPairs<G extends GunshiParams>(
  ctx: CommandContext<G>
): Record<string, string> {
  /**
   * NOTE(kazupon): an argument owns the name that it renders under, so the negated form of another
   * option must not be listed under it (#732). The names are compared as they are rendered, because
   * `toKebab` can bring two different keys under one name (#743). A `hidden` argument counts: it is
   * not listed, and neither is a negated form that would take its name.
   */
  const optionNames = resolveOptionNames(ctx.args, ctx.toKebab)

  return getOrderedOptionalArgs(ctx).reduce(
    (acc, [name, schema]) => {
      const displayName = resolveDisplayName(name, schema, ctx.toKebab)
      let key = makeShortLongOptionPair(schema, name, ctx.toKebab)
      if (schema.type !== 'boolean') {
        key = `${key} ${makeValueSymbol(name, schema, ctx.toKebab)}`
      }
      acc[name] = key
      if (schema.type === 'boolean' && schema.negatable && !COMMON_ARGS_KEYS.includes(name)) {
        const negatedName = `${ARG_NEGATABLE_PREFIX}${displayName}`
        if (!optionNames.has(negatedName)) {
          acc[`${ARG_NEGATABLE_PREFIX}${name}`] = `--${negatedName}`
        }
      }
      return acc
    },
    Object.create(null) as Record<string, string>
  )
}

const resolveNegatableKey = (key: string): string => key.slice(ARG_NEGATABLE_PREFIX.length)

/**
 * Check whether a row of the options is the negated form of an option, which has no default: its key
 * is one that no argument answers to, or the key of an argument that is rendered under another name, as
 * `toKebab` of one of the two can make them.
 *
 * @param ctx - A {@link CommandContext | command context}
 * @param key - The key of the row
 * @param value - The option as the row renders it
 * @returns `true` if the row is a negated form
 */
function isNegatedRow<G extends GunshiParams>(
  ctx: Readonly<CommandContext<G>>,
  key: string,
  value: string
): boolean {
  if (!key.startsWith(ARG_NEGATABLE_PREFIX)) {
    return false
  }
  const schema = ctx.args[key]
  return !schema || !value.includes(`--${resolveDisplayName(key, schema, ctx.toKebab)}`)
}

function resolveNegatableType<G extends GunshiParams>(
  key: string,
  ctx: Readonly<CommandContext<G>>
) {
  /**
   * NOTE(kazupon): the key of an argument wins over the option that a negated form negates, and a
   * negated form is a boolean flag whether or not the option it negates can be reached from here.
   */
  return (ctx.args[key] ?? ctx.args[resolveNegatableKey(key)])?.type ?? 'boolean'
}

async function generateDefaultDisplayValue<
  G extends GunshiParams<{
    args: Args
    extensions: Extensions
  }>
>(ctx: Readonly<CommandContext<G>>, schema: ArgSchema): Promise<string> {
  return `${await ctx.extensions[pluginId].text(resolveBuiltInKey('DEFAULT'))}: ${displayValue(schema.default)}`
}

/**
 * Display a value of an argument, such as its default
 *
 * NOTE(kazupon): a value that cannot be seen, such as an empty string, is written as in JSON: `""` and `[]`.
 * Without it, `(default: )` reads as a default that is missing.
 *
 * @param value - The value
 * @returns The text of the value
 */
function displayValue(value: unknown): string {
  const text = String(value)
  return text.trim() === '' ? JSON.stringify(Array.isArray(value) ? value : text) : text
}

async function resolveDisplayValue<
  G extends GunshiParams<{
    args: Args
    extensions: Extensions
  }>
>(ctx: Readonly<CommandContext<G>>, key: string): Promise<string> {
  const schema = ctx.args[key]
  if (
    (schema.type === 'boolean' ||
      schema.type === 'number' ||
      schema.type === 'string' ||
      schema.type === 'custom') &&
    schema.default !== undefined
  ) {
    return `(${await generateDefaultDisplayValue(ctx, schema)})`
  }
  if (schema.type === 'enum') {
    const _default =
      schema.default === undefined ? '' : await generateDefaultDisplayValue(ctx, schema)
    /**
     * NOTE(kazupon): an `enum` argument that has a `parse` function needs no `choices`, as args-tokens
     * resolves its value with the function. There is no list to show then (#800).
     */
    if (!Array.isArray(schema.choices)) {
      return _default ? `(${_default})` : ''
    }
    const choices = `${await ctx.extensions[pluginId].text(resolveBuiltInKey('CHOICES'))}: ${schema.choices.map(displayValue).join(' | ')}`
    return `(${_default ? `${_default}, ${choices}` : choices})`
  }

  return ''
}

/**
 * Generate optional arguments usage
 *
 * @param ctx - A {@link CommandContext | command context}
 * @param optionsPairs - Options pairs for usage
 * @returns Generated options usage
 */
async function generateOptionalArgsUsage<
  G extends GunshiParams<{
    args: Args
    extensions: Extensions
  }>
>(ctx: CommandContext<G>, optionsPairs: Record<string, string>): Promise<string> {
  const optionsPairsEntries = Object.entries(optionsPairs)
  if (optionsPairsEntries.length === 0) {
    return ''
  }

  const optionsMaxLength = Math.max(...optionsPairsEntries.map(([, value]) => displayWidth(value)))

  const optionSchemaMaxLength = ctx.env.usageOptionType
    ? Math.max(...optionsPairsEntries.map(([key]) => displayWidth(resolveNegatableType(key, ctx))))
    : 0

  const usages = await Promise.all(
    optionsPairsEntries.map(async ([key, value]) => {
      let rawDesc = await ctx.extensions[pluginId].text(resolveArgKey(key, ctx.name))
      if (!rawDesc && !ctx.args[key] && key.startsWith(ARG_NEGATABLE_PREFIX)) {
        /**
         * NOTE(kazupon): only a key that no argument answers to may be read as the negated form of
         * another option, and only when that option is there to be negated.
         */
        const name = resolveNegatableKey(key)
        const schema = ctx.args[name]
        if (schema) {
          const optionKey = makeShortLongOptionPair(schema, name, ctx.toKebab)
          rawDesc = composeNegatableDescription(
            await ctx.extensions[pluginId].text(resolveBuiltInKey('NEGATABLE'), {
              option: optionKey
            }),
            optionKey
          )
        }
      }
      const optionsSchema = ctx.env.usageOptionType ? `[${resolveNegatableType(key, ctx)}] ` : ''
      const valueDesc =
        ctx.env.usageOptionValue === false || isNegatedRow(ctx, key, value)
          ? ''
          : await resolveDisplayValue(ctx, key)
      /**
       * NOTE(kazupon): a row is padded only where something follows, so that a row without a description
       * has no trailing spaces (#872), as a row of the commands section has none (#727). The `[]` symbols are
       * padded to align the descriptions after them, and the name is padded to align the rest.
       */
      const typeColumn =
        optionsSchema && (rawDesc || valueDesc)
          ? padEndToWidth(optionsSchema, optionSchemaMaxLength + 3)
          : optionsSchema.trimEnd()
      const desc = `${typeColumn}${rawDesc}`
      const descLength = desc.length + valueDesc.length
      const option = `${descLength > 0 ? padEndToWidth(value, optionsMaxLength + ctx.env.middleMargin) : value}${desc}${valueDesc ? ` ${valueDesc}` : ''}`
      return `${option.padStart(ctx.env.leftMargin + option.length)}`
    })
  )

  return usages.join('\n')
}

function getPositionalArgs(args: Args): [string, ArgSchema][] {
  return getVisiblePositionalArgs(args)
}

async function generatePositionalArgsUsage<
  G extends GunshiParams<{
    args: Args
    extensions: Extensions
  }>
>(ctx: CommandContext<G>, passthroughDescription: string): Promise<string> {
  const rows = await Promise.all(
    getPositionalArgs(ctx.args).map(async ([name]): Promise<[string, string]> => [
      name,
      (await ctx.extensions[pluginId].text(resolveArgKey(name, ctx.name))) ||
        (ctx.args[name] as ArgSchema & { description?: string }).description ||
        ''
    ])
  )
  // the arguments that a command with `passthrough` passes on come after its own, as in the usage
  if (passthroughDescription) {
    rows.push([
      `${await ctx.extensions[pluginId].text(resolveBuiltInKey('ARGUMENTS'))} ...`,
      passthroughDescription
    ])
  }
  if (rows.length === 0) {
    return ''
  }

  const argsMaxLength = Math.max(...rows.map(([name]) => displayWidth(name)))

  const usages = rows.map(([name, desc]) => {
    // a row without a description is not padded, so that it has no trailing spaces (#872)
    const arg = desc ? `${padEndToWidth(name, argsMaxLength + ctx.env.middleMargin)} ${desc}` : name
    return `${arg.padStart(ctx.env.leftMargin + arg.length)}`
  })

  return usages.join('\n')
}

function generatePositionalSymbols(args: Args): string {
  const visiblePositionalArgs = getVisiblePositionalArgs(args)

  return visiblePositionalArgs.length > 0
    ? visiblePositionalArgs
        .map(([name, arg]) => {
          const elements: string[] = []
          if (arg.multiple) {
            if (arg.required) {
              elements.push(`<${name}>`)
            }
            elements.push(`[<${name}> ...]`)
          } else {
            elements.push(isRequiredSinglePositionalArg(arg) ? `<${name}>` : `[<${name}>]`)
          }
          return elements.join(' ')
        })
        .join(' ')
    : ''
}

function isRequiredSinglePositionalArg(arg: ArgSchema): boolean {
  if (arg.required === true) {
    return true
  }
  if (arg.required === false) {
    return false
  }
  return arg.default == null
}
