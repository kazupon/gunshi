import i18n from '@gunshi/plugin-i18n'
import { afterEach, describe, expect, test, vi } from 'vite-plus/test'
import { cli } from '../../gunshi/src/cli.ts'
import { createCommandContext } from '../../gunshi/src/context.ts'
import { define, lazy } from '../../gunshi/src/definition.ts'
import { plugin } from '../../gunshi/src/plugin/core.ts'
import type { CliOptions } from '../../gunshi/src/types.ts'
import renderer from './index.ts'
import { renderUsage } from './usage.ts'
import { displayWidth } from './width.ts'

import type {
  ArgSchema,
  Args,
  Command,
  DefaultGunshiParams,
  GunshiParams,
  LazyCommand
} from '@gunshi/plugin'
import type { I18nExtension } from '@gunshi/plugin-i18n'
import type { UsageRendererExtension } from './types.ts'

afterEach(() => {
  vi.resetAllMocks()
})

/**
 * type aliases for renderUsage
 */

type WithI18nAndRenderer = GunshiParams<{
  args: Args
  extensions: {
    'g:i18n': I18nExtension<DefaultGunshiParams> | Promise<I18nExtension<DefaultGunshiParams>>
    'g:renderer': UsageRendererExtension<DefaultGunshiParams>
  }
}>

type WithRendererOnly = GunshiParams<{
  args: Args
  extensions: {
    'g:renderer': UsageRendererExtension<DefaultGunshiParams>
  }
}>

/**
 * setup the plugins
 */

const i18nPlugin = i18n()
const rendererPlugin = renderer()

/**
 * mocks for tests
 */

const NOOP = async () => {}

const SHOW = {
  args: {
    foo: {
      type: 'string',
      short: 'f',
      description: 'The foo option'
    },
    bar: {
      type: 'boolean',
      negatable: true,
      short: 'B',
      description: 'The bar option'
    },
    baz: {
      type: 'number',
      short: 'b',
      default: 42,
      description: 'The baz option'
    },
    qux: {
      type: 'string',
      short: 'q',
      required: true,
      description: 'The qux option'
    },
    log: {
      type: 'enum',
      short: 'l',
      description: 'The log option',
      choices: ['debug', 'info', 'warn', 'error'],
      default: 'info'
    },
    positional1: {
      type: 'positional',
      description: 'The positional argument 1'
    }
  },
  name: 'show',
  description: 'A show command',
  examples: `# Example 1\n$ test --foo bar --bar --baz 42 --qux quux\n# Example 2\n$ test -f bar -b 42 -q quux`,
  run: NOOP
} as Command<GunshiParams<{ args: Args }>>

const COMMANDS = new Map<string, Command<any> | LazyCommand<any>>()
COMMANDS.set('show', SHOW)
COMMANDS.set('command1', {
  name: 'command1',
  args: {
    foo: {
      type: 'string',
      short: 'f',
      description: 'The foo option'
    }
  },
  description: 'this is command1',
  run: NOOP
})
COMMANDS.set('command2', () =>
  Promise.resolve({
    name: 'command2',
    options: {
      bar: {
        type: 'boolean',
        short: 'b',
        description: 'The bar option'
      }
    },
    description: 'this is command2',
    run: NOOP
  })
)

/**
 * tests for renderUsage
 */

test('basic', async () => {
  const command = {
    args: {
      foo: {
        type: 'string',
        short: 'f',
        description: 'The foo option'
      },
      bar: {
        type: 'boolean',
        description: 'The bar option'
      },
      baz: {
        type: 'number',
        short: 'b',
        default: 42,
        description: 'The baz option'
      },
      qux: {
        type: 'string',
        short: 'q',
        required: true,
        description: 'The qux option'
      }
    },
    name: 'test',
    description: 'A test command',
    examples: `# Example 1\n$ test --foo bar --bar --baz 42 --qux quux\n# Example 2\n$ test -f bar -b 42 -q quux`,
    run: NOOP
  } as Command<GunshiParams<{ args: Args }>>
  const ctx = await createCommandContext({
    args: command.args,
    callMode: 'subCommand',
    command,
    extensions: {
      [i18nPlugin.id]: i18nPlugin.extension,
      [rendererPlugin.id]: rendererPlugin.extension
    },
    cliOptions: {
      cwd: '/path/to/cmd1',
      name: 'cmd1',
      description: 'this is command line'
    }
  })

  expect(await renderUsage<WithI18nAndRenderer>(ctx)).toMatchSnapshot()
})

test('no arguments', async () => {
  const command = {
    name: 'test',
    description: 'A test command',
    examples: `# Example 1\n$test\n# Example 2\n$ test`,
    run: async () => {
      // something here
    }
  } as Command<GunshiParams<{ args: Args }>>
  const ctx = await createCommandContext({
    callMode: 'subCommand',
    command,
    extensions: {
      [i18nPlugin.id]: i18nPlugin.extension,
      [rendererPlugin.id]: rendererPlugin.extension
    },
    cliOptions: {
      cwd: '/path/to/cmd1',
      version: '0.0.0',
      name: 'cmd1'
    }
  })

  expect(await renderUsage<WithI18nAndRenderer>(ctx)).toMatchSnapshot()
})

test('no required on optional arguments', async () => {
  const command = {
    args: {
      foo: {
        type: 'string',
        short: 'f',
        description: 'The foo option'
      },
      bar: {
        type: 'boolean',
        description: 'The bar option'
      },
      baz: {
        type: 'number',
        short: 'b',
        default: 42,
        description: 'The baz option'
      }
    },
    name: 'test',
    description: 'A test command',
    run: NOOP
  } as Command<GunshiParams<{ args: Args }>>
  const ctx = await createCommandContext({
    args: command.args,
    callMode: 'subCommand',
    command,
    extensions: {
      [i18nPlugin.id]: i18nPlugin.extension,
      [rendererPlugin.id]: rendererPlugin.extension
    },
    cliOptions: {
      cwd: '/path/to/cmd1',
      version: '0.0.0',
      name: 'cmd1'
    }
  })

  expect(await renderUsage<WithI18nAndRenderer>(ctx)).toMatchSnapshot()
})

test('positional arguments', async () => {
  const command = {
    args: {
      foo: {
        type: 'positional',
        description: 'The foo argument'
      },
      bar: {
        type: 'positional',
        description: 'The bar argument'
      }
    },
    name: 'test',
    description: 'A test command',
    run: NOOP
  } as Command<GunshiParams<{ args: Args }>>

  const ctx = await createCommandContext({
    args: command.args!,
    explicit: {},
    values: {},
    positionals: [],
    rest: [],
    argv: [],
    tokens: [], // dummy, due to test
    omitted: false,
    callMode: 'subCommand',
    command,
    extensions: {
      [i18nPlugin.id]: i18nPlugin.extension,
      [rendererPlugin.id]: rendererPlugin.extension
    },
    cliOptions: {
      cwd: '/path/to/cmd1',
      version: '0.0.0',
      name: 'cmd1'
    }
  })

  expect(await renderUsage<WithI18nAndRenderer>(ctx)).toMatchSnapshot()
})

test('mixed positionals and optionals', async () => {
  const command = {
    args: {
      foo: {
        type: 'positional',
        description: 'The foo argument'
      },
      bar: {
        type: 'string',
        short: 'b',
        description: 'The bar option'
      },
      baz: {
        type: 'positional',
        description: 'The bar argument'
      },
      qux: {
        type: 'enum',
        description: 'The qux option',
        choices: ['a', 'b', 'c']
      }
    },
    name: 'test',
    description: 'A test command',
    run: NOOP
  } as Command<GunshiParams<{ args: Args }>>

  const ctx = await createCommandContext({
    args: command.args,
    callMode: 'subCommand',
    command,
    extensions: {
      [i18nPlugin.id]: i18nPlugin.extension,
      [rendererPlugin.id]: rendererPlugin.extension
    },
    cliOptions: {
      cwd: '/path/to/cmd1',
      version: '0.0.0',
      name: 'cmd1'
    }
  })

  expect(await renderUsage<WithI18nAndRenderer>(ctx)).toMatchSnapshot()
})

test('hidden optional args are omitted from usage and options', async () => {
  const command = {
    args: {
      visible: {
        type: 'string',
        short: 'v',
        description: 'The visible option'
      },
      hidden: {
        type: 'string',
        short: 'h',
        hidden: true,
        description: 'The hidden option'
      }
    },
    name: 'test',
    description: 'A command with hidden optional args',
    run: NOOP
  } satisfies Command<GunshiParams<{ args: Args }>>

  const ctx = await createCommandContext({
    args: command.args,
    callMode: 'subCommand',
    command,
    extensions: {
      [i18nPlugin.id]: i18nPlugin.extension,
      [rendererPlugin.id]: rendererPlugin.extension
    },
    cliOptions: {
      cwd: '/path/to/cmd1',
      version: '0.0.0',
      name: 'cmd1'
    }
  })

  const usage = await renderUsage<WithI18nAndRenderer>(ctx)

  expect(usage).toContain('USAGE:\n  cmd1 test [OPTIONS]')
  expect(usage).toContain('The visible option')
  expect(usage).not.toContain('--hidden')
  expect(usage).not.toContain('The hidden option')
})

test('hidden boolean negatable options do not generate negated entry', async () => {
  const command = {
    args: {
      visible: {
        type: 'boolean',
        short: 'v',
        description: 'Visible boolean'
      },
      hidden: {
        type: 'boolean',
        short: 'h',
        negatable: true,
        hidden: true,
        description: 'Hidden boolean'
      }
    },
    name: 'test',
    description: 'A command with hidden negatable option',
    run: NOOP
  } satisfies Command<GunshiParams<{ args: Args }>>

  const ctx = await createCommandContext({
    args: command.args,
    callMode: 'subCommand',
    command,
    extensions: {
      [i18nPlugin.id]: i18nPlugin.extension,
      [rendererPlugin.id]: rendererPlugin.extension
    },
    cliOptions: {
      cwd: '/path/to/cmd1',
      version: '0.0.0',
      name: 'cmd1'
    }
  })

  const usage = await renderUsage<WithI18nAndRenderer>(ctx)

  expect(usage).toContain('--visible')
  expect(usage).not.toContain('--hidden')
  expect(usage).not.toContain('--no-hidden')
})

test('hidden positional args are omitted from usage and arguments', async () => {
  const command = {
    args: {
      visible: {
        type: 'positional',
        description: 'The visible positional argument'
      },
      hidden: {
        type: 'positional',
        hidden: true,
        description: 'The hidden positional argument'
      }
    },
    name: 'test',
    description: 'A command with positional args',
    run: NOOP
  } satisfies Command<GunshiParams<{ args: Args }>>

  const ctx = await createCommandContext({
    args: command.args,
    callMode: 'subCommand',
    command,
    extensions: {
      [i18nPlugin.id]: i18nPlugin.extension,
      [rendererPlugin.id]: rendererPlugin.extension
    },
    cliOptions: {
      cwd: '/path/to/cmd1',
      version: '0.0.0',
      name: 'cmd1'
    }
  })

  const usage = await renderUsage<WithI18nAndRenderer>(ctx)

  expect(usage).toContain('ARGUMENTS:')
  expect(usage).toContain('visible           The visible positional argument')
  expect(usage).not.toContain('hidden')
})

test('hidden-only args do not show options or arguments sections', async () => {
  const command = {
    args: {
      hiddenOptional: {
        type: 'string',
        hidden: true,
        description: 'The hidden optional argument'
      },
      hiddenPositional: {
        type: 'positional',
        hidden: true,
        description: 'The hidden positional argument'
      }
    },
    name: 'test',
    description: 'A command with hidden args only',
    run: NOOP
  } satisfies Command<GunshiParams<{ args: Args }>>

  const ctx = await createCommandContext({
    args: command.args,
    callMode: 'subCommand',
    command,
    explicit: {},
    values: {},
    positionals: [],
    rest: [],
    argv: [],
    tokens: [],
    omitted: false,
    extensions: {
      [i18nPlugin.id]: i18nPlugin.extension,
      [rendererPlugin.id]: rendererPlugin.extension
    },
    cliOptions: {
      cwd: '/path/to/cmd1',
      version: '0.0.0',
      name: 'cmd1'
    }
  })

  const usage = await renderUsage<WithI18nAndRenderer>(ctx)

  expect(usage).toContain('USAGE:\n  cmd1 test')
  expect(usage).not.toContain('[OPTIONS]')
  expect(usage).not.toContain('ARGUMENTS:')
  expect(usage).not.toContain('The hidden optional argument')
  expect(usage).not.toContain('The hidden positional argument')
})

test('multiple positional arguments', async () => {
  const command = {
    args: {
      foo: {
        type: 'positional',
        description: 'The foo argument'
      },
      bar: {
        type: 'positional',
        description: 'The bar argument',
        multiple: true
      }
    },
    name: 'test',
    description: 'A test command',
    run: NOOP
  } as Command<GunshiParams<{ args: Args }>>

  const ctx = await createCommandContext({
    args: command.args!,
    explicit: {},
    values: {},
    positionals: [],
    rest: [],
    argv: [],
    tokens: [], // dummy, due to test
    omitted: false,
    callMode: 'subCommand',
    command,
    extensions: {
      [i18nPlugin.id]: i18nPlugin.extension,
      [rendererPlugin.id]: rendererPlugin.extension
    },
    cliOptions: {
      cwd: '/path/to/cmd1',
      version: '0.0.0',
      name: 'cmd1'
    }
  })

  expect(await renderUsage<WithI18nAndRenderer>(ctx)).toMatchSnapshot()
})

test('optional positional arguments', async () => {
  const command = {
    args: {
      query: {
        type: 'positional',
        required: false,
        description: 'SQL query to execute'
      },
      file: {
        type: 'positional',
        description: 'Input file'
      },
      fallback: {
        type: 'positional',
        default: 'stdin',
        description: 'Fallback source'
      }
    },
    name: 'test',
    description: 'A test command',
    run: NOOP
  } as Command<GunshiParams<{ args: Args }>>

  const ctx = await createCommandContext({
    args: command.args!,
    explicit: {},
    values: {},
    positionals: [],
    rest: [],
    argv: [],
    tokens: [], // dummy, due to test
    omitted: false,
    callMode: 'subCommand',
    command,
    extensions: {
      [i18nPlugin.id]: i18nPlugin.extension,
      [rendererPlugin.id]: rendererPlugin.extension
    },
    cliOptions: {
      cwd: '/path/to/cmd1',
      version: '0.0.0',
      name: 'cmd1'
    }
  })

  expect(await renderUsage<WithI18nAndRenderer>(ctx)).toMatchSnapshot()
})

test('multiple positional arguments with required', async () => {
  const command = {
    args: {
      foo: {
        type: 'positional',
        description: 'The foo argument'
      },
      bar: {
        type: 'positional',
        description: 'The bar argument',
        multiple: true,
        required: true
      }
    },
    name: 'test',
    description: 'A test command',
    run: NOOP
  } as Command<GunshiParams<{ args: Args }>>

  const ctx = await createCommandContext({
    args: command.args!,
    explicit: {},
    values: {},
    positionals: [],
    rest: [],
    argv: [],
    tokens: [], // dummy, due to test
    omitted: false,
    callMode: 'subCommand',
    command,
    extensions: {
      [i18nPlugin.id]: i18nPlugin.extension,
      [rendererPlugin.id]: rendererPlugin.extension
    },
    cliOptions: {
      cwd: '/path/to/cmd1',
      version: '0.0.0',
      name: 'cmd1'
    }
  })

  expect(await renderUsage<WithI18nAndRenderer>(ctx)).toMatchSnapshot()
})

test('shows the default of an option named like a built-in option or a negated form', async () => {
  const command = define({
    name: 'tool',
    args: {
      version: { type: 'string', default: '2', description: 'The version to use' },
      'no-cache': { type: 'string', default: 'dir', description: 'Where not to cache' },
      force: { type: 'boolean', negatable: true, default: true, description: 'Force' }
    },
    run: vi.fn<() => void>()
  })

  const usage = (await cli(['--help'], command, { name: 'tool', usageSilent: true })) as string
  const row = (option: string) => usage.split('\n').find(line => line.includes(option))

  expect(row('--version <version>')).toContain('The version to use (default: 2)')
  expect(row('--no-cache <no-cache>')).toContain('Where not to cache (default: dir)')
  expect(row('--force')).toContain('Force (default: true)')
  // the negated form, and the built-in `--help`, have no default
  expect(row('--no-force')).not.toContain('default')
  expect(row('--help')).not.toContain('default')
})

test.each([true, false])(
  'keeps both options when a negated form shares a key but not a spelling (negatable first: %s)',
  async negatableFirst => {
    const option = { type: 'string', default: 'x', description: 'A separate option' } as const
    const dryRun = { type: 'boolean', negatable: true, toKebab: true } as const
    const command = define({
      name: 'tool',
      args: negatableFirst ? { dryRun, 'no-dryRun': option } : { 'no-dryRun': option, dryRun },
      run: NOOP
    })

    const usage = (await cli(['--help'], command, {
      name: 'tool',
      usageSilent: true,
      usageOptionType: true
    })) as string

    expect(usage).toMatch(/--no-dryRun <no-dryRun> +\[string\] +A separate option \(default: x\)$/m)
    expect(usage).toMatch(/--no-dry-run +\[boolean\] +Negate --dry-run$/m)
  }
)

test.each<[string, Args, RegExp]>([
  [
    'a hidden option',
    {
      'no-dryRun': { type: 'string', hidden: true, description: 'Not for the help' },
      dryRun: { type: 'boolean', negatable: true, toKebab: true }
    },
    /--no-dry-run +\[boolean\] +Negate --dry-run$/m
  ],
  [
    'a positional argument',
    {
      'no-cache': { type: 'positional', required: false, description: 'A file' },
      cache: { type: 'boolean', negatable: true }
    },
    /--no-cache +\[boolean\] +Negate --cache$/m
  ]
])('a negated form that has the key of %s describes itself', async (_, args, row) => {
  const command = define({ name: 'tool', args, run: NOOP })

  const usage = (await cli(['--help'], command, {
    name: 'tool',
    usageSilent: true,
    usageOptionType: true
  })) as string

  expect(usage).toMatch(row)
})

test('no examples', async () => {
  const command = {
    args: {
      foo: {
        type: 'string',
        short: 'f',
        description: 'The foo option'
      },
      bar: {
        type: 'boolean',
        description: 'The bar option'
      },
      baz: {
        type: 'number',
        short: 'b',
        default: 42,
        description: 'The baz option'
      },
      qux: {
        type: 'string',
        short: 'q',
        required: true,
        description: 'The qux option'
      }
    },
    name: 'test',
    description: 'A test command',
    run: NOOP
  } as Command<GunshiParams<{ args: Args }>>
  const ctx = await createCommandContext({
    args: command.args,
    callMode: 'subCommand',
    command,
    extensions: {
      [i18nPlugin.id]: i18nPlugin.extension,
      [rendererPlugin.id]: rendererPlugin.extension
    },
    cliOptions: {
      cwd: '/path/to/cmd1',
      version: '0.0.0',
      name: 'cmd1'
    }
  })

  expect(await renderUsage<WithI18nAndRenderer>(ctx)).toMatchSnapshot()
})

test('enable usageOptionType', async () => {
  const command = {
    args: {
      foo: {
        type: 'string',
        short: 'f',
        description: 'The foo option'
      },
      bar: {
        type: 'boolean',
        description: 'The bar option'
      },
      baz: {
        type: 'number',
        short: 'b',
        default: 42,
        description: 'The baz option'
      },
      qux: {
        type: 'string',
        short: 'q',
        required: true,
        description: 'The qux option'
      }
    },
    name: 'test',
    description: 'A test command',
    examples: `# Example 1\n$ test --foo bar --bar --baz 42 --qux quux\n# Example 2\n$ test -f bar -b 42 -q quux`,
    run: NOOP
  } as Command<GunshiParams<{ args: Args }>>
  const ctx = await createCommandContext({
    args: command.args,
    callMode: 'subCommand',
    command,
    extensions: {
      [i18nPlugin.id]: i18nPlugin.extension,
      [rendererPlugin.id]: rendererPlugin.extension
    },
    cliOptions: {
      usageOptionType: true,
      leftMargin: 4,
      middleMargin: 12,
      cwd: '/path/to/cmd1',
      version: '0.0.0',
      name: 'cmd1'
    }
  })

  expect(await renderUsage<WithI18nAndRenderer>(ctx)).toMatchSnapshot()
})

test('sub commands', async () => {
  const ctx = await createCommandContext({
    args: SHOW.args,
    omitted: true,
    command: SHOW,
    extensions: {
      [i18nPlugin.id]: i18nPlugin.extension,
      [rendererPlugin.id]: rendererPlugin.extension
    },
    cliOptions: {
      cwd: '/path/to/cmd1',
      version: '0.0.0',
      name: 'cmd1',
      subCommands: COMMANDS
    }
  })

  expect(await renderUsage<WithI18nAndRenderer>(ctx)).toMatchSnapshot()
})

test('kebab-case arguments with toKebab option', async () => {
  const command = {
    args: {
      fooBar: {
        type: 'string',
        short: 'f',
        description: 'The fooBar option',
        toKebab: true
      },
      bazQux: {
        type: 'boolean',
        description: 'The bazQux option',
        toKebab: true,
        negatable: true
      },
      camelCase: {
        type: 'number',
        short: 'c',
        default: 42,
        description: 'The camelCase option',
        toKebab: true
      },
      kebabCaseRequired: {
        type: 'string',
        short: 'k',
        required: true,
        description: 'The kebabCaseRequired option',
        toKebab: true
      }
    },
    name: 'test',
    description: 'A test command with kebab-case arguments',
    examples: `# Example with kebab-case\n$ test --foo-bar value --baz-qux --camel-case 42 --kebab-case-required value\n# Example with negated option\n$ test --no-baz-qux --foo-bar value --kebab-case-required value`,
    run: NOOP
  } as Command<GunshiParams<{ args: Args }>>
  const ctx = await createCommandContext({
    args: command.args,
    callMode: 'subCommand',
    command,
    extensions: {
      [i18nPlugin.id]: i18nPlugin.extension,
      [rendererPlugin.id]: rendererPlugin.extension
    },
    cliOptions: {
      cwd: '/path/to/cmd1',
      name: 'cmd1',
      description: 'this is command line'
    }
  })

  expect(await renderUsage<WithI18nAndRenderer>(ctx)).toMatchSnapshot()
})

test('kebab-case arguments with Command.toKebab option', async () => {
  const command = {
    args: {
      fooBar: {
        type: 'string',
        short: 'f',
        description: 'The fooBar option'
      },
      bazQux: {
        type: 'boolean',
        description: 'The bazQux option',
        toKebab: true
      },
      camelCase: {
        type: 'number',
        short: 'c',
        default: 42,
        description: 'The camelCase option'
      },
      kebabCaseRequired: {
        type: 'string',
        short: 'k',
        required: true,
        description: 'The kebabCaseRequired option'
      }
    },
    name: 'test',
    description: 'A test command with kebab-case arguments',
    examples: `# Example with kebab-case\n$ test --foo-bar value --baz-qux --camel-case 42 --kebab-case-required value\n# Example with negated option\n$ test --no-baz-qux --foo-bar value --kebab-case-required value`,
    toKebab: true,
    run: NOOP
  } as Command<GunshiParams<{ args: Args }>>
  const ctx = await createCommandContext({
    args: command.args,
    callMode: 'subCommand',
    command,
    extensions: {
      [i18nPlugin.id]: i18nPlugin.extension,
      [rendererPlugin.id]: rendererPlugin.extension
    },
    cliOptions: {
      cwd: '/path/to/cmd1',
      name: 'cmd1',
      description: 'this is command line'
    }
  })

  expect(await renderUsage<WithI18nAndRenderer>(ctx)).toMatchSnapshot()
})

test('not install i18n plugin', async () => {
  const ctx = await createCommandContext({
    args: SHOW.args,
    callMode: 'subCommand',
    command: SHOW,
    extensions: {
      [rendererPlugin.id]: rendererPlugin.extension
    },
    cliOptions: {
      cwd: '/path/to/cmd1',
      version: '0.0.0',
      name: 'cmd1',
      subCommands: COMMANDS
    }
  })

  expect(await renderUsage<WithRendererOnly>(ctx)).toMatchSnapshot()
})

test('internal commands are filtered out', async () => {
  const COMMANDS_WITH_INTERNAL = new Map<string, Command<WithRendererOnly>>([
    [
      'public',
      {
        name: 'public',
        description: 'Public command',
        run: NOOP
      }
    ],
    [
      'internal',
      {
        name: 'internal',
        description: 'Internal command',
        internal: true,
        run: NOOP
      }
    ],
    [
      'another',
      {
        name: 'another',
        description: 'Another public command',
        run: NOOP
      }
    ]
  ])

  const ctx = await createCommandContext({
    omitted: true,
    callMode: 'subCommand',
    extensions: {
      [rendererPlugin.id]: rendererPlugin.extension
    },
    cliOptions: {
      cwd: '/path/to/cmd',
      version: '1.0.0',
      name: 'test-cli',
      subCommands: COMMANDS_WITH_INTERNAL
    }
  })

  const usage = await renderUsage<WithRendererOnly>(ctx)

  // internal command should not appear in usage
  expect(usage).toContain('public')
  expect(usage).toContain('another')
  expect(usage).not.toContain('internal')
  expect(usage).not.toContain('Internal command')
})

describe('#768 - plugin-added commands include the entry in top-level help', () => {
  const entry = define({
    name: 'build',
    description: 'Build the project',
    args: { target: { type: 'positional', description: 'Build target' } },
    run: NOOP
  })

  const commands = {
    clean: define({ name: 'clean', description: 'Clean artifacts', run: NOOP }),
    lint: define({ name: 'lint', description: 'Run linter', run: NOOP })
  }

  function addCommands(selected: Record<string, Command>): ReturnType<typeof plugin> {
    return plugin({
      id: 'issue-768-tools',
      setup(ctx) {
        for (const [name, command] of Object.entries(selected)) {
          ctx.addCommand(name, command)
        }
      }
    })
  }

  function commandRows(usage: string): string[] {
    const lines = usage.split('\n')
    const start = lines.indexOf('COMMANDS:')
    const end = lines.indexOf('', start)
    return start === -1 || end === -1
      ? []
      : lines.slice(start + 1, end).map(line => line.trim().split(/\s{2,}/)[0])
  }

  test.each([1, 2])('matches user-registered help with %s plugin command(s)', async count => {
    const selected = Object.fromEntries(Object.entries(commands).slice(0, count))
    const options = { name: 'mycli', renderHeader: null, usageSilent: true }
    const userHelp = await cli(['--help'], entry, {
      ...options,
      subCommands: selected
    })
    const pluginHelp = await cli(['--help'], entry, {
      ...options,
      plugins: [addCommands(selected)]
    })

    expect(pluginHelp).toBe(userHelp)
    expect(commandRows(pluginHelp!)).toEqual(['[build] <target>', ...Object.keys(selected)])
  })

  test('does not add the root entry to nested help', async () => {
    const remote = define({
      name: 'remote',
      description: 'Manage remotes',
      subCommands: commands,
      run: NOOP
    })
    const usage = await cli(['remote', '--help'], entry, {
      name: 'mycli',
      renderHeader: null,
      usageSilent: true,
      plugins: [addCommands({ remote })]
    })

    expect(commandRows(usage!)).toEqual(['[remote]', 'clean', 'lint'])
    expect(usage).not.toContain('[build]')
  })

  test('keeps the registry unchanged and caches the synthesized entry', async () => {
    const entry = { name: 'build', entry: true, run: NOOP } as Command
    const clean = { name: 'clean', run: NOOP } as Command
    const subCommands = new Map([['clean', clean]])
    const context = await createCommandContext({
      command: entry,
      omitted: true,
      cliOptions: {
        name: 'mycli',
        subCommands,
        entryCommand: entry
      } as CliOptions,
      extensions: { [rendererPlugin.id]: rendererPlugin.extension }
    })
    const extension = context.extensions[rendererPlugin.id]
    const first = await extension.loadCommands()
    const second = await extension.loadCommands()

    expect(first).toBe(second)
    expect(first.map((command: Command) => command.name)).toEqual(['build', 'clean'])
    expect([...subCommands.keys()]).toEqual(['clean'])
  })

  test('uses the anonymous fallback when localizing a synthesized entry', async () => {
    const entry = {
      entry: true,
      resource: () => Promise.resolve({ description: 'Default command' }),
      run: NOOP
    } as unknown as Command
    const subCommands = new Map([['clean', { name: 'clean', run: NOOP } as Command]])
    const context = await createCommandContext({
      command: entry,
      omitted: true,
      cliOptions: {
        name: 'mycli',
        subCommands,
        entryCommand: entry
      } as CliOptions,
      extensions: {
        [i18nPlugin.id]: i18nPlugin.extension,
        [rendererPlugin.id]: rendererPlugin.extension
      }
    })

    const usage = await renderUsage<WithI18nAndRenderer>(context)

    expect(usage).toContain('[mycli]')
    expect(usage).toContain('Default command')
  })
})

describe('the order of the commands section', () => {
  function commandRows(usage: string): string[] {
    const lines = usage.split('\n')
    const start = lines.indexOf('COMMANDS:')
    const end = lines.indexOf('', start)
    return lines.slice(start + 1, end).map(line => line.trim().split(/\s{2,}/)[0])
  }

  test('lists the commands by name in the collation of English, not of the default locale', async () => {
    const localeCompare = vi.spyOn(String.prototype, 'localeCompare')
    try {
      const subCommands = Object.fromEntries(
        ['deploy', 'Build', 'apply', 'b_c', 'check', 'Chat'].map(name => [
          name,
          define({ name, description: `Run ${name}`, run: NOOP })
        ])
      )
      const usage = await cli(
        ['--help'],
        define({ name: 'main', description: 'Main', run: NOOP }),
        {
          name: 'tool',
          renderHeader: null,
          usageSilent: true,
          subCommands
        }
      )

      expect(commandRows(usage!)).toEqual([
        '[main]',
        'apply',
        'b_c',
        'Build',
        'Chat',
        'check',
        'deploy'
      ])
      expect(localeCompare).not.toHaveBeenCalled()
    } finally {
      localeCompare.mockRestore()
    }
  })
})

describe('#727 - the commands section describes each listed command', () => {
  type TestCommand = Command<GunshiParams<{ args: Args }>>
  type TestLazyCommand = LazyCommand<GunshiParams<{ args: Args }>>

  async function renderCommandsSection(
    subCommands: Map<string, TestCommand | TestLazyCommand>,
    running?: TestCommand,
    overrides: { name?: string } = { name: 'my-cli' }
  ): Promise<string[]> {
    const ctx = await createCommandContext({
      args: running?.args || {},
      omitted: true,
      command: running,
      extensions: {
        [rendererPlugin.id]: rendererPlugin.extension
      },
      cliOptions: {
        cwd: '/path/to/cmd',
        version: '0.0.0',
        ...overrides,
        subCommands
      }
    })
    const lines = (await renderUsage<WithRendererOnly>(ctx)).split('\n')
    const start = lines.indexOf('COMMANDS:')
    const end = lines.indexOf('', start)
    return lines.slice(start + 1, end)
  }

  /**
   * Take the symbol of each row, that is everything before the description column.
   *
   * @param rows - The rows of the commands section
   * @returns The symbol of each row
   */
  function symbolsOf(rows: string[]): string[] {
    return rows.map(row => row.trim().split(/\s{2,}/)[0])
  }

  const ENTRY = {
    name: 'greet',
    description: 'Greet someone',
    entry: true,
    args: {
      name: { type: 'positional', description: 'Name to greet' },
      loud: { type: 'boolean', description: 'Shout' }
    },
    run: NOOP
  } as TestCommand

  const PUSH = {
    name: 'push',
    description: 'Push things',
    args: { remote: { type: 'positional', description: 'Remote name' } },
    run: NOOP
  } as TestCommand

  const STATUS = {
    name: 'status',
    description: 'Show status',
    run: NOOP
  } as TestCommand

  const TIDY = {
    name: 'tidy',
    description: 'Tidy up',
    args: { level: { type: 'string', default: 'low', description: 'Level' } },
    run: NOOP
  } as TestCommand

  test('each row shows the arguments that its own command declares', async () => {
    const rows = await renderCommandsSection(
      new Map([
        ['greet', ENTRY],
        ['push', PUSH],
        ['status', STATUS],
        ['tidy', TIDY]
      ]),
      ENTRY
    )

    expect(symbolsOf(rows)).toEqual([
      '[greet] [OPTIONS] <name>',
      'push <remote>',
      'status',
      'tidy [OPTIONS]'
    ])
  })

  test('the arguments of the running command do not leak into the other rows', async () => {
    const rows = await renderCommandsSection(
      new Map([
        ['greet', ENTRY],
        ['status', STATUS]
      ]),
      ENTRY
    )

    expect(rows.filter(row => row.includes('<name>'))).toHaveLength(1)
    expect(rows.find(row => row.includes('status'))).not.toContain('<')
  })

  test('a hidden argument is not shown in the row of its command', async () => {
    const secret = {
      name: 'secret',
      description: 'Secret command',
      args: {
        token: { type: 'string', description: 'Token', hidden: true },
        target: { type: 'positional', description: 'Target', hidden: true }
      },
      run: NOOP
    } as TestCommand

    const rows = await renderCommandsSection(
      new Map([
        ['greet', ENTRY],
        ['secret', secret],
        ['status', STATUS]
      ]),
      ENTRY
    )

    expect(symbolsOf(rows)).toEqual(['[greet] [OPTIONS] <name>', 'secret', 'status'])
  })

  test('a lazy command is described by the definition, without running its loader', async () => {
    const loader = vi.fn<() => Promise<TestCommand>>(async () => ({
      name: 'build',
      args: { watch: { type: 'boolean', description: 'Watch' } },
      run: NOOP
    }))
    const build = Object.assign(loader, {
      commandName: 'build',
      description: 'Build the project',
      args: { target: { type: 'positional', description: 'Target' } }
    }) as unknown as TestLazyCommand

    const bare = Object.assign(
      vi.fn<() => Promise<TestCommand>>(async () => ({
        name: 'test',
        args: { watch: { type: 'boolean' } },
        run: NOOP
      })),
      { commandName: 'test', description: 'Test the project' }
    ) as unknown as TestLazyCommand

    const rows = await renderCommandsSection(
      new Map([
        ['build', build],
        ['test', bare]
      ])
    )

    expect(symbolsOf(rows)).toEqual(['build <target>', 'test'])
    expect(loader).not.toHaveBeenCalled()
  })

  test('the descriptions are aligned, and a row without one has no trailing space', async () => {
    const quiet = { name: 'quiet', run: NOOP } as TestCommand
    const rows = await renderCommandsSection(
      new Map([
        ['greet', ENTRY],
        ['push', PUSH],
        ['quiet', quiet]
      ]),
      ENTRY
    )

    /**
     * A row is `<left margin><symbol><gap><description>`, and a symbol never contains
     * two spaces in a row, so the first gap is where the description starts.
     */
    const describedColumns = rows
      .map(row => /\s{2,}(?=\S)/.exec(row.slice(2)))
      .filter(matched => matched !== null)
      .map(matched => matched.index + matched[0].length)

    expect(describedColumns).toHaveLength(2)
    expect(new Set(describedColumns).size).toBe(1)
    expect(rows.find(row => row.includes('quiet'))).toBe('  quiet')
  })

  test('an anonymous entry command is shown with the name of the cli', async () => {
    const anonymous = { description: 'The default command', entry: true, run: NOOP } as TestCommand
    const rows = await renderCommandsSection(
      new Map([
        ['(anonymous)', anonymous],
        ['status', STATUS]
      ]),
      anonymous
    )

    expect(symbolsOf(rows)).toEqual(['[my-cli]', 'status'])
  })

  test('an anonymous entry command of a cli with no name falls back to the command word', async () => {
    const anonymous = { description: 'The default command', entry: true, run: NOOP } as TestCommand
    const rows = await renderCommandsSection(
      new Map([
        ['(anonymous)', anonymous],
        ['status', STATUS]
      ]),
      anonymous,
      {} // no `name` in the cli options
    )

    expect(symbolsOf(rows)).toEqual(['[COMMAND]', 'status'])
  })
})

describe('#732 - an argument whose name starts with `no-` is described by itself', () => {
  async function render(args: Args, usageOptionType = false, withI18n = true) {
    const command = { args, name: 'main', description: 'Main', run: NOOP } as Command<
      GunshiParams<{ args: Args }>
    >
    const ctx = await createCommandContext({
      args,
      callMode: 'subCommand',
      command,
      extensions: withI18n
        ? {
            [i18nPlugin.id]: i18nPlugin.extension,
            [rendererPlugin.id]: rendererPlugin.extension
          }
        : { [rendererPlugin.id]: rendererPlugin.extension },
      cliOptions: { name: 'my-cli', version: '0.0.0', usageOptionType }
    })
    return withI18n
      ? await renderUsage<WithI18nAndRenderer>(ctx)
      : await renderUsage<WithRendererOnly>(ctx)
  }

  test('carries its own description, not the one of the argument the prefix reaches', async () => {
    const usage = await render(
      {
        emoji: { type: 'string', description: 'Emoji style' },
        'no-emoji': { type: 'boolean', description: 'Disable emoji' }
      },
      false,
      false
    )

    expect(usage).toContain('--no-emoji')
    expect(usage).toContain('Disable emoji')
    // the description of `--emoji` used to be repeated on the row of `--no-emoji`
    expect(usage).not.toMatch(/--no-emoji\s+Emoji style/)
  })

  test('is not announced as the negated form of an option that is not negatable', async () => {
    const usage = await render(
      { widgets: { type: 'boolean' }, 'no-widgets': { type: 'boolean' } },
      false,
      false
    )

    expect(usage).toContain('--no-widgets')
    expect(usage).not.toContain('Negate ')
  })

  test('is typed by its own schema', async () => {
    const usage = await render(
      {
        emoji: { type: 'string', description: 'Emoji style' },
        'no-emoji': { type: 'boolean', description: 'Disable emoji' }
      },
      true,
      false
    )

    expect(usage).toMatch(/--no-emoji\s+\[boolean\]/)
  })

  test('does not throw when the prefix reaches nothing and the type is shown', async () => {
    await expect(
      render(
        { 'no-widgets': { type: 'boolean', description: 'Build without widgets' } },
        true,
        false
      )
    ).resolves.toContain('Build without widgets')
  })

  test('does not throw when the prefix reaches nothing and there is no description', async () => {
    // the i18n plugin answers with an empty string, which used to reach the composition below it
    await expect(render({ 'no-widgets': { type: 'boolean' } })).resolves.toContain('--no-widgets')
  })

  test('does not throw for the negated form of an option that is itself called `no-...`', async () => {
    const usage = await render({
      'no-cache': { type: 'boolean', negatable: true, description: 'Skip the cache' }
    })

    expect(usage).toContain('Skip the cache')
    expect(usage).toMatch(/--no-no-cache\s+Negate --no-cache/)
  })

  test('the negated form of a negatable option is unchanged', async () => {
    const usage = await render(
      { force: { type: 'boolean', short: 'f', negatable: true, description: 'Force' } },
      false,
      false
    )

    expect(usage).toMatch(/--no-force\s+Negate -f, --force/)
  })
})

describe('#800 - an `enum` argument without `choices`', () => {
  // with a `parse` function, args-tokens resolves an `enum` argument without `choices`
  const parse = (value: string) => value.toUpperCase()

  async function render(args: Args, usageOptionType = false, withI18n = false) {
    const command = { args, name: 'main', description: 'Main', run: NOOP } as Command<
      GunshiParams<{ args: Args }>
    >
    const ctx = await createCommandContext({
      args,
      callMode: 'subCommand',
      command,
      extensions: withI18n
        ? {
            [i18nPlugin.id]: i18nPlugin.extension,
            [rendererPlugin.id]: rendererPlugin.extension
          }
        : { [rendererPlugin.id]: rendererPlugin.extension },
      cliOptions: { name: 'my-cli', version: '0.0.0', usageOptionType }
    })
    return withI18n
      ? await renderUsage<WithI18nAndRenderer>(ctx)
      : await renderUsage<WithRendererOnly>(ctx)
  }

  test('is shown without a list of choices', async () => {
    const usage = await render({ level: { type: 'enum', parse, description: 'Log level' } })

    expect(usage).toMatch(/^ {2}--level <level>\s+Log level$/m)
    expect(usage).not.toContain('choices')
  })

  test('shows its default alone', async () => {
    const usage = await render({
      level: { type: 'enum', parse, default: 'info', description: 'Log level' }
    })

    expect(usage).toMatch(/^ {2}--level <level>\s+Log level \(default: info\)$/m)
  })

  test('shows its type with `usageOptionType`', async () => {
    const usage = await render({ level: { type: 'enum', parse, description: 'Log level' } }, true)

    expect(usage).toMatch(/^ {2}--level <level>\s+\[enum\]\s+Log level$/m)
  })

  test('is shown without a list of choices with the i18n plugin', async () => {
    const usage = await render(
      { level: { type: 'enum', parse, description: 'Log level' } },
      false,
      true
    )

    expect(usage).toMatch(/^ {2}--level <level>\s+Log level$/m)
  })

  test('an argument with `choices` still lists them', async () => {
    const usage = await render({
      level: { type: 'enum', choices: ['debug', 'info'], default: 'info', description: 'Log level' }
    })

    expect(usage).toContain('Log level (default: info, choices: debug | info)')
  })
})

describe('#743 - `toKebab` brings two keys under one name', () => {
  async function render(args: Args, toKebab = true): Promise<string> {
    const command = { args, name: 'main', description: 'Main', toKebab, run: NOOP } as Command<
      GunshiParams<{ args: Args }>
    >
    const ctx = await createCommandContext({
      args,
      callMode: 'subCommand',
      command,
      extensions: { [rendererPlugin.id]: rendererPlugin.extension },
      cliOptions: { name: 'my-cli', version: '0.0.0' }
    })
    return await renderUsage<WithRendererOnly>(ctx)
  }

  // the rows of `--no-dry-run`, whatever their description
  function negatedRows(usage: string): string[] {
    return usage.split('\n').filter(line => /^\s*--no-dry-run\s/.test(line))
  }

  const negatable = {
    type: 'boolean',
    short: 'd',
    negatable: true,
    description: 'Dry run'
  } satisfies ArgSchema

  test.each([
    ['a camelCase key', 'noDryRun'],
    ['a key that is already kebab-case', 'no-dry-run'],
    ['a key that is the negated form as written', 'no-dryRun']
  ])('is listed once, described by the argument that owns it (%s)', async (_, own) => {
    const usage = await render({
      [own]: { type: 'boolean', description: 'Never run for real' },
      dryRun: negatable
    })

    expect(negatedRows(usage)).toHaveLength(1)
    expect(negatedRows(usage)[0]).toContain('Never run for real')
    expect(usage).not.toContain('Negate ')
  })

  test('the order in which the two are declared makes no difference', async () => {
    const usage = await render({
      dryRun: negatable,
      noDryRun: { type: 'boolean', description: 'Never run for real' }
    })

    expect(negatedRows(usage)).toHaveLength(1)
    expect(negatedRows(usage)[0]).toContain('Never run for real')
  })

  test('`toKebab` of the schema is read the same way', async () => {
    const usage = await render(
      {
        noDryRun: { type: 'boolean', toKebab: true, description: 'Never run for real' },
        dryRun: { ...negatable, toKebab: true }
      },
      false
    )

    expect(negatedRows(usage)).toHaveLength(1)
    expect(negatedRows(usage)[0]).toContain('Never run for real')
  })

  test('a hidden argument owns the name too, so neither of them is listed', async () => {
    const usage = await render({
      noDryRun: { type: 'boolean', hidden: true, description: 'Never run for real' },
      dryRun: negatable
    })

    expect(negatedRows(usage)).toHaveLength(0)
    expect(usage).not.toContain('Never run for real')
    expect(usage).toMatch(/-d, --dry-run\s+Dry run/)
  })

  test('a positional argument of that name does not take it', async () => {
    // a positional is never spelled as an option, so it cannot claim `--no-dry-run`
    const usage = await render({
      noDryRun: { type: 'positional', description: 'What not to run' },
      dryRun: negatable
    })

    expect(negatedRows(usage)).toHaveLength(1)
    expect(negatedRows(usage)[0]).toContain('Negate -d, --dry-run')
  })

  test('without `toKebab` the two are different names, and both are listed', async () => {
    const usage = await render(
      {
        noDryRun: { type: 'boolean', description: 'Never run for real' },
        dryRun: negatable
      },
      false
    )

    expect(usage).toMatch(/--noDryRun\s+Never run for real/)
    expect(usage).toMatch(/--no-dryRun\s+Negate -d, --dryRun/)
  })
})

describe('#747 - the CLI is named the same way in the "for more info" block', () => {
  type TestCommand = Command<GunshiParams<{ args: Args }>>

  const ENTRY = { name: 'entry', description: 'Entry', entry: true, run: NOOP } as TestCommand
  const CMD1 = { name: 'cmd1', description: 'C1', run: NOOP } as TestCommand
  const CMD2 = { name: 'cmd2', description: 'C2', run: NOOP } as TestCommand
  const REMOTE = { name: 'remote', description: 'Remote', entry: true, run: NOOP } as TestCommand
  const ADD = { name: 'add', description: 'Add', run: NOOP } as TestCommand
  const REMOVE = { name: 'remove', description: 'Remove', run: NOOP } as TestCommand

  const jaPlugin = i18n({
    locale: 'ja-JP',
    builtinResources: {
      'ja-JP': {
        COMMAND: 'コマンド',
        FORMORE: '詳細は、コマンドと`--help`フラグを実行してください'
      }
    }
  })

  async function renderPage(
    options: {
      name?: string
      commandPath?: string[]
      subCommands?: Map<string, TestCommand>
      locale?: boolean
    } = {}
  ): Promise<string> {
    const subCommands =
      options.subCommands ??
      new Map<string, TestCommand>([
        ['entry', ENTRY],
        ['cmd1', CMD1],
        ['cmd2', CMD2]
      ])
    const ctx = await createCommandContext({
      args: {},
      omitted: true,
      commandPath: options.commandPath ?? [],
      command: options.commandPath?.length ? REMOTE : ENTRY,
      extensions: options.locale
        ? { [jaPlugin.id]: jaPlugin.extension, [rendererPlugin.id]: rendererPlugin.extension }
        : { [rendererPlugin.id]: rendererPlugin.extension },
      cliOptions: { version: '0.0.0', ...(options.name ? { name: options.name } : {}), subCommands }
    })
    return options.locale
      ? await renderUsage<WithI18nAndRenderer>(ctx)
      : await renderUsage<WithRendererOnly>(ctx)
  }

  /**
   * Take the lines of the block that follows the `for more info` heading.
   *
   * @param usage - A rendered usage
   * @returns The lines of the block, trimmed
   */
  function forMoreLines(usage: string): string[] {
    const lines = usage.split('\n')
    const start = lines.findIndex(line => line.trim().endsWith(':') && line.includes('--help'))
    expect(start).toBeGreaterThan(-1)
    const rest = lines.slice(start + 1)
    const end = rest.findIndex(line => line.trim() === '')
    return (end === -1 ? rest : rest.slice(0, end)).map(line => line.trim())
  }

  const NESTED = new Map<string, TestCommand>([
    ['remote', REMOTE],
    ['add', ADD],
    ['remove', REMOVE]
  ])

  test('a CLI with no name uses the placeholder the rest of the page uses', async () => {
    const lines = forMoreLines(await renderPage())

    expect(lines).toEqual(['COMMAND <COMMAND> --help'])
  })

  test('a CLI with no name never says `undefined`', async () => {
    expect(await renderPage()).not.toContain('undefined')
  })

  test('a CLI with a name is unchanged', async () => {
    const lines = forMoreLines(await renderPage({ name: 'my-cli' }))

    expect(lines).toEqual(['my-cli <COMMAND> --help'])
  })

  test('the placeholder is localized', async () => {
    const lines = forMoreLines(await renderPage({ locale: true }))

    expect(lines).toEqual(['コマンド <コマンド> --help'])
  })

  test('a nested command keeps the path behind the placeholder', async () => {
    const lines = forMoreLines(await renderPage({ commandPath: ['remote'], subCommands: NESTED }))

    expect(lines).toEqual(['COMMAND remote <COMMAND> --help'])
  })

  test('a nested command of a named CLI is unchanged', async () => {
    const lines = forMoreLines(
      await renderPage({ name: 'my-cli', commandPath: ['remote'], subCommands: NESTED })
    )

    expect(lines).toEqual(['my-cli remote <COMMAND> --help'])
  })

  test('the block is one line, however many commands the section lists', async () => {
    const many = new Map<string, TestCommand>(
      ['a', 'b', 'c', 'd', 'e'].map(name => [
        name,
        { name, description: name.toUpperCase(), run: NOOP } as TestCommand
      ])
    )
    const usage = await renderPage({ name: 'my-cli', subCommands: many })

    expect(forMoreLines(usage)).toEqual(['my-cli <COMMAND> --help'])
    // each command is named once, in the commands section
    expect(usage.split('\n').filter(line => line.trim().startsWith('my-cli a'))).toEqual([])
  })

  test('the block and the usage line name the CLI with the same word', async () => {
    // whatever `resolveEntry()` falls back to, the page has to say it in both places
    const usage = await renderPage()
    const usageLine = usage.split('\n')[1].trim()

    expect(forMoreLines(usage)[0].split(' ')[0]).toBe(usageLine.split(' ')[0])
  })
})

describe('#750 - a falsy default is a default', () => {
  type TestCommand = Command<GunshiParams<{ args: Args }>>

  async function render(args: Args, subCommands?: Map<string, TestCommand>): Promise<string> {
    const command = { args, name: 'app', description: 'App', run: NOOP } as TestCommand
    const ctx = await createCommandContext({
      args,
      omitted: subCommands !== undefined,
      command,
      extensions: { [rendererPlugin.id]: rendererPlugin.extension },
      cliOptions: { cwd: '/path/to/app', name: 'app', version: '0.0.0', subCommands }
    })
    return await renderUsage<WithRendererOnly>(ctx)
  }

  test.each([
    ['a number default of `0`', { retries: { type: 'number', default: 0 } }, 'retries'],
    ['an empty string default', { tag: { type: 'string', default: '' } }, 'tag'],
    ['a custom default of `0`', { size: { type: 'custom', default: 0 } }, 'size']
  ])('is shown as the default of the option (%s)', async (_, args, name) => {
    const usage = await render(args as Args)
    const row = usage.split('\n').find(line => line.includes(`--${name}`))!

    // the value is in angle brackets whether the option has a default or not, and the default follows
    expect(row).toContain(`--${name} <${name}>`)
    expect(row).toContain('(default: ')
  })

  test.each([
    { value: '', shown: '(default: "")' },
    { value: '  ', shown: '(default: "  ")' },
    { value: '\t', shown: String.raw`(default: "\t")` },
    { value: [], shown: '(default: [])' },
    { value: [''], shown: '(default: [""])' },
    // the other values are shown as they are
    { value: ' - ', shown: '(default:  - )' },
    { value: ['a', 'b'], shown: '(default: a,b)' }
  ])('a default that cannot be seen is written as in JSON: $shown', async ({ value, shown }) => {
    const multiple = Array.isArray(value)
    const usage = await render({ tag: { type: 'string', multiple, default: value } } as Args)
    const row = usage.split('\n').find(line => line.includes('--tag'))!

    expect(row.slice(row.indexOf('(default: '))).toBe(shown)
  })

  test('a choice that cannot be seen is written in the same way', async () => {
    const quote = { type: 'enum', choices: ['', 'single', 'double'], default: '' } as const
    const usage = await render({ quote })

    expect(usage).toContain('(default: "", choices: "" | single | double)')
  })

  test('an argument with no default has its value in angle brackets too', async () => {
    const usage = await render({ name: { type: 'string', description: 'Name' } })

    expect(usage).toContain('--name <name>')
  })

  test('the usage line is `[OPTIONS]` when every option has a default, falsy or not', async () => {
    const usage = await render({
      retries: { type: 'number', default: 0 },
      tag: { type: 'string', default: '' },
      quiet: { type: 'boolean', default: false }
    })

    expect(usage).toContain('app [OPTIONS]')
  })

  test('the usage line is `[OPTIONS]` while one option has no default', async () => {
    const usage = await render({
      retries: { type: 'number', default: 0 },
      name: { type: 'string' }
    })

    expect(usage).toContain('app [OPTIONS]')
  })

  test('the row shows the default that the option has', async () => {
    const usage = await render({ retries: { type: 'number', default: 0, description: 'Retries' } })
    const row = usage.split('\n').find(line => line.includes('--retries'))!

    expect(row).toContain('<retries>')
    expect(row).toContain('(default: 0)')
  })

  test('a command in the commands section is listed the same way', async () => {
    const alpha = {
      name: 'alpha',
      description: 'Alpha',
      args: { verbose: { type: 'boolean', default: false } },
      run: NOOP
    } as TestCommand
    const beta = {
      name: 'beta',
      description: 'Beta',
      args: { level: { type: 'string', default: 'low' } },
      run: NOOP
    } as TestCommand

    const usage = await render(
      {},
      new Map([
        ['alpha', alpha],
        ['beta', beta]
      ])
    )
    const rows = usage.split('\n')

    expect(rows.find(row => row.includes('alpha'))).toContain('alpha [OPTIONS]')
    expect(rows.find(row => row.includes('beta'))).toContain('beta [OPTIONS]')
  })
})

describe('#748 - the commands section is localized', () => {
  type TestCommand = Command<GunshiParams<{ args: Args }>>

  async function commandsSection(
    subCommands: Map<string, TestCommand | LazyCommand<GunshiParams<{ args: Args }>>>,
    running: TestCommand,
    withI18n = true
  ): Promise<string[]> {
    const ctx = await createCommandContext({
      args: running.args || {},
      omitted: true,
      command: running,
      extensions: withI18n
        ? {
            [i18nPlugin.id]: i18nPlugin.extension,
            [rendererPlugin.id]: rendererPlugin.extension
          }
        : { [rendererPlugin.id]: rendererPlugin.extension },
      cliOptions: { cwd: '/path/to/cmd', name: 'my-cli', version: '0.0.0', subCommands }
    })
    const usage = withI18n
      ? await renderUsage<WithI18nAndRenderer>(ctx)
      : await renderUsage<WithRendererOnly>(ctx)
    const lines = usage.split('\n')
    const start = lines.indexOf('COMMANDS:')
    return lines.slice(start + 1, lines.indexOf('', start))
  }

  // the description lives only in the resource
  const CREATE = {
    name: 'create',
    resource: () => Promise.resolve({ description: 'Create a resource' }),
    run: NOOP
  } as unknown as TestCommand

  // both a plain description and a resource
  const REMOVE = {
    name: 'remove',
    description: 'plain remove',
    resource: () => Promise.resolve({ description: 'Remove a resource' }),
    run: NOOP
  } as unknown as TestCommand

  // neither
  const BARE = { name: 'bare', run: NOOP } as TestCommand

  const ENTRY = {
    name: 'manage',
    description: 'plain manage',
    entry: true,
    resource: () => Promise.resolve({ description: 'Manage resources' }),
    run: NOOP
  } as unknown as TestCommand

  const TREE = new Map<string, TestCommand | LazyCommand<GunshiParams<{ args: Args }>>>([
    ['manage', ENTRY],
    ['create', CREATE],
    ['remove', REMOVE],
    ['bare', BARE]
  ])

  test('a description that lives only in the resource is shown', async () => {
    const rows = await commandsSection(TREE, ENTRY)

    expect(rows.find(row => row.includes('create'))).toContain('Create a resource')
  })

  test('the resource wins over the plain description', async () => {
    const rows = await commandsSection(TREE, ENTRY)

    expect(rows.find(row => row.includes('remove'))).toContain('Remove a resource')
    expect(rows.join('\n')).not.toContain('plain remove')
  })

  test('the entry command is localized too', async () => {
    const rows = await commandsSection(TREE, ENTRY)

    expect(rows.find(row => row.includes('manage'))).toContain('Manage resources')
    expect(rows.join('\n')).not.toContain('plain manage')
  })

  test('a command with neither is left without a description', async () => {
    const rows = await commandsSection(TREE, ENTRY)
    const bare = rows.find(row => row.includes('bare'))!

    expect(bare.trim()).toEqual('bare')
  })

  test('without the i18n plugin, the plain description is what is shown', async () => {
    const rows = await commandsSection(TREE, ENTRY, false)

    expect(rows.find(row => row.includes('remove'))).toContain('plain remove')
    expect(rows.find(row => row.includes('manage'))).toContain('plain manage')
    // a command whose description lives only in its resource has none to show
    expect(rows.find(row => row.includes('create'))!.trim()).toEqual('create')
  })

  test('a lazy command is described by its definition, without running the loader', async () => {
    const loader = vi.fn(() => Promise.resolve(NOOP))
    const deploy = lazy(loader, {
      name: 'deploy',
      description: 'plain deploy',
      resource: () => Promise.resolve({ description: 'Deploy the app' })
    } as never) as unknown as LazyCommand<GunshiParams<{ args: Args }>>
    const tree = new Map<string, TestCommand | LazyCommand<GunshiParams<{ args: Args }>>>([
      ['manage', ENTRY],
      ['deploy', deploy]
    ])

    const rows = await commandsSection(tree, ENTRY)

    expect(rows.find(row => row.includes('deploy'))).toContain('Deploy the app')
    expect(loader).not.toHaveBeenCalled()
  })
})

describe('#749 - the columns are aligned by the width a terminal draws', () => {
  type TestCommand = Command<GunshiParams<{ args: Args }>>

  async function usageOf(args: Args, subCommands?: Map<string, TestCommand>): Promise<string> {
    const command = { args, name: 'main', description: 'Main', run: NOOP } as TestCommand
    const ctx = await createCommandContext({
      args,
      omitted: subCommands !== undefined,
      command,
      extensions: { [rendererPlugin.id]: rendererPlugin.extension },
      cliOptions: { cwd: '/path/to/main', name: 'my-cli', version: '0.0.0', subCommands }
    })
    return await renderUsage<WithRendererOnly>(ctx)
  }

  /**
   * The column each description starts at, measured the way a terminal would.
   *
   * @param usage - The rendered usage
   * @param heading - The section to look at
   * @returns The column of every row of the section
   */
  function descriptionColumns(usage: string, heading: string): number[] {
    const lines = usage.split('\n')
    const start = lines.indexOf(`${heading}:`)
    const columns: number[] = []
    for (let i = start + 1; i < lines.length && lines[i].trim() !== ''; i++) {
      const row = lines[i]
      // the indent first, so that the run of spaces below is the one before the description
      const indent = row.length - row.trimStart().length
      const rest = row.slice(indent)
      const separator = /\s{2,}/.exec(rest)
      if (separator) {
        const prefix = rest.slice(0, separator.index + separator[0].length)
        columns.push(indent + displayWidth(prefix))
      }
    }
    return columns
  }

  test('the commands section lines up with a full-width command name', async () => {
    const deploy = {
      name: '配置',
      description: 'Deploy it',
      args: { target: { type: 'string', description: 'Target' } },
      run: NOOP
    } as TestCommand
    const build = { name: 'build', description: 'Build it', run: NOOP } as TestCommand

    const usage = await usageOf(
      {},
      new Map([
        ['配置', deploy],
        ['build', build]
      ])
    )

    expect(new Set(descriptionColumns(usage, 'COMMANDS')).size).toEqual(1)
  })

  test('the arguments section lines up with a full-width name', async () => {
    const usage = await usageOf({
      対象: { type: 'positional', description: 'Target' },
      rest: { type: 'positional', description: 'Rest' }
    })

    expect(new Set(descriptionColumns(usage, 'ARGUMENTS')).size).toEqual(1)
  })

  test('the CLI help lines up when a command contains prolonged sound marks (#960)', async () => {
    const usage = (await cli(['--help'], define({ name: 'main', description: 'Main', run: NOOP }), {
      name: 'tool',
      usageSilent: true,
      subCommands: {
        サーバー: define({ name: 'サーバー', description: 'Start the server', run: NOOP }),
        ビルド: define({ name: 'ビルド', description: 'Build the app', run: NOOP })
      }
    }))!
    const lines = usage.split('\n')

    // サーバー is eight columns wide, so the six-column names need two more spaces.
    expect(lines).toContain('  サーバー          Start the server')
    expect(lines).toContain('  ビルド            Build the app')
    expect(lines).toContain('  [main]            Main')
  })

  test('the options section lines up with a full-width name', async () => {
    const usage = await usageOf({
      出力: { type: 'string', description: 'Output' },
      quiet: { type: 'boolean', description: 'Quiet' }
    })

    expect(new Set(descriptionColumns(usage, 'OPTIONS')).size).toEqual(1)
  })

  test('a combining mark does not push the column the other way', async () => {
    // `créer` written as `e` + U+0301: five columns, six code units
    const usage = await usageOf({
      'cre\u0301er': { type: 'string', description: 'Create' },
      quiet: { type: 'boolean', description: 'Quiet' }
    })

    expect(new Set(descriptionColumns(usage, 'OPTIONS')).size).toEqual(1)
  })

  test('a cli with ascii names only renders exactly as before', async () => {
    const usage = await usageOf({
      output: { type: 'string', description: 'Output' },
      quiet: { type: 'boolean', description: 'Quiet' }
    })

    expect(usage).toContain('--output <output>')
    expect(new Set(descriptionColumns(usage, 'OPTIONS')).size).toEqual(1)
    // the padding is the one `padEnd` would have produced
    const row = usage.split('\n').find(line => line.includes('--quiet'))!
    expect(row).toEqual(row.trimEnd())
  })

  test('the padding is the number of columns a terminal draws, not a consistent guess', async () => {
    /**
     * NOTE(kazupon): the rows above are compared with `displayWidth`, so they stay aligned even if
     * `displayWidth` is wrong in a consistent way. These two lines pin the numbers themselves:
     * `対象` is four columns, so it is followed by eleven spaces, the same as `rest`.
     */
    const usage = await usageOf({
      対象: { type: 'positional', description: 'Target' },
      rest: { type: 'positional', description: 'Rest' }
    })
    const lines = usage.split('\n')
    const start = lines.indexOf('ARGUMENTS:')

    expect(lines.slice(start + 1, start + 3)).toEqual([
      '  対象           Target',
      '  rest           Rest'
    ])
  })

  test('the left margin is not measured in columns', async () => {
    // `padStart(leftMargin + x.length)` is an indent idiom; measuring it in columns would
    // indent a row with a full-width name further than the others
    const usage = await usageOf({
      対象: { type: 'positional', description: 'Target' },
      rest: { type: 'positional', description: 'Rest' }
    })
    const rows = usage
      .split('\n')
      .slice(usage.split('\n').indexOf('ARGUMENTS:') + 1)
      .filter(line => line.trim() !== '')
      .slice(0, 2)

    const indents = rows.map(row => /^ */.exec(row)![0].length)
    expect(new Set(indents).size).toEqual(1)
  })
})

describe('#872 - a row without a description has no trailing spaces', () => {
  type TestCommand = Command<GunshiParams<{ args: Args }>>

  async function usageOf(args: Args, usageOptionType = false): Promise<string> {
    const command = { args, name: 'main', description: 'Main', run: NOOP } as TestCommand
    const ctx = await createCommandContext({
      args,
      command,
      extensions: { [rendererPlugin.id]: rendererPlugin.extension },
      cliOptions: { cwd: '/path/to/main', name: 'my-cli', version: '0.0.0', usageOptionType }
    })
    return await renderUsage<WithRendererOnly>(ctx)
  }

  /**
   * The rows of a section of the usage.
   *
   * @param usage - The rendered usage
   * @param heading - The section to look at
   * @returns The rows of the section
   */
  function rowsOf(usage: string, heading: string): string[] {
    const lines = usage.split('\n')
    const rows: string[] = []
    for (
      let i = lines.indexOf(`${heading}:`) + 1;
      i < lines.length && lines[i].trim() !== '';
      i++
    ) {
      rows.push(lines[i])
    }
    return rows
  }

  test('a positional argument without a description', async () => {
    const usage = await usageOf({
      input: { type: 'positional', description: 'The input' },
      output: { type: 'positional' }
    })

    const rows = rowsOf(usage, 'ARGUMENTS')
    expect(rows[1]).toBe('  output')
    // the row with a description is padded as before
    expect(rows[0]).toMatch(/^ {2}input {2,}The input$/)
  })

  test('an option without a description, whose name is shorter than the middle margin', async () => {
    const usage = await usageOf({ all: { type: 'boolean', short: 'a' } })

    expect(rowsOf(usage, 'OPTIONS')).toEqual(['  -a, --all'])
  })

  test('the type of an option without a description', async () => {
    const usage = await usageOf(
      {
        file: { type: 'string' },
        output: { type: 'string', description: 'The output' },
        quiet: { type: 'boolean', description: 'Quiet' }
      },
      true
    )

    const rows = rowsOf(usage, 'OPTIONS')
    for (const row of rows) {
      expect(row).toBe(row.trimEnd())
    }
    expect(rows[0]).toMatch(/^ {2}--file <file> +\[string\]$/)
    // the descriptions after the types are aligned as before
    expect(rows[1].indexOf('The output')).toBe(rows[2].indexOf('Quiet'))
  })

  test.each([false, true])(
    'an option without a description, whose default follows (usageOptionType: %s)',
    async usageOptionType => {
      const usage = await usageOf(
        {
          count: { type: 'number', default: 1 },
          output: { type: 'string', description: 'The output' }
        },
        usageOptionType
      )

      const rows = rowsOf(usage, 'OPTIONS')
      const count = rows.find(row => row.includes('--count')) ?? ''
      const output = rows.find(row => row.includes('--output')) ?? ''
      // the row is padded as before, since the default follows: it starts a space after the descriptions
      expect(count.indexOf('(default: 1)')).toBe(output.indexOf('The output') + 1)
    }
  )
})

describe('usageOptionValue', () => {
  type TestCommand = Command<GunshiParams<{ args: Args }>>

  const args: Args = {
    target: { type: 'string', default: 'node', description: 'The target' },
    mode: { type: 'enum', choices: ['dev', 'prod'], default: 'dev', description: 'The mode' },
    level: { type: 'enum', choices: ['low', 'high'], description: 'The level' },
    count: { type: 'number', default: 0 },
    cache: { type: 'boolean', default: true, negatable: true, description: 'Use the cache' }
  }

  async function optionRows(
    options: Pick<CliOptions, 'usageOptionType' | 'usageOptionValue'>
  ): Promise<string[]> {
    const command = { args, name: 'main', description: 'Main', run: NOOP } as TestCommand
    const ctx = await createCommandContext({
      args,
      command,
      extensions: { [rendererPlugin.id]: rendererPlugin.extension },
      cliOptions: { cwd: '/path/to/main', name: 'my-cli', version: '0.0.0', ...options }
    })
    const lines = (await renderUsage<WithRendererOnly>(ctx)).split('\n')
    const start = lines.indexOf('OPTIONS:') + 1
    const end = lines.findIndex((line, index) => index >= start && line.trim() === '')
    return lines.slice(start, end === -1 ? undefined : end)
  }

  test('`false` leaves out the default values and the choices', async () => {
    expect(await optionRows({ usageOptionValue: false })).toEqual([
      '  --target <target>          The target',
      '  --mode <mode>              The mode',
      '  --level <level>            The level',
      '  --count <count>',
      '  --cache                    Use the cache',
      '  --no-cache                 Negate --cache'
    ])
  })

  test.each([
    { title: 'left out', options: {} },
    { title: '`true`', options: { usageOptionValue: true } },
    { title: '`undefined`', options: { usageOptionValue: undefined } }
  ])('shows them when it is $title', async ({ options }) => {
    expect(await optionRows(options)).toEqual([
      '  --target <target>          The target (default: node)',
      '  --mode <mode>              The mode (default: dev, choices: dev | prod)',
      '  --level <level>            The level (choices: low | high)',
      '  --count <count>             (default: 0)',
      '  --cache                    Use the cache (default: true)',
      '  --no-cache                 Negate --cache'
    ])
  })

  test('`false` keeps the type of an option', async () => {
    expect(await optionRows({ usageOptionType: true, usageOptionValue: false })).toEqual([
      '  --target <target>          [string]  The target',
      '  --mode <mode>              [enum]    The mode',
      '  --level <level>            [enum]    The level',
      '  --count <count>            [number]',
      '  --cache                    [boolean] Use the cache',
      '  --no-cache                 [boolean] Negate --cache'
    ])
  })
})

describe('the usage of a group', () => {
  const add = define({ name: 'add', description: 'Add a record', run: NOOP })
  const list = define({ name: 'list', description: 'List the records', run: NOOP })
  const options = { name: 'demo', renderHeader: null, usageSilent: true }

  function usageLine(usage: string): string {
    const lines = usage.split('\n')
    return lines[lines.indexOf('USAGE:') + 1].trim()
  }

  function commandRows(usage: string): string[] {
    const lines = usage.split('\n')
    const start = lines.indexOf('COMMANDS:')
    const end = lines.indexOf('', start)
    return start === -1 || end === -1
      ? []
      : lines.slice(start + 1, end).map(line => line.trim().split(/\s{2,}/)[0])
  }

  function forMoreLines(usage: string): string[] {
    const lines = usage.split('\n')
    const start = lines.findIndex(line => line.trim().endsWith(':') && line.includes('--help'))
    const rest = lines.slice(start + 1)
    const end = rest.findIndex(line => line.trim() === '')
    return (end === -1 ? rest : rest.slice(0, end)).map(line => line.trim())
  }

  async function usageOfGroup(
    records: Command | LazyCommand,
    args: string[] = ['records', '--help']
  ): Promise<string> {
    const entry = define({ name: 'demo', description: 'Demo CLI', run: NOOP })
    return (await cli(args, entry, { ...options, subCommands: { records } }))!
  }

  function addCommands(selected: Record<string, Command>): ReturnType<typeof plugin> {
    return plugin({
      id: 'group-usage-tools',
      setup(ctx) {
        for (const [name, command] of Object.entries(selected)) {
          ctx.addCommand(name, command)
        }
      }
    })
  }

  test('the usage line of a nested group names the path of the group', async () => {
    const records = define({
      name: 'records',
      description: 'Manage records',
      subCommands: { add, list },
      run: NOOP
    })

    expect(usageLine(await usageOfGroup(records))).toBe('demo records [COMMANDS] [OPTIONS]')
  })

  test('the usage line of a nested group has [COMMANDS] whenever it lists its sub-commands (#870)', async () => {
    const tags = define({ name: 'tags', description: 'Manage tags', subCommands: { list } })
    const lazyTags = lazy(() => NOOP, { name: 'tags', args: {}, subCommands: { list } })
    const groups = [
      // leaves only, without run
      define({ name: 'records', subCommands: { add, list } }),
      // a sub-command with sub-commands of its own
      define({ name: 'records', subCommands: { add, tags }, run: NOOP }),
      // a lazy sub-command with sub-commands of its own
      define({ name: 'records', subCommands: { add, tags: lazyTags } })
    ]

    for (const records of groups) {
      const usage = await usageOfGroup(records)
      expect(usageLine(usage)).toBe('demo records [COMMANDS] [OPTIONS]')
      expect(commandRows(usage)).toContain('add')
    }
  })

  test('the usage line of a sub-command of a group is unchanged', async () => {
    const records = define({ name: 'records', subCommands: { add, list }, run: NOOP })

    expect(usageLine(await usageOfGroup(records, ['records', 'add', '--help']))).toBe(
      'demo records add [OPTIONS]'
    )
  })

  test('the usage line of the entry has [COMMANDS] whenever the commands section lists a command', async () => {
    const entry = define({ name: 'demo', run: NOOP })
    const own = await cli(['--help'], entry, { ...options, subCommands: { add, list } })
    const declared = await cli(
      ['--help'],
      define({ name: 'demo', subCommands: { add, list }, run: NOOP }),
      options
    )
    const pluginOnly = await cli(['--help'], entry, {
      ...options,
      plugins: [addCommands({ add })]
    })
    const pluginOnlyWithoutRun = await cli(['--help'], define({ name: 'demo' }), {
      ...options,
      plugins: [addCommands({ add, list })]
    })
    const pluginOnlyWithoutFallback = await cli(['--help'], entry, {
      ...options,
      fallbackToEntry: false,
      plugins: [addCommands({ add })]
    })

    // where the commands come from does not change the usage line (#768, #869)
    for (const usage of [
      own,
      declared,
      pluginOnly,
      pluginOnlyWithoutRun,
      pluginOnlyWithoutFallback
    ]) {
      expect(usageLine(usage!)).toBe('demo [COMMANDS] [OPTIONS]')
    }
    expect(commandRows(pluginOnly!)).toEqual(['[demo]', 'add'])
    expect(commandRows(pluginOnlyWithoutRun!)).toEqual(['add', 'list'])
  })

  test('the usage line of the entry without commands has no [COMMANDS]', async () => {
    const usage = await cli(['--help'], define({ name: 'demo', run: NOOP }), options)

    expect(usageLine(usage!)).toBe('demo [OPTIONS]')
    expect(commandRows(usage!)).toEqual([])
  })

  test('a group with run lists itself, as the command that runs without a sub-command', async () => {
    const records = define({
      name: 'records',
      description: 'Manage records',
      subCommands: { add, list },
      run: NOOP
    })
    const usage = await usageOfGroup(records)

    expect(commandRows(usage)).toEqual(['[records]', 'add', 'list'])
    expect(forMoreLines(usage)).toEqual(['demo records <COMMAND> --help'])
  })

  test('a group without run lists only its sub-commands', async () => {
    const records = define({
      name: 'records',
      description: 'Manage records',
      subCommands: { add, list }
    })
    const usage = await usageOfGroup(records)

    expect(usageLine(usage)).toBe('demo records [COMMANDS] [OPTIONS]')
    expect(commandRows(usage)).toEqual(['add', 'list'])
    expect(forMoreLines(usage)).toEqual(['demo records <COMMAND> --help'])
  })

  test('an entry without run lists only its sub-commands', async () => {
    const entry = define({ name: 'demo', description: 'Demo CLI' })
    const usage = await cli(['--help'], entry, { ...options, subCommands: { add, list } })

    expect(usageLine(usage!)).toBe('demo [COMMANDS] [OPTIONS]')
    expect(commandRows(usage!)).toEqual(['add', 'list'])
    expect(forMoreLines(usage!)).toEqual(['demo <COMMAND> --help'])
  })

  test('an entry without run is not listed among the commands that plugins add', async () => {
    const entry = define({ name: 'demo', description: 'Demo CLI' })
    const usage = await cli(['--help'], entry, {
      ...options,
      plugins: [addCommands({ add, list })]
    })

    expect(commandRows(usage!)).toEqual(['add', 'list'])
  })

  test('a lazy group lists itself, since its loader returns a runner', async () => {
    const records = lazy(() => NOOP, {
      name: 'records',
      description: 'Manage records',
      args: {},
      subCommands: { add, list }
    })

    expect(commandRows(await usageOfGroup(records))).toEqual(['[records]', 'add', 'list'])
  })

  test('a lazy group whose loader returns a command without run lists only its sub-commands', async () => {
    const records = lazy(() => define({ name: 'records' }), {
      name: 'records',
      description: 'Manage records',
      args: {},
      subCommands: { add, list }
    })
    const usage = await usageOfGroup(records)

    expect(commandRows(usage)).toEqual(['add', 'list'])
    expect(forMoreLines(usage)).toEqual(['demo records <COMMAND> --help'])
  })

  test('an entry given as a runner lists itself', async () => {
    const usage = await cli(['--help'], async () => {}, {
      ...options,
      subCommands: { add, list }
    })

    expect(commandRows(usage!)).toEqual(['[demo]', 'add', 'list'])
  })

  test('each row is checked against its own command', async () => {
    // a sub-command marked as an entry, with a run of its own, in a group without run
    const special = define({ name: 'special', description: 'Special', entry: true, run: NOOP })
    const records = define({
      name: 'records',
      description: 'Manage records',
      subCommands: { add, special }
    })

    expect(commandRows(await usageOfGroup(records))).toEqual(['[special]', 'add'])
  })

  test('an entry without run leaves the row of a plugin command marked as an entry', async () => {
    const entry = define({ name: 'demo', description: 'Demo CLI' })
    const marked = define({ name: 'marked', description: 'Marked', entry: true, run: NOOP })
    const usage = await cli(['--help'], entry, {
      ...options,
      plugins: [addCommands({ marked })]
    })

    expect(commandRows(usage!)).toEqual(['[marked]'])
  })

  test('an entry without run leaves the row of a plugin command with its name, marked as an entry', async () => {
    const entry = define({ name: 'demo', description: 'Demo CLI' })
    const demo = define({ name: 'demo', description: 'Plugin demo', entry: true, run: NOOP })
    const usage = await cli(['--help'], entry, {
      ...options,
      plugins: [addCommands({ add, demo })]
    })

    expect(commandRows(usage!)).toEqual(['[demo]', 'add'])
  })

  test('renders no commands section when no row is left', async () => {
    const entry = define({ name: 'demo', description: 'Demo CLI' })
    const marked = define({ name: 'marked', description: 'Marked', entry: true })
    const usage = await cli(['--help'], entry, {
      ...options,
      plugins: [addCommands({ marked })]
    })

    expect(usage).not.toContain('COMMANDS')
    expect(usageLine(usage!)).toBe('demo [OPTIONS]')
  })

  test('an internal group lists its only visible sub-command', async () => {
    // the row of the group itself is internal too, so the only row left is the sub-command
    const records = define({
      name: 'records',
      description: 'Manage records',
      internal: true,
      subCommands: { add },
      run: NOOP
    })
    const usage = await usageOfGroup(records)

    expect(usageLine(usage)).toBe('demo records [COMMANDS] [OPTIONS]')
    expect(commandRows(usage)).toEqual(['add'])
  })

  test('a group whose sub-commands are all internal renders no commands section', async () => {
    const hidden = define({ name: 'hidden', internal: true, run: NOOP })
    const records = define({ name: 'records', subCommands: { hidden }, run: NOOP })
    const usage = await usageOfGroup(records)

    expect(usage).not.toContain('COMMANDS')
  })

  test('the usage line has [COMMANDS] exactly when the usage lists commands, at every level (#869, #870)', async () => {
    const tags = define({ name: 'tags', description: 'Manage tags', subCommands: { list } })
    const hidden = define({ name: 'hidden', internal: true, run: NOOP })
    const entry = define({ name: 'demo', run: NOOP })
    const usages = {
      'entry with commands of its own': await cli(['--help'], entry, {
        ...options,
        subCommands: { add, list }
      }),
      'entry with the commands of a plugin': await cli(['--help'], entry, {
        ...options,
        plugins: [addCommands({ add })]
      }),
      'entry without run, with the commands of a plugin': await cli(
        ['--help'],
        define({ name: 'demo' }),
        { ...options, plugins: [addCommands({ add, list })] }
      ),
      'entry without commands': await cli(['--help'], entry, options),
      'group of leaves, without run': await usageOfGroup(
        define({ name: 'records', subCommands: { add, list } })
      ),
      'group of leaves, with run': await usageOfGroup(
        define({ name: 'records', subCommands: { add, list }, run: NOOP })
      ),
      'group of groups': await usageOfGroup(
        define({ name: 'records', subCommands: { add, tags } })
      ),
      'group of internal commands': await usageOfGroup(
        define({ name: 'records', subCommands: { hidden }, run: NOOP })
      ),
      'leaf of a group': await usageOfGroup(
        define({ name: 'records', subCommands: { add, list } }),
        ['records', 'add', '--help']
      )
    }

    for (const [shape, usage] of Object.entries(usages)) {
      const listed = usage!.split('\n').includes('COMMANDS:')
      expect(usageLine(usage!).includes('[COMMANDS]'), shape).toBe(listed)
    }
    // the shapes cover both sides
    expect(Object.values(usages).filter(usage => usage!.includes('COMMANDS:'))).toHaveLength(6)
  })
})

describe('the symbols of the usage', () => {
  type TestCommand = Command<GunshiParams<{ args: Args }>>

  async function usageOf(
    args: Args,
    options: { subCommands?: Map<string, TestCommand>; toKebab?: true } = {}
  ): Promise<string> {
    const command = {
      args,
      name: 'app',
      description: 'App',
      toKebab: options.toKebab,
      run: NOOP
    } as TestCommand
    const ctx = await createCommandContext({
      args,
      omitted: options.subCommands !== undefined,
      command,
      extensions: { [rendererPlugin.id]: rendererPlugin.extension },
      cliOptions: {
        cwd: '/path/to/app',
        name: 'app',
        version: '0.0.0',
        subCommands: options.subCommands
      }
    })
    return await renderUsage<WithRendererOnly>(ctx)
  }

  function usageLineOf(usage: string): string {
    const lines = usage.split('\n')
    return lines[lines.indexOf('USAGE:') + 1].trim()
  }

  test('the usage line has [OPTIONS] for the options that may be left out, and spells out each required one', async () => {
    const usage = await usageOf({
      name: { type: 'string', short: 'n', required: true, description: 'Name' },
      confirm: { type: 'boolean', required: true, description: 'Confirm' },
      channel: {
        type: 'enum',
        choices: ['stable', 'beta'],
        required: true,
        description: 'Channel'
      },
      token: { type: 'string', required: true, hidden: true },
      verbose: { type: 'boolean', description: 'Print more' }
    })

    expect(usageLineOf(usage)).toBe('app [OPTIONS] --name <name> --confirm --channel <channel>')
  })

  test('the usage line has no [OPTIONS] when every option is required', async () => {
    const usage = await usageOf({ name: { type: 'string', required: true, description: 'Name' } })

    expect(usageLineOf(usage)).toBe('app --name <name>')
  })

  test('a required option is named as it is rendered with toKebab', async () => {
    const usage = await usageOf(
      { outputDir: { type: 'string', required: true, description: 'Output' } },
      { toKebab: true }
    )

    expect(usageLineOf(usage)).toBe('app --output-dir <output-dir>')
  })

  test('the value of an option is in angle brackets, with or without a default', async () => {
    const usage = await usageOf({
      count: { type: 'number', default: 1, description: 'Count' },
      name: { type: 'string', description: 'Name' }
    })

    expect(usage).toMatch(/^ {2}--count <count>\s+Count \(default: 1\)$/m)
    expect(usage).toMatch(/^ {2}--name <name>\s+Name$/m)
  })

  test('the value is named by the option, not by the metavar of its schema', async () => {
    // the combinators give every schema a metavar, the name of its type, such as `integer()` gives this
    const usage = await usageOf({
      port: {
        type: 'custom',
        parse: (value: string) => Number(value),
        metavar: 'integer',
        required: true,
        description: 'Port'
      },
      root: { type: 'string', metavar: 'PATH', default: '.', description: 'Root' }
    })

    expect(usageLineOf(usage)).toBe('app [OPTIONS] --port <port>')
    expect(usage).toMatch(/^ {2}--port <port>\s+Port$/m)
    expect(usage).toMatch(/^ {2}--root <root>\s+Root \(default: \.\)$/m)
  })

  test('a row of the commands section has the symbols of its own command', async () => {
    const push = {
      name: 'push',
      description: 'Push',
      args: { remote: { type: 'string', required: true } },
      run: NOOP
    } as TestCommand
    const tidy = {
      name: 'tidy',
      description: 'Tidy',
      args: { dry: { type: 'boolean' } },
      run: NOOP
    } as TestCommand

    const usage = await usageOf(
      {},
      {
        subCommands: new Map([
          ['push', push],
          ['tidy', tidy]
        ])
      }
    )

    expect(usage).toMatch(/^ {2}push --remote <remote>\s+Push$/m)
    expect(usage).toMatch(/^ {2}tidy \[OPTIONS\]\s+Tidy$/m)
  })

  test('the negated form of a negatable option is described with the option it negates', async () => {
    const usage = await usageOf({
      recursive: { type: 'boolean', short: 'r', negatable: true, description: 'Recursive' }
    })

    expect(usage).toMatch(/^ {2}--no-recursive\s+Negate -r, --recursive$/m)
  })
})

describe('#893 - a blank line of the examples has no trailing spaces', () => {
  const EXAMPLES = `# List the files
$ app list

# Copy the files
$ app copy`

  /**
   * The help of a command with examples.
   *
   * @param command - The command
   * @param options - The options of the CLI
   * @returns The help
   */
  async function helpOf(command: Command, options: Partial<CliOptions> = {}): Promise<string> {
    return (await cli(['--help'], command, { name: 'app', usageSilent: true, ...options }))!
  }

  /**
   * The lines of the EXAMPLES section of a help, after its heading.
   *
   * @param help - The help
   * @returns The lines of the section
   */
  function examplesOf(help: string): string[] {
    const lines = help.replace(/\n$/, '').split('\n')
    return lines.slice(lines.findIndex(line => /^(?:EXAMPLES|例):$/.test(line)) + 1)
  }

  test('a blank line between two examples is empty', async () => {
    const help = await helpOf(define({ name: 'app', examples: EXAMPLES, run: NOOP }))

    expect(examplesOf(help)).toEqual([
      '  # List the files',
      '  $ app list',
      '',
      '  # Copy the files',
      '  $ app copy'
    ])
    expect(help.split('\n').filter(line => line.endsWith(' '))).toEqual([])
  })

  test('the blank lines that the examples start and end with are empty', async () => {
    const help = await helpOf(define({ name: 'app', examples: `\n${EXAMPLES}\n`, run: NOOP }))

    expect(examplesOf(help)).toEqual([
      '',
      '  # List the files',
      '  $ app list',
      '',
      '  # Copy the files',
      '  $ app copy',
      ''
    ])
  })

  test('a blank line of examples written with CRLF is empty too', async () => {
    const help = await helpOf(
      define({ name: 'app', examples: EXAMPLES.replaceAll('\n', '\r\n'), run: NOOP })
    )

    expect(examplesOf(help)).toEqual([
      '  # List the files',
      '  $ app list',
      '',
      '  # Copy the files',
      '  $ app copy'
    ])
  })

  test('the spaces that the author writes at the end of a line are left as they are', async () => {
    const help = await helpOf(
      define({
        name: 'app',
        examples: '# List the files  \n$ app list\n\n# Copy the files',
        run: NOOP
      })
    )

    expect(examplesOf(help)).toEqual([
      '  # List the files  ',
      '  $ app list',
      '',
      '  # Copy the files'
    ])
  })

  test('the examples of a translation are rendered in the same way', async () => {
    const command = {
      name: 'app',
      examples: EXAMPLES,
      resource: () =>
        Promise.resolve({
          examples: '# ファイルを並べる\n$ app list\n\n# ファイルを写す\n$ app copy'
        }),
      run: NOOP
    } as unknown as Command
    const help = await helpOf(command, { plugins: [i18n({ locale: 'ja-JP' })] })

    expect(examplesOf(help)).toEqual([
      '  # ファイルを並べる',
      '  $ app list',
      '',
      '  # ファイルを写す',
      '  $ app copy'
    ])
  })
})

describe('the options of the command come before the global options', () => {
  /**
   * The help of a command.
   *
   * @param command - The command
   * @param options - The options of the CLI
   * @returns The help
   */
  async function helpOf(command: Command, options: Partial<CliOptions> = {}): Promise<string> {
    return (await cli(['--help'], command, { name: 'app', usageSilent: true, ...options }))!
  }

  /**
   * The options of the rows of the OPTIONS section of a help.
   *
   * @param help - The help
   * @returns The first column of each row
   */
  function optionRows(help: string): string[] {
    const lines = help.split('\n')
    const start = lines.indexOf('OPTIONS:')
    const end = lines.indexOf('', start)
    return lines.slice(start + 1, end).map(line => line.trim().split(/\s{2,}/)[0])
  }

  test('the global options follow the options of the command', async () => {
    const help = await helpOf(
      define({
        name: 'app',
        args: {
          name: { type: 'string', short: 'n', description: 'Name' },
          force: { type: 'boolean', negatable: true, description: 'Force' }
        },
        run: NOOP
      })
    )

    expect(optionRows(help)).toEqual([
      '-n, --name <name>',
      '--force',
      '--no-force',
      '-h, --help',
      '-v, --version'
    ])
  })

  test('a global option that a plugin adds follows the options of the command too', async () => {
    const trace = plugin({
      id: 'trace',
      setup: ctx => ctx.addGlobalOption('trace', { type: 'boolean', description: 'Trace' })
    })
    const help = await helpOf(
      define({ name: 'app', args: { name: { type: 'string', description: 'Name' } }, run: NOOP }),
      { plugins: [trace] }
    )

    expect(optionRows(help)).toEqual(['--name <name>', '-h, --help', '-v, --version', '--trace'])
  })

  test('an argument of the command that replaces a global option is listed with the options of the command', async () => {
    const help = await helpOf(
      define({
        name: 'app',
        args: {
          name: { type: 'string', description: 'Name' },
          version: { type: 'string', description: 'The version to release' }
        },
        run: NOOP
      })
    )

    // the arguments keep the order in which they are merged: the replaced global option first
    expect(optionRows(help)).toEqual(['--version <version>', '--name <name>', '-h, --help'])
  })

  test('a command without options of its own lists the global options', async () => {
    const help = await helpOf(define({ name: 'app', run: NOOP }))

    expect(optionRows(help)).toEqual(['-h, --help', '-v, --version'])
  })
})

describe('the arguments that a command with passthrough passes on', () => {
  const entry = define({ name: 'app', run: NOOP })
  const args = {
    script: { type: 'positional', description: 'The script to run' },
    env: { type: 'string', short: 'e', description: 'The environment' }
  } satisfies Args

  /**
   * The help of `exec`, a sub-command.
   *
   * @param command - The command
   * @param options - The options of the CLI
   * @returns The help
   */
  async function helpOf(
    command: Command | LazyCommand,
    options: Partial<CliOptions> = {}
  ): Promise<string> {
    return (await cli(['exec', '--help'], entry, {
      name: 'app',
      usageSilent: true,
      subCommands: { exec: command },
      ...options
    }))!
  }

  function usageLineOf(help: string, heading = 'USAGE'): string {
    const lines = help.split('\n')
    return lines[lines.indexOf(`${heading}:`) + 1].trim()
  }

  function sectionOf(help: string, heading = 'ARGUMENTS'): string[] {
    const lines = help.split('\n')
    const start = lines.indexOf(`${heading}:`)
    return start === -1 ? [] : lines.slice(start + 1, lines.indexOf('', start))
  }

  test('the usage line ends with [ARGUMENTS ...], and true shows no row of them', async () => {
    const help = await helpOf(define({ name: 'exec', passthrough: true, args, run: NOOP }))

    expect(usageLineOf(help)).toBe('app exec [OPTIONS] <script> [ARGUMENTS ...]')
    expect(sectionOf(help)).toEqual(['  script           The script to run'])
  })

  test('a text is shown in a row of the ARGUMENTS section, after the positional arguments', async () => {
    const help = await helpOf(
      define({ name: 'exec', passthrough: 'The arguments for other-program', args, run: NOOP })
    )

    expect(usageLineOf(help)).toBe('app exec [OPTIONS] <script> [ARGUMENTS ...]')
    expect(sectionOf(help)).toEqual([
      '  script                  The script to run',
      '  ARGUMENTS ...           The arguments for other-program'
    ])
  })

  test('a command without positional arguments has the ARGUMENTS section for a text only', async () => {
    const withText = await helpOf(
      define({ name: 'exec', passthrough: 'The arguments for other-program', run: NOOP })
    )
    const withTrue = await helpOf(define({ name: 'exec', passthrough: true, run: NOOP }))
    const withBlank = await helpOf(define({ name: 'exec', passthrough: ' ', run: NOOP }))

    expect(usageLineOf(withText)).toBe('app exec [OPTIONS] [ARGUMENTS ...]')
    expect(sectionOf(withText)).toEqual([
      '  ARGUMENTS ...           The arguments for other-program'
    ])
    expect(usageLineOf(withTrue)).toBe('app exec [OPTIONS] [ARGUMENTS ...]')
    expect(withTrue).not.toContain('ARGUMENTS:')
    expect(withBlank).toBe(withTrue)
  })

  test('the help of a command with passthrough, with a text and with true', async () => {
    const withText = await helpOf(
      define({
        name: 'exec',
        description: 'Run a script in an environment of the app',
        passthrough: 'The arguments for the script',
        args,
        run: NOOP
      })
    )
    const withTrue = await helpOf(
      define({ name: 'exec', description: 'Run a script', passthrough: true, run: NOOP })
    )

    expect(withText).toMatchSnapshot('with a text')
    expect(withTrue).toMatchSnapshot('with true')
  })

  test('a command without passthrough is shown as before', async () => {
    const help = await helpOf(define({ name: 'exec', args, run: NOOP }))

    expect(usageLineOf(help)).toBe('app exec [OPTIONS] <script>')
    expect(sectionOf(help)).toEqual(['  script           The script to run'])
  })

  test('a lazy command is shown with the passthrough of the loaded command', async () => {
    const loaded = await helpOf(
      lazy(() => ({ run: NOOP, passthrough: 'The arguments of the loaded command' }), {
        name: 'exec',
        args
      })
    )
    const defined = await helpOf(
      lazy(() => NOOP, { name: 'exec', args, passthrough: 'The arguments of the definition' })
    )

    expect(usageLineOf(loaded)).toBe('app exec [OPTIONS] <script> [ARGUMENTS ...]')
    expect(sectionOf(loaded)).toEqual([
      '  script                  The script to run',
      '  ARGUMENTS ...           The arguments of the loaded command'
    ])
    expect(sectionOf(defined)).toEqual([
      '  script                  The script to run',
      '  ARGUMENTS ...           The arguments of the definition'
    ])
  })

  test('the heading and the description are translated, as the description of the command', async () => {
    const command = {
      name: 'exec',
      passthrough: 'The arguments for other-program',
      resource: () => Promise.resolve({ passthrough: 'ほかのプログラムの引数' }),
      run: NOOP
    } as unknown as Command
    const help = await helpOf(command, {
      plugins: [i18n({ locale: 'ja-JP', builtinResources: { 'ja-JP': { ARGUMENTS: '引数' } } })]
    })

    expect(usageLineOf(help)).toBe('app exec [OPTIONS] [引数 ...]')
    expect(sectionOf(help, '引数')).toEqual(['  引数 ...           ほかのプログラムの引数'])
  })
})

describe('the description of the arguments that a runnable entry with sub-commands passes on', () => {
  test('is the translation of the loaded command, not of the definition that the commands section lists', async () => {
    const entry = lazy(
      () =>
        ({
          run: NOOP,
          passthrough: true,
          resource: () => Promise.resolve({ passthrough: 'The arguments of the loaded command' })
        }) as unknown as Command,
      {
        name: 'app',
        passthrough: true,
        resource: () => Promise.resolve({ passthrough: 'The arguments of the definition' })
      } as unknown as Partial<Command>
    )
    const build = define({ name: 'build', run: NOOP })

    const help = (await cli(['--help'], entry, {
      name: 'app',
      usageSilent: true,
      subCommands: { build },
      plugins: [i18n({ locale: 'en-US' })]
    }))!

    const lines = help.split('\n')
    const start = lines.indexOf('ARGUMENTS:')
    // the label and the description of each row, whatever the columns
    const rows = lines
      .slice(start + 1, lines.indexOf('', start))
      .map(line => line.trim().split(/\s{2,}/))
    expect(rows).toEqual([['ARGUMENTS ...', 'The arguments of the loaded command']])
  })
})

describe('the texts of a runnable command with sub-commands', () => {
  const args = {
    file: { type: 'positional', description: 'File' },
    verbose: { type: 'boolean', description: 'Verbose' }
  } satisfies Args

  function texts(from: string): () => Promise<Record<string, string>> {
    return () =>
      Promise.resolve({
        description: `the description of the ${from}`,
        'arg:file': `the file of the ${from}`,
        'arg:verbose': `the option of the ${from}`,
        examples: `$ app # the ${from}`
      })
  }

  const build = define({ name: 'build', run: NOOP })
  const load = () => ({ args, run: NOOP, resource: texts('loaded command') }) as unknown as Command
  const definition = { name: 'app', args, resource: texts('definition') }

  test.each<{
    title: string
    argv: string[]
    command: Command
    subCommands: CliOptions['subCommands']
  }>([
    {
      title: 'an entry',
      argv: ['--help'],
      command: lazy(load, definition as Partial<Command>),
      subCommands: { build }
    },
    {
      title: 'a group',
      argv: ['app', '--help'],
      command: define({ name: 'main', run: NOOP }),
      subCommands: {
        app: lazy(load, { ...definition, subCommands: { build } } as Partial<Command>)
      }
    }
  ])(
    'are the ones of the loaded command, not of the definition that the commands section lists: $title',
    async ({ argv, command, subCommands }) => {
      const help = (await cli(argv, command, {
        name: 'app',
        usageSilent: true,
        subCommands,
        plugins: [i18n({ locale: 'en-US' })]
      }))!

      const own = help.slice(help.indexOf('ARGUMENTS:'))
      expect(own).toContain('the file of the loaded command')
      expect(own).toContain('the option of the loaded command')
      expect(own).toContain('$ app # the loaded command')
      expect(own).not.toContain('the definition')
    }
  )
})

/**
 * The keys of the resources of a command start with its name, so those of a command named `_` or `err`
 * start as the built-in keys and the keys of the errors do. Its help shows its texts, not the keys.
 */
describe('#949 - a command whose name looks like a built-in key shows its texts', () => {
  const ENTRY = define({ name: 'app', run: NOOP })

  /**
   * A command that describes itself, an option and its examples.
   *
   * @param name - The name of the command
   * @returns The command
   */
  function commandNamed(name: string): Command {
    return define({
      name,
      description: `The command named ${name}`,
      examples: `$ app ${name} --name x`,
      args: { name: { type: 'string', description: 'The name' } },
      run: NOOP
    }) as Command
  }

  /**
   * The help of a sub-command of `app`.
   *
   * @param name - The name of the sub-command
   * @param options - The options of the CLI
   * @returns The help
   */
  async function helpOf(name: string, options: Partial<CliOptions> = {}): Promise<string> {
    return (await cli([name, '--help'], ENTRY, {
      name: 'app',
      usageSilent: true,
      subCommands: { [name]: commandNamed(name) },
      ...options
    }))!
  }

  test.each(['_', 'err', 'arg'])('the help of a command named %s', async name => {
    const help = await helpOf(name)

    expect(help).toContain(`The command named ${name}`)
    expect(help).toMatch(/--name <name>\s+The name/)
    expect(help).toMatch(/-h, --help\s+Display this help message/)
    expect(help).toMatch(/-v, --version\s+Display this version/)
    expect(help).toContain(`$ app ${name} --name x`)
    expect(help).not.toContain(`${name}:`)
  })

  test.each(['_', '_internal', 'err', 'arg'])(
    'the help of a command named %s, with the i18n plugin',
    async name => {
      const help = await helpOf(name, { plugins: [i18n({ locale: 'en-US' })] })

      expect(help).toContain(`The command named ${name}`)
      expect(help).toMatch(/--name <name>\s+The name/)
      expect(help).toMatch(/-h, --help\s+Display this help message/)
      expect(help).toMatch(/-v, --version\s+Display this version/)
      expect(help).toContain(`$ app ${name} --name x`)
      expect(help).not.toContain(`${name}:`)
    }
  )

  test.each(['_', '_internal', 'err'])(
    'the help of a command named %s shows the translations of its resource',
    async name => {
      const command = {
        ...commandNamed(name),
        resource: () =>
          Promise.resolve({ description: `Translated ${name}`, 'arg:name': 'The translated name' })
      } as unknown as Command
      const help = (await cli([name, '--help'], ENTRY, {
        name: 'app',
        usageSilent: true,
        subCommands: { [name]: command },
        plugins: [i18n({ locale: 'en-US' })]
      }))!

      expect(help).toContain(`Translated ${name}`)
      expect(help).toMatch(/--name <name>\s+The translated name/)
      expect(help).not.toContain(`${name}:`)
    }
  )

  /**
   * The rows of the COMMANDS section of the help of `app`, with the i18n plugin.
   *
   * @param subCommands - The sub-commands of `app`
   * @returns The rows of the section
   */
  async function commandRowsOf(subCommands: Record<string, Command>): Promise<string[]> {
    const help = (await cli(['--help'], ENTRY, {
      name: 'app',
      usageSilent: true,
      subCommands,
      plugins: [i18n({ locale: 'en-US' })]
    }))!
    const lines = help.split('\n')
    const start = lines.indexOf('COMMANDS:')
    return lines.slice(start + 1, lines.indexOf('', start))
  }

  test('the commands section of the parent describes them, with the i18n plugin', async () => {
    const names = ['_', '_internal', 'err']
    const rows = await commandRowsOf(
      Object.fromEntries(names.map(name => [name, commandNamed(name)]))
    )

    for (const name of names) {
      expect(rows.find(row => row.trimStart().startsWith(`${name} `))).toContain(
        `The command named ${name}`
      )
    }
    expect(rows.join('\n')).not.toMatch(/(?:_|_internal|err):description/)
  })

  test('the commands section of the parent shows the translations of their resources', async () => {
    const names = ['_', '_internal', 'err']
    const rows = await commandRowsOf(
      Object.fromEntries(
        names.map(name => [
          name,
          {
            ...commandNamed(name),
            resource: () => Promise.resolve({ description: `Translated ${name}` })
          } as unknown as Command
        ])
      )
    )

    for (const name of names) {
      expect(rows.find(row => row.trimStart().startsWith(`${name} `))).toContain(
        `Translated ${name}`
      )
    }
  })
})
