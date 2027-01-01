import { plugin } from 'gunshi/plugin'

// Type definitions for the Logger plugin
export const pluginId = 'mycompany:logger' as const
type PluginId = typeof pluginId

export interface LoggerExtension {
  log: (message: string) => void
  error: (message: string) => void
  warn: (message: string) => void
  debug: (message: string) => void
}

// Logger plugin factory
export default function logger() {
  return plugin<{}, PluginId, [], LoggerExtension>({
    id: pluginId,
    name: 'Logger Plugin',

    extension: (ctx): LoggerExtension => ({
      log: (msg: string) => ctx.log(`[LOG] ${msg}`),
      error: (msg: string) => ctx.log(`[ERROR] ${msg}`),
      warn: (msg: string) => ctx.log(`[WARN] ${msg}`),
      debug: (msg: string) => ctx.log(`[DEBUG] ${msg}`)
    })
  })
}
