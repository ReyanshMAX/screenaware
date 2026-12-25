import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { migrate } from '../src/main/migrate.ts'

test('old data moves once and never overwrites new data', () => {
  const a = mkdtempSync(join(tmpdir(), 'wr-old-')), b = join(mkdtempSync(join(tmpdir(), 'wr-new-')), 'screenaware')
  assert.equal(migrate(a, b), false)
  writeFileSync(join(a, 'workreceipt.sqlite'), 'db'); writeFileSync(join(a, 'settings.json'), '{}')
  assert.equal(migrate(a, b), true)
  assert.equal(readFileSync(join(b, 'screenaware.sqlite'), 'utf8'), 'db')
  assert.ok(existsSync(join(b, 'settings.json')) && !existsSync(a))
  const c = mkdtempSync(join(tmpdir(), 'wr-old-')); writeFileSync(join(c, 'workreceipt.sqlite'), 'other')
  assert.equal(migrate(c, b), false)
  assert.equal(readFileSync(join(b, 'screenaware.sqlite'), 'utf8'), 'db')
})
