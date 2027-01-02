import { describe, expect, test } from 'vite-plus/test'
import { resolveCommandArgs as resolveCommandArgsOfCore } from '../../gunshi/src/cli/args.ts'
import { cli } from '../../gunshi/src/cli/bone.ts'
import { define } from '../../gunshi/src/definition.ts'
import {
  composeNegatableDescription,
  getPassthrough,
  isWithoutRun,
  orderGlobalOptionsLast,
  resolveArgKey,
  resolveCommandArgs,
  resolveDisplayName,
  resolveKey,
  resolveOptionNames
} from './utils.ts'

import type { ArgSchema, Args } from 'gunshi'

const _args = {
  foo: {
    type: 'string',
    description: 'Foo argument description',
    short: 'f'
  },
  bar: {
    type: 'boolean',
    description: 'Bar argument description',
    negatable: true
  }
} satisfies Args

describe('resolveArgKey', () => {
  test('basic resolving', () => {
    expect(resolveArgKey('foo')).toBe('arg:foo')
    expect(resolveArgKey<typeof _args>('bar')).toBe('arg:bar')
  })

  test('resolve with command context', () => {
    expect(resolveArgKey('foo', 'test')).toBe('test:arg:foo')
    // Infer key type from args
    expect(resolveArgKey<typeof _args>('bar', 'test')).toBe('test:arg:bar')
  })
})

describe('resolveKey', () => {
  test('basic resolving', () => {
    expect(resolveKey('foo')).toBe('foo')
  })

  test('resolve with command context', () => {
    expect(resolveKey('foo', 'test')).toBe('test:foo')
  })
})

describe('resolveDisplayName', () => {
  test('leaves the name alone without `toKebab`', () => {
    expect(resolveDisplayName('dryRun', { type: 'boolean' })).toEqual('dryRun')
  })

  test('kebab-cases the name when the command asks for it', () => {
    expect(resolveDisplayName('dryRun', { type: 'boolean' }, true)).toEqual('dry-run')
  })

  test('kebab-cases the name when the schema asks for it', () => {
    expect(resolveDisplayName('dryRun', { type: 'boolean', toKebab: true })).toEqual('dry-run')
  })
})

describe('resolveOptionNames', () => {
  test('collects the names as they are rendered', () => {
    const names = resolveOptionNames(
      { noDryRun: { type: 'boolean' }, dryRun: { type: 'boolean' } } satisfies Args,
      true
    )

    expect([...names]).toEqual(['no-dry-run', 'dry-run'])
  })

  test('two keys that render alike collapse into one name', () => {
    const names = resolveOptionNames(
      { 'no-dry-run': { type: 'boolean' }, noDryRun: { type: 'boolean' } } satisfies Args,
      true
    )

    expect([...names]).toEqual(['no-dry-run'])
  })

  test('a positional argument is left out', () => {
    const names = resolveOptionNames(
      { target: { type: 'positional' }, dryRun: { type: 'boolean' } } satisfies Args,
      true
    )

    expect([...names]).toEqual(['dry-run'])
  })

  test('a hidden argument is counted', () => {
    const names = resolveOptionNames(
      { noDryRun: { type: 'boolean', hidden: true } } satisfies Args,
      true
    )

    expect([...names]).toEqual(['no-dry-run'])
  })

  test('the `toKebab` of a schema is read per argument', () => {
    const names = resolveOptionNames({
      dryRun: { type: 'boolean', toKebab: true },
      logLevel: { type: 'boolean' }
    } satisfies Args)

    expect([...names]).toEqual(['dry-run', 'logLevel'])
  })
})

describe('resolveCommandArgs', () => {
  const globalOptions = new Map<string, ArgSchema>([
    ['help', { type: 'boolean', short: 'h', description: 'Display this help message' }],
    ['version', { type: 'boolean', short: 'v', description: 'Display this version' }]
  ])

  // `@gunshi/plugin-completion` completes the arguments with this copy, so it has to resolve them
  // as the core does when it parses and renders them
  test.each<[string, ReadonlyMap<string, ArgSchema> | undefined, Args | undefined, boolean?]>([
    [
      'the command shadows a global option by name',
      globalOptions,
      { version: { type: 'string', description: 'Version to release' } }
    ],
    [
      'the command shadows a global option that is written the same',
      new Map([...globalOptions, ['configFile', { type: 'string', toKebab: true }]]),
      { 'config-file': { type: 'string' } }
    ],
    [
      'the command shadows a global option that is written the same with its toKebab',
      new Map([...globalOptions, ['config-file', { type: 'string' }]]),
      { configFile: { type: 'string' } },
      true
    ],
    [
      'the command claims the short name of a global option',
      globalOptions,
      { verbose: { type: 'boolean', short: 'v' } }
    ],
    [
      'a positional argument claims no short name',
      globalOptions,
      // `short` means nothing on a positional argument
      { value: { type: 'positional', short: 'v' } } as Args
    ],
    [
      'two arguments of the command declare the same short name',
      globalOptions,
      { input: { type: 'string', short: 'i' }, include: { type: 'string', short: 'i' } }
    ],
    [
      'two global options written the same',
      new Map<string, ArgSchema>([
        ...globalOptions,
        ['configFile', { type: 'string', toKebab: true }],
        ['config-file', { type: 'boolean' }]
      ]),
      {}
    ],
    [
      'two boolean global options written the same',
      new Map<string, ArgSchema>([
        ...globalOptions,
        ['dryRun', { type: 'boolean' }],
        ['dry-run', { type: 'boolean' }]
      ]),
      {},
      true
    ],
    ['no global options', undefined, { port: { type: 'number' } }],
    ['no arguments', globalOptions, undefined],
    ['empty arguments', globalOptions, {}]
  ])('%s: the same result as the core', (_, globals, args, toKebab) => {
    const resolved = resolveCommandArgs(globals, args, toKebab)
    const resolvedByCore = resolveCommandArgsOfCore(globals, args, toKebab)

    expect(Object.keys(resolved)).toEqual(Object.keys(resolvedByCore))
    expect(resolved).toStrictEqual(resolvedByCore)
    expect(Object.getPrototypeOf(resolved)).toBeNull()
  })

  test('the schema of the global option is not changed', () => {
    resolveCommandArgs(globalOptions, { verbose: { type: 'boolean', short: 'v' } } satisfies Args)

    expect(globalOptions.get('version')!.short).toEqual('v')
  })
})

describe('composeNegatableDescription', () => {
  test('takes the text that places the option', () => {
    expect(composeNegatableDescription('Negate --force', '--force')).toBe('Negate --force')
    expect(composeNegatableDescription('-f, --force を打ち消す', '-f, --force')).toBe(
      '-f, --force を打ち消す'
    )
  })

  test('puts the option after a text without the placeholder, as before', () => {
    expect(composeNegatableDescription('Négation de', '--force')).toBe('Négation de --force')
  })
})

describe('isWithoutRun', () => {
  test('reads the mark that the core puts on the context of a command without run', async () => {
    const add = define({ name: 'add', run: () => {} })
    const records = define({ name: 'records', subCommands: { add } })
    const marks: boolean[] = []
    const options = {
      subCommands: { records },
      onBeforeCommand: (ctx: object) => {
        marks.push(isWithoutRun(ctx))
      }
    }

    await cli(['records'], define({ name: 'demo', run: () => {} }), options)
    await cli(['records', 'add'], define({ name: 'demo', run: () => {} }), options)

    expect(marks).toEqual([true, false])
    expect(isWithoutRun({})).toBe(false)
  })
})

describe('getPassthrough', () => {
  test('reads the mark that the core puts on the context of a command with passthrough', async () => {
    const exec = define({ name: 'exec', passthrough: true, run: () => {} })
    const test = define({ name: 'test', passthrough: 'The arguments for vitest', run: () => {} })
    const build = define({ name: 'build', passthrough: false, run: () => {} })
    const marks: unknown[] = []
    const options = {
      subCommands: { exec, test, build },
      onBeforeCommand: (ctx: object) => {
        marks.push(getPassthrough(ctx))
      }
    }

    await cli(['exec'], define({ name: 'demo', run: () => {} }), options)
    await cli(['test'], define({ name: 'demo', run: () => {} }), options)
    await cli(['build'], define({ name: 'demo', run: () => {} }), options)
    await cli([], define({ name: 'demo', run: () => {} }), options)

    expect(marks).toEqual([true, 'The arguments for vitest', undefined, undefined])
    expect(getPassthrough({})).toBeUndefined()
  })
})

describe('orderGlobalOptionsLast', () => {
  const inEffect = new Map<string, ArgSchema>([
    ['help', { type: 'boolean' }],
    ['version', { type: 'boolean' }]
  ])
  const names = (args: [string, unknown][]) => args.map(([name]) => name)

  test('puts the arguments of the command first, and the global options in effect after them, each in the order in which they are merged', () => {
    const args: [string, string][] = [
      ['help', 'h'],
      ['version', 'v'],
      ['name', 'n'],
      ['count', 'c']
    ]

    expect(names(orderGlobalOptionsLast(args, inEffect))).toEqual([
      'name',
      'count',
      'help',
      'version'
    ])
  })

  test('puts an argument that replaces a global option with the arguments of the command, where it is merged', () => {
    // the core leaves the global options that the command declares out of the ones in effect
    const args: [string, string][] = [
      ['help', 'h'],
      ['version', 'the version of the command'],
      ['name', 'n']
    ]

    expect(names(orderGlobalOptionsLast(args, new Map([['help', inEffect.get('help')]])))).toEqual([
      'version',
      'name',
      'help'
    ])
  })

  test('keeps the order without global options in effect, and leaves the arguments as they are', () => {
    const args: [string, string][] = [
      ['help', 'h'],
      ['name', 'n']
    ]

    expect(orderGlobalOptionsLast(args, undefined)).toEqual(args)
    expect(orderGlobalOptionsLast(args, new Map())).toEqual(args)
    expect(orderGlobalOptionsLast(args, inEffect)).not.toBe(args)
    expect(names(args)).toEqual(['help', 'name'])
  })
})
