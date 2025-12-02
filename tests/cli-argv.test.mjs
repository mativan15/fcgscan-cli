import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, beforeEach } from 'node:test';
import {
  ensureBuilt,
  runCli,
  mkTempDir,
  writeFile,
  rimraf,
} from './harness.mjs';

describe('CLI argv and exit codes (requirements 14–19)', () => {
  beforeEach(() => ensureBuilt());

  it('req-14 fcgscan with no arguments prints usage to stderr and exits 1', () => {
    const r = runCli([]);
    assert.strictEqual(r.status, 1);
    assert.match(r.stderr, /\S/);
    assert.strictEqual(r.stdout.trim(), '');
  });

  it('req-15 --root not a directory exits 1 with stderr message', () => {
    const tmp = mkTempDir();
    const filePath = path.join(tmp, 'notadir');
    fs.writeFileSync(filePath, 'x');
    const entries = path.join(tmp, 'entries.txt');
    fs.writeFileSync(entries, 'App.tsx\n');
    const outJ = path.join(tmp, 'out.json');
    const outH = path.join(tmp, 'out.html');
    try {
      const r = runCli([
        '--root',
        filePath,
        '--entries-file',
        entries,
        '--out-json',
        outJ,
        '--out-html',
        outH,
      ]);
      assert.strictEqual(r.status, 1);
      assert.match(r.stderr, /\S/);
    } finally {
      rimraf(tmp);
    }
  });

  it('req-16 entries file missing exits 1 with stderr', () => {
    const tmp = mkTempDir();
    const outJ = path.join(tmp, 'out.json');
    const outH = path.join(tmp, 'out.html');
    const ghost = path.join(tmp, 'nope.txt');
    try {
      const r = runCli([
        '--root',
        tmp,
        '--entries-file',
        ghost,
        '--out-json',
        outJ,
        '--out-html',
        outH,
      ]);
      assert.strictEqual(r.status, 1);
      assert.match(r.stderr, /\S/);
    } finally {
      rimraf(tmp);
    }
  });

  it('req-17 entry path in file does not exist exits 1 with stderr', () => {
    const tmp = mkTempDir();
    const entries = path.join(tmp, 'entries.txt');
    fs.writeFileSync(entries, 'DoesNotExist.tsx\n');
    const outJ = path.join(tmp, 'out.json');
    const outH = path.join(tmp, 'out.html');
    try {
      const r = runCli([
        '--root',
        tmp,
        '--entries-file',
        entries,
        '--out-json',
        outJ,
        '--out-html',
        outH,
      ]);
      assert.strictEqual(r.status, 1);
      assert.match(r.stderr, /\S/);
    } finally {
      rimraf(tmp);
    }
  });

  it('req-18 missing required flags exits 1', () => {
    const tmp = mkTempDir();
    try {
      const r = runCli(['--root', tmp]);
      assert.strictEqual(r.status, 1);
      assert.match(r.stderr, /\S/);
    } finally {
      rimraf(tmp);
    }
  });

  it('req-19 parse error in discovered file exits 2 with stderr', () => {
    const tmp = mkTempDir();
    writeFile(path.join(tmp, 'App.tsx'), 'export default function App() { <<<broken');
    const entries = path.join(tmp, 'entries.txt');
    fs.writeFileSync(entries, 'App.tsx\n');
    const outJ = path.join(tmp, 'out.json');
    const outH = path.join(tmp, 'out.html');
    try {
      const r = runCli([
        '--root',
        tmp,
        '--entries-file',
        entries,
        '--out-json',
        outJ,
        '--out-html',
        outH,
      ]);
      assert.strictEqual(r.status, 2);
      assert.match(r.stderr, /\S/);
    } finally {
      rimraf(tmp);
    }
  });
});
