/**
 * The entry point of i18n plugin
 *
 * @example
 * ```js
 * import i18n from '@gunshi/plugin-i18n'
 * import { cli } from 'gunshi'
 *
 * const entry = (ctx) => {
 *   // ...
 * }
 *
 *
 * await cli(process.argv.slice(2), entry, {
 *   // ...
 *
 *   plugins: [
 *     i18n({
 *       locale: 'ja-JP', // specify the locale you want to use
 *       translationAdapterFactory: createTranslationAdapter, // optional, use default adapter
 *     })
 *   ],
 *
 *   // ...
 * })
 * ```
 *
 * @module
 */

/**
 * @author kazuya kawaguchi (a.k.a. kazupon)
 * @license MIT
 */

import { plugin } from '@gunshi/plugin'
import {
  ARG_PREFIX_AND_KEY_SEPARATOR,
  BUILD_IN_PREFIX_AND_KEY_SEPARATOR,
  COMMON_ARGS,
  DefaultResource,
  ERROR_PREFIX_AND_KEY_SEPARATOR,
  formatResource,
  isJsonArg,
  namespacedId,
  resolveArgKey,
  resolveBuiltInKey,
  resolveExamples,
  resolveKey
} from '@gunshi/shared'
import { createTranslationAdapter } from './translation.ts'
import { pluginId as id } from './types.ts'

import type {
  Command,
  CommandContext,
  DefaultGunshiParams,
  GunshiParamsConstraint,
  LazyCommand,
  PluginWithExtension
} from '@gunshi/plugin'
import type { BuiltinResource, CommandArgKeys, CommandBuiltinKeys } from '@gunshi/shared'
import type { CommandResource, I18nCommand, I18nExtension, I18nPluginOptions } from './types.ts'

export { resolveArgKey, resolveBuiltInKey, resolveKey } from '@gunshi/shared'
export * from './helpers.ts'
export * from './translation.ts'
export * from './types.ts'

/**
 * The default locale string, which format is BCP 47 language tag.
 */
export const DEFAULT_LOCALE = 'en-US'

/**
 * i18n plugin
 *
 * @param options - An {@linkcode I18nPluginOptions | I18n plugin options}
 * @returns A defined plugin as i18n
 */
export default function i18n(
  options: I18nPluginOptions = {}
): PluginWithExtension<I18nExtension<DefaultGunshiParams>> {
  // extract locale configuration from options
  const locale = toLocale(options.locale)
  const localeStr = toLocaleString(locale)

  const builtinResources =
    options.builtinResources || (Object.create(null) as Record<string, BuiltinResource>)

  // create translation adapter
  const translationAdapterFactory = options.translationAdapterFactory || createTranslationAdapter
  const adapter = translationAdapterFactory({
    locale: localeStr,
    fallbackLocale: DEFAULT_LOCALE
  })

  // store built-in locale resources
  const localeBuiltinResources: Map<string, Record<string, string>> = new Map()

  // store the command resources handed to the adapter, so that they can be merged in place
  const loadedCommandResources: Map<string, Record<string, string>> = new Map()

  // built-in global options
  const builtinGlobalOptions = Object.keys(COMMON_ARGS)

  // store global option resources
  const globalOptionResources: Map<string, Record<string, string>> = new Map()

  return plugin({
    id,
    name: 'internationalization',
    dependencies: [{ id: namespacedId('global'), optional: true }] as const,

    extension: (ctx, cmd) => {
      // the arguments of the running command, also the ones that only the loader of a lazy command returns
      const ownArgKeys = new Set(
        Object.keys(cmd.args || {}).map(name => resolveArgKey(name, ctx.name))
      )
      // the locale and the key of each text in the resources of the commands
      const commandTexts = new Set<string>()

      function registerGlobalOptionResources(
        option: string,
        resources: Record<string, string>
      ): void {
        if (globalOptionResources.has(option)) {
          return
        }

        globalOptionResources.set(option, resources)

        /**
         * NOTE(kazupon):
         * When registering global option resources, we need to set them to the adapter
         * to make sure they are available for translation immediately.
         */
        const globalOptionKey = resolveArgKey(option, ctx.name)
        if (!builtinGlobalOptions.includes(option) && !ownArgKeys.has(globalOptionKey)) {
          const description = ctx.args[option]?.description
          for (const resourceLocaleKey of new Set([localeStr, ...Object.keys(resources)])) {
            const message = adapter.getMessage(resourceLocaleKey, globalOptionKey)
            // the description of the option, which this plugin sets for the default locale, is no translation,
            // but the same text in the resource of the command is one
            const translated =
              message &&
              (message !== description ||
                commandTexts.has(`${resourceLocaleKey}/${globalOptionKey}`))
            // an empty text or that description hides the text that the adapter falls back to
            const text =
              resources[resourceLocaleKey] ||
              (message == null ? undefined : resources[DEFAULT_LOCALE])
            if (text && !translated) {
              // set in a copy, for the custom adapters that `loadResource()` copies the resource for
              adapter.setResource(
                resourceLocaleKey,
                Object.assign(
                  Object.create(null) as Record<string, string>,
                  adapter.getResource(resourceLocaleKey),
                  { [globalOptionKey]: text }
                )
              )
            }
          }
        }
      }

      // define translate function
      function translate<
        T extends string = CommandBuiltinKeys,
        O = CommandArgKeys<DefaultGunshiParams['args']>,
        K = CommandBuiltinKeys | O | T
      >(
        key: K,
        values: Record<string, unknown> = Object.create(null) as Record<string, unknown>
      ): string {
        const strKey = key as string
        const resource = localeBuiltinResources.get(localeStr)
        const defaultResource = localeBuiltinResources.get(DEFAULT_LOCALE)!
        if (isBuiltinResourceKey(strKey, resource, defaultResource)) {
          // handle built-in keys
          return formatResource(resource?.[strKey] ?? defaultResource[strKey], values) || strKey
        } else {
          // handle command-specific keys
          return (
            adapter.translate(localeStr, strKey, values) ??
            // for an adapter that falls back to no other locale
            adapter.translate(DEFAULT_LOCALE, strKey, values) ??
            ''
          )
        }
      }

      // define setResource function
      function setResource(locale: string | Intl.Locale, resource: BuiltinResource): void {
        const targetLocale = toLocale(locale)
        const targetLocaleStr = toLocaleString(targetLocale)
        // the messages that are set already stay, and the resource gives the ones that are missing
        localeBuiltinResources.set(
          targetLocaleStr,
          Object.assign(
            mapResourceWithBuiltinKey(resource),
            localeBuiltinResources.get(targetLocaleStr)
          )
        )
      }

      // install built-in locale resources
      for (const [locale, resource] of Object.entries(builtinResources)) {
        setResource(locale, resource)
      }

      // set default locale resources, after the ones that the user gives for the default locale
      setResource(DEFAULT_LOCALE, DefaultResource as BuiltinResource)

      // setup built-in global option resources
      for (const globalOption of builtinGlobalOptions) {
        const resources: Record<string, string> = {}
        for (const [locale, resource] of localeBuiltinResources) {
          resources[locale] = resource[resolveBuiltInKey(globalOption)]
        }
        registerGlobalOptionResources(globalOption, resources)
      }

      // define loadResource function
      async function loadResource(
        locale: string | Intl.Locale,
        ctx: CommandContext,
        cmd: Command
      ): Promise<boolean> {
        let loaded = false

        /**
         * NOTE(kazupon): the resources are keyed by the language tag of the locale, since `translate()` looks
         * them up by that of the locale of the plugin. Both `ja_JP.UTF-8` and `ja-jp` load the resources of `ja-JP`.
         */
        const targetLocale = toLocale(locale)
        const originalResource = await loadCommandResource(targetLocale, cmd)
        if (originalResource) {
          loaded = true
        }

        const localeStr = toLocaleString(targetLocale)
        const resource = originalResource
          ? await normalizeResource(originalResource, ctx)
          : (Object.create(null) as Record<string, string>)
        for (const key of Object.keys(resource).filter(key => resource[key])) {
          commandTexts.add(`${localeStr}/${key}`)
        }
        /**
         * NOTE(kazupon): the `json` argument of `jsonArgs` is described by the built-in resources, as the
         * global options are, unless the app describes it: in the argument, in the resource of the command
         * or in the adapter. The default message is the description of the argument already.
         */
        if (isJsonArg(ctx.args.json) && ctx.args.json.description === DefaultResource.json) {
          const jsonKey = resolveArgKey('json', ctx.name)
          const builtinKey = resolveBuiltInKey('json')
          const message = [
            adapter.getMessage(localeStr, jsonKey),
            localeBuiltinResources.get(localeStr)?.[builtinKey] ??
              localeBuiltinResources.get(DEFAULT_LOCALE)?.[builtinKey]
          ].find(text => text && text !== DefaultResource.json)
          if (message) {
            resource[jsonKey] ??= message
          }
        }
        for (const [globalOption, optionResource] of globalOptionResources) {
          const globalOptionKey = resolveArgKey(globalOption, ctx.name)
          // without a text for the locale, nor for the default one, the option describes itself
          const message = optionResource[localeStr] || optionResource[DEFAULT_LOCALE]
          // an argument that the command declares under the name of the global option describes itself
          if (
            message &&
            !ownArgKeys.has(globalOptionKey) &&
            !Object.hasOwn(cmd.args || {}, globalOption)
          ) {
            resource[globalOptionKey] ||= message
          }
        }
        /**
         * NOTE(kazupon): merge into the resource this function handed to the adapter before,
         * when the adapter still holds it. Copying it on every call makes loading N commands
         * cost O(N^2), which shows up when a plugin loads the resources of a whole command tree.
         * Anything else the adapter returns is left alone: a custom adapter may return a copy,
         * the resource of another locale as a fallback, or freeze what it is given.
         */
        const currentResource = adapter.getResource(localeStr)
        const mergedResource =
          currentResource &&
          loadedCommandResources.get(localeStr) === currentResource &&
          Object.isExtensible(currentResource)
            ? Object.assign(currentResource, resource)
            : Object.assign(
                Object.create(null) as Record<string, string>,
                currentResource,
                resource
              )
        loadedCommandResources.set(localeStr, mergedResource)
        adapter.setResource(localeStr, mergedResource)

        return loaded
      }

      return {
        locale,
        translate,
        loadResource,
        registerGlobalOptionResources
      }
    },

    onExtension: async (ctx, cmd) => {
      const i18n = ctx.extensions[id]

      /**
       * load command resources, after the command context is extended
       */

      // extract option descriptions from command options
      const loadedOptionsResources = Object.entries(ctx.args).map(
        ([key, schema]) => [key, schema.description || ''] as [string, string]
      )

      const defaultCommandResource = loadedOptionsResources.reduce(
        (res, [key, value]) => {
          res[resolveArgKey(key, ctx.name)] = value
          return res
        },
        Object.create(null) as Record<string, string>
      )
      defaultCommandResource[resolveKey('description', ctx.name)] = cmd.description || ''
      defaultCommandResource[resolveKey('examples', ctx.name)] = await resolveExamples(
        ctx,
        cmd.examples
      )
      adapter.setResource(DEFAULT_LOCALE, defaultCommandResource)

      // load resource for target command
      await i18n.loadResource(localeStr, ctx as unknown as CommandContext, cmd)
    }
  })
}

function toLocale(locale: string | Intl.Locale | undefined): Intl.Locale {
  /**
   * NOTE(kazupon): an empty locale, such as an empty `LANG`, is the default locale, as no locale is.
   * POSIX also says that an empty `LANG` means the default locale.
   */
  return locale instanceof Intl.Locale
    ? locale
    : typeof locale === 'string' && locale !== ''
      ? new Intl.Locale(fromPosixLocale(locale) ?? locale)
      : new Intl.Locale(DEFAULT_LOCALE)
}

/**
 * The language tag of a POSIX locale, such as `ja_JP.UTF-8` of `LANG`, which `Intl.Locale` does not take:
 * the language and the territory of the locale, without its codeset and its modifier, such as `ja-JP`.
 * `C` and `POSIX` are the locale that does not translate, so they are the default locale.
 *
 * @param locale - A locale
 * @returns The language tag, or `undefined` for a locale that is not a POSIX one, such as a language tag
 */
function fromPosixLocale(locale: string): string | undefined {
  const [base] = locale.split(/[.@]/)
  if (base === 'C' || base === 'POSIX') {
    return DEFAULT_LOCALE
  }
  return /^[a-z]{2,3}_(?:[a-z]{2}|\d{3})$/i.test(base) ||
    (base !== locale && /^[a-z]{2,3}$/i.test(base))
    ? base.replace('_', '-')
    : undefined
}

function toLocaleString(locale: string | Intl.Locale): string {
  return locale instanceof Intl.Locale ? locale.toString() : locale
}

async function loadCommandResource(
  locale: Intl.Locale,
  command: Command | LazyCommand
): Promise<CommandResource | undefined> {
  // check if command has i18n resource support
  if (!hasI18nResource(command)) {
    return undefined
  }

  let resource: CommandResource | undefined
  try {
    resource = await command.resource!(locale)
  } catch (error) {
    console.error(`Failed to load resource for command "${command.name}":`, error)
  }
  return resource
}

function mapResourceWithBuiltinKey(resource: BuiltinResource): Record<string, string> {
  return Object.entries(resource).reduce(
    (acc, [key, value]) => {
      // an empty message is no message, so the one of the default locale is used
      if (!value) {
        return acc
      }

      acc[key.startsWith(ERROR_PREFIX_AND_KEY_SEPARATOR) ? key : resolveBuiltInKey(key)] = value
      return acc
    },
    Object.create(null) as Record<string, string>
  )
}

/**
 * Whether a key is a built-in key or the key of an error, which the built-in resources translate.
 *
 * NOTE(kazupon): a key that starts with `_:` or `err:` is one only when the built-in resources have it.
 * The keys of the resources of a command start with its name, so those of a command named `_` or `err`,
 * such as `_:description`, start as these keys do, and are the keys of the command, as
 * `deploy:description` is a key of `deploy`.
 *
 * @param key - The key to translate
 * @param resources - The built-in resources of the locale and of the default locale
 * @returns `true` when the key is a built-in key or the key of an error
 */
function isBuiltinResourceKey(
  key: string,
  ...resources: (Record<string, string> | undefined)[]
): boolean {
  return (
    (key.startsWith(BUILD_IN_PREFIX_AND_KEY_SEPARATOR) ||
      key.startsWith(ERROR_PREFIX_AND_KEY_SEPARATOR)) &&
    resources.some(resource => resource != null && Object.hasOwn(resource, key))
  )
}

function hasI18nResource<G extends GunshiParamsConstraint = DefaultGunshiParams>(
  command: Command<G>
): command is I18nCommand<G> {
  return 'resource' in command && typeof command.resource === 'function'
}

async function normalizeResource(
  resource: CommandResource,
  ctx: CommandContext
): Promise<Record<string, string>> {
  const ret: Record<string, string> = Object.create(null) as Record<string, string>
  for (const [key, value] of Object.entries(resource as Record<string, string>)) {
    if (key.startsWith(ARG_PREFIX_AND_KEY_SEPARATOR)) {
      // argument key
      ret[resolveKey(key, ctx.name)] = value
    } else {
      if (key === 'examples') {
        // examples key
        ret[resolveKey('examples', ctx.name)] = await resolveExamples(ctx, value)
      } else {
        // other keys
        ret[resolveKey(key, ctx.name)] = value
      }
    }
  }
  return ret
}
