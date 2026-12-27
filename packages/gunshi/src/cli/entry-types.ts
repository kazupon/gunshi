/**
 * @author kazuya kawaguchi (a.k.a. kazupon)
 * @license MIT
 */

import type { Args, Awaitable, CommandRunner, JsonResult, SubCommandable } from '../types.ts'

/**
 * `G`, which a call does not infer from: an indexed access that waits for `G`, as `NoInfer` of TypeScript 5.4 does
 *
 * NOTE(kazupon): it is not `NoInfer`, which stays around a union. The type of `ctx.values` and the check of the keys of
 * an argument take the members of a union one by one, and would not see them.
 *
 * @typeParam G - A type parameter
 *
 * @internal
 */
export type NoInferParams<G> = [G][G extends unknown ? 0 : never]

/**
 * The parameters of the entry command of `cli()`: its arguments, and no extensions (#931)
 *
 * NOTE(kazupon): the first overload of `cli()` infers `A` from the `args` of the command only. The rest of it, also the
 * check of the keys of an argument, takes `NoInferParams<A>`. Each part is there for a way to write the call:
 *
 * - `A` is the only type parameter. With another one that defaults to this type, `ctx` is `unknown` in a function that
 *   wraps `run` or a hook, such as `run: withErrors(ctx => …)`.
 * - These parameters have a name, and the type of the command has none. Otherwise, a `define()` written in the call is
 *   not inferred on its own (#452).
 * - `NoInferParams` is at the type argument, and not in this type. Otherwise, a function typed with the `ctx` of another
 *   call of `cli()` gives `A`.
 * - The command has no `args` but `A` (`Omit`). With the ones of `Command` too, `args: { ...args, ...common }` in a
 *   function with type parameters does not fit, and TypeScript takes the next overload, which types the values as the
 *   ones of any arguments.
 *
 * @typeParam A - The type of the arguments of the entry command
 *
 * @internal
 */
export type EntryParams<A extends Args> = {
  /**
   * The arguments of the entry command.
   */
  args: A
  /**
   * The extensions of the command context, which the entry command does not have.
   */
  extensions: {}
}

/**
 * A command that the other overloads of `cli()` do not take, such as a command of another copy of the types of gunshi:
 * its arguments are `Args`, and its runner returns what a runner returns
 *
 * NOTE(kazupon): `gunshi` and `@gunshi/definition` bundle their own copies of the types. A command of `define()` types
 * its `run` with the context of its arguments, and the keys that the definition does not write with the default
 * parameters. Within one copy, TypeScript compares them by the variance of `CommandContext`, and the command fits;
 * across the copies, TypeScript compares the structures, and the command fits no other overload. So the runner takes
 * any arguments here. The arguments are `Args`, and the runner returns what a runner returns, so that an object written
 * in the call with an argument that is not valid, such as `type: 'numbr'`, is a type error, rather than taken with a
 * `ctx` of `any` (#931).
 *
 * @internal
 */
export type EntryCommandable = Omit<SubCommandable, 'args' | 'run'> & {
  args?: Args
  run?: (...args: any[]) => Awaitable<string | void | JsonResult>
}

/**
 * The entry that the last overload of `cli()` takes: an {@link EntryCommandable}, or a runner that the other overloads
 * do not take, such as one that a condition chooses instead of such a command
 *
 * NOTE(kazupon): the runner has the keys of a command too, all of them optional. So the entry of
 * `Parameters<typeof cli>` has them, and the error of a misspelled key of a command still names the key that is meant.
 *
 * @internal
 */
export type CliEntry = EntryCommandable | (EntryCommandable & CommandRunner<any>)
