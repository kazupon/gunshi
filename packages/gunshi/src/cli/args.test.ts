import { afterEach, beforeEach, describe, expect, test, vi } from 'vite-plus/test'
import { resolveCommandArgs } from './args.ts'

import type { ArgSchema, Args } from '../types.ts'

describe('resolveCommandArgs', () => {
  const globalOptions = new Map<string, ArgSchema>([
    ['help', { type: 'boolean', short: 'h', description: 'Display this help message' }],
    ['version', { type: 'boolean', short: 'v', description: 'Display this version' }]
  ])

  test('the global options come first, and the command shadows them by name', () => {
    const args: Args = resolveCommandArgs(globalOptions, {
      version: { type: 'string', description: 'Version to release' }
    } satisfies Args)

    expect(Object.keys(args)).toEqual(['help', 'version'])
    expect(args.version).toEqual({ type: 'string', description: 'Version to release' })
  })

  test.each<[string, string, ArgSchema, Args, boolean?]>([
    [
      'the global option has toKebab',
      'configFile',
      { type: 'string', short: 'c', toKebab: true },
      { 'config-file': { type: 'boolean' } }
    ],
    [
      'the argument has toKebab',
      'config-file',
      { type: 'string', short: 'c' },
      { configFile: { type: 'boolean', toKebab: true } }
    ],
    [
      'the command has toKebab',
      'config-file',
      { type: 'string', short: 'c' },
      { configFile: { type: 'boolean' } },
      true
    ]
  ])(
    'the command shadows a global option that is written the same: %s',
    (_, name, schema, own, toKebab) => {
      const args: Args = resolveCommandArgs(
        new Map([...globalOptions, [name, schema]]),
        own,
        toKebab
      )

      expect(Object.keys(args)).toEqual(['help', 'version', ...Object.keys(own)])
    }
  )

  test('a positional argument is not written as an option, so it shadows none', () => {
    const args: Args = resolveCommandArgs(
      new Map<string, ArgSchema>([['config-file', { type: 'string' }]]),
      { configFile: { type: 'positional', toKebab: true } } satisfies Args
    )

    expect(Object.keys(args)).toEqual(['config-file', 'configFile'])
  })

  test('a global option gives up a short name that the command claims', () => {
    // the return type is the one of the command, as the core resolves it: the global options are
    // there at run time, so the result is read through `Args` to reach them
    const args: Args = resolveCommandArgs(globalOptions, {
      verbose: { type: 'boolean', short: 'v' }
    } satisfies Args)

    expect(args.version.short).toBeUndefined()
    expect(args.version.type).toEqual('boolean')
    expect(args.help.short).toEqual('h')
  })

  test('the schema of the global option is not changed', () => {
    resolveCommandArgs(globalOptions, { verbose: { type: 'boolean', short: 'v' } } satisfies Args)

    expect(globalOptions.get('version')!.short).toEqual('v')
  })

  test('a positional argument claims no short name', () => {
    const args: Args = resolveCommandArgs(globalOptions, {
      // `short` means nothing on a positional argument
      value: { type: 'positional', short: 'v' }
    } as Args)

    expect(args.version.short).toEqual('v')
  })

  describe('two arguments of the command that are written the same', () => {
    let warn: ReturnType<typeof vi.spyOn>
    beforeEach(() => {
      warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    })
    afterEach(() => {
      warn.mockRestore()
    })

    test('the first one keeps the short name, and the other one its long name', () => {
      const declared = {
        input: { type: 'string', short: 'i', hidden: true },
        include: { type: 'string', short: 'i', description: 'Include' }
      } satisfies Args
      const args: Args = resolveCommandArgs(globalOptions, declared)

      expect(args.input).toBe(declared.input)
      expect(args.include).toEqual({ type: 'string', description: 'Include' })
      // the definition of the command is not changed
      expect(declared.include.short).toBe('i')
    })

    test('a positional argument is not written as an option, so it has neither of the names', () => {
      const args: Args = resolveCommandArgs(
        globalOptions,
        {
          // `short` means nothing on a positional argument
          userName: { type: 'positional', short: 'u' },
          'user-name': { type: 'string', short: 'u' }
        } as Args,
        true,
        'add'
      )

      expect(args['user-name'].short).toBe('u')
      expect(warn).not.toHaveBeenCalled()
    })

    test('only the ones of the command that runs are reported', () => {
      const args = {
        userName: { type: 'string', short: 'u' },
        'user-name': { type: 'string', short: 'u' }
      } satisfies Args

      expect(() => resolveCommandArgs(globalOptions, args, true)).not.toThrow()
      expect(warn).not.toHaveBeenCalled()

      resolveCommandArgs(globalOptions, args, false, 'add')
      expect(warn.mock.calls).toEqual([
        [
          `Short name '-u' of the argument 'user-name' of the command 'add' is already used by 'userName'. ` +
            `Argument 'user-name' is used without it.`
        ]
      ])
      expect(() => resolveCommandArgs(globalOptions, args, true, 'add')).toThrow(
        new TypeError(
          `Arguments 'userName' and 'user-name' of the command 'add' are both '--user-name': rename one of them`
        )
      )
    })
  })

  test('without global options, the arguments of the command are all there is', () => {
    const args = resolveCommandArgs(undefined, { port: { type: 'number' } } satisfies Args)

    expect(Object.keys(args)).toEqual(['port'])
  })

  test('without arguments, the global options are all there is', () => {
    expect(Object.keys(resolveCommandArgs(globalOptions))).toEqual(['help', 'version'])
  })

  test('the result has no prototype, so an argument cannot be named after one', () => {
    expect(Object.getPrototypeOf(resolveCommandArgs(globalOptions, {}))).toBeNull()
  })
})
