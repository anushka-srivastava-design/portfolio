// gitleaks wrapper. Requires gitleaks >= 8.19.0 (the `git` / `dir` subcommands).
// Fails closed if gitleaks is missing, too old, or errors.
import { capture, HookError, run, step } from './run.mjs'

export const MIN_GITLEAKS_VERSION = '8.19.0'

/** Flags shared by every scan. */
const COMMON_FLAGS = [
  '--config',
  '.gitleaks.toml',
  '--no-banner',
  '--redact',
  // Print each finding (file, line, rule) with the secret itself redacted.
  '--verbose',
  // Inline "gitleaks:allow" comments must not be able to silence a finding.
  '--ignore-gitleaks-allow',
  '--exit-code',
  '1',
]

/**
 * @param {string} a
 * @param {string} b
 * @returns {number} negative if a < b, 0 if equal, positive if a > b
 */
export function compareVersions(a, b) {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

/** Throws unless a compatible gitleaks binary is available. */
export function ensureGitleaks() {
  let output
  try {
    output = capture('gitleaks', ['version']).stdout.trim()
  } catch {
    throw new HookError(
      'gitleaks is not installed (or not on PATH). Secret scanning is required.\n' +
        '  macOS:   brew install gitleaks\n' +
        '  Windows: winget install --id Gitleaks.Gitleaks\n' +
        '  Other:   https://github.com/gitleaks/gitleaks/releases',
    )
  }
  const version = /(\d+\.\d+\.\d+)/.exec(output)?.[1]
  if (!version || compareVersions(version, MIN_GITLEAKS_VERSION) < 0) {
    throw new HookError(
      `gitleaks ${MIN_GITLEAKS_VERSION}+ is required (found "${output}"). Please upgrade it.`,
    )
  }
}

/**
 * @param {string} label
 * @param {readonly string[]} args
 */
function scan(label, args) {
  step(label)
  const status = run('gitleaks', [...args, ...COMMON_FLAGS])
  if (status === 1) {
    throw new HookError(
      `gitleaks found possible secrets (${label}). See the report above.\n` +
        '  Remove the secret. If it was ever real, revoke/rotate it first.\n' +
        '  This project has no backend: secrets must never be in the code or VITE_* vars.',
    )
  }
  if (status !== 0) {
    throw new HookError(`gitleaks failed to run (${label}), exit ${String(status)}.`)
  }
}

export function scanStaged() {
  scan('gitleaks: staged changes', ['git', '--staged', '.'])
}

/** @param {string} logOpts e.g. "abc123..def456" or "def456 --not --remotes=origin" */
export function scanCommits(logOpts) {
  scan(`gitleaks: commits (${logOpts})`, ['git', `--log-opts=${logOpts}`, '.'])
}

export function scanHistory() {
  scan('gitleaks: full git history (all refs)', ['git', '--log-opts=--all', '.'])
}

/** @param {string} dir */
export function scanDirectory(dir) {
  scan(`gitleaks: directory ${dir}`, ['dir', dir])
}
