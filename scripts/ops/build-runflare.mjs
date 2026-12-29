// Builds the site into a self-contained folder that Runflare can deploy as a Docker app:
//
//   node scripts/ops/build-runflare.mjs        (writes ../momentum-runflare)
//   cd ../momentum-runflare; runflare deploy
//
// The public Supabase URL and publishable key come from .env.production.local or the environment.
// The site is built here, so nothing is installed or compiled on Runflare.
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'
import { loadEnv } from 'vite'

const root = fileURLToPath(new URL('../../', import.meta.url))
const target = resolve(root, '../momentum-runflare')
const env = loadEnv('production', root, 'VITE_')
if (!env.VITE_SUPABASE_URL || !(env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY)) {
  throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.production.local.')
}

const node = (...args) => execFileSync(process.execPath, args, { cwd: root, stdio: 'inherit' })
node('node_modules/typescript/bin/tsc', '-b')
// Only this script's own output is replaced; the CLI may keep its own files next to it.
rmSync(join(target, 'site'), { recursive: true, force: true })
mkdirSync(target, { recursive: true })
node('node_modules/vite/bin/vite.js', 'build', '--outDir', join(target, 'site'), '--emptyOutDir')

for (const file of ['server.mjs', 'start.mjs', 'Dockerfile']) cpSync(join(root, 'deploy/runflare', file), join(target, file))
cpSync(join(root, 'workers/ops.ts'), join(target, 'ops.ts'))
writeFileSync(join(target, 'package.json'), `${JSON.stringify({ name: 'momentum-site', private: true, type: 'module' }, null, 2)}\n`)

let count = 0
for (const entry of readdirSync(join(target, 'site'), { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !['.html', '.js', '.css', '.json', '.svg', '.webmanifest'].includes(extname(entry.name))) continue
  const file = join(entry.parentPath, entry.name)
  const data = readFileSync(file)
  if (data.length < 1024) continue
  writeFileSync(`${file}.br`, brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_SIZE_HINT]: data.length } }))
  writeFileSync(`${file}.gz`, gzipSync(data, { level: 9 }))
  count += 1
}
if (!existsSync(join(target, 'site/_headers'))) throw new Error('The build has no _headers file.')
console.log(`Ready in ${target} (${count} files compressed).`)
