# @gunshi/resources

> built-in localization resources for gunshi.

This package provides multilingual resources for gunshi.

## 💿 Installation

```sh
# npm
npm install --save @gunshi/resources

# pnpm
pnpm add @gunshi/resources

# yarn
yarn add @gunshi/resources

# bun
bun add @gunshi/resources
```

## 🚀 Usage

### Import all locales

```ts
import resources from '@gunshi/resources'

console.log(resources['en-US']) // display en-US resources
console.log(resources['ja-JP']) // display ja-JP resources
```

### Import specific locale

You can import via sub paths.

```ts
// English resources
import enUS from '@gunshi/resources/en-US' with { type: 'json' }

// Japanese resources
import jaJP from '@gunshi/resources/ja-JP' with { type: 'json' }
```

## ✨ Built-in Keys

Keys for built-in functionalities are handled by Gunshi's default locales. The complete list includes:

- `USAGE` - Usage section header
- `OPTIONS` - Options section header
- `ARGUMENTS` - Arguments section header
- `COMMANDS` - Commands section header
- `EXAMPLES` - Examples section header
- `FORMORE` - Footer text for additional help
- `NEGATABLE` - Description of the negated form of an option, which places the option with `{$option}` (e.g., "Negate --verbose"). A text without `{$option}` has the option put after it
- `DEFAULT` - Prefix for default values (e.g., "default: 5")
- `CHOICES` - Prefix for available choices (e.g., "choices: red | green | blue")
- `CAUSEDBY` - Heading of the lines of the causes of a `CommandError` (e.g., "Caused by: connect ECONNREFUSED 127.0.0.1:5432")
- `DEPRECATED` - Sentence that tells that a command or an argument is deprecated, which places its name with `{$name}` (e.g., "push is deprecated."). The text of its `deprecated`, which tells what to use instead, follows the sentence
- `json` - Description for the `--json` option of `jsonArgs` ("Output the result as JSON")
- `json:invalid-arguments` - Text that only the JSON errors of `--json` print
- `json:next:help`, `json:next:help-placeholder` - What the command that shows the help is for: `when` of `next` in the JSON errors of `--json`, and the heading of that command after the argument errors. The second is for a CLI without a name, whose command starts with `<COMMAND>`
- `err:json:not-supported`, `err:json:invalid-result`, `err:json:unserializable-result` - Messages of the errors of the JSON output
- `help` - Description for the help option ("Display this help message")
- `version` - Description for the version option ("Display this version")
- `COMMAND`, `SUBCOMMAND` - Placeholders of a name: `COMMAND` stands for a CLI without a `name` in its usage (e.g., "COMMAND [OPTIONS]"), and for any command (e.g., "my-cli <COMMAND> --help")
- `err:arg:*` - Messages of the errors of the arguments (e.g., "Unknown option: --prot" of `err:arg:unknown-option`)
- `err:cmd:*` - Messages of the errors of finding the command to run (e.g., "Command not found: nope" of `err:cmd:not-found`)
- `err:suggestion:did-you-mean` - Hint of `@gunshi/plugin-suggestion` (e.g., "Did you mean --port?")

## 🌍 Supported Locales

- `en-US` - English (United States)
- `ja-JP` - Japanese (Japan)

## 🧩 Usage in i18n plugin

This package is internally used by gunshi plugins, particularly `@gunshi/plugin-i18n` and `@gunshi/plugin-renderer`.

### Example with @gunshi/plugin-i18n

```ts
import i18n from '@gunshi/plugin-i18n'
import resources from '@gunshi/resources'
import { cli } from 'gunshi'

await cli(
  args,
  {/* your entry command */},
  {
    plugins: [
      i18n({
        locale: 'ja-JP',
        builtinResources: resources // Use @gunshi/resources directly
      })
    ]
  }
)
```

### Integration with Custom Resources

```ts
import resources from '@gunshi/resources'

// Extend built-in resources
const customResources = {
  'en-US': {
    ...resources['en-US'],
    // Add custom keys
    MY_CUSTOM_KEY: 'My custom message'
  },
  'ja-JP': {
    ...resources['ja-JP'],
    // Add custom keys
    MY_CUSTOM_KEY: '私のカスタムメッセージ'
  }
}
```

## ©️ License

[MIT](http://opensource.org/licenses/MIT)
