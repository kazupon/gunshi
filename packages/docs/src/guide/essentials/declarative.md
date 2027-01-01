# Declarative Configuration

Gunshi allows you to configure your commands declaratively, making your CLI code more organized and maintainable.

This approach separates the command definition from its execution logic.

## Basic Declarative Structure

If you've followed the Getting Started guide, you've seen how simple it is to create a basic CLI with Gunshi.

In that guide, we created a simple greeting command. As your CLI grows with more options, validation rules, and features, declarative configuration becomes essential for managing this complexity effectively.

A declaratively configured command in Gunshi follows this structure:

```js
import { define } from 'gunshi'

const command = define({
  // Command metadata
  name: 'command-name',
  description: 'Command description',

  // Command arguments
  args: {
    // Argument definitions
  },

  // Command examples
  examples: 'Example usage',

  // Command execution function
  run: ctx => {
    // Command implementation
  }
})
```

Let's see how this structure works in practice with a complete example.

## Complete Example

Let's start with a simple example that demonstrates the declarative approach.

We'll build a greeting command with a few basic options:

```js [cli.js]
import { cli, define } from 'gunshi'

// Define a command with declarative configuration
const command = define({
  // Command metadata
  name: 'greet',
  description: 'A greeting command with declarative configuration',

  // Command arguments with descriptions
  args: {
    name: {
      type: 'string',
      short: 'n',
      description: 'Name to greet',
      default: 'World'
    },
    greeting: {
      type: 'string',
      short: 'g',
      default: 'Hello',
      description: 'Greeting to use'
    },
    uppercase: {
      type: 'boolean',
      short: 'u',
      description: 'Display greeting in uppercase'
    }
  },

  // Command examples
  examples: `
# Basic usage with default values
$ node cli.js

# Specify a name
$ node cli.js --name Alice

# Use custom greeting and name
$ node cli.js -n Bob -g "Good morning"

# Display in uppercase
$ node cli.js --name Charlie --uppercase
`,

  // Command execution function
  run: ctx => {
    const { name, greeting, uppercase } = ctx.values

    let message = `${greeting}, ${name}!`

    if (uppercase) {
      message = message.toUpperCase()
    }

    console.log(message)
  }
})

// Run the command with the declarative configuration
await cli(process.argv.slice(2), command, {
  name: 'greet-cli',
  version: '1.0.0',
  description: 'A simple greeting CLI'
})
```

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!TIP]
> The example fully code is [here](https://github.com/kazupon/gunshi/tree/main/playground/essentials/declarative).

<!-- eslint-enable markdown/no-missing-label-refs -->

This example demonstrates the key components of declarative configuration:

- **Command metadata** (`name`, `description`) identifies your command
- **Arguments definition** (`args`) specifies what options the command accepts
- **Examples** show users how to use the command
- **Run function** contains the command's execution logic

When you run this command with `--help`, Gunshi automatically generates comprehensive help text from your declarative configuration.

## Command Configuration Options

### Command Metadata

- `name`: The name of the command
- `description`: A description of what the command does

### Additional Command Properties

Commands also support these configuration properties:

- `internal`: Boolean flag to mark commands as internal (default: `false`). Internal commands are hidden from help usage but remain fully functional: they are left out of the help, shell completion, the help as JSON, and the `Did you mean` hint for an unknown command, and still run when they are typed. This is useful for debug commands, administrative functions, or implementation details that shouldn't be exposed to end users.
- `aliases`: Other names of the command, such as `['ls']` for `list`. The command runs with any of them, and `ctx.name` and `ctx.commandPath` have its name. An alias is accepted but not taught: the help, the `Did you mean` hint for an unknown command and shell completion show the name only. See [Aliases of Sub-commands](./composable.md#aliases-of-sub-commands).
- `deprecated`: Mark the command as deprecated: `true`, or the text that tells what to use instead, such as `'Use deploy.'`. It still runs, and Gunshi warns when it runs; the help, the `Did you mean` hint and shell completion leave it out, as for an internal command. See [Renaming a Sub-command](./composable.md#renaming-a-sub-command).
- `passthrough`: Pass the arguments that the command does not take on to another program: `true`, or the text that tells what they are, such as `'The arguments for the script'`, which the help shows. The command reports none of them, and `ctx.passthrough` has them. See [Passing Arguments to Another Program](#passing-arguments-to-another-program).
- `entry`: Boolean flag that marks the main command (default: `undefined`). Gunshi sets it on the command that you give to `cli()`, so you do not need to set it.
- `rendering`: Object to customize how the command displays help, usage, and error messages. This allows fine-grained control over command-level rendering output.

  <!-- eslint-disable markdown/no-missing-label-refs -->

  > [!TIP]
  > For detailed information about customizing rendering output including headers, usage text, and validation errors, see the [Rendering Customization guide](../advanced/custom-rendering.md).

  <!-- eslint-enable markdown/no-missing-label-refs -->

These, with `name`, `description`, `args`, `examples`, `run`, `toKebab` and `subCommands`, are all the keys of a command. Any other key is a type error when you write it directly in the definition that you give to `define`, `lazy` and the other helpers, or in an object that you give to `cli()` as a command or as a sub-command. TypeScript reports it at the key. With `define` and `lazy`, the error names the key, as in `'subcommands' is not a key of a command`, unless its value is `null`, `undefined` or `any`. So a typo, such as `subcommands` for `subCommands`, is reported instead of being ignored. Without `define`, TypeScript can miss such a key, for example when it comes from a spread, a variable or a `Map` that you give to `cli()`, or in a sub-command that you write in the `subCommands` of a definition or return from a loader. So define each command with `define`.

### Command Options

Each option can have the following properties:

- `type`: The data type: 'string', 'number', 'boolean', 'enum', 'positional' or 'custom'
- `short`: A single-character alias for the option (e.g., `-n` as a shorthand for `--name`), making commands quicker to type for frequent use. A letter belongs to one option of a command: when two options declare the same one, the first keeps it, and Gunshi warns.
  <!-- eslint-disable markdown/no-missing-label-refs -->
  > [!TIP] Multiple short options can be grouped together.
  > (e.g., `-Vb` is equivalent to `-V -b`). An option requiring a value (like `string`, `number`, `enum`) can be the last one of a group (e.g., `-Vn foo` is equivalent to `-V -n foo`).
  <!-- eslint-enable markdown/no-missing-label-refs -->
- `description`: A description of what the option does
- `default`: Default value if the option is not provided
- `required`: Set to `true` if the option is required. A single positional argument without this field is required for compatibility, unless it has a `default`: set `required: false` to make it optional. A `multiple` positional argument is optional unless `required: true` is set.
- `multiple`: Set to `true` if multiple option values are allowed
- `toKebab`: Set to `true` to convert camelCase argument names to kebab-case in help text and command-line usage
- `hidden`: Set to `true` to hide the argument from generated help/usage output while keeping it parseable.
- `deprecated`: Mark the argument as deprecated: `true`, or the text that tells what to use instead, such as `'Use --output.'`. It is still parsed, the help leaves it out as `hidden` does, and Gunshi warns when it is given. See [Deprecated Options](#deprecated-options).
- `parse`: A function to parse and validate the argument value. Required when `type` is 'custom'
- `choices`: The values that an `enum` option accepts. Required when `type` is 'enum', unless the option has a `parse` function, which then receives the value as it would for a 'string' option
- `conflicts`: Specify mutually exclusive options that cannot be used together
- `negatable`: Set to `true` to accept the negated form of a boolean option, such as `--no-verbose`. See [Negatable Boolean Options](#negatable-boolean-options)
- `metavar`: The name of the type of the value. The parser combinators set it, such as `integer` for `integer()`. The help names the value after the option, not after it

These are all the keys of an argument. Any other key is a type error in the definition that you give to `define`, `lazy` and the other helpers. TypeScript reports it at the key, and names it, as in `'alias' is not a key of an argument: use 'short'`, unless its value is `null`, `undefined` or `any`. So a key of another library, such as `alias`, or a typo, such as `require`, is reported instead of being ignored. So is such a key in an object that you give to `cli()` as the command, which TypeScript reports with its own message. An object in the table of the sub-commands is not checked, so define it with `define`.

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!NOTE]
> [Parser Combinators](../advanced/parser-combinators.md) are another way to write the same schemas, with functions. See [Objects or Combinators](../advanced/parser-combinators.md#objects-or-combinators) for when to use them.

<!-- eslint-enable markdown/no-missing-label-refs -->

#### Positional Arguments

To define arguments that are identified by their position rather than a name/flag (like `--name`), set their `type` to `'positional'`.

The _key_ you use for the argument in the `args` object serves as its name for accessing the value later.

Here's how you define positional arguments in your command configuration:

```js
import { define } from 'gunshi'

const command = define({
  args: {
    // ... other options

    // 'source' is the key and the name used to access the value
    source: {
      type: 'positional',
      description: 'The source file path'
    },

    // 'destination' is the key and the name used to access the value
    destination: {
      type: 'positional',
      description: 'The destination file path'
    },

    // optional positional argument, useful when the value may come from stdin
    query: {
      type: 'positional',
      required: false,
      description: 'SQL query to execute'
    }
    // ... potentially more positional arguments
  }
})
```

- **Required by Default**: A single positional argument without `required: false` or `default` remains required for compatibility. Set `required: false` when the value can be omitted, such as a command that can read from stdin.
- **Default Values**: A single positional argument with `default` uses that value when the command-line value is missing, unless `required: true` is set.
- **Order Matters**: Positional arguments are matched based on the order they appear on the command line and the order they are defined in the `args` object. Optional positional arguments leave enough input values for later required positional arguments before consuming a value.
- **Accessing Values**: The resolved value is accessible via `ctx.values`, using the _key_ you defined in the `args` object (e.g., `ctx.values.source`, `ctx.values.destination`).
- **`ctx.positionals`**: This array still exists and contains the raw string values of the positional arguments in the order they were parsed, the names of the command path first: `app deploy web` gives `['deploy', 'web']`, and the positional arguments of the command itself are `ctx.positionals.slice(ctx.commandPath.length)`. While available, using `ctx.values.<key>` is generally preferred for clarity and consistency.
- **Descriptions**: The `description` property is used for generating help/usage messages.
- **Type Conversion**: Positional arguments are strings. To convert or validate the value of one, give it a `parse` function that throws an error for a wrong value, as the `port` of [Custom Type Arguments](#custom-type-arguments) does.

#### Custom Type Arguments

While the built-in types (`string`, `number`, `boolean`, `enum`, `positional`) cover most use cases, you may need more complex parsing logic for certain arguments.

Gunshi supports custom argument types with user-defined parsing functions, allowing you to parse structured input like JSON, validate ranges, or integrate with validation libraries like `zod`.

To define a custom argument type:

```js
import { define } from 'gunshi'
import { z } from 'zod'

// custom schema with `zod`
const config = z.object({
  debug: z.boolean(),
  mode: z.string()
})

const command = define({
  name: 'example',
  description: 'Example command with custom argument types',
  args: {
    // CSV parser example
    tags: {
      type: 'custom',
      short: 't',
      description: 'Comma-separated list of tags',
      parse: value => value.split(',').map(tag => tag.trim())
    },

    // JSON parser example with `zod`
    config: {
      type: 'custom',
      short: 'c',
      description: 'JSON configuration',
      parse: value => {
        return config.parse(JSON.parse(value))
      }
    },

    // Custom validation example
    port: {
      type: 'custom',
      short: 'p',
      description: 'Port number (1024-65535)',
      parse: value => {
        const port = Number(value)
        if (!/^\d+$/.test(value) || port < 1024 || port > 65_535) {
          throw new TypeError(`Invalid port: ${value}. Must be an integer from 1024 to 65535`)
        }
        return port
      }
    }
  },
  run: ctx => {
    // Access the parsed values
    console.log('Tags:', ctx.values.tags) // Array of strings
    console.log('Config:', ctx.values.config) // Parsed JSON object
    console.log('Port:', ctx.values.port) // Validated port number
  }
})
```

Custom type arguments support:

- **Type safety**: The return type of the `parse` function is properly inferred in TypeScript
- **Validation**: Throw an error from the `parse` function to indicate invalid input
- **Default values**: Set a `default` property to provide a value when the argument is not specified
- **Multiple values**: Set `multiple: true` to allow multiple instances of the argument
- **Short aliases**: Set a `short` property to provide a single-character alias

#### Argument Names That Plugins Also Use

Plugins add global options, which are merged into the arguments of every command. `@gunshi/plugin-global`, installed by default, adds `help` and `version`; `@gunshi/plugin-dryrun` adds `dryRun`, under a name you can change with its `name` option.

None of those names is reserved. A command may declare an argument of its own under any of them, and the command's argument wins — gunshi merges the arguments of the command over the global options:

```js
const release = define({
  name: 'release',
  args: {
    // shadows the global `--version` for this command only
    version: { type: 'string', description: 'Version to release' }
  },
  run: ctx => console.log(`releasing ${ctx.values.version}`)
})
```

Taking the name means taking it whole. `my-cli release --version` no longer prints the version of the CLI, and `-v` is no longer defined either, because the global schema is replaced rather than extended. Declare a `short` of your own if you want one. Other commands of the same CLI keep the global option.

The name is the one written on the command line, not the key: with `toKebab`, an argument `configFile` is `--config-file`, and takes the name of a global option `config-file` as well.

A short name is taken the same way, and on its own. When an argument of the command declares a `short` that a global option also uses, the letter belongs to the command, and the global option keeps its long name:

```js
const build = define({
  name: 'build',
  args: {
    // takes `-v` from the global `--version`, for this command only
    verbose: { type: 'boolean', short: 'v', description: 'Verbose output' }
  },
  run: ctx => console.log(`building${ctx.values.verbose ? ' verbosely' : ''}`)
})
```

`my-cli build -v` sets `verbose`, while `my-cli build --version` still prints the version of the CLI, and its help lists it as `--version` alone. Other commands of the same CLI keep `-v` for `--version`.

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!NOTE]
> Declaring the name is what takes a global option away, even with a schema identical, field for field, to the one the plugin registered. A plugin is told which of its own options are still in effect; how each one reacts is part of that plugin's documentation. See [Plugin System](../plugin/introduction.md).

<!-- eslint-enable markdown/no-missing-label-refs -->

#### Option Values That Start with a Dash

An option that takes a value, such as a `string`, `number` or `enum` option, takes the next argument as its value, as in `--port 5000`. The exception is an argument that starts with a dash, since it looks like an option: `--port -5` does not take `-5`, and reports `--port` as missing a value (`err:arg:missing-value`). With a `string` option `name`, `--name --foo` is reported the same way. A lone `-` is still taken as a value.

This only concerns options that take a value. A `boolean` option takes no value, so `--verbose --foo` sets `verbose` and goes on to read `--foo` as an option.

To pass a value that starts with a dash, write it after `=`, or right after a short option:

```sh
app --port=-5
app -p=-5
app -p-5
```

The error message also suggests the form with `=`, such as `(to pass '-5' as its value, write '--port=-5')`. With the i18n plugin, the suggestion follows the translated error, and is translated by the built-in resource key `err:arg:missing-value:hint`. The argument that it suggests, `-5` here, is not reported as an unknown option too.

#### Strict Unknown Option Validation

By default, Gunshi reports an option token that is not declared in the resolved command's `args` or installed global options as an argument validation error, before the command runner executes, so that typos and unsupported options do not pass silently. An input such as `--alow-reload` is reported, followed by the command that shows the help (see [Argument Errors](./errors.md#argument-errors)):

```txt
Unknown option: --alow-reload

See the arguments of the command:
  app --help
```

The error uses the `err:arg:unknown-option` resource key, so the message follows the same renderer and i18n behavior as other argument validation errors. Suggestions such as `Did you mean --allow-reload?` are intentionally left to suggestion plugins.

The arguments of a command are its own: an option that only the main command declares, given with a sub-command, is an unknown option of the sub-command. Spread the shared arguments into every command that takes them (see [Options for Every Command](./composable.md#options-for-every-command)).

To ignore such option tokens and run the command, give `strict: false` to `cli()`, for every command of the CLI. A command that passes them on to another program takes them with `passthrough` instead, and the other commands keep reporting them: see [Passing Arguments to Another Program](#passing-arguments-to-another-program).

```js
await cli(process.argv.slice(2), command, {
  name: 'app',
  strict: false
})
```

With `strict: false`, an option that the command does not declare still takes the next argument as its value, unless it has a value of its own, such as `--bail=3`, or the next argument is an option: in `app exec --watch src`, `src` is the value of `--watch`, and is not in `ctx.positionals`. `ctx._` has all the arguments given to `cli()`, the names of the command path included.

The arguments after `--` are not option tokens, with or without `strict`: they stay in `ctx.rest`, as they are, such as `--any --flags` of `app exec -- --any --flags`.

`--help` and `--version` are still answered: `app --alow-reload --help` prints the help, and the unknown option is not reported, as another wrong argument is not. An unknown command is reported, with or without `--help`.

`--json` is the exception, since Gunshi knows what it means. Given to a command that does not spread `jsonArgs`, it is not ignored, with or without `strict`: Gunshi stops the command with `json_not_supported`, unless the command has `passthrough`, which passes it on when it runs. It is not reported as an unknown option either. See [JSON Output](./json-output.md#commands-without-json).

#### Passing Arguments to Another Program

A command that runs another program can pass it the arguments that the command does not take. Give the command `passthrough: true`, or the text that tells what the arguments are, which the help shows. The command then reports neither an option that it does not declare nor a positional argument that it does not take, whatever `strict` and `strictPositionals` say, and `ctx.passthrough` has them, as they are given and in order:

```js
import { spawnSync } from 'node:child_process'
import { define } from 'gunshi'

const exec = define({
  name: 'exec',
  description: 'Run a script in an environment of the app',
  passthrough: 'The arguments for the script',
  args: {
    script: { type: 'positional', description: 'The script to run' },
    env: { type: 'string', short: 'e', default: 'development', description: 'The environment' }
  },
  run: ctx => {
    // `ctx.passthrough` has the arguments after `--` at the end: pass it on in place of `ctx.rest`
    const { status } = spawnSync(process.execPath, [ctx.values.script, ...ctx.passthrough], {
      stdio: 'inherit',
      env: { ...process.env, APP_ENV: ctx.values.env }
    })
    process.exitCode = status ?? 1
  }
})
```

`app exec run.js -e production --watch src -- --inspect` runs `run.js` with `--watch src --inspect`, in the environment `production`. The context has the arguments in these values:

| Value             | For `app exec run.js -e production --watch src -- --inspect`                                                                                              |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ctx.values`      | `{ script: 'run.js', env: 'production' }`: the arguments that the command declares                                                                        |
| `ctx.passthrough` | `['--watch', 'src', '--inspect']`: the arguments that the command does not take, with the ones after `--` at the end, and without `--` itself             |
| `ctx.rest`        | `['--inspect']`: the arguments after `--`, which are in `ctx.passthrough` too. Pass `ctx.passthrough` on, not `ctx.rest` with it                          |
| `ctx._`           | `['exec', 'run.js', '-e', 'production', '--watch', 'src', '--', '--inspect']`: all the arguments given to `cli()`, the names of the command path included |

What the command passes on is read as Gunshi reads the arguments:

- An option that the command does not declare takes the next argument as its value, unless it has a value of its own, such as `--bail=3`, or the next argument is an option or `--`. Both are passed on, and a positional argument that the command declares does not get it: `app exec --verbose run.js` takes `run.js` as the value of `--verbose`, and reports that `script` is missing. Give the positional arguments of the command before the options of the other program, such as `app exec run.js --verbose`.
- A short option group with an option that the command does not declare is passed on as it is given, such as `-qk` for a command that declares `-q` and not `-k`, and the option of the command in it, `-q`, is still read.
- The options of the command are read as before, and are not passed on, the global options such as `--help` and `--version` included: `app exec --help` prints the help of `exec`. To give them to the other program, give them after `--`, such as `app exec run.js -- --help`.
- A typo of an option of the command, such as `--envv production`, is not reported: it is passed on, and the other program may report it. So is the `no-` form of a boolean option of the command that is not `negatable`, such as `--no-quiet` for `quiet`.
- `--json` is passed on too, unless the command spreads `jsonArgs` or declares a `json` argument of its own: the command runs as without it. `--help --json` and `--version --json` are still answered by Gunshi, as JSON, unless the command declares a `json` argument of its own, which takes `--json` and gets the help and the version as text (see [JSON Output](./json-output.md#commands-without-json)).
- The other errors of the arguments, such as a missing positional argument, are reported as before. The other commands keep reporting the options that they do not declare.
- A lazy command takes `passthrough` from the loaded command, and from the definition given to `lazy` when the loaded command does not set it.

The help shows that the command takes them, at the end of the usage, as `[ARGUMENTS ...]`, and the text in the ARGUMENTS section. `passthrough: true` shows them in the usage only:

```txt
USAGE:
  app exec [OPTIONS] <script> [ARGUMENTS ...]

ARGUMENTS:
  script                  The script to run
  ARGUMENTS ...           The arguments for the script

OPTIONS:
  -e, --env <env>          The environment (default: development)
  -h, --help               Display this help message
  -v, --version            Display this version
```

With the i18n plugin, the text is translated with the key `passthrough` of the command, as its description is. The help as JSON has it in `passthrough` (see [Help and Version](./json-output.md#help-and-version)).

#### Strict Positional Argument Validation

Unlike the options, Gunshi keeps the positional arguments that a command does not declare by default: they are in `ctx.positionals`. Enable `strictPositionals` when you want them to fail before the command runner executes, as the option tokens do:

```js
await cli(process.argv.slice(2), command, {
  name: 'app',
  strictPositionals: true
})
```

With `strictPositionals: true`, an input such as `app deploy web extra`, where `deploy` declares one positional argument, is reported as an argument validation error, followed by the command that shows the help:

```txt
Unexpected positional argument: extra

See the arguments of the command:
  app deploy --help
```

A command takes as many positional arguments as it declares, an optional one included. To take any number of them, declare a positional argument with `multiple: true`. The arguments after `--` are not positional arguments: they stay in `ctx.rest`. A command with `passthrough` does not report the others, and passes them on (see [Passing Arguments to Another Program](#passing-arguments-to-another-program)).

The error uses the `err:arg:unexpected-positional` resource key. As with an unknown option, `--help` and `--version` are still answered, and after a command with sub-commands, a word that is not one of them is reported as an unknown command instead.

#### Deprecated Options

To rename an option without breaking the scripts that use its old name, keep the old one as a deprecated option, and use its value when the new one is not given:

```js
const exportCommand = define({
  name: 'export',
  args: {
    output: { type: 'string', description: 'Output format' },
    format: { type: 'string', deprecated: 'Use --output.' }
  },
  run: ctx => {
    const output = ctx.values.output ?? ctx.values.format ?? 'text'
    console.log(`Exporting as ${output}`)
  }
})
```

`app export --format json` still runs, and prints a warning to stderr before the command runs:

```txt
--format is deprecated. Use --output.
```

- The warning is printed once, even when the option is given twice. An option that only has its `default` is not given, and is not warned of
- A deprecated positional argument is warned of in the same way, as `<name> is deprecated.`
- The help, shell completion and the `Did you mean` hint for an unknown option leave a deprecated argument out, so that they teach what to use instead. `strict` still accepts it
- With `--json`, nothing is warned of, so that stderr has a failure only, as one line of JSON. Nor with `usageSilent`, nor with `gunshi/bone`, which has no plugins
- The sentence uses the `DEPRECATED` resource key, which the i18n plugin translates, followed by the text of `deprecated`

The `deprecated()` combinator of `gunshi/combinators` marks a schema in the same way: `deprecated(string(), 'Use --output.')`.

#### Options before sub-commands

Option values are removed before Gunshi chooses a sub-command. A string option can therefore appear
before or after the command without turning its value into a command name:

```ts
await cli(['--config', 'prod.json', 'deploy'], entry, { subCommands })
await cli(['--config=prod.json', 'deploy'], entry, { subCommands })
await cli(['deploy', '--config', 'prod.json'], entry, { subCommands })
await cli(['-c', 'prod.json', 'deploy'], entry, { subCommands })
```

All four calls select `deploy` and resolve `ctx.values.config` to `prod.json`. This also applies to
nested paths such as `remote --config prod.json add origin`. A value that happens to equal a command
name remains a value, so `--config clean deploy` selects `deploy` when `config` is a global string
option.

The command's own argument definition takes precedence when it declares the same long or short name.
For example, a command that declares `config: { type: 'boolean' }` interprets `--config deploy` as
`config: true` and selects `deploy`. If a lazy command needs an option before its name, declare the
option in the lazy metadata as well; otherwise place the option after the command name. Ambiguous or
inconsistent interpretations produce a command-resolution error and do not run a command. Use `--`
to stop command exploration; values after it are passed through as `ctx.rest`.

#### Command Not Found Handling

When a sub-command cannot be resolved, Gunshi reports it as a structured `CommandNotFoundError` inside the validation error pipeline. This avoids brittle checks such as `error.message.startsWith('Command not found:')`.

Gunshi prints `Command not found: <name>` to stderr, followed by the command that shows the help of the parent command, and sets the exit code to `1`, or to the `validationErrorExitCode` of `cli()`, as it does for the other validation errors (see [Handling Argument Validation Errors](../advanced/command-hooks.md#handling-argument-validation-errors)). To add your own guidance, look the error up in `onErrorCommand`:

```js
import { cli, define, isCommandNotFoundError } from 'gunshi'

await cli(process.argv.slice(2), define({ name: 'app', run: () => {} }), {
  subCommands: {
    deploy: define({ name: 'deploy', run: () => {} })
  },
  onErrorCommand: (ctx, error) => {
    if (error instanceof AggregateError) {
      const commandError = error.errors.find(isCommandNotFoundError)
      if (commandError) {
        ctx.log(`Available commands: ${commandError.candidates.join(', ')}`)
      }
    }
  }
})
```

To print everything yourself, set `renderValidationErrors` to `null`, and catch the `AggregateError` that `cli()` then rejects with.

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!NOTE]
> Use `isCommandNotFoundError` and `isArgsValidationError` instead of `instanceof` checks. `gunshi`, `@gunshi/plugin`, and `@gunshi/bone` each bundle their own copy of the error classes, so `instanceof` fails when an error is thrown by one package and checked with a class imported from another. The guards recognize errors from every copy, including argument errors such as a missing required option or an invalid value, whose `name` is overridden with the argument name. Keep all `gunshi` and `@gunshi/*` packages on the same version. Copies older than 0.37.3 do not mark their errors, so the guards do not recognize the errors that such a copy throws.

<!-- eslint-enable markdown/no-missing-label-refs -->

`commandName` is the command that could not be resolved. `candidates` contains command names from the same command level, which can be used by suggestion plugins. `commandPath` points to the parent command path. For example, `git remote ad` sets `commandName` to `ad` and `commandPath` to `['remote']`.

The command context is created from the parent command, not the missing command. This means `ctx.name` and `ctx.commandPath` describe the parent command. The actual missing command is available from `CommandNotFoundError.commandName`.

The error uses the `err:cmd:not-found` resource key, so i18n plugins can localize the message while the fallback message remains compatible with `Command not found: <name>`.

#### Kebab-Case Argument Names

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!TIP]
> This feature is particularly useful for users migrating from the [`cac` library](https://github.com/cacjs/cac), which automatically converts camelCase argument names to kebab-case. If you're transitioning from `cac` to Gunshi, enabling the `toKebab` option will help maintain the same command-line interface for your users.

<!-- eslint-enable markdown/no-missing-label-refs -->

By default, argument names are displayed in the help text and used on the command line exactly as they are defined in the `args` object.

However, it's common practice in CLI applications to use kebab-case for multi-word argument names (e.g., `--user-name` instead of `--userName`).

Gunshi supports automatic conversion of camelCase argument names to kebab-case with the `toKebab` property, which can be set at two levels:

1. **Command level**: Apply to all arguments in the command

   To apply kebab-case conversion to all arguments in a command, set the `toKebab` property at the command level:

   ```js
   import { define } from 'gunshi'

   const command = define({
     name: 'example',
     description: 'Example command',
     toKebab: true, // Apply to all arguments
     args: {
       userName: { type: 'string' }, // Will be displayed as --user-name
       maxRetries: { type: 'number' } // Will be displayed as --max-retries
     },
     run: ctx => {
       /* ... */
     }
   })
   ```

2. **Argument level**: Apply to specific arguments only

   Alternatively, you can apply kebab-case conversion to specific arguments only by setting it at the argument level:

   ```js
   import { define } from 'gunshi'

   const command = define({
     name: 'example',
     description: 'Example command',
     args: {
       userName: {
         type: 'string',
         toKebab: true // Will be displayed as --user-name
       },
       maxRetries: { type: 'number' } // Will remain as --maxRetries
     },
     run: ctx => {
       /* ... */
     }
   })
   ```

When `toKebab` is enabled:

- Option names are converted from camelCase to kebab-case, on the command line and in help text
- Parameter placeholders are also displayed in kebab-case (e.g., `--user-name <user-name>`)
- Negatable boolean options use kebab-case (e.g., `--no-auto-save` for `autoSave: { type: 'boolean', negatable: true, toKebab: true }`)
- Two arguments of a command cannot be written the same: a command with both `userName` and `'user-name'` throws a `TypeError` when it runs

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!NOTE]
> The argument values are still accessed using the original camelCase keys in your code (e.g., `ctx.values.userName`), regardless of how they appear on the command line.

<!-- eslint-enable markdown/no-missing-label-refs -->

#### Negatable Boolean Options

Sometimes you need to explicitly disable a boolean option that might be enabled by default or through configuration files.

Negatable options solve this by providing both positive and negative forms of the same option.

To enable this (e.g., allowing both `--verbose` and `--no-verbose`), add the `negatable: true` property to the option's definition.

- If you define an option like `verbose: { type: 'boolean', short: 'V', negatable: true }`, Gunshi will recognize both `--verbose` and `--no-verbose`.
- If `-V` or `--verbose` is passed, the value will be `true`.
- If `--no-verbose` is passed, the value will be `false`.
- If neither is passed, the value will be `undefined` (unless a `default` is specified).
- The negative form does not take a value: `--no-verbose=false` is reported as an `err:arg:unexpected-value` error.

Without `negatable: true`, only the positive form (e.g., `--verbose`) is recognized, and passing it sets the value to `true`.

The positive form of any boolean option, negatable or not, can also be given a value with `=`: `--verbose=true` sets the value to `true`, and `--verbose=false` sets it to `false`. Any other value, such as `--verbose=0` or `--verbose=`, is reported as an `err:arg:invalid-type` error.

The description for the negatable option (e.g., `--no-verbose`) is automatically generated (e.g., "Negate --verbose"). You can customize this message using [internationalization resource files](../advanced/internationalization.md) by providing a translation for the specific `arg:no-<optionName>` key (e.g., `arg:no-verbose`).

`no-` is not reserved: an argument may be named `no-cache` or `no-emoji`, and it is then an option of its own, described by its own `description`. Declaring both `cache: { type: 'boolean', negatable: true }` and a separate `no-cache` argument is best avoided, though — a single `--no-cache` on the command line then sets a value for both of them.

The name that decides this is the one the argument is written under on the command line, not the key it is declared with. With `toKebab`, `noCache` is written `--no-cache` as well, so it takes the name from the negated form of `cache` the same way a literal `no-cache` does.

#### Conflicting Options

You can define mutually exclusive options using the `conflicts` property.

This ensures that conflicting options cannot be used together:

```js
import { define } from 'gunshi'

const command = define({
  name: 'server',
  description: 'Server configuration',
  args: {
    // These options are mutually exclusive
    verbose: {
      type: 'boolean',
      short: 'v',
      description: 'Enable verbose output',
      conflicts: 'quiet' // Cannot be used with --quiet
    },
    quiet: {
      type: 'boolean',
      short: 'q',
      description: 'Suppress all output',
      conflicts: 'verbose' // Cannot be used with --verbose
    },

    // Multiple conflicts
    development: {
      type: 'boolean',
      description: 'Development mode',
      conflicts: ['production', 'staging'] // Cannot be used with either
    },
    production: {
      type: 'boolean',
      description: 'Production mode',
      conflicts: ['development', 'staging']
    },
    staging: {
      type: 'boolean',
      description: 'Staging mode',
      conflicts: ['development', 'production']
    }
  },
  run: ctx => {
    // Only one of the conflicting options can be true
    if (ctx.values.verbose) {
      console.log('Verbose mode enabled')
    } else if (ctx.values.quiet) {
      // Minimal output
    }
  }
})
```

When conflicting options are used together, Gunshi reports an error and does not run the command:

- Bidirectional conflict detection works with both long and short option forms
- Clear error messages indicate which options are conflicting
- Helps prevent invalid command configurations

### Examples

The `examples` property provides example commands showing how to use the CLI.

This helps users understand how to use your command correctly and is displayed in the help output.

#### Basic Examples

You can provide examples as a simple string:

```js
import { define } from 'gunshi'

const command = define({
  name: 'copy',
  description: 'Copy files',
  args: {
    source: {
      type: 'positional',
      description: 'Source file'
    },
    destination: {
      type: 'positional',
      description: 'Destination file'
    },
    recursive: {
      type: 'boolean',
      short: 'r',
      description: 'Copy recursively'
    }
  },
  examples: 'copy file1.txt file2.txt',
  run: ctx => {
    // Implementation
  }
})
```

#### Multiple Examples

For multiple examples, use a multi-line string with clear formatting:

```js
import { define } from 'gunshi'

const command = define({
  name: 'deploy',
  description: 'Deploy application',
  args: {
    environment: {
      type: 'string',
      short: 'e',
      required: true,
      description: 'Target environment'
    },
    tag: {
      type: 'string',
      short: 't',
      description: 'Version tag'
    },
    dryRun: {
      type: 'boolean',
      description: 'Perform a dry run'
    }
  },
  examples: `
# Deploy to production with a specific tag
deploy --environment production --tag v1.2.3

# Deploy to staging with dry run
deploy -e staging --dryRun

# Deploy to development (using short option)
deploy -e development

# Deploy with multiple options
deploy --environment production --tag latest --dryRun
  `.trim(),
  run: ctx => {
    // Implementation
  }
})
```

#### Dynamic Examples

You can also provide examples as a function that returns a string.

This is useful when examples need to be generated dynamically or localized:

```js
import { define } from 'gunshi'

const command = define({
  name: 'serve',
  description: 'Start development server',
  args: {
    port: {
      type: 'number',
      short: 'p',
      default: 3000,
      description: 'Port number'
    },
    host: {
      type: 'string',
      default: 'localhost',
      description: 'Host address'
    }
  },
  examples: ctx => {
    // Generate examples dynamically based on context
    const appName = ctx.name || 'serve'
    return `
# Start server with default settings
${appName}

# Start server on custom port
${appName} --port 8080

# Start server on all interfaces
${appName} --host 0.0.0.0 --port 3000

# Using short options
${appName} -p 8080
    `.trim()
  },
  run: ctx => {
    console.log(`Server starting on ${ctx.values.host}:${ctx.values.port}`)
  }
})
```

#### Formatted Examples with Descriptions

For better readability, you can include descriptions with your examples:

```js
import { define } from 'gunshi'

const command = define({
  name: 'git-flow',
  description: 'Git flow commands',
  args: {
    feature: {
      type: 'string',
      description: 'Feature name'
    },
    hotfix: {
      type: 'string',
      description: 'Hotfix name'
    },
    release: {
      type: 'string',
      description: 'Release version'
    }
  },
  examples: `
Examples:
  # Start a new feature
  $ git-flow --feature user-authentication

  # Create a hotfix for production
  $ git-flow --hotfix critical-bug-fix

  # Prepare a new release
  $ git-flow --release 2.0.0

Notes:
  - Feature branches are created from develop
  - Hotfixes are created from master
  - Releases merge into both master and develop
  `.trim(),
  run: ctx => {
    // Implementation
  }
})
```

#### Async Examples

For complex CLIs that need to load examples from external files or generate them based on runtime conditions, you can use async functions.

When using the function form, you can return a Promise for async example generation:

```js
import { define } from 'gunshi'

const command = define({
  name: 'config',
  description: 'Manage configuration',
  args: {
    set: {
      type: 'string',
      description: 'Set configuration value'
    },
    get: {
      type: 'string',
      description: 'Get configuration value'
    }
  },
  examples: async ctx => {
    // Could load examples from external source
    const examples = await loadExamplesFromFile('config-examples.txt')
    return (
      examples ||
      `
# Set a configuration value
config --set "api.key=abc123"

# Get a configuration value
config --get "api.key"
    `.trim()
    )
  },
  run: ctx => {
    // Implementation
  }
})
```

The examples are displayed when users run the command with `--help` flag, making it easier for them to understand the correct usage.

### Command Execution

The `run` function receives a command context object (`ctx`) with:

- `args`: The command arguments configuration (`ArgSchema` object).
- `values`: An object containing the parsed and validated values for both named options (e.g., `ctx.values.name`) and positional arguments (accessed via their _key_ from the `args` definition, e.g., `ctx.values.file`). Values are properly typed based on their argument definitions - strings, numbers, booleans, or custom parsed types.
- `explicit`: An object that tracks which arguments were explicitly provided by the user. Each property corresponds to an argument name and is `true` if the user explicitly provided it, `false` otherwise. This is useful for distinguishing between default values and user-provided values.
- `positionals`: An array of strings containing the raw values of the arguments identified as positional, in the order they were parsed. Useful if you need the original order, but `ctx.values.<key>` is generally recommended.
- `rest`: An array of strings containing arguments that appear after the `--` separator.
- `passthrough`: An array of strings containing the arguments that a command with `passthrough` does not take, to pass them on to another program (see [Passing Arguments to Another Program](#passing-arguments-to-another-program)).
- `_`: The raw argument array passed to the `cli` function (original command line arguments).
- `tokens`: The raw tokens parsed by `args-tokens`.
- `omitted`: A boolean indicating if the command was run without specifying a subcommand name.
- `name`: The name of the _currently executing_ command.
- `description`: The description of the _currently executing_ command.
- `env`: The command environment settings (name, version, renderers, etc.).
- `callMode`: Command call mode ('entry', 'subCommand', or 'unexpected') indicating how the command was invoked.
- `commandPath`: An array of the names of the sub-commands that lead to the command, such as `['remote', 'add']` for `git remote add`. It is empty for the entry command.
- `toKebab`: Boolean indicating whether camelCase argument names should be converted to kebab-case.
- `log`: Function for outputting messages for humans, which respects the `usageSilent` setting. It is silenced too when a command that spreads `jsonArgs` is asked for JSON with `--json`, and when Gunshi prints the help or the version as JSON, so that stdout has the JSON only (see [JSON Output](./json-output.md)). Output that must still appear when `usageSilent` is set should use `console.log` / `console.warn`.
- `extensions`: Command context extensions for plugin functionality.

#### Tracking Explicitly Provided Arguments

Among the context properties, the `explicit` property deserves special attention as it allows you to determine whether an argument was explicitly provided by the user or if it's using a default value:

```js
import { define } from 'gunshi'

const command = define({
  name: 'deploy',
  args: {
    environment: {
      type: 'string',
      default: 'development'
    },
    force: {
      type: 'boolean',
      default: false
    }
  },
  run: ctx => {
    // Check if the user explicitly provided the environment
    if (ctx.explicit.environment) {
      console.log(`User specified environment: ${ctx.values.environment}`)
    } else {
      console.log(`Using default environment: ${ctx.values.environment}`)
    }

    // Useful for conditional logic based on user intent
    if (ctx.explicit.force && ctx.values.force) {
      console.log('User explicitly requested force mode')
    }
  }
})
```

This feature is particularly useful for:

- Distinguishing between default values and user-provided values
- Implementing different behavior based on whether a user explicitly set an option
- Validation logic that needs to know if a value was user-provided
- Warning users when they're using default values for critical options

## CLI Configuration

When calling the `cli` function, you can provide additional configuration:

```js
await cli(process.argv.slice(2), command, {
  name: 'app-name',
  version: '1.0.0',
  description: 'Application description'
  // Additional configuration options
})
```

## Benefits of Declarative Configuration

Throughout this guide, you've seen how declarative configuration structures your CLI code. This approach provides several key advantages:

1. **Separation of concerns**: As shown in our examples, command definition stays separate from implementation logic
2. **Self-documentation**: The structure itself documents your command's capabilities, automatically generating help text
3. **Maintainability**: Clear structure makes commands easier to understand and modify as requirements change
4. **Consistency**: Enforces uniform patterns across all your commands, from simple to complex

## Next Steps

Now that you understand how to configure commands declaratively, you're ready to explore how Gunshi provides full type safety for your commands.

The next section on [Type Safe](./type-safe.md) will show you how to leverage TypeScript's type system to catch errors at compile time and get excellent IDE support while building your CLI applications.

With declarative configuration as your foundation, adding type safety will make your CLI development even more robust and developer-friendly.
