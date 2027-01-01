# Plugin System

## What's a Plugin?

A plugin in Gunshi is a modular extension that adds functionality to your CLI application without modifying its core code.

Think of plugins as building blocks that you can snap together to create powerful command-line tools.

### Why Use Plugins?

Plugins solve common CLI development challenges:

- **Separation of Concerns**: Plugins keep your command logic clean by handling cross-cutting functionality like logging, authentication, or database connections separately. Your commands focus on their primary task while plugins handle the supporting infrastructure.
- **Reusability**: Write functionality once, use it everywhere. A plugin created for one command can be reused across your entire CLI or even in different projects, saving development time and ensuring consistency.
- **Composability**: Plugins work together seamlessly. You can combine multiple plugins—an authentication plugin with a logging plugin and a database plugin—and they'll integrate naturally into your CLI's lifecycle.

### How Plugins Work

Plugins integrate at specific points in your CLI's execution:

1. **Registration**: When your CLI starts, plugins are registered and their dependencies are resolved
2. **Setup**: Plugins initialize and configure themselves, adding any global options (like `--debug`)
3. **Extension**: Plugins extend your command context with new functionality (like translation methods or API clients)
4. **Decoration**: Plugins can modify how commands execute or how help text is displayed
5. **Execution**: Your commands run with all plugin enhancements seamlessly integrated

This lifecycle integration means plugins can:

- Add global options available to all commands (like `--debug` or `--verbose`)
- Provide utilities accessible in any command (like API clients or database connections)
- Modify how your CLI displays help text or handles errors
- Intercept command execution for logging or validation

The beauty of Gunshi's plugin system is that it handles all the complexity behind the scenes.

You simply declare which plugins you want to use, and they automatically become part of your CLI's capabilities.

Now that you understand how plugins work, let's explore the plugins that come with Gunshi.

These built-in plugins provide essential CLI functionality out of the box.

## Built-in Plugins

Gunshi provides a standard `cli()` function that comes pre-configured with two essential plugins.

These built-in plugins give your CLI the familiar behavior users expect from command-line tools.

Let's explore what each plugin provides:

### @gunshi/plugin-global

This plugin adds `--help` and `--version` options to all your commands automatically.

When either option is used, the plugin intercepts command execution to display the appropriate information.

The following example demonstrates how the cli() function automatically includes the global plugin:

```js
import { cli, define } from 'gunshi'

const command = define({
  name: 'app',
  description: 'My CLI application',
  run: ctx => {
    console.log('Running application')
  }
})

await cli(process.argv.slice(2), command, {
  name: 'my-app',
  version: '1.0.0'
})
```

Now your CLI automatically supports:

- `my-app --help` displays usage information rendered by the renderer plugin
- `my-app --version` displays the version number
- The plugin decorates command execution to handle these options before your command runs

### @gunshi/plugin-renderer

The renderer plugin automatically formats help text, usage information, and validation errors.

It works behind the scenes to ensure consistent, readable output across your entire CLI.

## Using Optional Plugins

Optional plugins add specialized features to your CLI.

Install them separately and configure them based on your needs.

### Internationalization

Add multi-language support with the i18n plugin:

::: code-group

```sh [npm]
npm install --save @gunshi/plugin-i18n
```

```sh [pnpm]
pnpm add @gunshi/plugin-i18n
```

```sh [yarn]
yarn add @gunshi/plugin-i18n
```

```sh [bun]
bun add @gunshi/plugin-i18n
```

:::

Here's a simple example using the `defineI18n` helper:

```js
import { cli } from 'gunshi'
import i18n, { defineI18n, pluginId as i18nId, resolveKey } from '@gunshi/plugin-i18n'

// Define resources inline for each locale
const resources = {
  'en-US': {
    greeting: 'Hello, {$name}!',
    farewell: 'Goodbye!'
  },
  'ja-JP': {
    greeting: 'こんにちは、{$name}さん！',
    farewell: 'さようなら！'
  },
  'es-ES': {
    greeting: '¡Hola, {$name}!',
    farewell: '¡Adiós!'
  }
}

const command = defineI18n({
  name: 'greet',
  description: 'Greet someone in their language',
  // Resource function receives locale and returns translations
  resource: locale => {
    return resources[locale.toString()] || resources['en-US']
  },
  args: {
    name: {
      type: 'string',
      required: true,
      description: 'Name to greet'
    }
  },
  run: ctx => {
    // Access the i18n plugin extension via its plugin ID
    const t = ctx.extensions[i18nId].translate
    console.log(t(resolveKey('greeting', ctx.name), { name: ctx.values.name }))
    console.log(t(resolveKey('farewell', ctx.name)))
  }
})

await cli(process.argv.slice(2), command, {
  name: 'greet-cli',
  version: '1.0.0',
  plugins: [
    i18n({
      locale: process.env.LANG || 'en-US'
    })
  ]
})
```

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!NOTE]
> Plugin IDs use namespacing to prevent conflicts and identify ownership. Official Gunshi plugins use the `g:` prefix (e.g., `g:i18n`, `g:completion`), and export their ID as `pluginId`. When developing your own plugins, use your organization's namespace (e.g., `myorg:logger`) or scoped package format (e.g., `@company/auth`). For detailed naming conventions and guidelines, see the [Plugin ID Guidelines](../plugin/guidelines.md#plugin-ids).

<!-- eslint-enable markdown/no-missing-label-refs -->

Key benefits:

- The `defineI18n` helper simplifies i18n setup for commands
- The locale can be a language tag, such as `ja-JP`, or the POSIX locale of `LANG`, such as `ja_JP.UTF-8`
- Simple interpolation syntax for dynamic values
- The `resource` function decides what to return for a locale without translations, such as the `en-US` ones here
- Plugin functionality is accessible via `ctx.extensions` in your command runners

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!NOTE]
> The `ctx.extensions` object is how plugins extend your command context with additional functionality. The i18n plugin adds translation capabilities through `ctx.extensions[i18nId]`. To learn more about working with plugin extensions and best practices for accessing them, see the [Context Extensions guide](../advanced/context-extensions.md).

<!-- eslint-enable markdown/no-missing-label-refs -->

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!TIP]
> This example demonstrates basic internationalization setup. For comprehensive coverage including external resource files, TypeScript support, dynamic locale switching, and production deployment strategies, see the [Advanced Internationalization Guide](../advanced/internationalization.md).

<!-- eslint-enable markdown/no-missing-label-refs -->

### Suggestions

Add correction hints for unknown long options and unknown commands with the suggestion plugin:

::: code-group

```sh [npm]
npm install --save @gunshi/plugin-suggestion
```

```sh [pnpm]
pnpm add @gunshi/plugin-suggestion
```

```sh [yarn]
yarn add @gunshi/plugin-suggestion
```

```sh [bun]
bun add @gunshi/plugin-suggestion
```

:::

```js
import { cli, define } from 'gunshi'
import { suggestion } from '@gunshi/plugin-suggestion'

const command = define({
  name: 'app',
  toKebab: true,
  args: {
    allowReload: {
      type: 'boolean',
      description: 'Allow reload'
    }
  },
  run: () => {}
})

await cli(process.argv.slice(2), command, {
  name: 'app',
  plugins: [suggestion()]
})
```

If the user runs `app --alow-reload`, the validation output includes a hint, before the command that shows the help:

```txt
Unknown option: --alow-reload
Did you mean --allow-reload?

See the arguments of the command:
  app --help
```

The same plugin also handles command suggestions:

```txt
Command not found: rn
Did you mean run?

See the arguments of the command:
  app --help
```

The plugin decorates validation error rendering. It does not detect unknown options or commands itself; Gunshi core provides structured validation errors and candidate metadata.

You can combine it with the i18n plugin, and with `@gunshi/resources` (`npm install --save @gunshi/resources`) for the built-in messages, so the base validation message and suggestion hint use locale resources:

```js
import i18n from '@gunshi/plugin-i18n'
import { suggestion } from '@gunshi/plugin-suggestion'
import resources from '@gunshi/resources'

await cli(process.argv.slice(2), command, {
  plugins: [i18n({ locale: 'ja-JP', builtinResources: resources }), suggestion()]
})
```

### Shell Completion

Enable tab completion across different shells:

::: code-group

```sh [npm]
npm install --save @gunshi/plugin-completion
```

```sh [pnpm]
pnpm add @gunshi/plugin-completion
```

```sh [yarn]
yarn add @gunshi/plugin-completion
```

```sh [bun]
bun add @gunshi/plugin-completion
```

:::

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!IMPORTANT]
> Shell completion supports Node.js and Bun, including Bun single-file executables built with `bun build --compile`.

<!-- eslint-enable markdown/no-missing-label-refs -->

Here's how to add completion support:

```js
import { cli, define } from 'gunshi'
import completion from '@gunshi/plugin-completion'

const command = define({
  name: 'deploy',
  args: {
    environment: {
      type: 'enum',
      required: true,
      choices: ['production', 'staging', 'development'],
      description: 'Target environment'
    }
  },
  run: ctx => {
    console.log(`Deploying to ${ctx.values.environment}`)
  }
})

await cli(process.argv.slice(2), command, {
  name: 'deploy-cli',
  version: '1.0.0',
  plugins: [
    completion({
      config: {
        entry: {
          args: {
            environment: {
              // The values that the shell offers, with their descriptions
              handler: () => [
                { value: 'production', description: 'Production' },
                { value: 'staging', description: 'Staging' },
                { value: 'development', description: 'Development' }
              ]
            }
          }
        }
      }
    })
  ]
})
```

The completion plugin adds a special `complete` command to your CLI that generates shell-specific completion scripts. The help lists it only alongside the other commands of your CLI: the help of a CLI of a single command describes that command alone. The script completes the command named by the `name` of `cli()`, so give your CLI a `name`.

### Installing Completion for End Users

Once you've added the completion plugin to your CLI, your users need to perform a one-time setup to enable tab completion on their system.

#### Basic Setup Example (Bash)

Users generate a completion script for their shell and add it to their shell configuration:

```sh
# Generate completion script and save it
deploy-cli complete bash > ~/.local/share/bash-completion/completions/deploy-cli

# Reload your shell configuration
source ~/.bashrc

# Now tab completion works!
deploy-cli --env<TAB>  # Completes to: deploy-cli --environment
```

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!TIP]
> For detailed setup instructions for all supported shells (Bash, Zsh, Fish, PowerShell), including directory creation and configuration steps, see the [@gunshi/plugin-completion README](https://github.com/kazupon/gunshi/tree/main/packages/plugin-completion#shell-completion-setup).

<!-- eslint-enable markdown/no-missing-label-refs -->

#### How It Works

The completion plugin adds a special `complete` command to your CLI that generates shell-specific completion scripts.

Users run this command once to generate the script for their shell, then source it in their shell configuration to enable tab completion.

### Dry Run

Add a `--dryRun` option and wrap side-effect operations that should be skipped when users only want to preview actions:

::: code-group

```sh [npm]
npm install --save @gunshi/plugin-dryrun
```

```sh [pnpm]
pnpm add @gunshi/plugin-dryrun
```

```sh [yarn]
yarn add @gunshi/plugin-dryrun
```

```sh [bun]
bun add @gunshi/plugin-dryrun
```

:::

```js
import { cli, define } from 'gunshi'
import dryrun, { pluginId as dryrunId } from '@gunshi/plugin-dryrun'

const command = define({
  name: 'publish',
  async run(ctx) {
    const dryRun = ctx.extensions[dryrunId]

    await dryRun.run(
      async function publishPackage() {
        // Publish package here
      },
      {
        message: 'publish package'
      }
    )
  }
})

await cli(process.argv.slice(2), command, {
  name: 'publish-tool',
  plugins: [dryrun()]
})
```

With `--dryRun`, the wrapped operation is skipped and the message is printed through the command context logger:

```sh
[dryrun] publish package
```

The dry-run plugin does not skip the whole command. It only skips operations that command authors explicitly pass to `run()` or `wrap()`, so commands can still validate input, resolve configuration, and print useful context.

## Combining Plugins

Plugins work seamlessly together. Here's an example using both i18n and completion:

```js
import { cli } from 'gunshi'
import i18n, { defineI18n, pluginId as i18nId, resolveKey } from '@gunshi/plugin-i18n'
import completion from '@gunshi/plugin-completion'

// Define your resources
const resources = {
  'en-US': {
    start: 'Starting build for {$mode} mode...',
    success: 'Build completed successfully!'
  },
  'ja-JP': {
    start: '{$mode}モードでビルドを開始しています...',
    success: 'ビルドが正常に完了しました！'
  }
}

const buildCommand = defineI18n({
  name: 'build',
  description: 'Build the project',
  resource: locale => {
    return resources[locale.toString()] || resources['en-US']
  },
  args: {
    mode: {
      type: 'enum',
      choices: ['development', 'production'],
      default: 'development',
      description: 'Build mode'
    }
  },
  run: ctx => {
    const t = ctx.extensions[i18nId].translate
    console.log(t(resolveKey('start', ctx.name), { mode: ctx.values.mode }))
    // Build logic here
    console.log(t(resolveKey('success', ctx.name)))
  }
})

await cli(process.argv.slice(2), buildCommand, {
  name: 'build-tool',
  version: '2.0.0',
  plugins: [
    i18n({
      locale: process.env.LANG || 'en-US'
    }),
    completion({
      config: {
        entry: {
          args: {
            mode: {
              handler: () => [
                { value: 'development', description: 'Development build' },
                { value: 'production', description: 'Production build' }
              ]
            }
          }
        }
      }
    })
  ]
})
```

Both plugins enhance your CLI without interfering with each other - i18n handles translations while completion provides tab suggestions.

## Plugin Configuration

Configure plugins based on your environment or user preferences.

### Environment-based Configuration

Load plugins conditionally:

```js
import { cli, define } from 'gunshi'

const command = define({
  name: 'hello',
  run: () => {
    console.log('Hello!')
  }
})

const plugins = []

// Add i18n if locale is set
if (process.env.LANG) {
  const i18n = await import('@gunshi/plugin-i18n')
  plugins.push(i18n.default({ locale: process.env.LANG }))
}

await cli(process.argv.slice(2), command, {
  name: 'my-cli',
  plugins
})
```

This approach loads a plugin only when it is needed.

## Minimal Setup

If you need precise control over your CLI's functionality and bundle size, you can use `@gunshi/bone` - Gunshi's bare-bones foundation package.

Unlike the standard `cli()` function which includes plugins automatically, `@gunshi/bone` starts with zero plugins, letting you add only what you need:

::: code-group

```sh [npm]
npm install --save @gunshi/bone @gunshi/plugin-global @gunshi/plugin-renderer
```

```sh [pnpm]
pnpm add @gunshi/bone @gunshi/plugin-global @gunshi/plugin-renderer
```

```sh [yarn]
yarn add @gunshi/bone @gunshi/plugin-global @gunshi/plugin-renderer
```

```sh [bun]
bun add @gunshi/bone @gunshi/plugin-global @gunshi/plugin-renderer
```

:::

```js
import { cli } from '@gunshi/bone'
import global from '@gunshi/plugin-global'
import renderer from '@gunshi/plugin-renderer'

const command = () => {
  console.log('Hello!')
}

// Only includes plugins you explicitly add
await cli(process.argv.slice(2), command, {
  name: 'minimal-cli',
  plugins: [
    global(), // Adds --help and --version options
    renderer() // Adds help text formatting
  ]
})
```

This approach gives you explicit control over every aspect of your CLI, making it ideal for applications where bundle size or specific feature control is critical.

Common use cases for `@gunshi/bone`:

- Embedded CLIs with size constraints
- Custom implementations of help or version handling
- Testing plugin interactions in isolation
- Applications requiring precise control over all CLI behavior

## Next Steps

Now that you understand the plugin system basics, you can explore more advanced topics and start building with Gunshi's plugin ecosystem.

To deepen your understanding of the plugin system:

- **TypeScript Support**: Explore type-safe plugin usage in the [Type System Guide](../advanced/type-system.md)
- **Context Extensions**: Learn how plugins extend functionality through [Context Extensions](../advanced/context-extensions.md)

Ready to create your own plugins?

- **Plugin Development**: Build custom plugins with the [Plugin Development Guide](../plugin/introduction.md)
