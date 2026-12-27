# @gunshi/plugin-global

[![Version][npm-version-src]][npm-version-href]
[![InstallSize][install-size-src]][install-size-src]

> global options plugin for gunshi.

This plugin provides standard global options (`--help` and `--version`) for all commands in your CLI application, and the JSON output of `--json`: the help and the version of every command, and the result and the errors of the commands that spread `jsonArgs`. It's installed by default in gunshi, ensuring consistent behavior across all CLI applications.

## 💿 Installation

```sh
# npm
npm install --save @gunshi/plugin-global

# pnpm
pnpm add @gunshi/plugin-global

# yarn
yarn add @gunshi/plugin-global

# bun
bun add @gunshi/plugin-global
```

## 🚀 Usage

This example also needs `@gunshi/bone`, `@gunshi/definition` and `@gunshi/plugin-renderer`:

```ts
import { cli } from '@gunshi/bone'
import { define } from '@gunshi/definition'
import global from '@gunshi/plugin-global'
import renderer from '@gunshi/plugin-renderer'

const command = define({
  name: 'my-command',
  args: {
    target: {
      type: 'string',
      description: 'Target to process'
    }
  },
  run: ctx => {
    console.log(`Processing ${ctx.values.target}`)
  }
})

await cli(process.argv.slice(2), command, {
  name: 'my-cli',
  version: '1.0.0',
  plugins: [
    global(), // Adds --help and --version options
    renderer() // Renders the help that --help prints
  ]
})
```

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!TIP]
> This plugin is installed in gunshi **by default**. Add it yourself only to the `cli()` of `@gunshi/bone`, which has no plugins.

<!-- eslint-enable markdown/no-missing-label-refs -->

## ✨ Features

### Global Options

This plugin automatically adds the following options to all commands:

- **`--help`, `-h`**: Display the command usage and available options
- **`--version`, `-v`**: Display the application version

### Automatic Behavior

When these options are used:

- **With `--help`**: The command execution is bypassed, and the usage information is displayed instead
- **With `--version`**: The command execution is bypassed, and only the version number is printed

When both are given, the help is printed.

They are answered even when the other arguments are wrong, an unknown option included: the errors are not reported. An unknown command, or a command line that cannot be resolved, is reported instead, since it is not known which command was meant.

A command that has sub-commands and no `run`, run without a sub-command, displays its usage too, as with `--help`, instead of doing nothing.

When the arguments are wrong, the errors are printed to stderr, followed by the command that shows the help of the nearest command: the command itself, or the parent of an unknown command. It follows a message that a `renderValidationErrors` of your own renders, too. Give `helpHint: false` to `cli()` to leave it out, such as when your message points to the help itself: `next` of the errors of `--json` stays. It is not printed for a command whose `--help` does not show the help.

### JSON Output

A command that spreads `jsonArgs` from `gunshi` into its arguments accepts `--json`. With it, this plugin:

- prints the result that the command returns from `run`, an object keyed by a noun, as one JSON document to stdout
- prints an error as one line of JSON to stderr, with `status`, `reason`, `message`, `next` and `data`, and leaves stdout empty
- stops a command that does not spread `jsonArgs` before it runs, with `json_not_supported`, when `--json` is given to it

With `--help` or `--version`, `--json` is answered for every command, whether it spreads `jsonArgs` or not: the help is printed as one JSON document, `{ "help": { … } }`, made from the same arguments as the help, and the version as `{"version":"1.2.3"}`. A command with a `json` argument of its own takes `--json` itself, and gets them as text.

`--json` is not a global option: the commands that support it declare it. For the details, see [JSON Output](https://gunshi.dev/guide/essentials/json-output).

### Commands That Take the Name

`help` and `version` are not reserved. A command may declare an argument of its own under either name, and gunshi merges the arguments of a command over the global options, so the command's argument wins:

```js
import { define } from 'gunshi'

const release = define({
  name: 'release',
  args: {
    version: { type: 'string', description: 'Version to release' }
  },
  run: ctx => console.log(`releasing ${ctx.values.version}`)
})
```

`my-cli release --version 1.2.3` runs the command with `1.2.3`, rather than printing the version of the CLI. Two things follow from the command owning the name:

- The option no longer does what this plugin does automatically. `my-cli release --version` does not print the version of the CLI, and `--help` on a command that takes the name no longer shows its usage by itself — the command receives the value and decides, and it can still call `showUsage()` or `showVersion()` from `ctx.extensions['g:global']`
- The short name goes with it. The global schema is replaced whole, so `-v` (or `-h`) is no longer defined unless the command declares a `short` of its own

Other commands of the same CLI are unaffected, and so is the entry command unless it declares the name itself.

This holds whatever the schema is, even one identical to the schema this plugin registers: a command that declares `version: { type: 'boolean', short: 'v', description: 'Display this version' }` receives `--version` and `-v` itself, and the version of the CLI is not printed. To keep the behaviour of this plugin on a command, leave the name out of its `args`.

## 🧩 Context Extensions

When using the global options plugin, your command context is extended via `ctx.extensions['g:global']`.

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!IMPORTANT]
> This plugin extension is namespaced in `CommandContext.extensions` using this plugin ID `g:global` by the gunshi plugin system.

<!-- eslint-enable markdown/no-missing-label-refs -->

Available extensions:

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!NOTE]
> The `Awaitable<T>` type used in the method signatures below is equivalent to `T | Promise<T>`, meaning the methods can return either a value directly or a Promise that resolves to that value.

<!-- eslint-enable markdown/no-missing-label-refs -->

`showVersion()`, `showHeader()` and `showUsage()` print with `ctx.log`. When Gunshi silences it, so that stdout has the JSON of `--json` only, they print nothing and return the text only.

- **`showVersion(): string`**: Display the application version. Returns `'unknown'` if no version is specified in the CLI configuration.

- **`showHeader(): Awaitable<string | undefined>`**: Display the application header. Returns `undefined` if `renderHeader` is `null`.

- **`showUsage(): Awaitable<string | undefined>`**: Display the command usage information, with the header as its title. This is automatically called when `--help` is used. Returns `undefined` if `renderUsage` is `null`, or if nothing renders the usage, as without `@gunshi/plugin-renderer`.

- **`showValidationErrors(error: AggregateError): Awaitable<string | undefined>`**: Display validation errors when argument validation fails. The rendered message is printed to stderr, unless it is empty or `usageSilent` is set. Returns `undefined` if `renderValidationErrors` is null.

### Usage Example

```ts
import { pluginId as globalId } from '@gunshi/plugin-global'
import { cli, define } from 'gunshi'

const command = define({
  name: 'deploy',
  run: async ctx => {
    // Access global extensions
    const { showVersion, showHeader } = ctx.extensions[globalId]

    // Show the custom header before the output of the command (it prints the header itself)
    await showHeader()

    // Manually show version if needed
    showVersion()

    // Your command logic here...
  }
})

await cli(process.argv.slice(2), command, {
  name: 'deploy-cli',
  version: '2.1.0',

  // Optional: Custom header renderer
  renderHeader: async () => {
    return `
╔══════════════════════╗
║   Deploy CLI v2.1.0  ║
╚══════════════════════╝
`
  }
})
```

## 📚 API References

See the [API References](./docs/index.md)

## ©️ License

[MIT](http://opensource.org/licenses/MIT)

<!-- Badges -->

[npm-version-src]: https://img.shields.io/npm/v/@gunshi/plugin-global?style=flat
[npm-version-href]: https://npmjs.com/package/@gunshi/plugin-global
[install-size-src]: https://pkg-size.dev/badge/install/39632
