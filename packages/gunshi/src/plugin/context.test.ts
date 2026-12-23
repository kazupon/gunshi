import { afterEach, beforeEach, describe, expect, expectTypeOf, test, vi } from 'vite-plus/test'
import { createCommandContext } from '../context.ts'
import { createDecorators } from '../decorators.ts'
import { createPluginContext } from './context.ts'

import type { Args } from 'args-tokens'
import type { MockInstance } from 'vite-plus/test'
import type { GunshiParams } from '../types.ts'

describe('PluginContext#addGlobalOption', () => {
  test('basic', () => {
    const decorators = createDecorators()
    const ctx = createPluginContext(decorators)
    ctx.addGlobalOption('foo', { type: 'string', description: 'foo option' })

    expect(ctx.globalOptions.size).toBe(1)
    expect(ctx.globalOptions.get('foo')).toEqual({
      type: 'string',
      description: 'foo option'
    })
  })

  test('name empty', () => {
    const decorators = createDecorators()
    const ctx = createPluginContext(decorators)

    expect(() => ctx.addGlobalOption('', { type: 'string' })).toThrow(
      'Option name must be a non-empty string'
    )
  })

  test('duplicate name', () => {
    const decorators = createDecorators()
    const ctx = createPluginContext(decorators)
    ctx.addGlobalOption('foo', { type: 'string', description: 'foo option' })

    expect(() => ctx.addGlobalOption('foo', { type: 'string' })).toThrow(
      `Global option 'foo' is already registered`
    )
  })

  describe('a short name that another global option already uses', () => {
    let warn: MockInstance<typeof console.warn>

    beforeEach(() => {
      warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    })

    afterEach(() => {
      warn.mockRestore()
    })

    test('the one that asked second is registered without it', () => {
      const ctx = createPluginContext(createDecorators())
      ctx.addGlobalOption('config', { type: 'string', short: 'c', description: 'Config file' })
      ctx.addGlobalOption('color', { type: 'boolean', short: 'c', description: 'Colorize output' })

      expect(ctx.globalOptions.get('color')).toEqual({
        type: 'boolean',
        short: undefined,
        description: 'Colorize output'
      })
    })

    test('the one that asked first keeps it', () => {
      const ctx = createPluginContext(createDecorators())
      ctx.addGlobalOption('config', { type: 'string', short: 'c', description: 'Config file' })
      ctx.addGlobalOption('color', { type: 'boolean', short: 'c', description: 'Colorize output' })

      expect(ctx.globalOptions.get('config')?.short).toBe('c')
    })

    test('the letter and both names are named in a warning', () => {
      const ctx = createPluginContext(createDecorators())
      ctx.addGlobalOption('config', { type: 'string', short: 'c' })
      ctx.addGlobalOption('color', { type: 'boolean', short: 'c' })

      expect(warn).toHaveBeenCalledTimes(1)
      expect(warn.mock.calls[0][0]).toContain(`'-c'`)
      expect(warn.mock.calls[0][0]).toContain(`'color'`)
      expect(warn.mock.calls[0][0]).toContain(`'config'`)
    })

    test('the schema that the plugin passed is left as it is', () => {
      const ctx = createPluginContext(createDecorators())
      const schema = { type: 'boolean', short: 'c' } satisfies Args[string]
      ctx.addGlobalOption('config', { type: 'string', short: 'c' })
      ctx.addGlobalOption('color', schema)

      // the plugin keeps the object it registered, which other CLIs of the same process share
      expect(schema.short).toBe('c')
    })

    test('short names that do not collide are left alone', () => {
      const ctx = createPluginContext(createDecorators())
      ctx.addGlobalOption('config', { type: 'string', short: 'c' })
      ctx.addGlobalOption('output', { type: 'string', short: 'o' })

      expect(ctx.globalOptions.get('output')?.short).toBe('o')
      expect(warn).not.toHaveBeenCalled()
    })

    test('an option with no short name says nothing', () => {
      const ctx = createPluginContext(createDecorators())
      ctx.addGlobalOption('config', { type: 'string', short: 'c' })
      ctx.addGlobalOption('color', { type: 'boolean' })
      // two of them without a short name do not collide with each other either
      ctx.addGlobalOption('output', { type: 'string' })

      expect(ctx.globalOptions.get('color')).toEqual({ type: 'boolean' })
      expect(ctx.globalOptions.get('output')).toEqual({ type: 'string' })
      expect(warn).not.toHaveBeenCalled()
    })
  })
})

type Auth = { token: string; login: () => string }
type Logger = { log: (msg: string) => void; level: string }

test('PluginContext#decorateHeaderRenderer', async () => {
  const decorators = createDecorators<GunshiParams<{ args: Args; extensions: Auth }>>()
  const ctx = createPluginContext<GunshiParams<{ args: Args; extensions: Auth }>>(decorators)

  ctx.decorateHeaderRenderer<Logger>(async (baseRenderer, cmdCtx) => {
    const result = await baseRenderer(cmdCtx)

    expectTypeOf(cmdCtx.extensions).toEqualTypeOf<Auth & Logger>()
    return `[DECORATED] ${result}`
  })

  const renderer = decorators.getHeaderRenderer()
  const mockCtx = await createCommandContext<GunshiParams<{ args: Args; extensions: Auth }>>({})
  const result = await renderer(mockCtx)

  expect(result).toBe('[DECORATED] ')
})

test('PluginContext#decorateUsageRenderer', async () => {
  const decorators = createDecorators<GunshiParams<{ args: Args; extensions: Auth }>>()
  const ctx = createPluginContext<GunshiParams<{ args: Args; extensions: Auth }>>(decorators)

  ctx.decorateUsageRenderer<Logger>(async (baseRenderer, cmdCtx) => {
    const result = await baseRenderer(cmdCtx)

    expectTypeOf(cmdCtx.extensions).toEqualTypeOf<Auth & Logger>()

    return `[USAGE] ${result}`
  })

  const renderer = decorators.getUsageRenderer()
  const mockCtx = await createCommandContext<GunshiParams<{ args: Args; extensions: Auth }>>({})
  const result = await renderer(mockCtx)

  expect(result).toBe('[USAGE] ')
})

test('PluginContext#decorateValidationErrorsRenderer', async () => {
  const decorators = createDecorators<GunshiParams<{ args: Args; extensions: Auth }>>()
  const ctx = createPluginContext<GunshiParams<{ args: Args; extensions: Auth }>>(decorators)

  ctx.decorateValidationErrorsRenderer<Logger>(async (baseRenderer, cmdCtx, error) => {
    const result = await baseRenderer(cmdCtx, error)

    expectTypeOf(cmdCtx.extensions).toEqualTypeOf<Auth & Logger>()

    return `[ERROR] ${result}`
  })

  const renderer = decorators.getValidationErrorsRenderer()
  const mockCtx = await createCommandContext<GunshiParams<{ args: Args; extensions: Auth }>>({})
  const error = new AggregateError([new Error('Test')], 'Validation failed')
  const result = await renderer(mockCtx, error)

  expect(result).toBe('[ERROR] ')
})

test('PluginContext#decorateCommand', async () => {
  const decorators = createDecorators<GunshiParams<{ args: Args; extensions: Auth }>>()
  const ctx = createPluginContext<GunshiParams<{ args: Args; extensions: Auth }>>(decorators)

  ctx.decorateCommand<Logger>(baseRunner => async ctx => {
    const result = await baseRunner(ctx)

    expectTypeOf(ctx.extensions).toEqualTypeOf<Auth & Logger>()

    return `[USAGE] ${result as string}`
  })

  const runner = decorators.commandDecorators[0]
  const mockCtx = await createCommandContext<GunshiParams<{ args: Args; extensions: Auth }>>({})
  const result = await runner(_ctx => '[TEST]')(mockCtx)

  expect(result).toBe('[USAGE] [TEST]')
})

describe('PluginContext#addCommand', () => {
  test('basic', () => {
    const decorators = createDecorators()
    const ctx = createPluginContext(decorators)
    const command = {
      name: 'test',
      description: 'Test command',
      run: () => {
        console.log('test')
      }
    }

    ctx.addCommand('test', command)

    expect(ctx.subCommands.size).toBe(1)
    expect(ctx.subCommands.get('test')).toEqual(command)
    expect(ctx.hasCommand('test')).toBe(true)
  })

  test('with initial sub commands', () => {
    const decorators = createDecorators()
    const initialCommand = {
      name: 'initial',
      description: 'Initial command',
      run: () => {
        console.log('initial')
      }
    }
    const initialSubCommands = new Map([['initial', initialCommand]])

    const ctx = createPluginContext(decorators, initialSubCommands)

    expect(ctx.subCommands.size).toBe(1)
    expect(ctx.subCommands.get('initial')).toEqual(initialCommand)

    const newCommand = {
      name: 'new',
      description: 'New command',
      run: () => {
        console.log('new')
      }
    }

    ctx.addCommand('new', newCommand)

    expect(ctx.subCommands.size).toBe(2)
    expect(ctx.subCommands.get('new')).toEqual(newCommand)
    expect(ctx.hasCommand('new')).toBe(true)
  })

  test('lazy command', () => {
    const decorators = createDecorators()
    const ctx = createPluginContext(decorators)
    const lazyCommand = Object.assign(
      () => ({
        name: 'lazy',
        description: 'Lazy command',
        run: () => {
          console.log('lazy')
        }
      }),
      {
        commandName: 'lazy',
        description: 'Lazy command'
      }
    )

    ctx.addCommand('lazy', lazyCommand)

    expect(ctx.subCommands.size).toBe(1)
    expect(ctx.subCommands.get('lazy')).toEqual(lazyCommand)
    expect(ctx.hasCommand('lazy')).toBe(true)
  })

  test('name empty', () => {
    const decorators = createDecorators()
    const ctx = createPluginContext(decorators)
    const command = {
      name: 'test',
      description: 'Test command',
      run: () => {
        console.log('test')
      }
    }

    expect(() => ctx.addCommand('', command)).toThrow('Command name must be a non-empty string')
  })

  test('duplicate name', () => {
    const decorators = createDecorators()
    const ctx = createPluginContext(decorators)
    const command = {
      name: 'test',
      description: 'Test command',
      run: () => {
        console.log('test')
      }
    }

    ctx.addCommand('test', command)

    expect(() => ctx.addCommand('test', command)).toThrow(`Command 'test' is already registered`)
  })

  test.each([
    { title: 'undefined', value: undefined },
    { title: 'null', value: null },
    { title: 'false', value: false },
    { title: '0', value: 0 },
    { title: 'an empty string', value: '' }
  ])('$title is not added (#1045)', ({ value }) => {
    const ctx = createPluginContext(createDecorators())
    const command = { name: 'debug', run: () => {} }

    ctx.addCommand('debug', value as unknown as typeof command)

    expect(ctx.subCommands.size).toBe(0)
    expect(ctx.hasCommand('debug')).toBe(false)

    // the name is still free for another plugin
    ctx.addCommand('debug', command)

    expect(ctx.subCommands.get('debug')).toEqual(command)
  })
})

describe('PluginContext#hasCommand', () => {
  test('returns true for existing command', () => {
    const decorators = createDecorators()
    const ctx = createPluginContext(decorators)
    const command = {
      name: 'test',
      description: 'Test command',
      run: () => {
        console.log('test')
      }
    }

    ctx.addCommand('test', command)

    expect(ctx.hasCommand('test')).toBe(true)
  })

  test('returns false for non-existing command', () => {
    const decorators = createDecorators()
    const ctx = createPluginContext(decorators)

    expect(ctx.hasCommand('nonexistent')).toBe(false)
  })
})

describe('PluginContext#subCommands', () => {
  test('returns readonly map', () => {
    const decorators = createDecorators()
    const ctx = createPluginContext(decorators)
    const command = {
      name: 'test',
      description: 'Test command',
      run: () => {
        console.log('test')
      }
    }

    ctx.addCommand('test', command)

    const subCommands = ctx.subCommands
    expect(subCommands.size).toBe(1)
    expect(subCommands.get('test')).toEqual(command)

    // verify that it's a new Map instance (readonly)
    expect(subCommands).not.toBe(ctx.subCommands)
  })
})
