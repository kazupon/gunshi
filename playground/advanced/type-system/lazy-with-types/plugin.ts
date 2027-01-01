import { plugin } from 'gunshi'

export interface LoggerExtension {
  log: (msg: string) => void
  warn: (msg: string) => void
}

export function logger() {
  return plugin({
    id: 'logger',
    name: 'logger',
    extension: ctx => ({
      log: (msg: string) => ctx.log(msg),
      warn: (msg: string) => ctx.log(`[WARN] ${msg}`)
    })
  })
}
