/**
 * The types of the built packages, across their copies.
 *
 * `gunshi`, `@gunshi/bone`, `@gunshi/definition`, `@gunshi/plugin` and `@gunshi/plugin-i18n` each bundle their
 * own copy of the types of gunshi, so a command defined with one package is passed to an API of another. The type
 * tests of the repository read the sources, which are one copy, and cannot see a type that differs between the
 * copies, such as a `unique symbol`. These tests write small programs into a temporary directory, with the
 * packages linked into `node_modules`, and type-check them against the built declarations, with
 * `skipLibCheck: false`. Run `pnpm build` first.
 *
 * The programs are written here, as the guide for coding agents writes its CLIs, so that the type check and the
 * linters of the repository, which read the sources, leave them alone. A statement that must not type-check is
 * on one line, under `@ts-expect-error`.
 */

import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vite-plus/test'

const ROOT = path.resolve(import.meta.dirname, '..')

const PACKAGES: Record<string, string> = {
  gunshi: 'gunshi',
  '@gunshi/bone': 'bone',
  '@gunshi/definition': 'definition',
  '@gunshi/plugin': 'plugin',
  '@gunshi/plugin-i18n': 'plugin-i18n'
}

const PROGRAMS: Record<string, string> = {
  // define from @gunshi/definition, and jsonArgs from gunshi: the mark is declared in two copies
  'mixed.ts': `import { define } from '@gunshi/definition'
import { jsonArgs } from 'gunshi'

export const list = define({ name: 'list', args: { ...jsonArgs }, run: async () => ({ projects: [] as string[] }) })
`,

  'mixed-more.ts': `import { define, lazy } from '@gunshi/definition'
import type { Command as PluginCommand } from '@gunshi/plugin'
import { cli, jsonArgs } from 'gunshi'
import type { Command } from 'gunshi'

interface Project {
  name: string
}

export const list = define({
  name: 'list',
  args: { ...jsonArgs, limit: { type: 'number', default: 20 } },
  run: async ctx => {
    const json: boolean | undefined = ctx.values.json
    void json
    return { projects: [] as Project[] }
  }
})
// @ts-expect-error the result is an object keyed by a noun
define({ name: 'a', args: { ...jsonArgs }, run: async () => [] as Project[] })
define({ name: 'd', args: { json: { type: 'boolean' } }, run: () => 'its own json, as before' })
lazy(() => async () => ({ projects: [] as Project[] }), { name: 'e', args: { ...jsonArgs } })

export const typed: PluginCommand<{ args: typeof jsonArgs }> = { name: 'g', args: jsonArgs, run: () => ({ ok: true }) }

// a short name for --json keeps the mark
export const short = define({ name: 'i', args: { json: { ...jsonArgs.json, short: 'j' } }, run: () => ({ ok: true }) })
const shortArgs = { json: { ...jsonArgs.json, short: 'j' } } as const
export const annotated: Command<{ args: typeof shortArgs }> = { name: 'k', args: shortArgs, run: () => ({ ok: true }) }

await cli([], list)
await cli([], short)
`,

  'plugin-add.ts': `import { define, jsonArgs } from 'gunshi'
import { plugin } from '@gunshi/plugin'

const status = define({ name: 'status', args: { ...jsonArgs }, run: () => ({ status: 'ok' }) })

export const db = define({ name: 'db', subCommands: { status } })

export const statusPlugin = plugin({
  id: 'x:status',
  setup(ctx) {
    ctx.addCommand('status', status)
  }
})
`,

  'plugin-add-plain.ts': `import { define as defineFromGunshi } from 'gunshi'
import { define as defineFromDefinition } from '@gunshi/definition'
import { plugin } from '@gunshi/plugin'

const a = defineFromGunshi({ name: 'a', run: () => 'a' })
const b = defineFromDefinition({ name: 'b', run: () => 'b' })

export const p = plugin({
  id: 'x:plain',
  setup(ctx) {
    ctx.addCommand('a', a)
    ctx.addCommand('b', b)
  }
})
`,

  'apis.ts': `import { createCommandContext, define, jsonArgs } from 'gunshi'
import { generate } from 'gunshi/generator'

const list = define({ name: 'list', args: { ...jsonArgs }, run: () => ({ projects: [] as string[] }) })

export const ctx = await createCommandContext({ args: list.args, values: { json: true }, command: list })
export const usage: string = await generate(null, list)
`,

  'apis-plain.ts': `import { createCommandContext, define } from 'gunshi'
import { define as defineFromDefinition } from '@gunshi/definition'
import { generate } from 'gunshi/generator'

const a = define({ name: 'a', args: { n: { type: 'number' } }, run: () => 'a' })
const b = defineFromDefinition({ name: 'b', args: { n: { type: 'number' } }, run: () => 'b' })

export const ca = await createCommandContext({ args: a.args, values: { n: 1 }, command: a })
export const cb = await createCommandContext({ args: b.args, values: { n: 1 }, command: b })
export const ga = await generate(null, a)
export const gb = await generate(null, b)
`,

  'i18n.ts': `import { define, jsonArgs } from 'gunshi'
import { defineI18n, defineI18nWithTypes, withI18nResource } from '@gunshi/plugin-i18n'

const resource = async () => ({ description: 'List the projects' })

export const a = defineI18n({ name: 'a', args: { ...jsonArgs }, resource, run: () => ({ projects: [] as string[] }) })

export const b = defineI18nWithTypes<{ args: typeof jsonArgs }>()({ name: 'b', args: { ...jsonArgs }, resource, run: () => ({ ok: true }) })

const c = define({ name: 'c', args: { ...jsonArgs }, run: () => ({ ok: true }) })
export const withResource = withI18nResource(c, resource)
`,

  'i18n-more.ts': `import { cli, define, jsonArgs, lazy } from 'gunshi'
import { define as defineFromDefinition } from '@gunshi/definition'
import { withI18nResource } from '@gunshi/plugin-i18n'

const resource = async () => ({ description: 'A command' })

const a = define({ name: 'a', args: { n: { type: 'number' } }, run: ctx => \`a \${ctx.values.n}\` })
const b = defineFromDefinition({ name: 'b', args: { n: { type: 'number' } }, run: ctx => \`b \${ctx.values.n}\` })
const c = define({ name: 'c', args: { ...jsonArgs }, run: () => ({ ok: true }) })
const d = lazy(async () => define({ name: 'd', run: () => 'd' }), { name: 'd', args: { n: { type: 'number' } } })

export const ia = withI18nResource(a, resource)
export const ib = withI18nResource(b, resource)
export const ic = withI18nResource(c, resource)
// a lazy command stays a lazy command, which the CLI calls to load the command (#877)
export const id = withI18nResource(d, resource)
export const loading = id()

const name: string | undefined = ia.name
const args: { n: { type: 'number' } } = ib.args
const commandName: string = id.commandName
void name
void args
void commandName

await cli([], ia, { subCommands: { b: ib, c: ic, d: id } })
await cli([], ic, { subCommands: { a: ia } })
await cli([], id)
`,

  'definition-collect.ts': `import { define, jsonArgs } from 'gunshi'
import { define as defineFromDefinition, type SubCommandable } from '@gunshi/definition'

const list = define({ name: 'list', args: { ...jsonArgs }, run: () => ({ projects: [] as string[] }) })
const show = defineFromDefinition({ name: 'show', args: { id: { type: 'string' } }, run: ctx => \`\${ctx.values.id}\` })

export const commands: Record<string, SubCommandable> = { list, show }
export const map = new Map<string, SubCommandable>([
  ['list', list],
  ['show', show]
])
`,

  'collections-guided.ts': `import { cli, define, jsonArgs, lazy } from 'gunshi'
import type { Command, SubCommandable } from 'gunshi'

const listArgs = { ...jsonArgs }
const list = define({ name: 'list', args: listArgs, run: () => ({ projects: [] as string[] }) })
const deploy = define({ name: 'deploy', args: { prod: { type: 'boolean' } }, run: () => 'deployed' })
const show = lazy(() => async () => ({ project: 'acme' }), { name: 'show', args: { ...jsonArgs } })

export const record: Record<string, SubCommandable> = { list, deploy, show }
export const map = new Map<string, SubCommandable>([['list', list], ['deploy', deploy], ['show', show]])
export const array: SubCommandable[] = [list, deploy, show]
export const typed: Command<{ args: typeof listArgs }> = { name: 'typed', args: listArgs, run: () => ({ ok: true }) }
export const plain: Command[] = [list, deploy]

await cli([], define({ name: 'demo', run: () => {} }), { subCommands: record })
await cli([], define({ name: 'demo', run: () => {} }), { subCommands: map })
`,

  // the loaders and the runners that return the promise of another function, with the helpers of each package (#1050)
  'then.ts': `import { cli, define, lazy } from 'gunshi'
import { define as defineFromDefinition, lazy as lazyFromDefinition } from '@gunshi/definition'
import { defineI18n } from '@gunshi/plugin-i18n'

const args = { out: { type: 'string', required: true } } as const
const load = async () => ({
  run: () => {},
  default: define({ name: 'build', args, run: ctx => \`built into \${ctx.values.out}\` }),
  clean: defineFromDefinition({ name: 'clean', run: () => {} })
})
const run = () => load().then(m => m.run())
const resource = async () => ({ description: 'Build the project' })

export const subCommands = {
  build: lazy(() => load().then(m => m.default), { name: 'build', args }),
  clean: lazy(() => load().then(m => m.clean), { name: 'clean', description: 'Clean the project' }),
  runner: lazyFromDefinition(() => load().then(m => m.run), { name: 'runner' }),
  gunshi: define({ name: 'gunshi', run }),
  definition: defineFromDefinition({ name: 'definition', args, run }),
  i18n: defineI18n({ name: 'i18n', resource, run })
}
// @ts-expect-error the command reads \`out\`, which the definition does not have
lazy(() => load().then(m => m.default), { name: 'build', args: { port: { type: 'number', required: true } } })

await cli([], { name: 'demo', run }, { subCommands })
`,

  // a key that a command does not have is a type error with the helpers of each package and with cli() (#871)
  'unknown-keys.ts': `import { cli, define, defineWithTypes, lazy, lazyWithTypes } from 'gunshi'
import type { SubCommandable } from 'gunshi'
import { define as defineFromDefinition, lazy as lazyFromDefinition } from '@gunshi/definition'
import { defineI18n, defineI18nWithTypes, withI18nResource } from '@gunshi/plugin-i18n'

const run = () => {}
const resource = async () => ({ description: 'A command' })

// @ts-expect-error \`desc\` is not a key of a command
define({ name: 'a', desc: 'A', run })
// @ts-expect-error \`desc\` is not a key of a command
defineWithTypes<{ extensions: {} }>()({ name: 'a', desc: 'A', run })
// @ts-expect-error \`desc\` is not a key of a command
lazy(() => run, { name: 'a', desc: 'A' })
// @ts-expect-error \`desc\` is not a key of a command
lazyWithTypes<{ extensions: {} }>()(() => run, { name: 'a', desc: 'A' })
// @ts-expect-error \`desc\` is not a key of a command
defineFromDefinition({ name: 'a', desc: 'A', run })
// @ts-expect-error \`desc\` is not a key of a command
lazyFromDefinition(() => run, { name: 'a', desc: 'A' })
// @ts-expect-error \`desc\` is not a key of a command
defineI18n({ name: 'a', desc: 'A', resource, run })
// @ts-expect-error \`desc\` is not a key of a command
defineI18nWithTypes<{ extensions: {} }>()({ name: 'a', desc: 'A', resource, run })
// @ts-expect-error \`desc\` is not a key of a command
withI18nResource({ name: 'a', desc: 'A', run }, resource)
// @ts-expect-error \`desc\` is not a key of a command
await cli([], { name: 'a', desc: 'A', run })
// @ts-expect-error \`desc\`, in a sub-command
await cli([], define({ name: 'a', run }), { subCommands: { b: { name: 'b', desc: 'B', run } } })
// @ts-expect-error an array keys its commands by their names, and a loader has none
await cli([], define({ name: 'a', run }), { subCommands: [() => define({ name: 'b', run })] })

const typed = defineWithTypes<{ extensions: { logger: { log: (message: string) => void } } }>()({
  name: 'typed',
  run: ctx => ctx.extensions.logger.log('typed')
})
const show = lazy(() => run, { name: 'show', args: {}, resource })
const fromDefinition = defineFromDefinition({ name: 'definition', run })
const translated = defineI18n({ name: 'translated', resource, run })
const entry: SubCommandable = { name: 'entry', run }
export const wrapped = withI18nResource(entry, resource)
await cli([], define({ name: 'app', description: 'An app', run }), {
  subCommands: { typed, show, fromDefinition, translated, load: () => define({ name: 'load', run }) }
})
`,

  // a run in the definition of a lazy command is a type error with the helpers of each package: the loader returns it (#881)
  'lazy-run.ts': `import { define, lazy, lazyWithTypes } from 'gunshi'
import type { Command } from 'gunshi'
import { define as defineFromDefinition, lazy as lazyFromDefinition } from '@gunshi/definition'
import { defineI18n } from '@gunshi/plugin-i18n'

const run = () => {}
const resource = async () => ({ description: 'A command' })

// @ts-expect-error \`run\` comes from the loader
lazy(() => run, { name: 'a', run })
// @ts-expect-error \`run\` comes from the loader
lazyWithTypes<{ extensions: {} }>()(() => run, { name: 'a', run })
// @ts-expect-error \`run\` comes from the loader
lazyFromDefinition(() => run, { name: 'a', run })
// @ts-expect-error \`run\` of the command that \`define\` returns
lazy(() => run, define({ name: 'a', run }))
// @ts-expect-error \`run\` of the command that \`defineI18n\` returns
lazy(() => run, defineI18n({ name: 'a', resource, run }))

// a definition without run, also when its type has an optional run
export const a = lazy(() => run, define({ name: 'a' }))
export const b = lazyFromDefinition(() => run, defineFromDefinition({ name: 'b' }))
export const c = lazy(() => run, defineI18n({ name: 'c', resource }))
const typed: Command = { name: 'd', run }
export const d = lazy(() => run, typed)
`,

  // a key that an argument does not have is a type error with the helpers of each package (#930)
  'unknown-arg-keys.ts': `import { define, defineWithTypes, jsonArgs, lazy, lazyWithTypes } from 'gunshi'
import { integer, withDefault } from 'gunshi/combinators'
import { define as defineFromDefinition, lazy as lazyFromDefinition } from '@gunshi/definition'
import { defineI18n, defineI18nWithTypes } from '@gunshi/plugin-i18n'

const run = () => {}
const resource = async () => ({ description: 'A command' })
const parse = (value: string) => Number(value)

// @ts-expect-error \`positional\` is not a key of an argument
define({ name: 'a', args: { n: { type: 'custom', positional: true, parse } }, run })
// @ts-expect-error \`alias\` is not a key of an argument
defineWithTypes<{ extensions: {} }>()({ name: 'a', args: { s: { type: 'string', alias: 's' } }, run })
// @ts-expect-error \`array\` is not a key of an argument
lazy(() => run, { name: 'a', args: { s: { type: 'string', array: true } } })
// @ts-expect-error \`desc\` is not a key of an argument
lazyWithTypes<{ extensions: {} }>()(() => run, { name: 'a', args: { s: { type: 'string', desc: 'S' } } })
// @ts-expect-error \`require\` is not a key of an argument
defineFromDefinition({ name: 'a', args: { s: { type: 'string', require: true } }, run })
// @ts-expect-error \`desc\` is not a key of an argument
lazyFromDefinition(() => run, { name: 'a', args: { s: { type: 'string', desc: 'S' } } })
// @ts-expect-error \`alias\` is not a key of an argument
defineI18n({ name: 'a', args: { s: { type: 'string', alias: 's' } }, resource, run })
// @ts-expect-error \`alias\` is not a key of an argument
defineI18nWithTypes<{ extensions: {} }>()({ name: 'a', args: { s: { type: 'string', alias: 's' } }, run })

// the keys of an argument, jsonArgs and the parser combinators
export const all = define({
  name: 'all',
  args: {
    ...jsonArgs,
    verbose: { type: 'boolean', short: 'v', negatable: true },
    wait: { type: 'custom', metavar: 'seconds', default: 60, parse },
    count: integer({ min: 1 }),
    limit: withDefault(integer(), 20)
  },
  run: ctx => ({ wait: ctx.values.wait, count: ctx.values.count, limit: ctx.values.limit })
})
export const short = defineFromDefinition({ name: 'short', args: { json: { ...jsonArgs.json, short: 'j' } }, run: () => ({ ok: true }) })
export const translated = defineI18n({ name: 'translated', args: { s: { type: 'string', description: 'S' } }, resource, run })
`,

  // an object given to cli() or generate() as the command is typed by its arguments (#931), also in a function that
  // wraps its run or a hook, and define() keeps its own inference in the call (#452)
  'cli-entry.ts': `import { cli, define } from 'gunshi'
import { cli as cliOfBone } from 'gunshi/bone'
import { generate } from 'gunshi/generator'

const run = () => {}
const wrap = <T extends unknown[], R>(fn: (...args: T) => R) => (...args: T): R => fn(...args)

await cli([], {
  name: 'deploy',
  args: { replicas: { type: 'number', default: 1 }, tag: { type: 'string' } },
  run: ctx => {
    const replicas: number = ctx.values.replicas
    const tag: string | undefined = ctx.values.tag
    return [replicas, tag].join(' ')
  }
})
await cliOfBone([], {
  name: 'deploy',
  args: { replicas: { type: 'number', default: 1 } },
  run: ctx => {
    const replicas: number = ctx.values.replicas
    return String(replicas)
  }
})
await cli([], {
  name: 'deploy',
  args: { replicas: { type: 'number', default: 1 } },
  run: wrap(ctx => {
    const replicas: number = ctx.values.replicas
    return String(replicas)
  })
}, {
  onBeforeCommand: wrap(ctx => {
    const replicas: number = ctx.values.replicas
    ctx.log(replicas)
  })
})
await cliOfBone([], {
  name: 'deploy',
  args: { replicas: { type: 'number', default: 1 } },
  run: wrap(ctx => {
    const replicas: number = ctx.values.replicas
    return String(replicas)
  })
})
await cli([], define({
  name: 'deploy',
  args: { replicas: { type: 'number', default: 1 } },
  run: ctx => {
    const replicas: number = ctx.values.replicas
    return String(replicas)
  }
}))
// @ts-expect-error 'numbr' is not a type of an argument
await cli([], { name: 'a', args: { n: { type: 'numbr' } }, run })
// @ts-expect-error \`desc\` is not a key of an argument
await cli([], { name: 'a', args: { s: { type: 'string', desc: 'S' } }, run })
// @ts-expect-error a runner returns a string or nothing
await cli([], { name: 'a', args: { n: { type: 'number', default: 1 } }, run: ctx => ctx.values.n })
// @ts-expect-error 'numbr' is not a type of an argument
await cliOfBone([], { name: 'a', args: { n: { type: 'numbr' } }, run })
// @ts-expect-error 'numbr' is not a type of an argument
await generate(null, { name: 'a', args: { n: { type: 'numbr' } }, run })
`,

  // the commands of another copy of the types, given to cli() and generate() as the command
  'entry-another-copy.ts': `import { define, jsonArgs, lazy } from '@gunshi/definition'
import { cli } from 'gunshi'
import { generate } from 'gunshi/generator'

const run = () => {}
const show = define({ name: 'show', args: { limit: { type: 'number', default: 20 } }, run: ctx => String(ctx.values.limit) })
const list = define({ name: 'list', args: { ...jsonArgs }, run: async () => ({ items: [] as string[] }) })

await cli([], show)
await cli([], list)
await cli([], Date.now() > 0 ? show : run)
export const usages = [
  await generate(null, show),
  await generate(null, list),
  await generate(null, lazy(() => run, { name: 'lazily', args: { limit: { type: 'number' } } }))
]
`,

  // @gunshi/bone exports no define: a CLI on it defines its commands with another package (#933)
  'bone-another-copy.ts': `import { cli as cliOfBone } from '@gunshi/bone'
import { define, jsonArgs } from '@gunshi/definition'
import { cli as cliOfGunshiBone } from 'gunshi/bone'
import { define as defineFromGunshi } from 'gunshi/definition'

const show = define({ name: 'show', args: { limit: { type: 'number', default: 20 } }, run: ctx => String(ctx.values.limit) })
const list = define({ name: 'list', args: { ...jsonArgs }, run: async () => ({ items: [] as string[] }) })
const add = defineFromGunshi({ name: 'add', args: { file: { type: 'positional' } }, run: ctx => ctx.values.file })

await cliOfBone([], show)
await cliOfBone([], list)
await cliOfBone([], Date.now() > 0 ? show : () => {})
await cliOfBone([], add)
await cliOfGunshiBone([], show)
// @ts-expect-error 'numbr' is not a type of an argument
await cliOfBone([], { name: 'a', args: { n: { type: 'numbr' } }, run: () => {} })
`
}

/**
 * The errors of the keys that an argument (#930) or a command (#871) does not have, in a directory of its own: the
 * program is not a program that type-checks, as the ones above
 */
const UNKNOWN_KEY_ERRORS = `import { define, lazy } from 'gunshi'
import { define as defineFromDefinition } from '@gunshi/definition'
import { defineI18n } from '@gunshi/plugin-i18n'

const run = () => {}
const resource = async () => ({ description: 'A command' })
const parse = (value: string) => Number(value)

define({ name: 'a', args: { n: { type: 'custom', positional: true, parse } }, run })
define({ name: 'a', args: { s: { type: 'string', alias: 's', array: true } }, run })
defineFromDefinition({ name: 'a', args: { s: { type: 'string', desc: 'S', require: true } }, run })
defineI18n({ name: 'a', args: { s: { type: 'string', alias: 's' } }, resource, run })
define({ name: 'a', subcommands: {}, desc: 'A', run })
defineFromDefinition({ name: 'a', desc: 'A', run })
lazy(() => run, { name: 'a', desc: 'A' })
`

/**
 * The helpers that return a function, for each entry that has them. A package calls them with the extensions of its
 * plugins, and exports the functions with its type declarations. The declarations name the types of the functions, so
 * the entry has to export them
 */
const WITH_TYPES_HELPERS: [entry: string, helpers: string[]][] = [
  ['gunshi', ['defineWithTypes', 'lazyWithTypes']],
  ['gunshi/definition', ['defineWithTypes', 'lazyWithTypes']],
  ['@gunshi/definition', ['defineWithTypes', 'lazyWithTypes']],
  ['@gunshi/plugin-i18n', ['defineI18nWithTypes']]
]

let dir = ''

beforeAll(() => {
  for (const name of Object.values(PACKAGES)) {
    if (!existsSync(path.join(ROOT, 'packages', name, 'lib', 'index.d.ts'))) {
      throw new Error(`packages/${name}/lib/index.d.ts is not found. Run \`pnpm build\` first.`)
    }
  }
  dir = mkdtempSync(path.join(os.tmpdir(), 'gunshi-type-copies-'))
  mkdirSync(path.join(dir, 'node_modules', '@gunshi'), { recursive: true })
  for (const [specifier, name] of Object.entries(PACKAGES)) {
    symlinkSync(path.join(ROOT, 'packages', name), path.join(dir, 'node_modules', specifier))
  }
  // the packages are links: TypeScript 7.1 names a linked package in the declarations only when it is a dependency
  const dependencies = Object.fromEntries(Object.keys(PACKAGES).map(name => [name, '*']))
  writeFileSync(
    path.join(dir, 'package.json'),
    `${JSON.stringify({ type: 'module', dependencies })}\n`
  )
  writeFileSync(
    path.join(dir, 'tsconfig.json'),
    `${JSON.stringify({
      compilerOptions: {
        strict: true,
        module: 'nodenext',
        moduleResolution: 'nodenext',
        target: 'es2022',
        noEmit: true,
        skipLibCheck: false,
        types: []
      },
      include: ['*.ts']
    })}\n`
  )
  for (const [file, source] of Object.entries(PROGRAMS)) {
    writeFileSync(path.join(dir, file), source)
  }
})

afterAll(() => {
  if (dir) {
    rmSync(dir, { recursive: true, force: true })
  }
})

/**
 * Build the type declarations of a package, and type-check them: TypeScript can write ones that are not valid, without
 * an error
 *
 * @param name - The name of the directory of the package
 * @param source - The source of the package
 * @returns The errors that TypeScript reports, or an empty string when both of its runs succeed
 */
function checkDeclarations(name: string, source: string): string {
  const library = path.join(dir, name)
  mkdirSync(library)
  writeFileSync(path.join(library, 'commands.ts'), source)
  const emit = { noEmit: false, declaration: true, emitDeclarationOnly: true, outDir: 'types' }
  const configs = [{ compilerOptions: emit, include: ['commands.ts'] }, { include: ['types'] }]
  const tsc = path.join(ROOT, 'node_modules', '.bin', 'tsc')
  let errors = ''
  for (const config of configs) {
    writeFileSync(
      path.join(library, 'tsconfig.json'),
      `${JSON.stringify({ extends: '../tsconfig.json', ...config })}\n`
    )
    const result = spawnSync(tsc, ['-p', 'tsconfig.json'], { cwd: library, encoding: 'utf8' })
    errors += `${result.stdout}${result.stderr}`
    if (result.status !== 0) {
      // a compiler that is killed reports nothing
      errors += `tsc exited with ${result.status ?? result.signal}\n`
    }
  }
  return errors
}

test('the programs type-check against the built declarations of the packages', () => {
  const tsc = path.join(ROOT, 'node_modules', '.bin', 'tsc')
  const result = spawnSync(tsc, ['-p', 'tsconfig.json'], { cwd: dir, encoding: 'utf8' })
  expect(`${result.stdout}${result.stderr}`).toBe('')
  expect(result.status).toBe(0)
})

test('a package can export functions that wrap the definition helpers, with type declarations', () => {
  const source = `import { define, defineWithTypes, lazyWithTypes } from '@gunshi/definition'

export type Params = { extensions: { logger: { log: (message: string) => void } } }

const traced = <P extends unknown[], R>(fn: (...args: P) => R) => (...args: P): R => fn(...args)

export const tracedDefine = traced(define)
export const defineCommand = traced(defineWithTypes<Params>())
export const lazyCommand = traced(lazyWithTypes<Params>())
`
  expect(checkDeclarations('wrapped-helpers', source)).toBe('')
})

test('an error of a key that an argument or a command does not have is at the key, and names it', () => {
  const errors = path.join(dir, 'unknown-key-errors')
  mkdirSync(errors)
  writeFileSync(path.join(errors, 'errors.ts'), UNKNOWN_KEY_ERRORS)
  writeFileSync(
    path.join(errors, 'tsconfig.json'),
    `${JSON.stringify({ extends: '../tsconfig.json', include: ['*.ts'] })}\n`
  )
  const tsc = path.join(ROOT, 'node_modules', '.bin', 'tsc')
  const result = spawnSync(tsc, ['-p', 'tsconfig.json'], { cwd: errors, encoding: 'utf8' })
  // each error: the file, the line and the column, the message, and the lines with its reasons, which are indented
  const reported = `${result.stdout}${result.stderr}`
    .split(/\n(?=\S)/)
    .filter(error => error.startsWith('errors.ts('))
  const expected: [number, string][] = [
    [9, `"'positional' is not a key of an argument"`],
    [10, `"'alias' is not a key of an argument: use 'short'"`],
    [10, `"'array' is not a key of an argument: use 'multiple'"`],
    [11, `"'desc' is not a key of an argument: use 'description'"`],
    [11, `"'require' is not a key of an argument: use 'required'"`],
    // the copy of the types of the i18n plugin
    [12, `"'alias' is not a key of an argument: use 'short'"`],
    // only the keys that a command does not have, and not `name` and `run` next to them
    [13, `"'subcommands' is not a key of a command"`],
    [13, `"'desc' is not a key of a command"`],
    [14, `"'desc' is not a key of a command"`],
    [15, `"'desc' is not a key of a command"`]
  ]
  for (const [line, message] of expected) {
    expect(
      reported.some(error => error.startsWith(`errors.ts(${line},`) && error.includes(message))
    ).toBe(true)
  }
  expect(reported).toHaveLength(expected.length)
  expect(result.status).not.toBe(0)
})

// one package for each entry: with two in one program, TypeScript takes a name that one lacks from the other
test.each(WITH_TYPES_HELPERS)(
  'a package can export the functions that the WithTypes helpers of %s return, with type declarations',
  (entry, helpers) => {
    const exported = helpers.map(helper => `export const ${helper}Params = ${helper}<Params>()`)
    const source = `import { ${helpers.join(', ')} } from '${entry}'

export type Params = { extensions: { logger: { log: (message: string) => void } } }

${exported.join('\n')}
`
    expect(checkDeclarations(`functions-of-${entry.replaceAll('/', '-')}`, source)).toBe('')
  }
)
