/**
 * The entry point for Gunshi plugin module.
 *
 * @example
 * ```js
 * import { plugin } from 'gunshi/plugin'
 *
 * export default function yourPlugin() {
 *   return plugin({
 *     id: 'your-plugin-id',
 *     setup: (ctx) => {
 *       // your plugin setup logic here
 *     },
 *   })
 * }
 * ```
 *
 * @module
 */

/**
 * @author kazuya kawaguchi (a.k.a. kazupon)
 * @license MIT
 */

export { ANONYMOUS_COMMAND_NAME, CLI_OPTIONS_DEFAULT } from './constants.ts'
export { createCommandContext } from './context.ts'
export {
  CommandError,
  CommandNotFoundError,
  CommandNotFoundErrorKeys,
  CommandResolutionError,
  CommandResolutionErrorKeys,
  hasPriorityValidationError,
  isArgsValidationError,
  isCommandError,
  isCommandNotFoundError,
  isCommandResolutionError,
  isJsonOutputError,
  JsonOutputError,
  JsonOutputErrorKeys
} from './error.ts'
export { plugin } from './plugin/core.ts'
export { ArgsValidationError, ArgsValidationErrorKeys } from 'args-tokens'

export type { CommandContextParams } from './context.ts'
export type {
  CommandErrorOptions,
  CommandNotFoundErrorCode,
  CommandNotFoundErrorOptions,
  CommandResolutionErrorCode,
  CommandResolutionErrorOptions,
  JsonOutputErrorCode,
  JsonOutputErrorOptions
} from './error.ts'
export type { ArgsValidationErrorCode } from 'args-tokens'
export type { PluginContext } from './plugin/context.ts'
export type {
  OnPluginExtension,
  Plugin,
  PluginDependency,
  PluginExtension,
  PluginFunction,
  PluginOptions,
  PluginWithExtension,
  PluginWithoutExtension
} from './plugin/core.ts'
export type {
  Args,
  ArgSchema,
  ArgToken,
  ArgValues,
  Awaitable,
  Command,
  CommandContext,
  CommandContextCore,
  CommandContextExtension,
  CommandDecorator,
  CommandExamplesFetcher,
  CommandRunner,
  CommandRunnerResult,
  DefaultGunshiParams,
  ExtendContext,
  ExtractArgs,
  ExtractExtensions,
  GunshiParams,
  GunshiParamsConstraint,
  JsonResult,
  LazyCommand,
  MergeGunshiExtensions,
  NormalizeToGunshiParams,
  Prettify,
  RendererDecorator,
  SubCommandable,
  ValidationErrorsDecorator
} from './types.ts'
