# @gunshi/plugin-completion

[![Version][npm-version-src]][npm-version-href]
[![InstallSize][install-size-src]][install-size-src]

> shell completion plugin for gunshi.

This plugin provides tab completion functionality for your CLI applications, allowing users to auto-complete commands, options, and arguments in their shell. It generates shell-specific completion scripts and handles runtime completion suggestions.

This completion plugin is powered by [`@bomb.sh/tab`](https://github.com/bombshell-dev/tab)

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!WARNING]
> This package supports Node.js and Bun runtimes only.

<!-- eslint-enable markdown/no-missing-label-refs -->

## 💿 Installation

```sh
# npm
npm install --save @gunshi/plugin-completion

# pnpm
pnpm add @gunshi/plugin-completion

# yarn
yarn add @gunshi/plugin-completion

# bun
bun add @gunshi/plugin-completion
```

## 🚀 Usage

```ts
import { cli, define } from 'gunshi'
import completion from '@gunshi/plugin-completion'

const command = define({
  name: 'deploy',
  args: {
    environment: {
      type: 'string',
      short: 'e',
      description: 'Target environment'
    },
    config: {
      type: 'string',
      short: 'c',
      description: 'Config file path'
    }
  },
  run: ctx => {
    console.log(`Deploying to ${ctx.values.environment}`)
  }
})

await cli(process.argv.slice(2), command, {
  name: 'my-cli',
  version: '1.0.0',
  plugins: [
    completion({
      config: {
        entry: {
          args: {
            config: {
              handler: () => [
                { value: 'prod.json', description: 'Production config' },
                { value: 'dev.json', description: 'Development config' },
                { value: 'test.json', description: 'Test config' }
              ]
            }
          }
        }
      }
    })
  ]
})
```

## ✨ Features

### Automatic Complete Command

The plugin automatically adds a `complete` subcommand to your CLI:

```sh
# Generate shell completion script
my-cli complete bash > ~/.my-cli-completion.bash
source ~/.my-cli-completion.bash

# Now tab completion works!
my-cli --env<TAB>  # Completes to: my-cli --environment
my-cli --config <TAB>  # Offers: prod.json, dev.json and test.json
```

The help lists the `complete` command only alongside the other commands of your CLI. The help of a CLI of a single command describes that command alone, without a `COMMANDS` section, so tell the users of your CLI how to install the completion, as in [Shell Completion Setup](#shell-completion-setup).

### Shell Support

The `complete` command accepts the following shell types:

- `bash` - Bash shell completion
- `zsh` - Zsh shell completion
- `fish` - Fish shell completion
- `powershell` - PowerShell completion

Any other shell is an argument error, followed by the command that shows the help of `complete`.

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!NOTE]
> Supported shells comply with [`@bomb.sh/tab`](https://github.com/bombshell-dev/tab)

<!-- eslint-enable markdown/no-missing-label-refs -->

## Shell Completion Setup

This section provides detailed instructions for setting up shell completions in different shells. The setup is a one-time process that enables tab completion for your CLI.

### Prerequisites

Shell completion requires your CLI command to be executable from the generated completion script.
The plugin currently supports completion script generation for Node.js, Bun source execution, and Bun single-file executables.

The script completes the command named by the `name` of `cli()`, so give your CLI a `name`: without it, printing the script reports an error.

The script for Bash also needs the [`bash-completion`](https://github.com/scop/bash-completion) package.

### Setup by Shell

#### Bash

Bash users have multiple options for installing completion scripts. Choose the approach that best fits your system:

**Option 1: User-specific completion directory (Recommended)**

```sh
# Create the completion directory if it doesn't exist
mkdir -p ~/.local/share/bash-completion/completions

# Generate and install the completion script
your-cli complete bash > ~/.local/share/bash-completion/completions/your-cli

# Reload your shell configuration
source ~/.bashrc
```

**Option 2: Alternative user directory**

```sh
# Create the completion directory if it doesn't exist
mkdir -p ~/.bash_completion.d

# Generate and install the completion script
your-cli complete bash > ~/.bash_completion.d/your-cli

# Add this line to your ~/.bashrc (only needed once)
echo 'for f in ~/.bash_completion.d/*; do source "$f"; done' >> ~/.bashrc

# Reload your shell configuration
source ~/.bashrc
```

#### Zsh

Zsh requires adding the completion directory to your `fpath`:

```sh
# Create the completion directory if it doesn't exist
mkdir -p ~/.zsh/completions

# Add the completion directory to fpath in ~/.zshrc (only needed once)
echo 'fpath=(~/.zsh/completions $fpath)' >> ~/.zshrc
echo 'autoload -U compinit && compinit' >> ~/.zshrc

# Generate and install the completion script (note the underscore prefix)
your-cli complete zsh > ~/.zsh/completions/_your-cli

# Reload your shell configuration
source ~/.zshrc
# OR restart the shell
exec zsh
```

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!NOTE]
> Zsh completion files must start with an underscore (`_`) followed by the command name.

<!-- eslint-enable markdown/no-missing-label-refs -->

#### Fish

Fish shell has the simplest setup process:

```sh
# Create the completion directory if it doesn't exist
mkdir -p ~/.config/fish/completions

# Generate and install the completion script
your-cli complete fish > ~/.config/fish/completions/your-cli.fish

# Completions are loaded automatically - no reload needed
# Optionally, restart the shell for immediate effect
exec fish
```

#### PowerShell

PowerShell requires adding the completion script to your profile:

```powershell
# Create the profile directory if it doesn't exist
New-Item -ItemType Directory -Force -Path (Split-Path $PROFILE)

# Generate the completion script and test it
your-cli complete powershell | Out-String | Invoke-Expression

# To make it permanent, add it to your PowerShell profile
your-cli complete powershell >> $PROFILE

# Reload your profile
. $PROFILE
# OR restart PowerShell
```

### Troubleshooting

If completions don't work after setup:

1. **Check script generation**: Ensure `your-cli complete <shell>` outputs a valid script
2. **Verify file location**: Confirm the completion script is in the correct directory
3. **Reload shell**: Try opening a new terminal session
4. **Check permissions**: Ensure the completion file is readable (`chmod +r <file>`)
5. **Debug mode**: Some shells offer debug options:
   - Bash: `set -x` before sourcing
   - Zsh: `setopt xtrace` before sourcing
   - Fish: `fish --debug=complete`
   - Powershell: `Set-PSDebug -Trace 1`

### System-wide Installation

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!WARNING]
> System-wide installation requires root/administrator permissions and is not recommended for most users. User-specific installation is preferred as it doesn't require elevated privileges and is easier to manage.

<!-- eslint-enable markdown/no-missing-label-refs -->

If you need system-wide completions:

- **Bash**: `/etc/bash_completion.d/` or `/usr/share/bash-completion/completions/`
- **Zsh**: `/usr/share/zsh/site-functions/` or `/usr/local/share/zsh/site-functions/`
- **Fish**: `/usr/share/fish/vendor_completions.d/`
- **PowerShell**: for Moduele, `/usr/local/share/powershell/Modules/`, for system profiles, `$PSHOME\Profile.ps1`

### Updating Completions

The script asks your CLI for the candidates each time, so new commands and options are completed without an update. When the `name` or the path of your CLI changes, or the path of its runtime, such as with another version of Node.js:

1. Regenerate the completion script: `your-cli complete <shell> > <path-to-completion-file>`
2. Reload your shell or start a new session

### Uninstalling Completions

To remove completion support:

1. Delete the completion script file
2. Remove any lines added to your shell configuration files (`.bashrc`, `.zshrc`, etc.)
3. Reload your shell or start a new session

### Custom Completion Handlers

You can provide custom completion handlers for arguments declared in the entry command or in a sub-command.

A handler receives an object with an optional `locale` (`Intl.Locale`) and returns an array of completion candidates. Previous command-line arguments are not passed to the handler. A handler that does not use `locale` can omit its parameter:

```ts
completion({
  config: {
    entry: {
      args: {
        environment: {
          handler: () => [
            { value: 'production', description: 'Production environment' },
            { value: 'staging', description: 'Staging environment' },
            { value: 'development', description: 'Development environment' }
          ]
        }
      }
    },
    subCommands: {
      deploy: {
        args: {
          region: {
            handler: () => [{ value: 'local', description: 'Local development' }]
          }
        }
      }
    }
  }
})
```

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!NOTE]
> A handler completes the value of an option, or a positional argument. An option of `type: 'boolean'` takes no value, so a handler for it is never called.
>
> A handler is configured by the key of the argument as it is written in `args`. With [`toKebab`](https://gunshi.dev/guide/essentials/declarative#kebab-case-argument-names), the option of an argument such as `logLevel` is completed as `--log-level`, which is the name that gunshi parses, while its handler stays under `logLevel`.

<!-- eslint-enable markdown/no-missing-label-refs -->

### Internationalization Support

When used with `@gunshi/plugin-i18n`, completion descriptions are automatically localized. Not every shell shows them: Bash, for example, lists only the values. The i18n plugin is an optional peer dependency, so install it in your project to use it, with `@gunshi/resources` for the built-in descriptions:

```ts
import completion from '@gunshi/plugin-completion'
import i18n from '@gunshi/plugin-i18n'
import resources from '@gunshi/resources'

await cli(args, command, {
  plugins: [
    i18n({ locale: 'ja-JP', builtinResources: resources }),
    completion() // Shows the descriptions in Japanese: the built-in ones, and those of the `resource` of the command
  ]
})
```

### Lazy Commands

A [lazy command](https://gunshi.dev/guide/essentials/lazy-async) is completed from the definition that is passed to `lazy`, without running its loader:

```ts
const build = lazy(() => import('./commands/build.ts').then(m => m.run), {
  name: 'build',
  description: 'Build the project',
  args: {
    watch: { type: 'boolean', short: 'w', description: 'Watch for changes' }
  }
})
```

When the definition has no `args`, only the command that the loader returns can define them. The plugin then runs the loader of the command that is being completed, which is the loader that `my-cli deploy --help` runs too:

```ts
// `my-cli deploy --<TAB>` runs the loader, and completes the options of the command it returns
const deploy = lazy(() => import('./commands/deploy.ts').then(m => m.default), {
  name: 'deploy',
  description: 'Deploy the app'
})
```

The commands that are offered as candidates never run their loaders. They are described by their definitions, like the commands that the usage lists.

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!TIP]
> A loader that imports heavy dependencies slows down every completion of its command. Define `args` in the definition to keep the loader from running, with `args: {}` for a command that takes no arguments.

<!-- eslint-enable markdown/no-missing-label-refs -->

### Global Options

The options that plugins register with `addGlobalOption`, such as `--help` and `--version` of `@gunshi/plugin-global`, are completed for every command. They come before the options of the command itself, and an argument of a command shadows the global option of the same name, as it does when the command runs. In a sub-command, the value of an option that shadows a global option without a value, such as `version` for `--version`, is not completed after `--version <TAB>`. It is completed after its short name, and, except in Bash, after `=`, as in `--version=<TAB>`.

A global option that takes a value is completed with the handler that is configured for the command being completed:

```ts
completion({
  config: {
    entry: {
      args: {
        config: { handler: () => [{ value: 'gunshi.config.ts' }] }
      }
    },
    subCommands: {
      deploy: {
        args: {
          config: { handler: () => [{ value: 'deploy.config.ts' }] }
        }
      }
    }
  }
})
```

A command may give one of its arguments a short name that a global option also uses — `-h` for `--host`, say. The value behind it is completed as the command's, the way the command receives it when it runs:

```sh
$ my-cli serve -h <TAB>
localhost  0.0.0.0                                 # the values of --host, not the global --help
```

The one shape this cannot express is the same letter on both sides of the command name. `my-cli -h serve -h <TAB>` means the global option in front and the command's behind it, and completion has to settle on one of them for the whole line, so it offers nothing there. Writing the long name on one of the two, or not sharing the letter, avoids it.

### Hidden Arguments

An argument with `hidden: true`, or with `deprecated`, is kept out of completion, the way it is kept out of `--help`. It is not offered among the candidates, a typed prefix does not complete it, its short name is not suggested, its negatable `--no-` form is not offered, and its value is not completed. A hidden global option is treated the same way.

It is still accepted when the command runs, and completion knows that, so typing one does not stop the completion of what comes after it:

```sh
$ my-cli deploy --<TAB>
--help  --version  --output  --force  --no-force   # --legacyMode is hidden, so it is not offered

$ my-cli deploy --legacyMode <TAB>
prod  staging                                      # the positional argument is still completed

$ my-cli --legacyGlobal <TAB>
deploy  remote                                     # and so are the sub-commands
```

### Aliases

An alias of a command (`aliases`) is not offered among the candidates: completion offers the names of the commands, as the help lists them. Nor is a deprecated command (`deprecated`), as an internal one. After an alias, the options and the sub-commands of the command are completed as after its name:

```sh
$ my-cli l<TAB>
list                                               # its alias ls is not offered

$ my-cli ls --<TAB>
--help  --version  --all                           # the options of list
```

The values after an alias are completed by the handlers that are configured for the command under its key in `config.subCommands`, such as `list`, as after its name.

## ⚙️ Plugin Options

### `config`

- Type: `{ entry?: CompletionConfig, subCommands?: Record<string, CompletionConfig> }`
- Default: `{}`
- Description: Configuration for completion handlers

#### CompletionConfig

```ts
interface CompletionConfig {
  args?: Record<
    string,
    {
      // Handlers for specific arguments
      handler: CompletionHandler
    }
  >
}
```

#### CompletionHandler

```ts
type CompletionHandler = (params: {
  locale?: Intl.Locale // Current locale (if i18n is enabled)
}) => CompletionItem[]

interface CompletionItem {
  value: string // The completion value
  description?: string // Optional description
}
```

## 🔗 Plugin Dependencies

The completion plugin has an optional dependency on the i18n plugin:

- **Plugin ID**: `g:i18n` (optional)
- **Purpose**: Provides localized descriptions for completions
- **Effect**: When the i18n plugin is present, the descriptions of the commands and the arguments that have a resource for the current locale are in that locale

## 🧩 Context Extensions

When using the completion plugin, your command context is extended via `ctx.extensions['g:completion']`.

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!IMPORTANT]
> This plugin extension is namespaced in `CommandContext.extensions` using this plugin ID `g:completion` by the gunshi plugin system.

<!-- eslint-enable markdown/no-missing-label-refs -->

Currently, the completion plugin does not provide any context extensions for use within commands. The plugin ID can be imported for type-safe access:

```ts
import completion, { pluginId } from '@gunshi/plugin-completion'
```

## 📚 API References

See the [API References](./docs/index.md)

## 💖 Credits

This project uses and depends on:

- [`@bomb.sh/tab`](https://github.com/bombshell-dev/tab), created by [Bombshell](https://github.com/bombshell-dev) - Shell completion library

Thank you!

## ©️ License

[MIT](http://opensource.org/licenses/MIT)

<!-- Badges -->

[npm-version-src]: https://img.shields.io/npm/v/@gunshi/plugin-completion?style=flat
[npm-version-href]: https://npmjs.com/package/@gunshi/plugin-completion
[install-size-src]: https://pkg-size.dev/badge/install/30875
