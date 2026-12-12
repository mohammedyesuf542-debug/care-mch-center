import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const manifest = require.resolve('prisma/package.json')
const entry = resolve(dirname(manifest), require(manifest).bin.prisma)
const projectRoot = fileURLToPath(new URL('../../', import.meta.url))
const config = resolve(projectRoot, 'prisma.config.ts')
// Prisma's SQLite schema engine needs logging enabled on some hosts.
process.env.RUST_LOG ||= 'info'
const result = spawnSync(process.execPath, [entry, ...process.argv.slice(2), '--config', config], {
  cwd: projectRoot,
  stdio: 'inherit'
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
