# @gunshi/plugin-renderer

[![Version][npm-version-src]][npm-version-href]
[![InstallSize][install-size-src]][install-size-src]

> usage renderer plugin for gunshi.

This plugin provides customizable rendering for CLI help messages, usage information, and validation errors. It automatically formats command descriptions, arguments, options, examples, and error messages in a consistent and readable format. Description columns are aligned by the width a terminal draws, including full-width names; emoji sequences joined with ZWJ may still differ by terminal.

## 💿 Installation

```sh
# npm
npm install --save @gunshi/plugin-renderer

# pnpm
pnpm add @gunshi/plugin-renderer

# yarn
yarn add @gunshi/plugin-renderer

# bun
bun add @gunshi/plugin-renderer
```

## 🚀 Usage

This example also needs `@gunshi/bone`, `@gunshi/definition` and `@gunshi/plugin-global`:

```ts
import { cli } from '@gunshi/bone'
import { define } from '@gunshi/definition'
import global from '@gunshi/plugin-global'
import renderer from '@gunshi/plugin-renderer'

const command = define({
  name: 'deploy',
  description: 'Deploy your application',
  args: {
    environment: {
      type: 'positional',
      description: 'Target environment'
    },
    region: {
      type: 'positional',
      required: false,
      description: 'Optional deployment region'
    },
    force: {
      type: 'boolean',
      short: 'f',
      description: 'Force deployment without confirmation'
    }
  },
  examples: '$ deploy-cli production --force\n$ deploy-cli production us-east-1 --force',
  run: async ctx => {
    const region = ctx.values.region ? ` in ${ctx.values.region}` : ''
    console.log(`Deploying to ${ctx.values.environment}${region}...`)
  }
})

await cli(process.argv.slice(2), command, {
  name: 'deploy-cli',
  version: '1.0.0',
  plugins: [
    global(), // Adds --help and --version options
    renderer() // Adds automatic help/usage rendering
  ]
})
```

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!TIP]
> This plugin is installed in gunshi **by default**. Add it yourself only to the `cli()` of `@gunshi/bone`, which has no plugins.

<!-- eslint-enable markdown/no-missing-label-refs -->

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!TIP]
> The renderer plugin automatically decorates the header, usage, and validation error renderers. When users run `--help` or encounter validation errors, the plugin displays the information in a clean, readable format.

<!-- eslint-enable markdown/no-missing-label-refs -->

## ✨ Features

### Automatic Rendering

This plugin automatically handles rendering for:

- **Headers**: Displays the description, the name and the version of the CLI, which you give to `cli()`
- **Usage Information**: Shows usage syntax, arguments, options, examples, and subcommands
- **Validation Errors**: Formats validation errors in a user-friendly way

### Internationalization Text Rendering

The plugin provides smart text rendering with automatic fallback:

- **With i18n plugin**: Uses translations from the `@gunshi/plugin-i18n`
- **Without i18n plugin**: Falls back to default English messages and descriptions

### Rendered Example

When a user runs `--help`, the output looks like:

```sh
deploy-cli (deploy-cli v1.0.0)

USAGE:
  deploy-cli [OPTIONS] <environment> [<region>]

ARGUMENTS:
  environment           Target environment
  region                Optional deployment region

OPTIONS:
  -f, --force            Force deployment without confirmation
  -h, --help             Display this help message
  -v, --version          Display this version

EXAMPLES:
  $ deploy-cli production --force
  $ deploy-cli production us-east-1 --force
```

### Exported Functions

- **`renderHeader(ctx: CommandContext): Promise<string>`**: Renders the command header section
- **`renderUsage(ctx: CommandContext): Promise<string>`**: Renders the complete usage/help information
- **`renderValidationErrors(ctx: CommandContext, error: AggregateError): Promise<string>`**: Renders validation errors. With `--json`, the global options plugin prints the validation errors as one line of JSON, and does not call the renderer of the validation errors

## 🧩 Context Extensions

When using the renderer plugin, your command context is extended via `ctx.extensions['g:renderer']`.

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!IMPORTANT]
> This plugin extension is namespaced in `CommandContext.extensions` using this plugin ID `g:renderer` by the gunshi plugin system.

<!-- eslint-enable markdown/no-missing-label-refs -->

Available extensions:

- **`text<K>(key: K, values?: Record<string, unknown>): Promise<string>`**: Render text with optional i18n support. Handles built-in keys, argument descriptions, and custom keys intelligently.

- **`loadCommands<G>(): Promise<Command<G>[]>`**: Load and cache commands for rendering command lists. At the top level, the list also includes the CLI's entry command when plugins registered the subcommands without adding the entry to the registry. Results are cached after the first call for performance.

- **`localizeCommandDescription(cmd): Promise<string>`**: Resolve the description of a command in the command list. Localized when `@gunshi/plugin-i18n` is installed and the command has a resource of its own; otherwise `Command.description`.

### Usage Example

```ts
import { cli, define } from 'gunshi'
import { pluginId as rendererId } from '@gunshi/plugin-renderer'

const deploy = define({
  name: 'deploy',
  description: 'Deploy the application',
  run: async ctx => {
    console.log('Deploying...')
  }
})

const test = define({
  name: 'test',
  description: 'Run tests',
  run: async ctx => {
    console.log('Running tests...')
  }
})

const entry = define({
  name: 'tools',
  description: 'Tools for the project',
  run: async ctx => {
    // Access renderer extensions
    const { text, loadCommands } = ctx.extensions[rendererId]

    // Render built-in message
    const usageHeader = await text('_:USAGE') // "USAGE" or translated
    console.log(usageHeader)

    // Load and display subcommands
    const subCommands = await loadCommands()
    console.log('\nAvailable commands:')
    for (const cmd of subCommands) {
      console.log(`  ${cmd.name}: ${cmd.description}`)
    }
  }
})

// Create subCommands Map
const subCommands = new Map()
subCommands.set(deploy.name, deploy)
subCommands.set(test.name, test)

await cli(process.argv.slice(2), entry, {
  name: 'tools-cli',
  version: '1.0.0',
  subCommands,

  // Optional: Custom renderers
  renderHeader: async ctx => {
    return `=== ${ctx.env.name} v${ctx.env.version} ===`
  },
  renderUsage: async ctx => {
    return `Usage: ${ctx.env.name} <command>`
  }
})
```

### Integration with i18n Plugin

The renderer plugin has an optional peer dependency on `@gunshi/plugin-i18n`, so install it in your project to use it, with `@gunshi/resources` for the built-in messages in Japanese. When both plugins are used together, all rendered text automatically uses translations:

```ts
import { cli } from 'gunshi' // includes the renderer plugin, which will use Japanese translations
import i18n from '@gunshi/plugin-i18n'
import resources from '@gunshi/resources'

await cli(args, command, {
  plugins: [
    i18n({
      locale: 'ja-JP',
      builtinResources: resources // Uses built-in resources from `@gunshi/resources`
    })
  ]
})
```

The renderer imports its error guards from `@gunshi/plugin`, which bundles its own copy of the error classes. It still recognizes and localizes validation errors thrown by `gunshi` or `@gunshi/bone`. Keep `gunshi` and all `@gunshi/*` packages on the same version: when a copy older than 0.37.3 throws an argument validation error, the renderer cannot recognize it and falls back to the English message.

### Custom Rendering

You can create custom plugins that use the renderer functions while adding your own branding or logic. This example also needs `@gunshi/plugin`:

```ts
import { plugin } from '@gunshi/plugin'
import { renderUsage } from '@gunshi/plugin-renderer'

const customPlugin = plugin({
  id: 'my:custom',
  name: 'Custom Plugin',

  setup: ctx => {
    // Decorate with custom logic while using renderer functions
    ctx.decorateUsageRenderer(async (baseRenderer, cmdCtx) => {
      // Render usage via built-in usage renderer
      const standardUsage = await renderUsage(cmdCtx)

      // Add custom branding
      return `
╔══════════════════════════════════╗
║        MY AWESOME CLI            ║
╚══════════════════════════════════╝

${standardUsage}

© 2025 Your Company
`
    })
  }
})
```

## 📚 API References

See the [API References](./docs/index.md)

## ©️ License

[MIT](http://opensource.org/licenses/MIT)

<!-- Badges -->

[npm-version-src]: https://img.shields.io/npm/v/@gunshi/plugin-renderer?style=flat
[npm-version-href]: https://npmjs.com/package/@gunshi/plugin-renderer
[install-size-src]: https://pkg-size.dev/badge/install/101075
