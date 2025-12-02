/**
 * Test harness: parent of tests/ is the implementation package root (RC6/).
 *
 * Run (after `npm install` and a golden patch with `scripts.build`):
 *   cd RC6 && node --test tests/*.test.mjs
 *
 * Expect all tests to fail until dist/ exists (fail-to-pass). Use --test-concurrency=1
 * if parallel workers cause duplicate `npm run build` contention.
 *
 * Requirements 58–60 (exact Babel plugin lists and compiler-sfc parse internals) and
 * fine-grained fast-glob `dot:false` verification are deferred to RC6/rubrics.md.
 */
import assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const PKG_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let ensuredBuild = false;

/**
 * Runs npm run build once per process so parallel test files share a built dist/.
 * Invoke from beforeEach(), not before(): a failed build must fail each test (hookFailed)
 * for fail-to-pass metrics; a failed before() only cancels children (cancelledByParent).
 */
export function ensureBuilt() {
  if (ensuredBuild) return;
  const r = spawnSync('npm', ['run', 'build'], {
    cwd: PKG_ROOT,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  assert.strictEqual(
    r.status,
    0,
    r.stderr ||
      r.stdout ||
      'npm run build failed: add a golden patch with package.json scripts.build under RC6',
  );
  ensuredBuild = true;
}

export function distPath(...segments) {
  return path.join(PKG_ROOT, 'dist', ...segments);
}

export function readPackageJson() {
  const p = path.join(PKG_ROOT, 'package.json');
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

export function readTsconfigJson() {
  const p = path.join(PKG_ROOT, 'tsconfig.json');
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

export function assertImplementationPresent() {
  const cli = distPath('cli.js');
  const index = distPath('index.js');
  if (!fs.existsSync(cli) || !fs.existsSync(index)) {
    throw new Error(
      'Golden patch not built: expected dist/cli.js and dist/index.js under RC6. Run npm run build in the implementation package.',
    );
  }
}

export function readCliShebangLine() {
  const fd = fs.openSync(distPath('cli.js'), 'r');
  try {
    const buf = Buffer.alloc(32);
    fs.readSync(fd, buf, 0, 32, 0);
    return buf.toString('utf8').split(/\r?\n/)[0];
  } finally {
    fs.closeSync(fd);
  }
}

export function runCli(argv, options = {}) {
  assertImplementationPresent();
  const cli = distPath('cli.js');
  const { env = {}, cwd = PKG_ROOT, input } = options;
  return spawnSync(process.execPath, [cli, ...argv], {
    encoding: 'utf8',
    cwd,
    env: { ...process.env, ...env },
    input: input ?? undefined,
  });
}

export async function loadModuleApi() {
  assertImplementationPresent();
  const href = pathToFileURL(distPath('index.js')).href;
  return import(href);
}

export function mkTempDir(prefix = 'fcgscan-test-') {
  return fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), prefix));
}

export function writeFile(p, content) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content, 'utf8');
}

export function rimraf(p) {
  fs.rmSync(p, { recursive: true, force: true });
}

/** Stable JSON key order per requirements / prompt */
export const TOP_LEVEL_JSON_KEYS = [
  'version',
  'nodes',
  'importEdges',
  'usageEdges',
  'unusedComponentPaths',
  'usageCounts',
  'unresolvedImports',
];

export function assertSortedLexicographicStrings(arr) {
  const copy = [...arr].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (JSON.stringify(arr) !== JSON.stringify(copy)) {
    throw new Error('Array is not sorted lexicographically (Unicode string order)');
  }
}

export function assertSortedUnresolvedImports(rows) {
  const copy = [...rows].sort((a, b) => {
    if (a.file !== b.file) return a.file < b.file ? -1 : 1;
    if (a.specifier !== b.specifier) return a.specifier < b.specifier ? -1 : 1;
    return 0;
  });
  if (JSON.stringify(rows) !== JSON.stringify(copy)) {
    throw new Error('unresolvedImports not sorted by file then specifier');
  }
}
