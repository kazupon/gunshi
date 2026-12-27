# Lazy & Async Command Loading

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!NOTE]
> This chapter uses TypeScript for code examples, building upon the type safety concepts introduced in [Type Safe](./type-safe.md). While all Gunshi features work with JavaScript, the TypeScript examples provide better IDE support and compile-time checking.

<!-- eslint-enable markdown/no-missing-label-refs -->

When building CLI applications with many commands or commands that require heavy dependencies, you may encounter slow startup times that frustrate users.

Even simple operations like displaying help text can take seconds if your CLI loads all command implementations upfront.

This guide shows you how to use Gunshi's lazy loading and asynchronous execution features to create fast, responsive CLI applications that only load what they need, when they need it.

## Benefits of Lazy Loading

Lazy loading provides immediate improvements to your CLI application:

- **Faster Startup Time**: A command is only loaded when it is selected, not when displaying the help of the CLI or running other commands
- **Reduced Memory Usage**: Unexecuted commands and their dependencies stay unloaded, keeping memory footprint minimal
- **Better Code Splitting**: When bundling your CLI, each command can be a separate chunk that loads on demand
- **Improved User Experience**: Users see instant help text and quick responses for simple commands

These benefits become especially valuable as your CLI grows to include dozens or hundreds of commands, each potentially requiring different libraries or complex initialization.

## Basic Lazy Loading

Let's start with a simple example that demonstrates the core concept.

The following code shows how to create a lazy-loaded command that only loads its implementation when it is selected:

```ts [cli.ts]
import { cli, define, lazy } from 'gunshi'
import type { CommandRunner, CommandContext } from 'gunshi'

// Define the command without command runner separately
const helloDefinition = define({
  name: 'hello',
  description: 'A greeting command',
  args: {
    name: {
      type: 'string',
      description: 'Name to greet',
      default: 'world'
    }
  }
})

// Create a loader function that returns the command implementation
const helloLoader = async (): Promise<CommandRunner> => {
  console.log('Loading hello command runner ...')

  // The actual command runner logic is defined here
  const run = (ctx: CommandContext) => {
    console.log(`Hello, ${ctx.values.name}!`)
  }

  return run // Return the runner function
}

// Combine them using the lazy helper
const lazyHello = lazy(helloLoader, helloDefinition)

// Use the lazy command in your CLI
const subCommands = {
  [lazyHello.commandName]: lazyHello
}

await cli(
  process.argv.slice(2),
  {
    description: 'My CLI application',
    run: () => console.log('Run a sub-command with --help for more info')
  },
  {
    name: 'my-app',
    version: '1.0.0',
    subCommands
  }
)
```

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!TIP]
> The example fully code is [here](https://github.com/kazupon/gunshi/tree/main/playground/essentials/lazy-async/basic).

<!-- eslint-enable markdown/no-missing-label-refs -->

In this example, when a user runs `npx tsx cli.ts --help`, Gunshi displays help text using only the metadata from `helloDefinition`.

The `helloLoader` function is never called.

Only when the command is selected does Gunshi execute the loader: `npx tsx cli.ts hello` runs the command, and `npx tsx cli.ts hello --help` shows its help.

When an option appears before a lazy command name, the second argument to `lazy()` must declare the
option information needed to identify the command. Keep the routing fields (`type`, `short`,
`negatable`, and `toKebab`) in the metadata; value conversion and validation still happen after the
loader runs:

```ts
const deploy = lazy(loadDeploy, {
  name: 'deploy',
  args: {
    config: { type: 'string', short: 'c' }
  }
})

// Selects deploy, then loads it once.
await cli(['--config', 'prod.json', 'deploy'], entry, {
  subCommands: { deploy }
})
```

If the loaded command changes the schema used to route a leading option, Gunshi reports a lazy
schema-mismatch error instead of retrying another command. Moving the option after the command name
is the compatibility path when the option is loader-only.

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!TIP]
> The command name is accessed via `commandName` property (not `name`) when using lazy commands. This is because lazy commands are functions, and the `name` property is reserved by the JavaScript runtime.

<!-- eslint-enable markdown/no-missing-label-refs -->

A lazy command can also be used as the entry command without a definition name. Gunshi still
uses the arguments from the definition and runs the loader before the returned runner:

```ts
const entry = lazy(
  async () => ctx => {
    console.log(`Building ${ctx.values.target}`)
  },
  {
    args: {
      target: { type: 'string', required: true }
    }
  }
)

await cli(['--target', 'prod'], entry, { name: 'my-cli' })
```

When a lazy command has no definition name, `commandName` is `undefined`. This is different from
the CLI name in `CliOptions.name`; the latter identifies the application, while the lazy command
is the default entry used when no sub-command is selected.

## Dynamic Imports for Code Splitting

For real-world applications, you'll typically want to use dynamic imports to load command implementations from separate files.

This enables bundlers to create separate chunks for each command:

```ts [cli.ts]
import { cli, define, lazy } from 'gunshi'
import type { CommandRunner } from 'gunshi'

// Command metadata stays in the main bundle
const buildDefinition = define({
  name: 'build',
  description: 'Build the project',
  args: {
    watch: {
      type: 'boolean',
      short: 'w',
      description: 'Watch for changes'
    },
    minify: {
      type: 'boolean',
      short: 'm',
      description: 'Minify output'
    }
  }
})

// Loader uses dynamic import to load the command from a separate file
const buildLoader = async (): Promise<CommandRunner> => {
  // This creates a separate chunk in your bundle
  const { run } = await import('./commands/build.ts')
  return run
}

const lazyBuild = lazy(buildLoader, buildDefinition)

// Add more commands following the same pattern
const deployDefinition = define({
  name: 'deploy',
  description: 'Deploy to production',
  args: {
    environment: {
      type: 'string',
      short: 'e',
      default: 'production'
    }
  }
})

const deployLoader = async (): Promise<CommandRunner> => {
  const { run } = await import('./commands/deploy.ts')
  return run
}

const lazyDeploy = lazy(deployLoader, deployDefinition)

// Register all lazy commands
const subCommands = {
  [lazyBuild.commandName]: lazyBuild,
  [lazyDeploy.commandName]: lazyDeploy
}

await cli(
  process.argv.slice(2),
  {
    description: 'Development tools CLI',
    run: () => console.log('Use --help to see available commands')
  },
  {
    name: 'dev-tools',
    version: '2.0.0',
    subCommands
  }
)
```

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!TIP]
> The example fully code is [here](https://github.com/kazupon/gunshi/tree/main/playground/essentials/lazy-async/dynamic-import).

<!-- eslint-enable markdown/no-missing-label-refs -->

<!-- eslint-disable markdown/no-missing-label-refs, markdown-preferences/padding-line-between-blocks -->

> [!IMPORTANT]
> The examples above use `.ts` extensions in dynamic import paths (`await import('./commands/build.ts')`). This will work in the following scenarios:
>
> - **During development**: When using TypeScript execution tools like `tsx`, `ts-node`, or Bun's native TypeScript support
> - **With Node.js itself**: On Node.js v22.18.0, v23.6.0 and newer, which strip the types by default. Older versions, from v22.6.0, need the `--experimental-strip-types` flag
>
> **For production builds with TypeScript compilation**:
> TypeScript does NOT rewrite import paths during compilation, unless `rewriteRelativeImportExtensions` is `true` in your `tsconfig.json`. If you plan to compile your TypeScript without it:
>
> - Use `.js` extensions in your source code: `await import('./commands/build.js')`
> - These `.js` imports will correctly resolve to the compiled JavaScript files
> - Alternatively, configure your bundler (rolldown, rollup, esbuild, webpack) to handle `.ts` extensions
>
> For standard JavaScript projects, use `.js` extensions:
>
> ```ts
> const { run } = await import('./commands/build.js')
> ```

<!-- eslint-enable markdown/no-missing-label-refs, markdown-preferences/padding-line-between-blocks -->

With this approach, your bundler (rolldown, rollup, webpack, esbuild with `--splitting`, etc.) will automatically create separate chunks for `./commands/build.ts` and `./commands/deploy.ts`. Users only download and parse the code for commands they actually use.

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!NOTE]
> On Node.js v22.18.0, v23.6.0 and newer, type stripping is enabled by default so erasable TypeScript runs without flags. Syntax that needs a transformation (e.g., `enum`) does not: run it with a tool such as `tsx`. The `--experimental-transform-types` flag of Node.js v22.7.0 was removed in v26.

<!-- eslint-enable markdown/no-missing-label-refs -->

## Async Command Execution

Gunshi seamlessly supports asynchronous command execution, which is essential for commands that perform I/O operations, network requests, or other async tasks. Building on lazy loading, your command runners can be async functions:

```ts [cli.ts]
import { cli, define, lazy } from 'gunshi'
import type { Command, CommandContext, CommandRunner, GunshiParams } from 'gunshi'

// Mock implementations that simulate async file operations
// These work without requiring actual files on disk
async function readFile(path: string): Promise<string> {
  // Simulate async file read with a small delay
  await new Promise(resolve => setTimeout(resolve, 100))
  return `Sample data from ${path}`
}

async function transform(data: string): Promise<string> {
  // Simulate async data transformation
  await new Promise(resolve => setTimeout(resolve, 150))
  return data.toUpperCase() + '\n[TRANSFORMED]'
}

async function writeFile(path: string, data: string): Promise<void> {
  // Simulate async file write
  await new Promise(resolve => setTimeout(resolve, 100))
  console.log(`  Written to ${path}: "${data}"`)
}

// Alternative: Use real Node.js file operations
// import { readFile as fsReadFile, writeFile as fsWriteFile } from 'node:fs/promises'
//
// async function readFile(path: string): Promise<string> {
//   return await fsReadFile(path, 'utf-8')
// }
//
// async function transform(data: string): Promise<string> {
//   // Your actual transformation logic here
//   return data.toUpperCase()
// }
//
// async function writeFile(path: string, data: string): Promise<void> {
//   await fsWriteFile(path, data, 'utf-8')
// }

const processDataDefinition = define({
  name: 'process',
  description: 'Process data asynchronously',
  args: {
    input: {
      type: 'string',
      short: 'i',
      description: 'Input file path',
      required: true
    },
    output: {
      type: 'string',
      short: 'o',
      description: 'Output file path',
      required: true
    }
  }
})

const processDataLoader = async (): Promise<
  CommandRunner<GunshiParams<{ args: typeof processDataDefinition.args }>>
> => {
  // Return an async runner function
  return async ctx => {
    // TypeScript knows ctx.values has 'input' (string) and 'output' (string)
    const { input, output } = ctx.values

    console.log(`Processing ${input}...`)

    // Simulate async operations
    const data = await readFile(input)
    const processed = await transform(data)
    await writeFile(output, processed)

    console.log(`Successfully processed to ${output}`)
  }
}

const lazyProcess = lazy(processDataLoader, processDataDefinition)

// The CLI handles async execution automatically
const subCommands = {
  [lazyProcess.commandName]: lazyProcess
}

await cli(
  process.argv.slice(2),
  {
    description: 'Data processing CLI',
    run: () => console.log('Use process command to transform data')
  },
  {
    name: 'data-cli',
    version: '1.0.0',
    subCommands
  }
)
```

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!TIP]
> The example fully code is [here](https://github.com/kazupon/gunshi/tree/main/playground/essentials/lazy-async/async).

<!-- eslint-enable markdown/no-missing-label-refs -->

Gunshi automatically handles the asynchronous execution, including proper error handling and process exit codes.

You don't need any special configuration—just return an async function from your loader.

## Alternative Loader Return Types

While the examples above show loaders returning runner functions, loaders can also return full Command objects.

This is useful when you want to dynamically construct the entire command structure:

```ts [cli.ts]
import { cli, define, lazy } from 'gunshi'

const configLoader = async () => {
  // Simulate loading configuration (in practice, read from file/API)
  const isDebug = process.env.DEBUG === 'true'

  return define({
    description: `Config command (debug: ${isDebug})`,
    args: {
      verbose: {
        type: 'boolean',
        description: isDebug ? 'Verbose output (DEBUG mode)' : 'Verbose output'
      }
    },
    run: ctx => {
      console.log(isDebug ? 'Running in DEBUG mode' : 'Running in normal mode')
      if (ctx.values.verbose) {
        console.log('Verbose:', ctx.values.verbose)
      }
    }
  })
}

// The definition (2nd parameter) is used without calling the loader, e.g. for the command list.
// Once loaded, the loaded command takes precedence, and the definition is the fallback
const config = lazy(configLoader, {
  name: 'config',
  description: 'Dynamically configured command'
})

await cli(
  process.argv.slice(2),
  { description: 'CLI with dynamic commands', run: () => {} },
  { name: 'my-cli', version: '1.0.0', subCommands: { config } }
)
```

<!-- eslint-disable markdown/no-missing-label-refs -->

> [!TIP]
> The example fully code is [here](https://github.com/kazupon/gunshi/tree/main/playground/essentials/lazy-async/dynamic-command)

<!-- eslint-enable markdown/no-missing-label-refs -->

This pattern is particularly useful when command structure depends on runtime configuration or external data sources.

When the loader returns a Command object, Gunshi resolves the command from both the loaded command and the definition passed as the second parameter of `lazy`:

- **The loaded command takes precedence**: A property that the loaded command defines is used, even if the definition has it too
- **The definition is the fallback**: A property that the loaded command does not define is taken from the definition, so a loader that returns only `{ run }` behaves the same as a loader that returns the runner function
- **Properties are not merged**: If both of them define a property such as `args` or `rendering`, the whole value of the loaded command is used
- **`run` comes from the loader**: The loader returns the runner, or a command with `run`, and the definition has none. A `run` in the definition is a type error in TypeScript, and is not used. A loaded command without `run` is a command without `run`: it fails with a `TypeError` when it runs, such as `'run' is required in command: <name>`, unless sub-commands are given in the definition, or, for the entry command, in the `subCommands` option of `cli()`

The command is found before it is loaded, so it is found by the `aliases` of the definition only, and the command list of the help leaves it out by the `deprecated` of the definition. Its sub-commands are found the same way, so give them in the `subCommands` of the definition: the ones that only the loaded command has are never found.

In the example above, `my-cli config --help` shows the description `Config command (debug: false)` and the `--verbose` option, which come from the loaded command. On the other hand, `my-cli --help` lists the command as `Dynamically configured command`, because the command list is rendered from the definition without calling the loader.

## Errors While Loading

A loader can fail, for example when the module of the command is not found. Gunshi reports an error of the loader where the command runs, as an error that `run` throws:

- A `CommandError` prints its message to stderr without a stack trace, and sets the exit code. Throw one for a failure that people can act on
- With `--json`, the failure is printed as JSON
- The `onErrorCommand` hook sees the error
- Any other error rejects the `cli()` promise, as an [unexpected error](./errors.md#unexpected-errors) of `run` does

Until then, the definition stands for the command: Gunshi parses the arguments of the definition, and `--help` prints its usage.

```ts
import { CommandError, lazy } from 'gunshi'

const deploy = lazy(
  async () => {
    try {
      return (await import('./commands/deploy.ts')).run
    } catch (error) {
      throw new CommandError('Could not load the deploy command', { cause: error })
    }
  },
  { name: 'deploy', description: 'Deploy the app' }
)
```

## Performance Considerations

To maximize the benefits of lazy loading:

1. **Keep loaders lightweight**: The loader function itself should be minimal. Put heavy imports and initialization inside the returned runner function or use dynamic imports.

2. **Group related commands**: If multiple commands share dependencies, consider loading them together to avoid redundant imports.

3. **Monitor bundle sizes**: Use your bundler's analysis tools to verify that commands are properly code-split into separate chunks.

4. **Consider startup frequency**: Commands that are frequently used together might benefit from being in the same chunk, while rarely-used commands should definitely be lazy-loaded.

## Next Steps

Now that you understand lazy loading and async execution in Gunshi, you've learned how to optimize your CLI's performance by loading commands only when needed.

You can create fast, responsive CLIs that handle complex asynchronous operations efficiently while keeping startup times minimal.

The next section on [Auto Usage Generation](./auto-usage.md) will show you how Gunshi automatically creates comprehensive help documentation for all your commands—including lazy-loaded ones.

You'll learn how to enhance your CLI's user experience with well-structured usage information, examples, and command descriptions.

With lazy loading keeping your CLI fast and auto-generated usage making it user-friendly, you'll have all the essential tools to build professional command-line applications with Gunshi.
