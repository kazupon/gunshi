import { expectTypeOf, test } from 'vite-plus/test'

import type { Awaitable } from '@gunshi/plugin'
import type { DryRunExtension } from './index.ts'

declare const extension: DryRunExtension

test('run supports void tasks without fallback options', () => {
  expectTypeOf(extension.run(() => {})).toEqualTypeOf<Awaitable<void>>()
  expectTypeOf(
    extension.run(() => {}, {
      message: 'publish package'
    })
  ).toEqualTypeOf<Awaitable<void>>()
})

test('run requires fallback options for non-void tasks', () => {
  expectTypeOf(extension.run(() => 'actual', { result: 'fallback' })).toEqualTypeOf<
    Awaitable<string>
  >()
  expectTypeOf(
    extension.run(() => 'actual', {
      resolve: () => 'fallback'
    })
  ).toEqualTypeOf<Awaitable<string>>()

  // @ts-expect-error non-void tasks need a dry-run fallback result
  void extension.run(() => 'actual')

  // @ts-expect-error message alone cannot produce a non-void result in dry-run mode
  void extension.run(() => 'actual', { message: 'create release' })
})

test('wrap supports void functions without fallback options', () => {
  expectTypeOf(extension.wrap((_file: string) => {})).toEqualTypeOf<
    (file: string) => Awaitable<void>
  >()
  expectTypeOf(
    extension.wrap((_file: string) => {}, {
      message: 'write file'
    })
  ).toEqualTypeOf<(file: string) => Awaitable<void>>()
})

// TypeScript reads some functions written in the call after the options: the ones with an untyped parameter and, up to
// TypeScript 5.9, the `function` expressions
test('run and wrap require no result for a function that TypeScript reads after the options', () => {
  expectTypeOf(extension.run(async function build() {}, { message: 'build' })).toEqualTypeOf<
    Awaitable<void>
  >()
  expectTypeOf(
    extension.wrap(async function write(_file: string) {}, { message: 'write file' })
  ).toEqualTypeOf<(file: string) => Awaitable<void>>()
  extension.wrap(async _file => {}, { message: 'write file' })
  extension.wrap(async _file => {})
  void extension.run(
    async function create() {
      return 'release'
    },
    // @ts-expect-error the function returns a value, so a result is required
    { message: 'create release' }
  )
  // @ts-expect-error the function returns a value, so a result is required
  extension.wrap(file => String(file), { message: 'read file' })
})

test('wrap requires fallback options for non-void functions', () => {
  expectTypeOf(extension.wrap((file: string) => file, { result: 'fallback' })).toEqualTypeOf<
    (file: string) => Awaitable<string>
  >()
  expectTypeOf(
    extension.wrap((file: string) => file, {
      resolve: file => `dry:${file}`
    })
  ).toEqualTypeOf<(file: string) => Awaitable<string>>()

  // @ts-expect-error non-void functions need a dry-run fallback result
  extension.wrap((file: string) => file)

  // @ts-expect-error message alone cannot produce a non-void result in dry-run mode
  extension.wrap((file: string) => file, { message: 'write file' })
})
