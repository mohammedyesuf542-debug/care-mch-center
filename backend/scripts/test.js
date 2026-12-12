import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'care-mch-test-'))
try {
  const child = spawnSync(process.execPath, ['--test', 'test/api.test.js'], {
    env: { ...process.env, CARE_TEST_DB: join(dir, 'qa.db') }, stdio: 'inherit'
  })
  if (child.error) throw child.error
  process.exitCode = child.status ?? 1
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
}
