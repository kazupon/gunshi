import { describe, expect, test, vi } from 'vite-plus/test'
import { cli } from '../../gunshi/src/cli.ts'
import { define } from '../../gunshi/src/definition.ts'
import { createDecorators } from '../../gunshi/src/decorators.ts'
import { createPluginContext } from '../../gunshi/src/plugin/context.ts'
import { plugin } from '../../gunshi/src/plugin/core.ts'
import dryrun, { pluginId } from './index.ts'

import type { ArgSchema, Command, CommandContext, CommandContextCore } from '@gunshi/plugin'
import type { DryRunExtension, DryRunPluginOptions } from './index.ts'

const defaultDescription = 'Show what would be executed without running side effects'

describe('setup', () => {
  test('adds the default dry-run global option', async () => {
    const decorators = createDecorators()
    const ctx = createPluginContext(decorators)

    await dryrun()(ctx)

    expect(ctx.globalOptions.get('dryRun')).toEqual({
      type: 'boolean',
      description: defaultDescription
    })
  })

  test('adds a custom global option name and description', async () => {
    const decorators = createDecorators()
    const ctx = createPluginContext(decorators)

    await dryrun({
      name: 'pretend',
      description: 'Only print planned operations'
    })(ctx)

    expect(ctx.globalOptions.get('pretend')).toEqual({
      type: 'boolean',
      description: 'Only print planned operations'
    })
  })

  test('uses en-US description resource as fallback description', async () => {
    const decorators = createDecorators()
    const ctx = createPluginContext(decorators)

    await dryrun({
      descriptionResources: {
        'en-US': 'Preview operations',
        'ja-JP': '処理をプレビューする'
      }
    })(ctx)

    expect(ctx.globalOptions.get('dryRun')).toEqual({
      type: 'boolean',
      description: 'Preview operations'
    })
  })
})

describe('onExtension', () => {
  test('registers localized global option resources with i18n', async () => {
    const registerGlobalOptionResources =
      vi.fn<(option: string, resources: Record<string, string>) => void>()
    const plugin = dryrun({
      name: 'pretend',
      description: 'Preview operations',
      descriptionResources: {
        'ja-JP': '処理をプレビューする'
      }
    })

    await plugin.extension.onFactory?.(
      {
        extensions: {
          'g:i18n': {
            registerGlobalOptionResources
          }
        }
      } as unknown as CommandContext,
      {} as Command
    )

    expect(registerGlobalOptionResources).toHaveBeenCalledWith('pretend', {
      'en-US': 'Preview operations',
      'ja-JP': '処理をプレビューする'
    })
  })

  test('does nothing without i18n extension', async () => {
    const plugin = dryrun()

    const result = await plugin.extension.onFactory?.(
      {
        extensions: {}
      } as unknown as CommandContext,
      {} as Command
    )

    expect(result).toBeUndefined()
  })
})

describe('#745 - the command declares an argument of the same name', () => {
  test('the flag of the plugin is not read from the value of the command', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    // the core reports no global option in effect, because the command declared `dryRun` itself
    const { extension } = await createDryRunExtension({
      values: { dryRun: true },
      globalOptions: new Map()
    })

    expect(extension.enabled).toBe(false)
    warn.mockRestore()
  })

  test('a task is not skipped when nobody asked the plugin to skip it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { extension, log } = await createDryRunExtension({
      // the command's own `dryRun` defaults to `true`
      values: { dryRun: true },
      globalOptions: new Map()
    })
    const task = vi.fn<() => string>(() => 'actual')

    expect(await extension.run(task, { result: 'fallback' })).toBe('actual')
    expect(task).toHaveBeenCalledOnce()
    expect(log).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  test('the collision is reported, so that the author of the cli notices', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    await createDryRunExtension({ values: { dryRun: true }, globalOptions: new Map() })

    expect(warn).toHaveBeenCalledOnce()
    const message = warn.mock.calls[0][0] as string
    expect(message).toContain('dryRun')
    expect(message).toContain('@gunshi/plugin-dryrun')
    warn.mockRestore()
  })

  test('nothing is reported while the option is in effect', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const { extension } = await createDryRunExtension({ values: { dryRun: true } })

    expect(extension.enabled).toBe(true)
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  test('a renamed option is looked up under the name it was given', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    // `dryrun({ name })` is the way out of the collision
    const { extension } = await createDryRunExtension({
      values: { pretend: true, dryRun: 'staging' },
      options: { name: 'pretend' }
    })

    expect(extension.enabled).toBe(true)
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  test('the two halves are connected: the core tells the plugin, through `cli`', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    let enabled: boolean | undefined
    const deploy = define({
      name: 'deploy',
      // the command declares the name of the global option for itself
      args: { dryRun: { type: 'string', description: 'Dry-run profile' } },
      run: ctx => {
        enabled = (ctx.extensions as Record<string, DryRunExtension>)[pluginId].enabled
      }
    })

    await cli(['deploy', '--dryRun', 'staging'], define({ name: 'root', run: () => {} }), {
      name: 'my-cli',
      version: '0.0.0',
      usageSilent: true,
      subCommands: { deploy },
      plugins: [dryrun()]
    })

    expect(enabled).toBe(false)
    expect(warn).toHaveBeenCalledOnce()
    warn.mockRestore()
  })

  test('an argument that is written the same on the command line replaces the option too', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    let enabled: boolean | undefined
    let profile: string | undefined
    const deploy = define({
      name: 'deploy',
      // `dryRun` of the plugin is written as `--dry-run` for this command
      toKebab: true,
      args: { 'dry-run': { type: 'string', description: 'Dry-run profile' } },
      run: ctx => {
        enabled = (ctx.extensions as Record<string, DryRunExtension>)[pluginId].enabled
        profile = ctx.values['dry-run']
      }
    })

    await cli(['--dry-run', 'staging'], deploy, {
      name: 'my-cli',
      usageSilent: true,
      plugins: [dryrun()]
    })

    expect(profile).toBe('staging')
    expect(enabled).toBe(false)
    expect(warn).toHaveBeenCalledOnce()
    warn.mockRestore()
  })

  test('the option is taken to be in effect when the core says nothing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    // a command context built on its own, as in the tests of a plugin that depends on this one
    const { extension } = await createDryRunExtension({
      values: { dryRun: true },
      globalOptions: undefined
    })

    expect(extension.enabled).toBe(true)
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })
})

describe('#1087 - a global option of another plugin is written the same', () => {
  test('dry-run mode stays off, and the report gives another global option as a cause too', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    let enabled: boolean | undefined
    // it takes a value and is registered first, so the core leaves `dryRun` out
    const profiles = plugin({
      id: 'profiles',
      setup: ctx => ctx.addGlobalOption('dry-run', { type: 'string' })
    })
    const deploy = define({
      name: 'deploy',
      toKebab: true,
      run: ctx => {
        enabled = (ctx.extensions as Record<string, DryRunExtension>)[pluginId].enabled
      }
    })

    await cli(['--dry-run', 'staging'], deploy, {
      name: 'my-cli',
      usageSilent: true,
      plugins: [profiles, dryrun()]
    })

    expect(enabled).toBe(false)
    // the first report is of the core, and names the two options
    expect(warn).toHaveBeenCalledTimes(2)
    const message = warn.mock.calls[1][0] as string
    expect(message).toContain('@gunshi/plugin-dryrun')
    expect(message).toContain('another global option')
    warn.mockRestore()
  })
})

describe('extension', () => {
  test('tracks whether dry-run mode is enabled', async () => {
    const disabled = await createDryRunExtension()
    const enabled = await createDryRunExtension({ values: { dryRun: true } })

    expect(disabled.extension.enabled).toBe(false)
    expect(enabled.extension.enabled).toBe(true)
  })

  test('run executes the task when dry-run mode is disabled', async () => {
    const { extension, log } = await createDryRunExtension()
    const task = vi.fn<() => string>(() => 'actual')

    const result = await extension.run(task, { result: 'fallback' })

    expect(result).toBe('actual')
    expect(task).toHaveBeenCalledOnce()
    expect(log).not.toHaveBeenCalled()
  })

  test('run skips a void task when dry-run mode is enabled', async () => {
    const { extension, log } = await createDryRunExtension({ values: { dryRun: true } })
    let called = false
    function publish() {
      called = true
    }

    await extension.run(publish)

    expect(called).toBe(false)
    expect(log).toHaveBeenCalledWith('[dryrun] publish')
  })

  test('run returns a fallback result when dry-run mode is enabled', async () => {
    const { extension, log } = await createDryRunExtension({ values: { dryRun: true } })
    const task = vi.fn<() => string>(() => 'actual')

    const result = await extension.run(task, {
      result: 'fallback',
      message: 'create release'
    })

    expect(result).toBe('fallback')
    expect(task).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalledWith('[dryrun] create release')
  })

  test('run resolves a fallback result when dry-run mode is enabled', async () => {
    const { extension } = await createDryRunExtension({ values: { dryRun: true } })
    const task = vi.fn<() => string>(() => 'actual')

    const result = await extension.run(task, {
      resolve: async () => 'resolved'
    })

    expect(result).toBe('resolved')
    expect(task).not.toHaveBeenCalled()
  })

  test('wrap executes the function when dry-run mode is disabled', async () => {
    const { extension, log } = await createDryRunExtension()
    const write = vi.fn<(file: string) => string>(file => `wrote ${file}`)

    const wrapped = extension.wrap(write, { result: 'skipped' })
    const result = await wrapped('dist/index.js')

    expect(result).toBe('wrote dist/index.js')
    expect(write).toHaveBeenCalledWith('dist/index.js')
    expect(log).not.toHaveBeenCalled()
  })

  test('wrap returns a fallback result when dry-run mode is enabled', async () => {
    const { extension, log } = await createDryRunExtension({ values: { dryRun: true } })
    const write = vi.fn<(file: string) => string>(file => `wrote ${file}`)

    const wrapped = extension.wrap(write, {
      result: 'skipped',
      message: 'write dist/index.js'
    })
    const result = await wrapped('dist/index.js')

    expect(result).toBe('skipped')
    expect(write).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalledWith('[dryrun] write dist/index.js')
  })

  test('wrap resolves a fallback result with call arguments', async () => {
    const { extension } = await createDryRunExtension({ values: { dryRun: true } })
    const copy = vi.fn<(from: string, to: string) => string>((from, to) => `${from} -> ${to}`)

    const wrapped = extension.wrap(copy, {
      resolve: (from, to) => `${to} <= ${from}`
    })
    const result = await wrapped('src', 'dist')

    expect(result).toBe('dist <= src')
    expect(copy).not.toHaveBeenCalled()
  })

  test('uses a custom option name and prefix', async () => {
    const { extension, log } = await createDryRunExtension({
      values: { pretend: true },
      options: {
        name: 'pretend',
        prefix: '[preview]'
      }
    })
    let called = false
    function migrate() {
      called = true
    }

    await extension.run(migrate)

    expect(called).toBe(false)
    expect(log).toHaveBeenCalledWith('[preview] migrate')
  })

  test('falls back to anonymous when a function has no name', async () => {
    const { extension, log } = await createDryRunExtension({ values: { dryRun: true } })
    const task = () => {}
    Object.defineProperty(task, 'name', { value: '' })

    await extension.run(task)

    expect(log).toHaveBeenCalledWith('[dryrun] anonymous')
  })
})

async function createDryRunExtension(
  params: {
    values?: Record<string, unknown>
    options?: DryRunPluginOptions
    // the global options in effect, as the core reports them (#745). The default has the option of
    // this plugin in effect, which is the normal case
    globalOptions?: ReadonlyMap<string, ArgSchema>
  } = {}
): Promise<{
  extension: DryRunExtension
  log: ReturnType<typeof vi.fn>
}> {
  const { values = {}, options = {} } = params
  const log = vi.fn<(message: string) => void>()
  const optionName = options.name ?? 'dryRun'
  const core = {
    name: 'test',
    values,
    log,
    env: {
      // an explicit `undefined` is kept, so that the compatibility path can be exercised
      globalOptions:
        'globalOptions' in params
          ? params.globalOptions
          : new Map<string, ArgSchema>([[optionName, { type: 'boolean' }]])
    }
  } as unknown as CommandContextCore
  const plugin = dryrun(options)
  const extension = await plugin.extension.factory(core, {} as Command)

  expect(plugin.id).toBe(pluginId)

  return { extension, log }
}
