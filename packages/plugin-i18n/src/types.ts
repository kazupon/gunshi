/**
 * @author kazuya kawaguchi (a.k.a. kazupon)
 * @license MIT
 */

import type {
  Args,
  Awaitable,
  Command,
  CommandContext,
  DefaultGunshiParams,
  ExtractArgs,
  GunshiParams,
  GunshiParamsConstraint
} from '@gunshi/plugin'
import { ARG_PREFIX, namespacedId, PLUGIN_PREFIX } from '@gunshi/shared'

import type {
  BuiltinResource,
  GenerateNamespacedKey,
  KeyOfArgs,
  RemovedIndex,
  ResolveTranslationKeys
} from '@gunshi/shared'

/**
 * The unique identifier for the i18n plugin.
 */
export const pluginId: GenerateNamespacedKey<'i18n', typeof PLUGIN_PREFIX> = namespacedId('i18n')

/**
 * Type representing the unique identifier for i18n plugin.
 */
export type PluginId = typeof pluginId

/**
 * Extended command context which provides utilities via i18n plugin.
 * These utilities are available via `CommandContext.extensions['g:i18n']`.
 *
 * @typeParam G - Type parameter extending {@linkcode GunshiParams}
 */
export interface I18nExtension<G extends GunshiParams<any> = DefaultGunshiParams> {
  /**
   * Command locale
   */
  locale: Intl.Locale
  /**
   * Translate a message.
   *
   * @typeParam A - The {@linkcode Args} type extracted from G
   * @typeParam C - The command context type (usually `{}`)
   * @typeParam E - The extended resource keys type (usually `{}`)
   *
   * @param key - Translation key
   * @param values - Values to interpolate
   * @returns Translated message, or an empty string (`''`) when the key is not found. A key that starts
   *   with `_:` or `err:` is a built-in key only when the built-in resources have it, and any other key,
   *   such as `_:description` of a command named `_`, is looked up in the resources of the commands
   */
  translate: <
    A extends Args = G['args'],
    C = {}, // for CommandContext
    E extends Record<string, string> = {}, // for extended resources
    K = ResolveTranslationKeys<A, C, E>
  >(
    key: K,
    values?: Record<string, unknown>
  ) => string
  /**
   * Load command resources.
   *
   * @param locale - A locale to load resources for, which can be a POSIX locale, as the `locale` option of the plugin can
   * @param ctx - A {@linkcode CommandContext | command context}
   * @param command - A {@linkcode Command | command} to load resources for
   * @returns Whether the resources were loaded successfully
   */
  loadResource: (
    locale: string | Intl.Locale,
    ctx: CommandContext,
    command: Command
  ) => Promise<boolean>
  /**
   * Register global option resources. The option is described by the text for the locale in use, by the one for
   * `en-US` when there is none, and by its own `description` when there is neither. A translation adapter can look
   * in another locale before `en-US`, such as `fr` for `fr-CA`. The `resource` of a command can give another text
   * for the option, under the key `arg:<option>`. An argument that a command declares under the name of the option
   * keeps its own description, and is translated by the `resource` of the command.
   *
   * @param option - An option name
   * @param resources - A map of resources for different locales
   */
  registerGlobalOptionResources: (option: string, resources: Record<string, string>) => void
}

/**
 * i18n plugin options
 */
export interface I18nPluginOptions {
  /**
   * Locale to use for translations: a BCP 47 language tag, such as `ja-JP`, an `Intl.Locale`, or a POSIX locale,
   * such as `ja_JP.UTF-8` of `LANG`, which is used as the language tag of its language and territory, `ja-JP`.
   * `C`, `POSIX` and an empty string are the default locale, `en-US`
   */
  locale?: string | Intl.Locale
  /**
   * Translation adapter factory
   */
  translationAdapterFactory?: TranslationAdapterFactory
  /**
   * Built-in localizable resources, by locale. The messages that a locale does not have are the ones of `en-US`,
   * and the messages given for `en-US` replace the default ones. An empty message counts as one that is not given
   */
  builtinResources?: Record<string, BuiltinResource>
}

/**
 * Translation adapter factory.
 */
export type TranslationAdapterFactory = (
  options: TranslationAdapterFactoryOptions
) => TranslationAdapter

/**
 * Translation adapter factory options.
 */
export interface TranslationAdapterFactoryOptions {
  /**
   * A locale (BCP 47 language tag).
   */
  locale: string
  /**
   * A fallback locale.
   *
   * @default DEFAULT_LOCALE ('en-US')
   */
  fallbackLocale: string
}

/**
 * Translation adapter.
 *
 * This adapter is used to custom message formatter like {@link https://github.com/intlify/vue-i18n/blob/master/spec/syntax.ebnf | Intlify message format}, {@link https://github.com/tc39/proposal-intl-messageformat | `Intl.MessageFormat` (MF2)}, and etc.
 * This adapter will support localization with your preferred message format.
 */
export interface TranslationAdapter<MessageResource = string> {
  /**
   * Get a resource of locale.
   *
   * @param locale - A Locale at the time of command execution. That is Unicord locale ID (BCP 47)
   * @returns A resource of locale. if resource not found, return `undefined`.
   */
  getResource(locale: string): Record<string, string> | undefined
  /**
   * Set a resource of locale.
   *
   * @param locale - A Locale at the time of command execution. That is Unicord locale ID (BCP 47)
   * @param resource - A resource of locale
   */
  setResource(locale: string, resource: Record<string, string>): void
  /**
   * Get a message of locale.
   *
   * @param locale - A Locale at the time of command execution. That is Unicord locale ID (BCP 47)
   * @param key - A key of message resource
   * @returns A message of locale. if message not found, return `undefined`.
   */
  getMessage(locale: string, key: string): MessageResource | undefined
  /**
   * Translate a message.
   *
   * @param locale - A Locale at the time of command execution. That is Unicord locale ID (BCP 47)
   * @param key - A key of message resource
   * @param values - A values to be resolved in the message
   * @returns A translated message, if message is not translated, return `undefined`.
   */
  translate(locale: string, key: string, values?: Record<string, unknown>): string | undefined
}

/**
 * Command resource type for i18n plugin.
 *
 * @typeParam G - Type parameter extending {@linkcode GunshiParams}
 */
export type CommandResource<G extends GunshiParamsConstraint = DefaultGunshiParams> = {
  /**
   * Command description.
   */
  description: string
} & {
  [
    Arg in GenerateNamespacedKey<KeyOfArgs<RemovedIndex<ExtractArgs<G>>>, typeof ARG_PREFIX>
  ]?: string
} & { [key: string]: string } // Infer the arguments usage, Define the user resources

/**
 * Command resource fetcher.
 *
 * @typeParam G - Type parameter extending {@linkcode GunshiParams}
 *
 * @param locale - A {@link Intl.Locale | locale} at the time of command execution.
 * @returns A fetched {@link CommandResource | command resource}.
 */
export type CommandResourceFetcher<G extends GunshiParamsConstraint = DefaultGunshiParams> = (
  locale: Intl.Locale
) => Awaitable<CommandResource<G>>

/**
 * I18n-aware command interface that extends the base Command with resource support
 *
 * @typeParam G - Type parameter extending {@linkcode GunshiParams}
 */
export interface I18nCommand<
  G extends GunshiParamsConstraint = DefaultGunshiParams
> extends Command<G> {
  /**
   * Command resource fetcher for i18n support.
   * This property is specific to i18n-enabled commands.
   */
  resource?: CommandResourceFetcher<G>
}
