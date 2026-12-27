import { cli } from '@gunshi/bone'
import { plugin } from '@gunshi/plugin'
import globals from '@gunshi/plugin-global'
import renderer from '@gunshi/plugin-renderer'
import resources from '@gunshi/resources'
import { namespacedId, resolveArgKey, resolveBuiltInKey, resolveKey } from '@gunshi/shared'
import { MessageFormat } from 'messageformat'
import { afterEach, describe, expect, test, vi } from 'vite-plus/test'
import { createCommandContext } from '../../gunshi/src/context.ts'
import { lazy } from '../../gunshi/src/definition.ts'
import { jsonArgs } from '../../gunshi/src/json.ts'
import {
  createTranslationAdapterForIntlifyMessageFormat,
  createTranslationAdapterForMessageFormat2
} from '../test/helper.ts'
import i18n, {
  createTranslationAdapter,
  DEFAULT_LOCALE,
  defineI18n,
  DefaultTranslation,
  pluginId
} from './index.ts'

import type { Args, Command, GunshiParams, LazyCommand, Plugin } from '@gunshi/plugin'
import type { I18nPluginOptions } from './index.ts'
import type {
  CommandResource,
  CommandResourceFetcher,
  I18nExtension,
  PluginId,
  TranslationAdapter,
  TranslationAdapterFactoryOptions
} from './types.ts'

afterEach(() => {
  vi.resetAllMocks()
})

describe('extension: locale', () => {
  test('create i18n extension with default locale', async () => {
    const plugin = i18n()
    const ctx = await createCommandContext({})
    const extension = await plugin.extension.factory(ctx, {} as Command)

    expect(extension).toBeDefined()
    expect(extension.locale.toString()).toBe('en-US')
    expect(typeof extension.translate).toBe('function')
  })

  test('create i18n extension with custom locale', async () => {
    const plugin = i18n({ locale: 'ja-JP' })
    const ctx = await createCommandContext({})
    const extension = await plugin.extension.factory(ctx, {} as Command)

    expect(extension.locale.toString()).toBe('ja-JP')
  })

  test.each([
    ['ja_JP.UTF-8', 'ja-JP'],
    ['en_US.utf8', 'en-US'],
    ['de_DE@euro', 'de-DE'],
    ['sr_RS.UTF-8@latin', 'sr-RS'],
    ['es_419.UTF-8', 'es-419'],
    ['ja_JP', 'ja-JP'],
    ['ja.UTF-8', 'ja']
  ])(
    'a POSIX locale, such as that of LANG, is the language tag of its language and territory: %s is %s',
    async (locale, expected) => {
      const plugin = i18n({ locale })
      const ctx = await createCommandContext({})
      const extension = await plugin.extension.factory(ctx, {} as Command)

      expect(extension.locale.toString()).toBe(expected)
    }
  )

  test.each(['C', 'C.UTF-8', 'POSIX', ''])('%j is the default locale', async locale => {
    const plugin = i18n({ locale })
    const ctx = await createCommandContext({})
    const extension = await plugin.extension.factory(ctx, {} as Command)

    expect(extension.locale.toString()).toBe(DEFAULT_LOCALE)
  })

  test.each(['ja', 'ja-JP', 'zh-Hant-TW', 'es-419'])(
    'a language tag is used as it is: %s',
    async locale => {
      const plugin = i18n({ locale })
      const ctx = await createCommandContext({})
      const extension = await plugin.extension.factory(ctx, {} as Command)

      expect(extension.locale.toString()).toBe(locale)
    }
  )

  test('an Intl.Locale is used as it is', async () => {
    const locale = new Intl.Locale('ja-JP')
    const plugin = i18n({ locale })
    const ctx = await createCommandContext({})
    const extension = await plugin.extension.factory(ctx, {} as Command)

    expect(extension.locale).toBe(locale)
  })

  test('a locale that is neither a language tag nor a POSIX locale throws a RangeError', () => {
    expect(() => i18n({ locale: 'UTF-8' })).toThrow(RangeError)
  })

  test('a POSIX locale gives the built-in texts and the resource of the command of its language tag', async () => {
    const jaJPResource = await import('@gunshi/resources/ja-JP', { with: { type: 'json' } }).then(
      m => m.default || m
    )
    const resources: Record<string, CommandResource> = {
      'ja-JP': { description: 'あいさつする' }
    }
    const received: string[] = []
    let texts: string[] = []
    const command = defineI18n<{ extensions: Record<PluginId, I18nExtension> }>({
      name: 'greet',
      resource: locale => {
        received.push(locale.toString())
        return Promise.resolve(resources[locale.toString()])
      },
      run: ctx => {
        const { translate } = ctx.extensions[pluginId]
        texts = [
          translate(resolveBuiltInKey('USAGE')),
          translate(resolveKey('description', ctx.name))
        ]
      }
    })

    await cli([], command, {
      plugins: [i18n({ locale: 'ja_JP.UTF-8', builtinResources: { 'ja-JP': jaJPResource } })]
    })

    expect(received).toEqual(['ja-JP'])
    expect(texts).toEqual(['使い方', 'あいさつする'])
  })
})

describe('extension: translate', () => {
  describe('translate built-in keys', () => {
    test('default: en-US', async () => {
      const plugin = i18n()
      const ctx = await createCommandContext({})
      const extension = await plugin.extension.factory(ctx, {} as Command)

      expect(extension.translate(resolveBuiltInKey('ARGUMENTS'))).toEqual('ARGUMENTS')
      expect(extension.translate(resolveBuiltInKey('OPTIONS'))).toEqual('OPTIONS')
      expect(extension.translate(resolveBuiltInKey('COMMANDS'))).toEqual('COMMANDS')
      expect(extension.translate(resolveBuiltInKey('USAGE'))).toEqual('USAGE')
      expect(extension.translate(resolveBuiltInKey('COMMAND'))).toEqual('COMMAND')
      expect(extension.translate(resolveBuiltInKey('EXAMPLES'))).toEqual('EXAMPLES')
      expect(extension.translate(resolveBuiltInKey('SUBCOMMAND'))).toEqual('SUBCOMMAND')
      expect(extension.translate(resolveBuiltInKey('CHOICES'))).toEqual('choices')
      expect(extension.translate(resolveBuiltInKey('DEFAULT'))).toEqual('default')
      expect(extension.translate(resolveBuiltInKey('FORMORE'))).toEqual(
        'For more info, run any command with the `--help` flag'
      )
      expect(extension.translate(resolveBuiltInKey('NEGATABLE'), { option: '--force' })).toEqual(
        'Negate --force'
      )
      expect(
        extension.translate('err:arg:required-option', {
          displayName: "'--id'"
        })
      ).toEqual("Option '--id' is required")
      expect(
        extension.translate('err:suggestion:did-you-mean', {
          name: '--allow-reload'
        })
      ).toEqual('Did you mean --allow-reload?')
    })

    test('custom locale: ja-JP', async () => {
      const jaJPResource = await import('@gunshi/resources/ja-JP', { with: { type: 'json' } }).then(
        m => m.default || m
      )
      const plugin = i18n({ locale: 'ja-JP', builtinResources: { 'ja-JP': jaJPResource } })
      const ctx = await createCommandContext({})
      const extension = await plugin.extension.factory(ctx, {} as Command)

      expect(extension.translate(resolveBuiltInKey('ARGUMENTS'))).toEqual('引数')
      expect(extension.translate(resolveBuiltInKey('OPTIONS'))).toEqual('オプション')
      expect(extension.translate(resolveBuiltInKey('COMMANDS'))).toEqual('コマンド')
      expect(extension.translate(resolveBuiltInKey('USAGE'))).toEqual('使い方')
      expect(extension.translate(resolveBuiltInKey('COMMAND'))).toEqual('コマンド')
      expect(extension.translate(resolveBuiltInKey('EXAMPLES'))).toEqual('例')
      expect(extension.translate(resolveBuiltInKey('SUBCOMMAND'))).toEqual('サブコマンド')
      expect(extension.translate(resolveBuiltInKey('CHOICES'))).toEqual('選択肢')
      expect(extension.translate(resolveBuiltInKey('DEFAULT'))).toEqual('デフォルト')
      expect(extension.translate(resolveBuiltInKey('FORMORE'))).toEqual(
        '詳細は、コマンドと`--help`フラグを実行してください'
      )
      expect(extension.translate(resolveBuiltInKey('NEGATABLE'), { option: '--force' })).toEqual(
        '--force を打ち消す'
      )
      expect(
        extension.translate('err:arg:required-option', {
          displayName: "'--id'"
        })
      ).toEqual("オプション '--id' は必須です")
      expect(
        extension.translate('err:suggestion:did-you-mean', {
          name: '--allow-reload'
        })
      ).toEqual('--allow-reload の指定ミスではありませんか？')
    })

    test('custom builtinResources can override args validation error keys', async () => {
      const plugin = i18n({
        locale: 'ja-JP',
        builtinResources: {
          'ja-JP': {
            'err:arg:required-option': '必須オプション: {$displayName}'
          }
        }
      })
      const ctx = await createCommandContext({})
      const extension = await plugin.extension.factory(ctx, {} as Command)

      expect(
        extension.translate('err:arg:required-option', {
          displayName: "'--id'"
        })
      ).toEqual("必須オプション: '--id'")
    })

    test('partial builtinResources falls back to default locale per key', async () => {
      const plugin = i18n({
        locale: 'ja-JP',
        builtinResources: {
          'ja-JP': {
            'err:arg:required-option': '必須オプション: {$displayName}'
          }
        }
      })
      const ctx = await createCommandContext({})
      const extension = await plugin.extension.factory(ctx, {} as Command)

      expect(extension.translate(resolveBuiltInKey('OPTIONS'))).toEqual('OPTIONS')
      expect(
        extension.translate('err:arg:required-option', {
          displayName: "'--id'"
        })
      ).toEqual("必須オプション: '--id'")
      expect(
        extension.translate('err:arg:invalid-type', {
          displayName: "'--count'",
          expected: 'number'
        })
      ).toEqual("Invalid value for '--count': expected number")
    })

    test('the messages given for the default locale replace the default ones', async () => {
      const plugin = i18n({
        builtinResources: {
          'en-US': { USAGE: 'Usage', 'err:arg:required-option': 'Missing {$displayName}' }
        }
      })
      const ctx = await createCommandContext({})
      const extension = await plugin.extension.factory(ctx, {} as Command)

      expect(extension.translate(resolveBuiltInKey('USAGE'))).toEqual('Usage')
      expect(
        extension.translate('err:arg:required-option', {
          displayName: "'--id'"
        })
      ).toEqual("Missing '--id'")
      // the message of a key that is not given stays
      expect(extension.translate(resolveBuiltInKey('OPTIONS'))).toEqual('OPTIONS')
    })

    test('a locale falls back to the messages given for the default locale', async () => {
      const plugin = i18n({
        locale: 'fr',
        builtinResources: {
          'en-US': { USAGE: 'Usage', OPTIONS: 'Settings' },
          fr: { OPTIONS: 'Options' }
        }
      })
      const ctx = await createCommandContext({})
      const extension = await plugin.extension.factory(ctx, {} as Command)

      expect(extension.translate(resolveBuiltInKey('OPTIONS'))).toEqual('Options')
      expect(extension.translate(resolveBuiltInKey('USAGE'))).toEqual('Usage')
      expect(extension.translate(resolveBuiltInKey('COMMANDS'))).toEqual('COMMANDS')
    })

    test('an empty message is the same as a missing one', async () => {
      const plugin = i18n({
        locale: 'fr',
        builtinResources: { 'en-US': { USAGE: '' }, fr: { USAGE: '', OPTIONS: '' } }
      })
      const ctx = await createCommandContext({})
      const extension = await plugin.extension.factory(ctx, {} as Command)

      expect(extension.translate(resolveBuiltInKey('USAGE'))).toEqual('USAGE')
      expect(extension.translate(resolveBuiltInKey('OPTIONS'))).toEqual('OPTIONS')
    })

    test('the descriptions of the built-in global options', async () => {
      const plugin = i18n({ locale: 'ja-JP', builtinResources: { 'ja-JP': resources['ja-JP'] } })
      const ctx = await createCommandContext({})
      const extension = await plugin.extension.factory(ctx, {} as Command)

      expect(extension.translate(resolveBuiltInKey('help'))).toEqual('このヘルプメッセージを表示')
      expect(extension.translate(resolveBuiltInKey('version'))).toEqual('このバージョンを表示')
    })
  })

  describe('translate non-built-in keys', () => {
    test('default: en-US', async () => {
      const translation = {
        getMessage: vi.fn<() => void>(),
        setResource: vi.fn<() => void>(),
        getResource: vi.fn<() => void>(),
        translate: vi.fn<(key: string) => string>().mockImplementation((key: string) => key)
      } as TranslationAdapter
      const plugin = i18n({ translationAdapterFactory: () => translation })
      const ctx = await createCommandContext({})
      const extension = await plugin.extension.factory(ctx, {} as Command)
      extension.translate(resolveBuiltInKey('ARGUMENTS'))
      extension.translate('description')

      // oxlint-disable-next-line @typescript-eslint/unbound-method -- NOTE(kazupon): ignore for test
      expect(translation.translate).toHaveBeenCalledTimes(1)
      // oxlint-disable-next-line @typescript-eslint/unbound-method -- NOTE(kazupon): ignore for test
      expect(translation.translate).toHaveBeenCalledWith('en-US', 'description', {})
    })

    test('custom locale: ja-JP', async () => {
      const translation = {
        getMessage: vi.fn<() => void>(),
        setResource: vi.fn<() => void>(),
        getResource: vi.fn<() => void>(),
        translate: vi.fn<(key: string) => string>().mockImplementation((key: string) => key)
      } as TranslationAdapter
      const plugin = i18n({ translationAdapterFactory: () => translation, locale: 'ja-JP' })
      const ctx = await createCommandContext({})
      const extension = await plugin.extension.factory(ctx, {} as Command)
      extension.translate(resolveBuiltInKey('ARGUMENTS'))
      extension.translate('examples', { foo: 'bar' })

      // oxlint-disable-next-line @typescript-eslint/unbound-method -- NOTE(kazupon): ignore for test
      expect(translation.translate).toHaveBeenCalledTimes(1)
      // oxlint-disable-next-line @typescript-eslint/unbound-method -- NOTE(kazupon): ignore for test
      expect(translation.translate).toHaveBeenCalledWith('ja-JP', 'examples', { foo: 'bar' })
    })
  })

  test('handle missing translations gracefully', async () => {
    const plugin = i18n()
    const ctx = await createCommandContext({})
    const extension = await plugin.extension.factory(ctx, {} as Command)

    // test non-existent key
    expect(extension.translate('non-existent-key')).toBe('')
  })

  /**
   * The keys of the resources of a command start with its name, so those of a command named `_` or
   * `err` start as the built-in keys and the keys of the errors do, and those of a command named
   * `_internal` start with `_`. They are the keys of the command unless the built-in resources have them.
   */
  describe('a command whose name looks like a built-in key', () => {
    const args = {
      foo: {
        type: 'string',
        description: 'The foo option'
      }
    } satisfies Args

    async function extensionWith(name: string) {
      const plugin = i18n()
      const command = defineI18n({
        name,
        args,
        run: () => {},
        resource: () =>
          Promise.resolve({
            description: `Translated ${name}`,
            'arg:foo': `The translated foo of ${name}`
          })
      }) as unknown as Command
      const ctx = await createCommandContext({ args, command, callMode: 'subCommand' })
      const extension = await plugin.extension.factory(ctx, command)
      await extension.loadResource(DEFAULT_LOCALE, ctx, command)
      return extension
    }

    test.each(['_', '_internal', 'err'])(
      'the keys of a command named %s are translated by its resource',
      async name => {
        const extension = await extensionWith(name)

        expect(extension.translate(resolveKey('description', name))).toBe(`Translated ${name}`)
        expect(extension.translate(resolveArgKey('foo', name))).toBe(
          `The translated foo of ${name}`
        )
      }
    )

    test.each(['_', '_internal', 'err'])(
      'the built-in keys and the keys of the errors are translated as before with a command named %s',
      async name => {
        const extension = await extensionWith(name)

        expect(extension.translate(resolveBuiltInKey('USAGE'))).toBe('USAGE')
        expect(extension.translate(resolveBuiltInKey('FORMORE'))).toBe(
          'For more info, run any command with the `--help` flag'
        )
        expect(extension.translate('err:arg:required-option', { displayName: "'--id'" })).toBe(
          "Option '--id' is required"
        )
      }
    )

    test('a key that starts with `_:` and that the built-in resources do not have is not found', async () => {
      const extension = await extensionWith('main')

      expect(extension.translate('_:NOT_BUILT_IN')).toBe('')
    })
  })
})

describe('extension: registerGlobalOptionResources', () => {
  test('register and translate global option resources', async () => {
    const debugDescriptionEn = 'Enable debug mode'
    const debugDescriptionJa = 'デバッグモードを有効にする'

    const id = 'debug'
    const dependencies = [
      {
        id: pluginId,
        optional: true
      }
    ] as const
    const debug = plugin<Record<PluginId, I18nExtension>, typeof id, typeof dependencies>({
      id,
      dependencies,
      setup: ctx => {
        ctx.addGlobalOption('debug', {
          type: 'boolean',
          description: debugDescriptionEn
        })
      },
      onExtension: ctx => {
        const i18n = ctx.extensions[pluginId]
        i18n?.registerGlobalOptionResources('debug', {
          'en-US': debugDescriptionEn,
          'ja-JP': debugDescriptionJa
        })
      }
    })

    function entry() {}

    const outputEn = await cli(['-h'], entry, {
      usageSilent: true,
      plugins: [i18n({ builtinResources: resources }), debug, renderer(), globals()]
    })
    expect(outputEn).toContain(debugDescriptionEn)

    const outputJa = await cli(['-h'], entry, {
      usageSilent: true,
      plugins: [
        i18n({ locale: 'ja-JP', builtinResources: resources }),
        debug,
        renderer(),
        globals()
      ]
    })
    expect(outputJa).toContain(debugDescriptionJa)
  })

  describe('the description of the option in the help', () => {
    const en = 'Turn on the debug output'
    const ja = 'デバッグ出力を有効にする'
    const fr = 'Activer le débogage'
    const own = 'Enable debug mode'

    // the rows of the option, in the help of a CLI without sub-commands and of one with a sub-command
    async function describeOption(
      resources: Record<string, string>,
      options: Parameters<typeof i18n>[0],
      resource?: CommandResourceFetcher,
      plugins: Plugin[] = []
    ): Promise<(string[] | undefined)[]> {
      const dependencies = [{ id: pluginId, optional: true }] as const
      const debug = plugin<Record<PluginId, I18nExtension>, 'debug', typeof dependencies>({
        id: 'debug',
        dependencies,
        setup: ctx => {
          ctx.addGlobalOption('debug', { type: 'boolean', description: own })
        },
        onExtension: ctx => {
          ctx.extensions[pluginId]?.registerGlobalOptionResources('debug', resources)
        }
      })
      const run = () => {}
      const helps = [undefined, { list: { name: 'list', run } }].map(subCommands =>
        cli(['--help'], defineI18n({ name: 'app', run, resource }), {
          name: 'app',
          usageSilent: true,
          subCommands,
          plugins: [i18n(options), ...plugins, debug, renderer(), globals()]
        })
      )
      return (await Promise.all(helps)).map(help =>
        help
          ?.split('\n')
          .find(line => line.includes('--debug'))
          ?.trim()
          .split(/ {2,}/)
      )
    }

    test.each([
      { locale: 'ja-JP', en, ja, expected: ja },
      { locale: 'en-US', en, ja, expected: en },
      { locale: 'fr', en, ja, expected: en },
      // without a text for the locale and for the default one, the option describes itself
      { locale: 'fr', en: undefined, ja, expected: own },
      { locale: 'en-US', en: undefined, ja, expected: own },
      { locale: 'fr', en: undefined, ja: undefined, expected: own },
      // an empty text is no text
      { locale: 'ja-JP', en, ja: '', expected: en },
      { locale: 'en-US', en: '', ja, expected: own }
    ])('$locale, with $en for en-US and $ja for ja-JP', async ({ locale, en, ja, expected }) => {
      const resources = {
        ...(en === undefined ? {} : { 'en-US': en }),
        ...(ja === undefined ? {} : { 'ja-JP': ja })
      }
      const row = ['--debug', expected]

      expect(await describeOption(resources, { locale })).toEqual([row, row])
    })

    test.each([
      { locale: 'ja-JP', text: 'アプリのログを詳しくする', expected: 'アプリのログを詳しくする' },
      // the same text as the description of the option
      { locale: 'en-US', text: own, expected: own },
      // an empty text is no text
      { locale: 'fr', text: '', expected: en }
    ])('"$text" in the resource of the command, in $locale', async ({ locale, text, expected }) => {
      const row = ['--debug', expected]
      const resource = () => ({ description: 'App', 'arg:debug': text })

      expect(await describeOption({ 'en-US': en, 'ja-JP': ja }, { locale }, resource)).toEqual([
        row,
        row
      ])
    })

    test('a text for another locale in the resource of the command, which a plugin loads before', async () => {
      const loader = plugin<Record<PluginId, I18nExtension>, 'loader', [PluginId]>({
        id: 'loader',
        dependencies: [pluginId],
        onExtension: async (ctx, cmd) => {
          await ctx.extensions[pluginId].loadResource('ja-JP', ctx, cmd)
        }
      })
      const texts: Record<string, CommandResource> = {
        'en-US': { description: 'App' },
        'ja-JP': { description: 'アプリ', 'arg:debug': 'アプリのログを詳しくする' }
      }
      const resource: CommandResourceFetcher = locale => texts[locale.toString()]
      const row = ['--debug', en]

      expect(
        await describeOption({ 'en-US': en, 'ja-JP': ja }, { locale: 'en-US' }, resource, [loader])
      ).toEqual([row, row])
    })

    test.each<{ given: Record<string, string>; expected: string }>([
      { given: { 'en-US': en, fr }, expected: fr },
      { given: { fr }, expected: fr },
      { given: { 'en-US': en, 'ja-JP': ja }, expected: en },
      { given: { 'ja-JP': ja }, expected: own }
    ])('an adapter that falls back from fr-CA to fr, with $given', async ({ given, expected }) => {
      class RegionalTranslation extends DefaultTranslation {
        override translate(
          locale: string,
          key: string,
          values?: Record<string, unknown>
        ): string | undefined {
          return this.getMessage(locale, key) ?? super.translate('fr', key, values)
        }
      }
      const row = ['--debug', expected]

      expect(
        await describeOption(given, {
          locale: 'fr-CA',
          translationAdapterFactory: options => new RegionalTranslation(options)
        })
      ).toEqual([row, row])
    })

    // the resource that a custom adapter returns is not always one to write to
    test.each<{ adapter: string; freezes?: boolean; fallsBack?: 'resource' | 'message' }>([
      { adapter: 'freezes the resource it is given', freezes: true },
      { adapter: 'returns the resource of another locale', fallsBack: 'resource' },
      { adapter: 'returns the message of another locale', fallsBack: 'message' }
    ])('an adapter that $adapter', async ({ freezes, fallsBack }) => {
      const translationAdapterFactory = (): TranslationAdapter => {
        const loaded = new Map<string, Record<string, string>>()
        const getResource = (locale: string) =>
          loaded.get(locale) ?? (fallsBack === 'resource' ? loaded.get(DEFAULT_LOCALE) : undefined)
        const getMessage = (locale: string, key: string) =>
          getResource(locale)?.[key] || (fallsBack ? loaded.get(DEFAULT_LOCALE)?.[key] : undefined)
        return {
          getResource,
          setResource: (locale, resource) => {
            loaded.set(locale, freezes ? Object.freeze(resource) : resource)
          },
          getMessage,
          translate: getMessage
        }
      }

      const resources = { 'en-US': en, 'ja-JP': ja }
      for (const { locale, given, expected } of [
        { locale: 'ja-JP', given: resources, expected: ja },
        { locale: 'en-US', given: resources, expected: en },
        { locale: 'fr', given: resources, expected: en },
        { locale: 'fr', given: { 'ja-JP': ja }, expected: own }
      ]) {
        const row = ['--debug', expected]

        // a text that is empty in the resource of the command is no text
        for (const resource of [undefined, () => ({ description: 'App', 'arg:debug': '' })]) {
          expect(
            await describeOption(given, { locale, translationAdapterFactory }, resource)
          ).toEqual([row, row])
        }
      }
    })
  })
})

describe('the descriptions of the options in the help', () => {
  /**
   * Render the help of a command, and read the descriptions of its options.
   *
   * @param command - The command
   * @param options - The options of the i18n plugin
   * @param plugins - The other plugins
   * @returns The descriptions, by the name of the option
   */
  async function describeOptions(
    command: Command | LazyCommand,
    options: I18nPluginOptions,
    plugins: Plugin[] = []
  ): Promise<Record<string, string>> {
    const help = await cli(['--help'], command, {
      name: 'app',
      usageSilent: true,
      plugins: [i18n(options), ...plugins, renderer(), globals()]
    })
    const descriptions: Record<string, string> = {}
    for (const line of (help || '').split('\n')) {
      const [usage, description = ''] = line.trim().split(/ {2,}/)
      const name = /--([\w-]+)/.exec(usage)?.[1]
      if (name) {
        descriptions[name] = description
      }
    }
    return descriptions
  }

  test('an argument without a text in the adapter is described by itself', async () => {
    const command = {
      name: 'build',
      args: { out: { type: 'string', description: 'The output directory' } },
      run: () => {}
    } as Command

    const descriptions = await describeOptions(command, {
      locale: 'fr',
      // falls back to no other locale
      translationAdapterFactory: ({ locale }) =>
        new DefaultTranslation({ locale, fallbackLocale: locale })
    })

    expect(descriptions.out).toBe('The output directory')
  })

  describe('an argument of the command under the name of a global option', () => {
    const args = {
      version: { type: 'string', description: 'Version to release' }
    } satisfies Args

    // the keys of the texts of a command named `_` or `err` start as the built-in keys do
    test.each(['release', '_', 'err', undefined])(
      'is described by itself, in a command named %s',
      async name => {
        const command = { name, args, run: () => {} }

        for (const locale of ['en-US', 'ja-JP', 'fr']) {
          const descriptions = await describeOptions(command, {
            locale,
            builtinResources: resources
          })
          expect(descriptions.version).toBe('Version to release')
          expect(descriptions.help).toBe(
            locale === 'ja-JP' ? 'このヘルプメッセージを表示' : 'Display this help message'
          )
        }
      }
    )

    test('is described by the resource of the command', async () => {
      const command = defineI18n({
        name: 'release',
        args,
        resource: () =>
          Promise.resolve({
            description: 'リリースする',
            'arg:version': 'リリースするバージョン'
          }),
        run: () => {}
      }) as unknown as Command

      const descriptions = await describeOptions(command, {
        locale: 'ja-JP',
        builtinResources: resources
      })

      expect(descriptions.version).toBe('リリースするバージョン')
    })

    test('is described by itself, in a lazy command with sub-commands that gets it from its loader', async () => {
      const release = lazy(() => ({ args, run: () => {} }), {
        name: 'release',
        subCommands: { list: { name: 'list', run: () => {} } }
      })

      for (const locale of ['en-US', 'ja-JP']) {
        const descriptions = await describeOptions(release, { locale, builtinResources: resources })
        expect(descriptions.version).toBe('Version to release')
      }
    })

    test('has no description when the command gives none', async () => {
      const command = { name: 'release', args: { version: { type: 'string' } }, run: () => {} }

      const descriptions = await describeOptions(command as Command, {})

      expect(descriptions.version).toBe('')
    })

    test.each(['extension', 'onExtension'] as const)(
      'is described by itself, when a plugin registers the resources of the option in %s',
      async hook => {
        const dependencies = [{ id: pluginId, optional: true }] as const
        const register = (extension: I18nExtension | undefined): void => {
          extension?.registerGlobalOptionResources('debug', {
            'en-US': 'Enable debug mode',
            'ja-JP': 'デバッグモードを有効にする'
          })
        }
        const debug = plugin<Record<PluginId, I18nExtension>, 'debug', typeof dependencies, {}>({
          id: 'debug',
          dependencies,
          setup: ctx => {
            ctx.addGlobalOption('debug', { type: 'boolean', description: 'Enable debug mode' })
          },
          extension: ctx => {
            if (hook === 'extension') {
              register(ctx.extensions[pluginId])
            }
            return {}
          },
          onExtension: ctx => {
            if (hook === 'onExtension') {
              register(ctx.extensions[pluginId])
            }
          }
        })
        const own = {
          name: 'attach',
          args: { debug: { type: 'string', description: 'Address of the debugger' } },
          run: () => {}
        } as Command

        const descriptions = await describeOptions(own, { locale: 'ja-JP' }, [debug])
        expect(descriptions.debug).toBe('Address of the debugger')

        // a command that does not declare it has the option of the plugin
        const other = { name: 'run', run: () => {} }
        const otherDescriptions = await describeOptions(other, { locale: 'ja-JP' }, [debug])
        expect(otherDescriptions.debug).toBe('デバッグモードを有効にする')
      }
    )
  })

  test.each(['en-US', 'ja-JP'])(
    'the json argument of jsonArgs keeps the description that the command gives it, with the locale %s',
    async locale => {
      const command = {
        name: 'list',
        args: { json: { ...jsonArgs.json, description: 'Print the projects as JSON' } },
        run: () => ({ projects: [] })
      }

      const descriptions = await describeOptions(command, { locale, builtinResources: resources })

      expect(descriptions.json).toBe('Print the projects as JSON')
    }
  )

  const list = { name: 'list', args: { ...jsonArgs }, run: () => ({ projects: [] }) }

  test('the json argument of jsonArgs keeps the message that the adapter has', async () => {
    class Catalog extends DefaultTranslation {
      constructor(options: TranslationAdapterFactoryOptions) {
        super(options)
        this.setResource('fr', { 'list:arg:json': 'Afficher le résultat en JSON' })
      }
    }

    for (const json of ['Output the result as JSON', 'Print the result as JSON']) {
      const descriptions = await describeOptions(list, {
        locale: 'fr',
        builtinResources: { 'en-US': { json } },
        translationAdapterFactory: options => new Catalog(options)
      })
      expect(descriptions.json).toBe('Afficher le résultat en JSON')
    }
  })

  test('the locale of the built-in resources can be a POSIX locale, as the one of the plugin', async () => {
    const descriptions = await describeOptions(list, {
      locale: 'ja_JP.UTF-8',
      builtinResources: { ja_JP: resources['ja-JP'] }
    })

    expect(descriptions).toEqual({
      json: '結果を JSON で出力する',
      help: 'このヘルプメッセージを表示',
      version: 'このバージョンを表示'
    })
  })

  test.each(['en-US', 'fr'])(
    'the built-in resources of the default locale are used, with the locale %s',
    async locale => {
      const descriptions = await describeOptions(list, {
        locale,
        builtinResources: { 'en-US': { help: 'Show the help', json: 'Print the result as JSON' } }
      })

      expect(descriptions).toEqual({
        json: 'Print the result as JSON',
        help: 'Show the help',
        version: 'Display this version'
      })
    }
  )

  test('the built-in resource of the locale is used, also when it has the default messages', async () => {
    const descriptions = await describeOptions(list, {
      locale: 'en-GB',
      builtinResources: {
        'en-US': { help: 'Show the help', json: 'Print the result as JSON' },
        'en-GB': resources['en-US']
      }
    })

    expect(descriptions).toEqual({
      json: 'Output the result as JSON',
      help: 'Display this help message',
      version: 'Display this version'
    })
  })
})

describe('extension: loadResource', () => {
  const LOCALE = 'ja-JP'

  const args = {
    foo: {
      type: 'string',
      description: 'this is foo option'
    }
  } satisfies Args

  function defineCommand(name: string, resource: CommandResource) {
    return defineI18n({
      name,
      args,
      run: () => {},
      resource: () => Promise.resolve(resource)
    })
  }

  async function createExtension(options: I18nPluginOptions = {}) {
    const plugin = i18n({ locale: LOCALE, ...options })
    const ctx = await createCommandContext({})
    return await plugin.extension.factory(ctx, {} as Command)
  }

  async function load(extension: I18nExtension, command: Command): Promise<boolean> {
    const ctx = await createCommandContext({
      args: command.args,
      command,
      callMode: 'subCommand'
    })
    return await extension.loadResource(LOCALE, ctx, command)
  }

  test('keep the resources of the commands loaded before', async () => {
    const extension = await createExtension()

    await load(extension, defineCommand('cmd1', { description: 'これはコマンド1です' }))
    await load(extension, defineCommand('cmd2', { description: 'これはコマンド2です' }))

    expect(extension.translate(resolveKey('description', 'cmd1'))).toEqual('これはコマンド1です')
    expect(extension.translate(resolveKey('description', 'cmd2'))).toEqual('これはコマンド2です')
  })

  test('the resource loaded later wins', async () => {
    const extension = await createExtension()

    await load(extension, defineCommand('cmd1', { description: 'ひとつめ' }))
    await load(extension, defineCommand('cmd1', { description: 'ふたつめ' }))

    expect(extension.translate(resolveKey('description', 'cmd1'))).toEqual('ふたつめ')
  })

  test.each(['ja_JP.UTF-8', 'ja-jp'])(
    'the resource loaded for %s is that of the language tag ja-JP',
    async locale => {
      const extension = await createExtension()
      const command = defineCommand('cmd1', { description: 'これはコマンド1です' })
      const ctx = await createCommandContext({
        args: command.args,
        command,
        callMode: 'subCommand'
      })

      await extension.loadResource(locale, ctx, command)

      expect(extension.translate(resolveKey('description', 'cmd1'))).toEqual('これはコマンド1です')
    }
  )

  test('merge into the resource that the adapter holds', async () => {
    let adapter: TranslationAdapter | undefined
    const extension = await createExtension({
      translationAdapterFactory: options => {
        adapter = createTranslationAdapter(options)
        return adapter
      }
    })

    await load(extension, defineCommand('cmd1', { description: 'これはコマンド1です' }))
    const resource = adapter!.getResource(LOCALE)
    await load(extension, defineCommand('cmd2', { description: 'これはコマンド2です' }))

    // not a copy per call: loading N commands would cost O(N^2)
    expect(adapter!.getResource(LOCALE)).toBe(resource)
    expect(resource).toMatchObject({
      [resolveKey('description', 'cmd1')]: 'これはコマンド1です',
      [resolveKey('description', 'cmd2')]: 'これはコマンド2です'
    })
  })

  test('adapter whose getResource falls back to another locale', async () => {
    // the fallback resource belongs to another locale, so it must not be merged into
    const fallbackResource: Record<string, string> = Object.create(null) as Record<string, string>
    const resources = new Map<string, Record<string, string>>([[DEFAULT_LOCALE, fallbackResource]])
    const read = (locale: string) => resources.get(locale) ?? resources.get(DEFAULT_LOCALE)
    const adapter: TranslationAdapter = {
      getResource: read,
      setResource: (locale, resource) => {
        resources.set(locale, resource)
      },
      getMessage: (locale, key) => read(locale)?.[key],
      translate: (locale, key) => read(locale)?.[key]
    }

    const extension = await createExtension({ translationAdapterFactory: () => adapter })
    await load(extension, defineCommand('cmd1', { description: 'これはコマンド1です' }))

    expect(Object.keys(fallbackResource)).toEqual([])
    expect(resources.get(LOCALE)?.[resolveKey('description', 'cmd1')]).toEqual(
      'これはコマンド1です'
    )
  })

  test('adapter that returns a frozen resource', async () => {
    class FrozenResourceTranslation extends DefaultTranslation {
      override getResource(locale: string): Record<string, string> | undefined {
        const resource = super.getResource(locale)
        return resource ? Object.freeze({ ...resource }) : resource
      }
    }

    const extension = await createExtension({
      translationAdapterFactory: options => new FrozenResourceTranslation(options)
    })

    await load(extension, defineCommand('cmd1', { description: 'これはコマンド1です' }))
    await load(extension, defineCommand('cmd2', { description: 'これはコマンド2です' }))

    expect(extension.translate(resolveKey('description', 'cmd1'))).toEqual('これはコマンド1です')
    expect(extension.translate(resolveKey('description', 'cmd2'))).toEqual('これはコマンド2です')
  })

  test('adapter that freezes the resource it is given', async () => {
    const resources = new Map<string, Record<string, string>>()
    const adapter: TranslationAdapter = {
      getResource: locale => resources.get(locale),
      setResource: (locale, resource) => {
        resources.set(locale, Object.freeze(resource))
      },
      getMessage: (locale, key) => resources.get(locale)?.[key],
      translate: (locale, key) => resources.get(locale)?.[key]
    }

    const extension = await createExtension({ translationAdapterFactory: () => adapter })
    await load(extension, defineCommand('cmd1', { description: 'これはコマンド1です' }))
    await load(extension, defineCommand('cmd2', { description: 'これはコマンド2です' }))

    expect(extension.translate(resolveKey('description', 'cmd1'))).toEqual('これはコマンド1です')
    expect(extension.translate(resolveKey('description', 'cmd2'))).toEqual('これはコマンド2です')
  })

  test('command without resource', async () => {
    const extension = await createExtension()
    await load(extension, defineCommand('cmd1', { description: 'これはコマンド1です' }))

    const loaded = await load(extension, { name: 'cmd2', args, run: () => {} })

    expect(loaded).toBe(false)
    expect(extension.translate(resolveKey('description', 'cmd1'))).toEqual('これはコマンド1です')
  })
})

describe('extension: loadResource with jsonArgs', () => {
  const LOCALE = 'ja-JP'

  async function loadJsonCommand(
    resource: { description: string; 'arg:json'?: string },
    options: I18nPluginOptions = {}
  ) {
    const jaJPResource = await import('@gunshi/resources/ja-JP', { with: { type: 'json' } }).then(
      m => m.default || m
    )
    const plugin = i18n({
      locale: LOCALE,
      builtinResources: { 'ja-JP': jaJPResource },
      ...options
    })
    const extension = await plugin.extension.factory(await createCommandContext({}), {} as Command)
    const command = defineI18n({
      name: 'list',
      args: { ...jsonArgs },
      run: () => ({ projects: [] }),
      resource: () => Promise.resolve(resource)
    })
    const ctx = await createCommandContext({
      args: command.args,
      command,
      callMode: 'subCommand'
    })
    // the plugins pass the commands of `env.subCommands`, which are typed loosely, to `loadResource`
    await extension.loadResource(LOCALE, ctx, command as unknown as Command)
    return extension
  }

  test('the json argument of jsonArgs is described by the built-in resources', async () => {
    const extension = await loadJsonCommand({ description: '一覧' })

    expect(extension.translate(resolveArgKey('json', 'list'))).toEqual('結果を JSON で出力する')
  })

  test('the resource of the command describes it, when it has its own', async () => {
    const extension = await loadJsonCommand({ description: '一覧', 'arg:json': 'JSON で出す' })

    expect(extension.translate(resolveArgKey('json', 'list'))).toEqual('JSON で出す')
  })

  test('the texts that only the JSON errors print are translated', async () => {
    const extension = await loadJsonCommand({ description: '一覧' })

    expect(extension.translate('err:json:not-supported')).toEqual(
      'このコマンドは --json に対応していません'
    )
    expect(extension.translate(resolveBuiltInKey('json:invalid-arguments'), { count: 2 })).toEqual(
      '2 個の引数が不正です'
    )
    expect(extension.translate(resolveBuiltInKey('json:next:help'))).toEqual(
      'コマンドの引数を確認する'
    )
  })
})

describe('translation adapter', () => {
  test('Intl.MessageFormat (MF2)', async () => {
    const args = {
      foo: {
        type: 'string',
        short: 'f',
        description: 'this is foo option'
      }
    } satisfies Args

    const jaJPResource = {
      description: 'これはコマンド1です',
      'arg:foo': 'これは foo オプションです',
      examples: 'これはコマンド1の例です',
      user: 'こんにちは、{$user}'
    } satisfies CommandResource<GunshiParams<{ args: typeof args }>>

    const loadLocale = 'ja-JP'

    const plugin = i18n({
      translationAdapterFactory: createTranslationAdapterForMessageFormat2,
      locale: loadLocale
    })

    const id = namespacedId('i18n')
    using mockResource = vi
      .fn<
        CommandResourceFetcher<{
          extensions: { [K in typeof id]: I18nExtension }
        }>
      >()
      .mockImplementation(locale => {
        if (locale.toString() === loadLocale) {
          return Promise.resolve(jaJPResource)
        } else {
          throw new Error('not found')
        }
      })

    const command = defineI18n<{
      extensions: { [id]: I18nExtension }
    }>({
      name: 'cmd1',
      args,
      examples: 'this is an cmd1 example',
      run: vi.fn<() => void>(),
      resource: mockResource
    })

    const ctx = await createCommandContext<{
      extensions: { [K in typeof id]: I18nExtension }
    }>({
      args,
      explicit: { foo: true },
      values: { foo: 'foo' },
      positionals: ['bar'],
      rest: [],
      argv: ['bar'],
      tokens: [],
      command,
      extensions: { [plugin.id]: plugin.extension },
      omitted: false,
      callMode: 'entry',
      cliOptions: {
        description: 'this is cmd1'
      }
    })

    const ext = ctx.extensions[id]
    const mf1 = new MessageFormat('ja-JP', jaJPResource['arg:foo'])
    expect(ext.translate(resolveArgKey<typeof args>('foo', ctx.name))).toEqual(mf1.format())
    const mf2 = new MessageFormat('ja-JP', jaJPResource.user)
    expect(
      ext.translate(resolveKey<{ user: string }>('user', ctx.name), {
        user: 'kazupon'
      })
    ).toEqual(mf2.format({ user: 'kazupon' }))
  })

  test('Intlify Message Format', async () => {
    const args = {
      foo: {
        type: 'string',
        short: 'f',
        description: 'this is foo option'
      }
    } satisfies Args

    const jaJPResource = {
      description: 'これはコマンド1です',
      'arg:foo': 'これは foo オプションです',
      examples: 'これはコマンド1の例です',
      user: 'こんにちは、{user}'
    } satisfies CommandResource<GunshiParams<{ args: typeof args }>>

    const loadLocale = 'ja-JP'

    const plugin = i18n({
      translationAdapterFactory: createTranslationAdapterForIntlifyMessageFormat,
      locale: loadLocale
    })

    const id = namespacedId('i18n')
    using mockResource = vi
      .fn<
        CommandResourceFetcher<{
          extensions: { [K in typeof id]: I18nExtension }
        }>
      >()
      .mockImplementation(locale => {
        if (locale.toString() === loadLocale) {
          return Promise.resolve(jaJPResource)
        } else {
          throw new Error('not found')
        }
      })

    const command = defineI18n<{
      extensions: { [id]: I18nExtension }
    }>({
      name: 'cmd1',
      args,
      examples: 'this is an cmd1 example',
      run: vi.fn<() => void>(),
      resource: mockResource
    })

    const ctx = await createCommandContext<{
      extensions: { [K in typeof id]: I18nExtension }
    }>({
      args,
      explicit: { foo: true },
      values: { foo: 'foo' },
      positionals: ['bar'],
      rest: [],
      argv: ['bar'],
      tokens: [],
      command,
      extensions: { [plugin.id]: plugin.extension },
      omitted: false,
      callMode: 'entry',
      cliOptions: {
        description: 'this is cmd1'
      }
    })

    const ext = ctx.extensions[id]
    expect(ext.translate(resolveArgKey('foo', ctx.name))).toEqual(jaJPResource['arg:foo'])
    expect(ext.translate(resolveKey('user', ctx.name), { user: 'kazupon' })).toEqual(
      `こんにちは、kazupon`
    )
  })
})
