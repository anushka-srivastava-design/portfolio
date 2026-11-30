// Shared helpers for the Git hook scripts. Cross-platform (macOS, Linux, Windows Git Bash).
// Every helper FAILS CLOSED: a missing tool or unexpected error stops the hook.
import { spawnSync } from 'node:child_process'

const isWindows = process.platform === 'win32'

/** Thrown to stop a hook with a clear message and a non-zero exit code. */
export class HookError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message)
    this.name = 'HookError'
  }
}

/**
 * Runs a command, streaming its output. Throws if it can't be started.
 * @param {string} command
 * @param {readonly string[]} args
 * @param {{ shell?: boolean }} [options]
 * @returns {number} the exit status
 */
export function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', shell: options.shell ?? false })
  if (result.error) {
    throw new HookError(
      `Could not run "${command}": ${result.error.message}\n` +
        `  Is ${command} installed and on PATH? This check fails closed and will not be skipped.`,
    )
  }
  if (result.status === null) {
    throw new HookError(`"${command}" was terminated by signal ${String(result.signal)}.`)
  }
  return result.status
}

/**
 * Runs a command and returns trimmed stdout. Throws on start failure or non-zero exit.
 * @param {string} command
 * @param {readonly string[]} args
 * @param {{ allowFailure?: boolean, encoding?: 'utf8' | 'buffer' }} [options]
 * @returns {{ status: number, stdout: string, stderr: string }}
 */
export function capture(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (result.error) {
    throw new HookError(
      `Could not run "${command}": ${result.error.message}\n` +
        `  Is ${command} installed and on PATH? This check fails closed and will not be skipped.`,
    )
  }
  const status = result.status ?? 1
  if (status !== 0 && !options.allowFailure) {
    throw new HookError(
      `"${command} ${args.join(' ')}" failed (exit ${String(status)}):\n${result.stderr.trim()}`,
    )
  }
  return { status, stdout: result.stdout, stderr: result.stderr }
}

/**
 * Runs an npm script and throws if it fails.
 * @param {string} script
 */
export function npmRun(script) {
  step(`npm run ${script}`)
  // On Windows npm is npm.cmd, which needs a shell.
  const status = run('npm', ['run', '--silent', script], { shell: isWindows })
  if (status !== 0) throw new HookError(`"npm run ${script}" failed (exit ${String(status)}).`)
}

/** @param {string} label */
export function step(label) {
  console.log(`\n▶ ${label}`)
}

/**
 * Runs a hook's main function: prints HookErrors cleanly, exits 1 on any failure.
 * @param {() => void | Promise<void>} main
 */
export async function runHook(main) {
  try {
    await main()
  } catch (error) {
    if (error instanceof HookError) {
      console.error(`\n✖ ${error.message}\n`)
    } else {
      console.error('\n✖ Unexpected error in hook script (failing closed):\n', error)
    }
    process.exit(1)
  }
}
