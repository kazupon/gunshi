# Interface: UsageRendererExtension&lt;G&gt;

Extended command context which provides utilities via usage renderer plugin.
These utilities are available via `CommandContext.extensions['g:renderer']`.

## Signature

```ts
export interface UsageRendererExtension<G extends GunshiParams<any> = DefaultGunshiParams>
```

## Type Parameters

| Name | Description |
| --- | --- |
| `G` *extends* `GunshiParams<any>` = `DefaultGunshiParams` | A type extending GunshiParams to specify the shape of command parameters. |

## Properties

| Name | Type | Description |
| --- | --- | --- |
| `loadCommands` | `() => Promise<Command<G>[]>` | Load commands |
| `localizeCommandDescription` | `(cmd: Command) => Promise<string>` | Resolve the description of a command in the command list. The description is localized when `@gunshi/plugin-i18n` is installed and the command has a resource of its own, and falls back to Command.description otherwise. |
| `text` | `(key: K, values?: Record<string, unknown>) => Promise<string>` | Render the text message. |

### loadCommands Type Parameters

| Name | Description |
| --- | --- |
| `G` *extends* `GunshiParams` = `DefaultGunshiParams` | A type extending GunshiParams to specify the shape of command parameters. |

### loadCommands Returns

`Promise<Command<G>[]>` — A list of commands loaded from the usage renderer plugin. At the top-level entry, the list includes the CLI entry command even when a plugin registered the other commands without adding the entry to `env.subCommands`; nested lists use their local entry. The entry command comes first, then the other commands by name in the order of the collation of English, the same on every machine, and the commands without a name last.

### localizeCommandDescription Parameters

| Name | Type | Description |
| --- | --- | --- |
| `cmd` | `Command` | A command from [UsageRendererExtension.loadCommands](#property-loadcommands). |

### localizeCommandDescription Returns

`Promise<string>` — The description to show for the command.

### text Type Parameters

| Name | Description |
| --- | --- |
| `A` *extends* `Args` = `G['args']` | The type of `arguments` defined in the command parameters. |
| `C` = `{}` | The type representing the command context. |
| `E` *extends* `Record<string, string>` = `{}` | The type representing extended resources for localization. |
| `K` = `ResolveTranslationKeys<A, C, E>` | - |

### text Parameters

| Name | Type | Description |
| --- | --- | --- |
| `key` | `K` | The translation key to be resolved. |
| `values` | `Record<string, unknown>` | An optional record of values to interpolate into the translation string. _(optional)_ |

### text Returns

`Promise<string>` — The resolved translation string with interpolated values if provided.
