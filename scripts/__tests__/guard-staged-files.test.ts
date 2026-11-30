import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  checkStagedFiles,
  findRealLookingEnvValues,
  MAX_FILE_SIZE_BYTES,
} from '../guard-staged-files.mjs'

// Secret-looking fixtures are assembled at runtime so this file itself
// never contains a literal that the secret scanners would (rightly) flag.
const fakeNpmToken = ['npm', '_', 'Q7vK2mX9pL4rT8wN3bY6cZ1dF5gH0jS2aE7u'].join('')
const realLookingValue = ['sk', 'live', '9fK2mQ7xL4pR8tW3nB6vC1zD5'].join('_')

function file(path: string, opts: { size?: number; content?: string } = {}) {
  return { path, size: opts.size ?? 10, readContent: () => opts.content ?? '' }
}

function blockedPaths(files: ReturnType<typeof file>[]) {
  return checkStagedFiles(files).map((v) => v.path)
}

describe('guard-staged-files: checkStagedFiles', () => {
  it('allows ordinary source files', () => {
    expect(
      checkStagedFiles([
        file('src/main.tsx'),
        file('src/assets/images/hero.webp', { size: 300_000 }),
        file('README.md'),
        file('.env.example', { content: 'VITE_SITE_URL=\n' }),
        file('.npmrc', { content: 'engine-strict=true\nsave-exact=true\n' }),
      ]),
    ).toEqual([])
  })

  it.each(['.env', '.env.local', '.env.production', 'config/.env.staging', '.envrc'])(
    'blocks environment file %s',
    (path) => {
      expect(blockedPaths([file(path)])).toEqual([path])
    },
  )

  it.each([
    'server.pem',
    'tls/server.key',
    'cert.crt',
    'cert.p12',
    'cert.pfx',
    'android.jks',
    'release.keystore',
    'putty.ppk',
    'id_rsa',
    'id_rsa.pub',
    '.ssh/id_ed25519',
    'id_ecdsa',
  ])('blocks key/certificate %s', (path) => {
    expect(blockedPaths([file(path)])).toEqual([path])
  })

  it.each([
    'credentials.json',
    'config/credentials-prod.json',
    'service-account.json',
    'service-account-ci.json',
    'client_secret_123.json',
    '.netrc',
    'api.secret',
    'secrets/token.txt',
  ])('blocks credential file %s', (path) => {
    expect(blockedPaths([file(path)])).toEqual([path])
  })

  it.each([
    'design.psd',
    'logo.ai',
    'ui.sketch',
    'ui.fig',
    'ui.xd',
    'book.indd',
    'art.afdesign',
    'photo.afphoto',
    'pub.afpub',
    'Hero.PSD',
  ])('blocks design source file %s', (path) => {
    expect(blockedPaths([file(path)])).toEqual([path])
  })

  it('blocks files over the size limit and allows files at the limit', () => {
    expect(MAX_FILE_SIZE_BYTES).toBe(5 * 1024 * 1024)
    const violations = checkStagedFiles([
      file('big.png', { size: MAX_FILE_SIZE_BYTES + 1 }),
      file('ok.png', { size: MAX_FILE_SIZE_BYTES }),
    ])
    expect(violations.map((v) => v.path)).toEqual(['big.png'])
    expect(violations[0]?.reason).toMatch(/over the 5 MB limit/)
  })

  it.each([
    `//registry.npmjs.org/:_authToken=${fakeNpmToken}`,
    '//registry.npmjs.org/:_authToken=${NPM_TOKEN}',
    '_auth=dXNlcjpwYXNz',
    '//npm.example.com/:_password=c2VjcmV0',
    `# stray token ${fakeNpmToken}`,
  ])('blocks an .npmrc containing auth: %s', (line) => {
    expect(blockedPaths([file('.npmrc', { content: `engine-strict=true\n${line}\n` })])).toEqual([
      '.npmrc',
    ])
  })

  it('blocks an .env.example with a real-looking value and names the variable', () => {
    const violations = checkStagedFiles([
      file('.env.example', { content: `VITE_SITE_URL=\nVITE_API_KEY=${realLookingValue}\n` }),
    ])
    expect(violations).toHaveLength(1)
    expect(violations[0]?.reason).toContain('VITE_API_KEY')
    expect(violations[0]?.reason).not.toContain('VITE_SITE_URL')
  })

  it('reports every problem in one run with a fix for each', () => {
    const violations = checkStagedFiles([file('.env'), file('a.psd'), file('src/ok.ts')])
    expect(violations.map((v) => v.path)).toEqual(['.env', 'a.psd'])
    for (const v of violations) expect(v.fix.length).toBeGreaterThan(10)
  })

  it('normalises Windows path separators', () => {
    expect(blockedPaths([file('config\\.env.local')])).toEqual(['config/.env.local'])
  })
})

describe('guard-staged-files: findRealLookingEnvValues', () => {
  it.each([
    'KEY=',
    'KEY=""',
    "KEY=''",
    'KEY=<your-key>',
    'KEY=your_key_here',
    'KEY=changeme',
    'KEY=placeholder',
    'KEY=xxxx',
    'KEY=...',
    'KEY=${FROM_SHELL}',
    'KEY=https://example.com',
    'KEY=http://localhost:5173',
    'export KEY=',
    'KEY= # comment',
    '# KEY=commented-out-real-value',
  ])('accepts placeholder line %s', (line) => {
    expect(findRealLookingEnvValues(line)).toEqual([])
  })

  it.each([
    ['KEY', `KEY=${realLookingValue}`],
    ['KEY', 'KEY="quoted-real-value-123"'],
    ['KEY', 'KEY=https://api.mycompany.io/v1'],
    ['KEY', 'KEY=true'],
  ])('flags %s in %s', (name, line) => {
    expect(findRealLookingEnvValues(line)).toEqual([name])
  })

  it('flags lines that are not KEY=VALUE', () => {
    expect(findRealLookingEnvValues('this is not valid')).toHaveLength(1)
  })
})

describe('guard-staged-files: CLI against a real Git index', () => {
  const script = resolve(import.meta.dirname, '../guard-staged-files.mjs')
  let repo: string | undefined

  afterEach(() => {
    if (repo) rmSync(repo, { recursive: true, force: true })
    repo = undefined
  })

  function makeRepo() {
    repo = mkdtempSync(join(tmpdir(), 'guard-test-'))
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo })
    return repo
  }

  function runGuard(cwd: string) {
    return spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' })
  }

  it('passes when only safe files are staged', () => {
    const dir = makeRepo()
    writeFileSync(join(dir, 'index.ts'), 'export const a = 1\n')
    execFileSync('git', ['add', '.'], { cwd: dir })
    const result = runGuard(dir)
    expect(result.status).toBe(0)
  })

  it('blocks force-added .env, a .psd and a 6 MB file, checking the staged blobs', () => {
    const dir = makeRepo()
    writeFileSync(join(dir, '.gitignore'), '.env\n')
    writeFileSync(join(dir, '.env'), 'VITE_X=1\n')
    writeFileSync(join(dir, 'mock.psd'), 'psd')
    writeFileSync(join(dir, 'video.bin'), Buffer.alloc(6 * 1024 * 1024))
    execFileSync('git', ['add', '-f', '.env', 'mock.psd', 'video.bin'], { cwd: dir })
    const result = runGuard(dir)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('Commit blocked: 3 problem(s)')
    expect(result.stderr).toContain('.env')
    expect(result.stderr).toContain('mock.psd')
    expect(result.stderr).toContain('video.bin')
  })

  it('checks the staged content of .env.example, not the working tree', () => {
    const dir = makeRepo()
    writeFileSync(join(dir, '.env.example'), `VITE_KEY=${realLookingValue}\n`)
    execFileSync('git', ['add', '.env.example'], { cwd: dir })
    writeFileSync(join(dir, '.env.example'), 'VITE_KEY=\n') // fixed on disk but not staged
    const result = runGuard(dir)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('VITE_KEY')
  })

  it('--tracked mode catches forbidden files that were committed with hooks bypassed', () => {
    const dir = makeRepo()
    writeFileSync(join(dir, 'ok.ts'), 'export {}\n')
    writeFileSync(join(dir, 'leak.pem'), 'not really a key')
    execFileSync('git', ['add', '.'], { cwd: dir })
    execFileSync(
      'git',
      ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-q', '-m', 't'],
      { cwd: dir },
    )
    const result = spawnSync(process.execPath, [script, '--tracked'], {
      cwd: dir,
      encoding: 'utf8',
    })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('leak.pem')
    expect(result.stderr).toContain('already COMMITTED')
  })

  it('rejects unknown options (fails closed)', () => {
    const dir = makeRepo()
    const result = spawnSync(process.execPath, [script, '--bogus'], { cwd: dir, encoding: 'utf8' })
    expect(result.status).toBe(1)
  })

  it('fails closed outside a Git repository', () => {
    const dir = mkdtempSync(join(tmpdir(), 'guard-nogit-'))
    repo = dir
    const result = runGuard(dir)
    expect(result.status).toBe(1)
  })
})
