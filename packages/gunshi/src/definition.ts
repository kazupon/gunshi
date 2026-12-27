/**
 * The entry for gunshi command definition.
 *
 * This entry point exports the following APIs and types:
 * - `define`: A function to define a command.
 * - `defineWithTypes`: A function to define a command with specific type parameters.
 * - `lazy`: A function to lazily load a command.
 * - `lazyWithTypes`: A function to lazily load a command with specific type parameters.
 * - `createCommandContext`: A function to create a command context, mainly for testing purposes.
 * - `CommandError` and `isCommandError`: An error for the failures that a command expects, and its guard.
 * - `jsonArgs`: The argument that a command spreads into its `args` to support `--json`.
 * - Some basic type definitions, such as `Command`, `LazyCommand`, etc.
 *
 * @example
 * ```js
 * import { define } from 'gunshi/definition'
 *
 * export default define({
 *   name: 'say',
 *   args: {
 *     say: {
 *       type: 'string',
 *       description: 'say something',
 *       default: 'hello!'
 *     }
 *   },
 *   run: ctx => {
 *     return `You said: ${ctx.values.say}`
 *   }
 * })
 * ```
 *
 * @module
 */

/**
 * @author kazuya kawaguchi (a.k.a. kazupon)
 * @license MIT
 */

import type { ErrorIf, UnknownArgKeys } from './arg-keys.ts'
import type { NoInferParams } from './cli/entry-types.ts'
import type {
  Args,
  Awaitable,
  Command,
  CommandContext,
  CommandLoader,
  CommandRunnerResult,
  DefaultGunshiParams,
  ExtendContext,
  ExtractArgs,
  ExtractExtensions,
  GunshiParamsConstraint,
  LazyCommand,
  NormalizeToGunshiParams,
  Prettify
} from './types.ts'

export { createCommandContext } from './context.ts'
export { CommandError, isCommandError } from './error.ts'
export { jsonArgs } from './json.ts'

export type {
  Args,
  ArgSchema,
  ArgValues,
  Command,
  CommandLoader,
  CommandRunner,
  CommandRunnerResult,
  DefaultGunshiParams,
  ExtendContext,
  GunshiParams,
  JsonResult,
  LazyCommand,
  SubCommandable
} from './types.ts'

export type { CommandContextParams } from './context.ts'
export type { CommandErrorOptions } from './error.ts'

/**
 * The result type of the {@link define} function
 *
 * @internal
 */
type CommandDefinitionResult<
  G extends GunshiParamsConstraint = DefaultGunshiParams,
  C = {}
> = Prettify<Pick<C, keyof C> & Partial<Pick<Command<G>, Exclude<keyof Command<G>, keyof C>>>>

/**
 * The command definition accepted by {@link define} helpers.
 *
 * @internal
 */
type CommandDefinition<
  A extends Args,
  E extends ExtendContext,
  C extends Partial<Command<{ args: A; extensions: E }>>
> = C & Command<{ args: A; extensions: E }> & UnknownKeys<C, Command> & { args?: UnknownArgKeys<A> }

/**
 * The keys of a definition that the shape does not have, mapped to a type that names the key
 *
 * NOTE(kazupon): the helpers infer the definition, so that the keys that it has are not optional in
 * their result. A type parameter that is inferred from an object literal takes in every key of the
 * literal, and TypeScript checks no excess property against it, so a typo such as `subcommands`
 * would type-check and be ignored at run time (#871). A value does not fit the type of such a key,
 * so the error is reported at the key, and names it:
 * `Type 'string' is not assignable to type '{ "'desc' is not a key of a command": never; }'`.
 *
 * - A key is optional here when it is optional in the definition: TypeScript also checks this type
 *   for the definition that the table of `subCommands` expects, where the keys of a lazy command,
 *   such as `commandName`, are optional.
 * - A key whose value is `any`, `null` or `undefined` gets `never`. `any` fits every other type, and
 *   `null` and `undefined` have nothing in common with the type that names the key: TypeScript would
 *   reduce the whole definition to `never`, and report each of its keys. An optional key that is `any`
 *   is still accepted, because an optional `never` is `undefined`.
 * - An index signature gets `never` too, as in `define(table)` of a table of commands. The type that
 *   names the keys would have an index signature as well, which any object literal type fits.
 * - `Shape` is `Command`, and not `Command<G>`, which has the same keys: TypeScript can leave the name
 *   `G` in the type declarations of a package that wraps a helper, where nothing has this name.
 *
 * @internal
 */
type UnknownKeys<D, Shape> = ErrorIf<
  Exclude<keyof D, keyof Shape>,
  {
    [K in keyof D as Exclude<K, keyof Shape>]: [D[K]] extends [null | undefined]
      ? never
      : {} extends Record<K, 1>
        ? never
        : { [M in UnknownKeyMessage<K>]: never }
  }
>

/**
 * The message for a key that a command does not have
 *
 * @internal
 */
type UnknownKeyMessage<K> =
  `'${K extends string | number ? K : 'symbol'}' is not a key of a command`

/**
 * The unknown keys of the arguments of a definition, and `unknown` when there are none
 *
 * NOTE(kazupon): `{ args?: unknown }` is not enough when there are none. TypeScript first looks at a definition without
 * the functions that it reads later, such as `examples: ctx => …`, and this type can be all that it expects then, as in
 * `lazyWithTypes`. `{ name: 'build' }` has nothing in common with `{ args?: unknown }`, and would be an error.
 *
 * @internal
 */
type UnknownArgKeysOf<D extends { args?: unknown }> =
  unknown extends UnknownArgKeys<D['args']> ? unknown : { args?: UnknownArgKeys<D['args']> }

/**
 * The shape of the definition of a lazy command: a command, and the `resource` of the i18n plugin,
 * which `lazy` copies onto the lazy command
 *
 * @internal
 */
type LazyDefinitionShape = Command & { resource?: unknown }

/**
 * A definition of a lazy command without `run`: the `run` that a definition has is mapped to `never`
 *
 * NOTE(kazupon): a lazy command takes `run` from its loader, and never from its definition (#881): the
 * runner is what the loader loads when the command runs. A `run` in the definition would be dropped, or
 * fail as a command without `run`, so it is reported at the key. A `run` that is optional in the type
 * is not, because `define` without `run`, the definition of the guide, returns a command whose `run`
 * is optional, and so does a value of the `Command` type.
 *
 * So the constraint of a definition with `args` has no `run` either. A function that takes `ctx`, such
 * as `run: ctx => …`, makes TypeScript use the constraint as the type of the definition, and an optional
 * `run` there would hide the `run` of the definition.
 *
 * @internal
 */
type WithoutRun<D> = ErrorIf<D extends { run: unknown } ? 'run' : never, { run: never }>

/**
 * Define a {@link Command | command}.
 *
 * @example
 * ```ts
 * const command = define({
 *   name: 'test',
 *   description: 'A test command',
 *   args: {
 *     debug: {
 *       type: 'boolean',
 *       description: 'Enable debug mode',
 *       default: false
 *     }
 *   },
 *   run: ctx => {
 *     if (ctx.values.debug) {
 *       console.debug('Debug mode is enabled');
 *     }
 *   }
 * })
 * ```
 *
 * @typeParam G - A {@link GunshiParamsConstraint} type
 * @typeParam A - An {@link Args} type extracted from {@link GunshiParamsConstraint}
 * @typeParam C - A {@link Command} type inferred from {@link GunshiParamsConstraint}
 *
 * @param definition - A {@link Command | command} definition
 * @returns A defined {@link Command | command}
 */
export function define<
  G extends GunshiParamsConstraint = DefaultGunshiParams,
  A extends Args = ExtractArgs<G>,
  C extends Partial<Command<{ args: A; extensions: ExtractExtensions<G> }>> = {}
>(definition: CommandDefinition<A, ExtractExtensions<G>, C>): CommandDefinitionResult<G, C>

/**
 * Define a {@link Command | command}.
 *
 * @typeParam G - A {@link GunshiParamsConstraint} type
 *
 * @param definition - A {@link Command | command} definition
 * @returns A defined {@link Command | command}
 */
export function define(definition: any): any {
  return definition
}

/**
 * Return type for defineWithTypes
 *
 * NOTE(kazupon): the entries export it for the packages that export such a function with their type declarations:
 * TypeScript writes this name in them. Without the name it writes the type out, and fails on a type in it that only the
 * files of this package share, such as `UnknownArgKeys`.
 *
 * @typeParam DefaultExtensions - The {@link ExtendContext} type extracted from G
 *
 * @internal
 */
export type DefineWithTypesReturn<
  DefaultExtensions extends ExtendContext,
  DefaultArgs extends Args
> = <
  A extends DefaultArgs = DefaultArgs,
  C extends Partial<Command<{ args: A; extensions: DefaultExtensions }>> = {}
>(
  definition: CommandDefinition<A, DefaultExtensions, C>
) => CommandDefinitionResult<{ args: A; extensions: DefaultExtensions }, C>

/**
 * Define a {@link Command | command} with types
 *
 * This helper function allows specifying the type parameter of {@link GunshiParamsConstraint}
 * while inferring the {@link Args} type from the definition.
 *
 * @example
 * ```ts
 * // Define a command with specific extensions type
 * type MyExtensions = { logger: { log: (message: string) => void } }
 *
 * const command = defineWithTypes<{ extensions: MyExtensions }>()({
 *   name: 'greet',
 *   args: {
 *     name: { type: 'string' }
 *   },
 *   run: ctx => {
 *     // ctx.values is inferred as { name?: string }
 *     // ctx.extensions is MyExtensions
 *   }
 * })
 * ```
 *
 * @typeParam G - A {@link GunshiParamsConstraint} type
 *
 * @returns A function that takes a command definition via {@link define}
 *
 * @since v0.27.0
 */
export function defineWithTypes<G extends GunshiParamsConstraint>(): DefineWithTypesReturn<
  ExtractExtensions<G>,
  ExtractArgs<G>
> {
  // Extract extensions from G, with proper defaults
  type DefaultExtensions = ExtractExtensions<G>
  type DefaultArgs = ExtractArgs<G>

  return <
    A extends DefaultArgs = DefaultArgs,
    C extends Partial<Command<{ args: A; extensions: DefaultExtensions }>> = {}
  >(
    definition: CommandDefinition<A, DefaultExtensions, C>
  ): CommandDefinitionResult<{ args: A; extensions: DefaultExtensions }, C> => {
    return define(definition) as CommandDefinitionResult<
      { args: A; extensions: DefaultExtensions },
      C
    >
  }
}

/**
 * The `ctx` of a command that a loader returns, for a definition with `args`
 *
 * NOTE(kazupon): TypeScript reads a loader without parameters before it infers the definition, when the arguments are
 * `never`. In `() => import('./build.ts').then(m => m.run)`, what `lazy` expects then gets into the type of the loader,
 * and the next overload would infer `never` from it, and reject the loader (#1050). It infers nothing from `any`. Nor
 * does `lazy` infer the definition from the type that its result is assigned to, as in `const build: LazyCommand = …`.
 *
 * @internal
 */
type LoadedContext<G extends GunshiParamsConstraint> = [ExtractArgs<G>] extends [never]
  ? any
  : Readonly<CommandContext<G>>

/**
 * A command runner that a loader returns. See {@linkcode LoadedContext}.
 *
 * @internal
 */
type LoadedRunner<G extends GunshiParamsConstraint> = (ctx: LoadedContext<G>) => CommandRunnerResult

/**
 * A command that a loader returns: {@linkcode Command} with `args` and the functions that take `ctx` typed as
 * {@linkcode LoadedContext} is
 *
 * @internal
 */
type LoadedCommand<G extends GunshiParamsConstraint> = Omit<
  Command<G>,
  'args' | 'examples' | 'rendering' | 'run'
> & {
  /** see {@link Command.args} */
  args?: [ExtractArgs<G>] extends [never] ? any : ExtractArgs<G>
  /** see {@link Command.examples} */
  examples?: string | ((ctx: LoadedContext<G>) => Awaitable<string>)
  /** see {@link Command.rendering} */
  rendering?: {
    header?: ((ctx: LoadedContext<G>) => Promise<string>) | null
    usage?: ((ctx: LoadedContext<G>) => Promise<string>) | null
    validationErrors?: ((ctx: LoadedContext<G>, error: AggregateError) => Promise<string>) | null
  }
  /** see {@link Command.run} */
  run?: LoadedRunner<G>
}

/**
 * Define a {@link LazyCommand | lazy command}.
 *
 * @example
 * ```ts
 * // load command with dynamic importing
 * const test = lazy(() => import('./commands/test.js').then(m => m.default))
 * ```
 *
 * @typeParam A - An {@link Args} type
 *
 * @param loader - A {@link CommandLoader | command loader}
 * @returns A {@link LazyCommand | lazy command} with loader
 */
export function lazy<A extends Args>(
  loader: CommandLoader<{ args: A; extensions: {} }>
): LazyCommand<{ args: A; extensions: {} }, {}>

/**
 * Define a {@link LazyCommand | lazy command} with definition.
 *
 * @example
 * ```ts
 * // define command without command runner
 * const testDefinition = define({
 *   name: 'test',
 *   description: 'Test command',
 *   args: {
 *     debug: {
 *       type: 'boolean',
 *       description: 'Enable debug mode',
 *       default: false
 *     }
 *   },
 * })
 *
 * // define load command with command runner and defined command
 * const test = lazy((): CommandRunner<{ args: typeof testDefinition.args; extensions: {} }> => {
 *   return ctx => {
 *     if (ctx.values.debug) {
 *       console.debug('Debug mode is enabled');
 *     }
 *   }
 * }, testDefinition)
 * ```
 *
 * @typeParam D - A partial {@link Command} definition type with required `args`
 *
 * @param loader - A {@link CommandLoader | command loader} function that returns a command definition
 * @param definition - A {@link Command | command} definition without `run`, which the loader returns.
 *   Its `name` may be omitted, including when the lazy command is used as the CLI entry command.
 * @returns A {@link LazyCommand | lazy command} that can be executed later
 */
export function lazy<
  D extends { args: Args } & Omit<Partial<Command<{ args: D['args']; extensions: {} }>>, 'run'>
>(
  loader: () => Awaitable<
    | LoadedCommand<{ args: D['args']; extensions: {} }>
    | LoadedRunner<{ args: D['args']; extensions: {} }>
  >,
  definition: D & UnknownKeys<D, LazyDefinitionShape> & UnknownArgKeysOf<D> & WithoutRun<D>
): LazyCommand<{ args: D['args']; extensions: {} }, NoInferParams<D>>

/**
 * Define a {@link LazyCommand | lazy command} with explicit Gunshi parameters and optional definition.
 *
 * @typeParam G - A {@link GunshiParamsConstraint}
 * @typeParam D - A partial {@link Command} definition type
 *
 * @param loader - A {@link CommandLoader | command loader} function that returns a command definition
 * @param definition - An optional {@link Command | command} definition without `run`, which the loader
 *   returns. Its `name` may be omitted, including when the lazy command is used as the CLI entry command.
 * @returns A {@link LazyCommand | lazy command} that can be executed later
 */
export function lazy<
  G extends GunshiParamsConstraint = DefaultGunshiParams,
  D extends Partial<Command<G>> = Omit<Partial<Command<G>>, 'run'>
>(
  loader: CommandLoader<G>,
  definition?: D & UnknownKeys<D, LazyDefinitionShape> & UnknownArgKeysOf<D> & WithoutRun<D>
): LazyCommand<G, D>

/**
 * Define a {@link LazyCommand | lazy command} with or without definition.
 *
 * @param loader - A {@link CommandLoader | command loader} function that returns a command definition
 * @param definition - An optional {@link Command | command} definition without `run`, which the loader
 *   returns. Its `name` may be omitted, including when the lazy command is used as the CLI entry command.
 * @returns A {@link LazyCommand | lazy command} that can be executed later
 */
export function lazy<G extends GunshiParamsConstraint = DefaultGunshiParams>(
  loader: CommandLoader<G>,
  definition?: Partial<Command<G>>
): LazyCommand<G, any> {
  let lazyCommand = loader as LazyCommand<G, any>

  // Definition metadata and marker properties are copied onto the loader below.
  // Preserve its identity whenever the function object can be extended, and use
  // a delegating wrapper when the loader cannot be modified.
  if (definition != null && 'commandName' in lazyCommand) {
    // NOTE(kazupon): the loader is already a lazy command, as when one loader serves a command and its
    // old name. The wrapper keeps the two commands apart, and takes nothing from the other definition.
    lazyCommand = delegateTo(loader)
  } else if (
    (definition != null || !('commandName' in lazyCommand)) &&
    !Object.isExtensible(lazyCommand)
  ) {
    lazyCommand = Object.assign(delegateTo(loader), loader)
  }

  if (definition == null && !('commandName' in lazyCommand)) {
    lazyCommand.commandName = undefined
  }

  if (definition != null) {
    // copy existing properties
    lazyCommand.commandName = definition.name
    lazyCommand.description = definition.description
    lazyCommand.args = definition.args
    lazyCommand.examples = definition.examples
    lazyCommand.internal = definition.internal
    lazyCommand.aliases = definition.aliases
    lazyCommand.deprecated = definition.deprecated
    lazyCommand.passthrough = definition.passthrough
    lazyCommand.entry = definition.entry
    lazyCommand.toKebab = definition.toKebab
    lazyCommand.rendering = definition.rendering
    if (definition.subCommands) {
      lazyCommand.subCommands = definition.subCommands
    }
    // resource property is now provided by plugin-i18n
    if ('resource' in definition) {
      lazyCommand.resource = definition.resource
    }
  }

  return lazyCommand
}

/**
 * Create a function that calls a loader, under the name of the loader: a lazy command without a name
 * in its definition is named after its function.
 *
 * @param loader - A {@link CommandLoader | command loader} function
 * @returns A function that calls the loader
 */
function delegateTo<G extends GunshiParamsConstraint>(
  loader: CommandLoader<G>
): LazyCommand<G, any> {
  const delegate = () => loader()
  Object.defineProperty(delegate, 'name', { value: loader.name, configurable: true })
  return delegate as LazyCommand<G, any>
}

/**
 * Return type for lazyWithTypes. The entries export it as they do {@link DefineWithTypesReturn}.
 *
 * @typeParam FullG - The normalized {@link GunshiParamsConstraint} type
 *
 * @internal
 */
export type LazyWithTypesReturn<FullG extends GunshiParamsConstraint> = <
  D extends Partial<Command<FullG>> = {}
>(
  loader: CommandLoader<FullG>,
  definition?: D & UnknownKeys<D, LazyDefinitionShape> & UnknownArgKeysOf<D> & WithoutRun<D>
) => LazyCommand<FullG, D>

/**
 * Define a {@link LazyCommand | lazy command} with specific type parameters.
 *
 * This helper function allows specifying the type parameter of {@link GunshiParamsConstraint}.
 * The {@link Args} type is not inferred from the definition: specify it too, to type the values.
 *
 * @example
 * ```ts
 * type MyExtensions = { logger: { log: (message: string) => void } }
 *
 * const command = lazyWithTypes<{ extensions: MyExtensions }>()(
 *   () => {
 *     return ctx => {
 *       // Command runner implementation
 *       ctx.extensions.logger?.log('Command executed')
 *     }
 *   },
 *   {
 *     name: 'lazy-command',
 *     args: {
 *       opt: {
 *         type: 'string',
 *         description: 'An optional string argument',
 *         required: false
 *       }
 *     }
 *   }
 * )
 * ```
 *
 * @typeParam G - A {@link GunshiParamsConstraint} type
 *
 * @returns A function that takes a lazy command definition via {@link lazy}
 *
 * @since v0.27.0
 */
export function lazyWithTypes<G extends GunshiParamsConstraint>(): LazyWithTypesReturn<
  NormalizeToGunshiParams<G>
> {
  // Helper type to normalize G to a full GunshiParams type
  type FullGunshiParams = NormalizeToGunshiParams<G>

  return ((
    loader: CommandLoader<FullGunshiParams>,
    definition?: Partial<Command<FullGunshiParams>>
  ) => lazy(loader as any, definition as any)) as LazyWithTypesReturn<FullGunshiParams>
}
