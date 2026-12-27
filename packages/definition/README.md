# `@gunshi/definition`

[![Version][npm-version-src]][npm-version-href]
[![InstallSize][install-size-src]][install-size-src]

> utilities for gunshi command definition

This package exports the below APIs and types.

- `define`: A function to define a command.
- `defineWithTypes`: A function to define a command with specific type parameters.
- `lazy`: A function to lazily load a command.
- `lazyWithTypes`: A function to lazily load a command with specific type parameters.
- `createCommandContext`: A function to create a command context, mainly for testing purposes.
- `CommandError` and `isCommandError`: An error for the failures that a command expects, printed without a stack trace, and its guard.
- `jsonArgs`: The argument that a command spreads into its `args` to support `--json`.
- `SubCommandable`: The type of a command to collect into the sub-commands, with or without `jsonArgs`.
- Some basic type definitions, such as `Command`, `LazyCommand`, etc.

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!TIP]
> **The APIs and type definitions available in this package are the same as those in the `gunshi/definition` entry in the `gunshi` package.**
> This package is smaller in file size than the `gunshi` package, making it suitable for use when you want to reduce the size of the `node_modules` in your command you are creating.

<!-- eslint-enable markdown/no-missing-label-refs -->

## 💿 Installation

```sh
# npm
npm install --save @gunshi/definition

## pnpm
pnpm add @gunshi/definition

## yarn
yarn add @gunshi/definition

## bun
bun add @gunshi/definition
```

## 🚀 Usage

You can define the gunshi command as JavaScript module with using `define`, `defineWithTypes`, `lazy` and `lazyWithTypes`

The below example is a case which is using `define`:

```js
import { define } from '@gunshi/definition'

/**
 * define `say` command as javascript module
 */
export default define({
  name: 'say',
  args: {
    say: {
      type: 'string',
      description: 'say something',
      default: 'hello!'
    }
  },
  run: ctx => {
    return `You said: ${ctx.values.say}`
  }
})
```

About details, See the below official docs sections:

- Essentials:
  - [Declarative Configuration](https://gunshi.dev/guide/essentials/declarative)
  - [Type Safe](https://gunshi.dev/guide/essentials/type-safe)
  - [Composable Sub-commands](https://gunshi.dev/guide/essentials/composable)
  - [Lazy & Async Command Loading](https://gunshi.dev/guide/essentials/lazy-async)
- Advanced:
  - [Type System](https://gunshi.dev/guide/advanced/type-system)

## ©️ License

[MIT](http://opensource.org/licenses/MIT)

<!-- Badges -->

[npm-version-src]: https://img.shields.io/npm/v/@gunshi/definition?style=flat
[npm-version-href]: https://npmjs.com/package/@gunshi/definition
[install-size-src]: https://pkg-size.dev/badge/install/23122
