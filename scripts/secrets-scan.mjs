#!/usr/bin/env node
// Secret scanning entry point (fails closed if a scanner is missing or errors).
//
//   node scripts/secrets-scan.mjs            working tree: gitleaks dir + secretlint
//   node scripts/secrets-scan.mjs --staged   staged changes: gitleaks (used by pre-commit)
//   node scripts/secrets-scan.mjs --history  full Git history, all refs: gitleaks
//   node scripts/secrets-scan.mjs --dist     built output in dist/: gitleaks (CI)
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { ensureGitleaks, scanDirectory, scanHistory, scanStaged } from './lib/gitleaks.mjs'
import { HookError, run, runHook, step } from './lib/run.mjs'

/** Resolves the secretlint CLI from node_modules so it runs the same way on every OS. */
function secretlintBin() {
  const require = createRequire(import.meta.url)
  const pkgPath = require.resolve('secretlint/package.json')
  /** @type {unknown} */
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  const bin =
    typeof pkg === 'object' && pkg !== null && 'bin' in pkg && typeof pkg.bin === 'string'
      ? pkg.bin
      : undefined
  if (!bin) throw new HookError('Could not find the secretlint CLI. Run "npm ci".')
  return join(dirname(pkgPath), bin)
}

function scanWithSecretlint() {
  step('secretlint: working tree (respects .gitignore)')
  const status = run(process.execPath, [secretlintBin(), '**/*'])
  if (status !== 0) {
    throw new HookError('secretlint found possible secrets (or failed). See the report above.')
  }
}

function main() {
  const mode = process.argv[2] ?? '--working-tree'
  ensureGitleaks()
  switch (mode) {
    case '--working-tree':
      scanDirectory('.')
      scanWithSecretlint()
      break
    case '--staged':
      scanStaged()
      break
    case '--history':
      scanHistory()
      break
    case '--dist':
      scanDirectory('dist')
      break
    default:
      throw new HookError(`Unknown option "${mode}". Use --staged, --history, --dist or no option.`)
  }
  console.log('\n✔ No secrets found.\n')
}

await runHook(main)
