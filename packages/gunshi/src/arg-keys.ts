/**
 * @author kazuya kawaguchi (a.k.a. kazupon)
 * @license MIT
 */

import type { ArgSchema } from './types.ts'

/**
 * `Errors` when a definition has `Keys`, the keys that are wrong in it, and `unknown` when it has none
 *
 * NOTE(kazupon): it is written so for two checks of TypeScript.
 *
 * - Without `Keys` it is `unknown`, and not a mapped type without keys, as `Errors` would be. An intersection with
 *   such a type turns off the check that reports a value that has nothing in common with a command, such as
 *   `define('build')`.
 * - `Errors` is the true branch. In a function with type parameters, such as
 *   `<C extends Command>(command: C) => define(command)`, the keys are not known yet, and TypeScript asks the value to
 *   fit both branches. It leaves out the true branch when a type that fits any other type, `never` too, does not take
 *   it: such a type has no `Keys` here, so the value does not have to fit `Errors` (#1055).
 *
 * @internal
 */
export type ErrorIf<Keys, Errors> = ([Keys] extends [never] ? false : true) extends true
  ? Errors
  : unknown

/**
 * The keys that people write in an argument, from another library or by a typo, with the key of Gunshi to use
 * instead
 *
 * NOTE(kazupon): keep it short. A key is here when people write it, as the apps that use Gunshi did with `alias`
 * and `array` (#930). The i18n plugin keeps a copy of it (`packages/plugin-i18n/src/helpers.ts`): change both.
 *
 * @internal
 */
type ArgKeyHints = {
  alias: 'short'
  array: 'multiple'
  desc: 'description'
  require: 'required'
}

/**
 * The message for a key that an argument does not have, with the key to use instead when {@link ArgKeyHints} has
 * one
 *
 * @internal
 */
type UnknownArgKeyMessage<P extends string> =
  `'${P}' is not a key of an argument${P extends keyof ArgKeyHints ? `: use '${ArgKeyHints[P]}'` : ''}`

/**
 * The keys of all the members of a union of schemas, such as a schema typed as
 * `{ type: 'string'; require: true } | { type: 'number' }`: `keyof` of a union has only the keys that every member
 * has. A schema typed as `any` has none, because its keys are not known.
 *
 * @internal
 */
type KeysOfEach<S> = 0 extends 1 & S ? never : S extends unknown ? keyof S : never

/**
 * The keys of a schema that {@link ArgSchema} does not have. The marks of Gunshi, such as the one of `jsonArgs`, are
 * keys that start with `~gunshi.`.
 *
 * NOTE(kazupon): they are strings here, and not `P & string` in the message: TypeScript writes that as `P` in the type
 * declarations of a package that wraps `define`, and `P` alone does not fit a message there.
 *
 * @internal
 */
type ExtraArgKeys<S> = Exclude<KeysOfEach<S> & string, keyof ArgSchema | `~gunshi.${string}`>

/**
 * The value of a key in the members of a union of schemas that have it: see {@link KeysOfEach}. It is `unknown` for
 * an index signature, such as the one of `{ type: 'string'; [key: string]: any }`, which names no key.
 *
 * @internal
 */
type ValueOfEach<S, P extends string> =
  {} extends Record<P, 1> ? unknown : S extends unknown ? (P extends keyof S ? S[P] : never) : never

/**
 * The keys of each argument that {@link ArgSchema} does not have, mapped to a type that names the key
 *
 * NOTE(kazupon): the definition helpers infer the arguments, so a key that an argument does not have, such as
 * `positional: true` or a misspelled `require`, would type-check and be ignored at run time (#930). A value does not
 * fit the type, so the error is reported at the key, and says which key an argument does not have, and the key to
 * use instead for the keys of {@link ArgKeyHints}:
 * `Type 'true' is not assignable to type 'boolean & { "'require' is not a key of an argument: use 'required'": never; }'`.
 *
 * A key whose value is `any`, `null` or `undefined` gets `never`, as such a key of a command does: see `UnknownKeys` of
 * `gunshi/definition`.
 *
 * @internal
 */
export type UnknownArgKeys<A> = ErrorIf<
  A extends unknown ? { [K in keyof A]: ExtraArgKeys<A[K]> }[keyof A] : never,
  {
    [K in keyof A]: {
      [P in ExtraArgKeys<A[K]>]: [ValueOfEach<A[K], P>] extends [null | undefined]
        ? never
        : { [M in UnknownArgKeyMessage<P>]: never }
    }
  }
>
