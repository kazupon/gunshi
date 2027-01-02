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

  test('two global options written the same: the first one keeps the name, and the other is left out', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const globals = new Map<string, ArgSchema>([
        ...globalOptions,
        ['configFile', { type: 'string', toKebab: true }],
        ['config-file', { type: 'boolean' }]
      ])
      const args: Args = resolveCommandArgs(globals, {}, undefined, 'add')

      expect(Object.keys(args)).toEqual(['help', 'version', 'configFile'])
      expect(args.configFile).toEqual({ type: 'string', toKebab: true })
      expect(warn.mock.calls).toEqual([
        [
          `Long name '--config-file' of the global option 'config-file' is already used by 'configFile'. ` +
            `Global option 'config-file' is left out.`
        ]
      ])

      // the command's `toKebab` writes them the same too, and only the command that runs is told
      warn.mockClear()
      const byCommand: Args = resolveCommandArgs(
        new Map<string, ArgSchema>([
          ['configFile', { type: 'string' }],
          ['config-file', { type: 'boolean' }]
        ]),
        {},
        true
      )
      expect(Object.keys(byCommand)).toEqual(['configFile'])
      expect(warn).not.toHaveBeenCalled()

      // an argument that replaces the first one by key is written under its own name, so the
      // other global option is a different name and stays
      const replaced: Args = resolveCommandArgs(globals, {
        configFile: { type: 'string' }
      } satisfies Args)
      expect(Object.keys(replaced)).toEqual(['help', 'version', 'configFile', 'config-file'])

      // a positional global option is never written as a long name, so it neither claims the
      // name nor is left out for it, in either registration order
      warn.mockClear()
      const positionalFirst: Args = resolveCommandArgs(
        new Map<string, ArgSchema>([
          ['configFile', { type: 'positional', toKebab: true }],
          ['config-file', { type: 'boolean' }]
        ]),
        {},
        undefined,
        'add'
      )
      expect(Object.keys(positionalFirst)).toEqual(['configFile', 'config-file'])
      const positionalLater: Args = resolveCommandArgs(
        new Map<string, ArgSchema>([
          ['config-file', { type: 'boolean' }],
          ['configFile', { type: 'positional', toKebab: true }]
        ]),
        {},
        undefined,
        'add'
      )
      expect(Object.keys(positionalLater)).toEqual(['config-file', 'configFile'])
      expect(warn).not.toHaveBeenCalled()

      // when the later global option is the one replaced by key, the command argument takes its
      // place under its own name, so there is no collision to warn about
      const laterReplaced: Args = resolveCommandArgs(
        new Map<string, ArgSchema>([
          ['config-file', { type: 'boolean' }],
          ['configFile', { type: 'string', toKebab: true }]
        ]),
        { configFile: { type: 'string' } } satisfies Args,
        undefined,
        'add'
      )
      expect(Object.keys(laterReplaced)).toEqual(['config-file', 'configFile'])
      expect(laterReplaced.configFile).toEqual({ type: 'string' })
      expect(warn).not.toHaveBeenCalled()
    } finally {
      warn.mockRestore()
    }
  })

  test('two global options written the same both stay when both take a value, or neither does', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      // two booleans, as a `dryRun` from one plugin and a `dry-run` from another on a command
      // with `toKebab`, so `--dry-run` turns both on
      const booleans: Args = resolveCommandArgs(
        new Map<string, ArgSchema>([
          ['dryRun', { type: 'boolean' }],
          ['dry-run', { type: 'boolean' }]
        ]),
        {},
        true,
        'add'
      )
      expect(Object.keys(booleans)).toEqual(['dryRun', 'dry-run'])

      // two options that both take a value stay too
      const values: Args = resolveCommandArgs(
        new Map<string, ArgSchema>([
          ['configFile', { type: 'string', toKebab: true }],
          ['config-file', { type: 'string' }]
        ]),
        {},
        undefined,
        'add'
      )
      expect(Object.keys(values)).toEqual(['configFile', 'config-file'])

      expect(warn).not.toHaveBeenCalled()
    } finally {
      warn.mockRestore()
    }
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
