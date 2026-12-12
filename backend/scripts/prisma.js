import '../src/config.js'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const require = createRequire(import.meta.url)
const manifest = require.resolve('prisma/package.json')
const entry = resolve(dirname(manifest), require(manifest).bin.prisma)
// Prisma's SQLite schema engine needs logging enabled on some hosts.
process.env.RUST_LOG ||= 'info'
const result = spawnSync(process.execPath, [entry, ...process.argv.slice(2), '--config', 'prisma7.config.ts'], {
  stdio: 'inherit'
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1

