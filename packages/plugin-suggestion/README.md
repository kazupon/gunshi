# @gunshi/plugin-suggestion

Suggestion plugin for Gunshi.

This plugin adds a short hint to validation errors when a user enters an unknown long option or an unknown command.
It uses Levenshtein distance by default and works with Gunshi's structured validation errors.

## Installation

```sh
npm install @gunshi/plugin-suggestion
```

## Usage

```ts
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

When the user enters an unknown long option, the validation message includes a hint. Gunshi prints the command that shows the help after it:

```txt
Unknown option: --alow-reload
Did you mean --allow-reload?

See the arguments of the command:
  app --help
```

Gunshi reports an unknown option by default. With `strict: false`, it ignores the option, and there is no hint for it.

When the user enters an unknown command, the plugin suggests a command from the same command level:

```txt
Command not found: rn
Did you mean run?

See the arguments of the command:
  app --help
```

## Options

```ts
suggestion({
  maxDistance: 2,
  maxSuggestions: 1,
  includeOptions: true,
  includeCommands: true,
  distance: customDistance,
  normalize: value => value.toLowerCase()
})
```

- `maxDistance`: maximum distance allowed for a candidate.
- `maxSuggestions`: maximum number of suggestions per validation error.
- `includeOptions`: enables unknown long option suggestions.
- `includeCommands`: enables command not found suggestions.
- `distance`: custom distance function. Lower values are better matches.
- `normalize`: normalizes typed input and candidates before scoring.

## Internationalization

The plugin can be combined with `@gunshi/plugin-i18n`, an optional peer dependency that you install in your project to use it, with `@gunshi/resources` for the hint in other languages.
The suggestion hint uses the built-in resource key `err:suggestion:did-you-mean`.

```ts
import i18n from '@gunshi/plugin-i18n'
import { suggestion } from '@gunshi/plugin-suggestion'
import resources from '@gunshi/resources'

await cli(argv, command, {
  plugins: [i18n({ locale: 'ja-JP', builtinResources: resources }), suggestion()]
})
```

Without i18n, the plugin falls back to `Did you mean {$name}?`.

## Design notes

The plugin does not detect unknown options or unknown commands by itself.
Gunshi core creates structured validation errors and provides candidate metadata.
The candidates are the commands and the options that the help lists: an internal or deprecated command, and a `hidden` or deprecated option are left out. An alias of a command is not a candidate either: the hint offers the name.
This plugin only decorates validation error rendering and appends suggestion hints.

With `--json`, gunshi prints the validation errors as one line of JSON, without the renderer of the validation errors, so no hint is added. The JSON error points to the help of the command in `next`, as the command after the hints does for humans.

## 📚 API References

See the [API References](./docs/index.md)
