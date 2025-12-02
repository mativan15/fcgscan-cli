import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, beforeEach } from 'node:test';
import {
  ensureBuilt,
  loadModuleApi,
  mkTempDir,
  writeFile,
  rimraf,
  TOP_LEVEL_JSON_KEYS,
} from './harness.mjs';

describe('programmatic API (requirements 21–26, 69)', () => {
  beforeEach(() => ensureBuilt());

  it('req-21-25 exports runScan and writeScanArtifacts as functions', async () => {
    const m = await loadModuleApi();
    assert.strictEqual(typeof m.runScan, 'function');
    assert.strictEqual(typeof m.writeScanArtifacts, 'function');
  });

  it('req-22 runScan throws FCGSCAN_INVALID_INPUT when entries file missing', async () => {
    const m = await loadModuleApi();
    const tmp = mkTempDir();
    try {
      await assert.rejects(
        () =>
          m.runScan({
            root: path.resolve(tmp),
            entriesFile: path.join(tmp, 'ghost.txt'),
          }),
        (err) => err instanceof Error && err.message.startsWith('FCGSCAN_INVALID_INPUT'),
      );
    } finally {
      rimraf(tmp);
    }
  });

  it('req-23 runScan throws FCGSCAN_INVALID_INPUT when entry path missing', async () => {
    const m = await loadModuleApi();
    const tmp = mkTempDir();
    const entries = path.join(tmp, 'e.txt');
    fs.writeFileSync(entries, 'Nope.tsx\n');
    try {
      await assert.rejects(
        () =>
          m.runScan({
            root: path.resolve(tmp),
            entriesFile: entries,
          }),
        (err) => err instanceof Error && err.message.startsWith('FCGSCAN_INVALID_INPUT'),
      );
    } finally {
      rimraf(tmp);
    }
  });

  it('req-24 runScan throws FCGSCAN_PARSE when source fails parse', async () => {
    const m = await loadModuleApi();
    const tmp = mkTempDir();
    writeFile(path.join(tmp, 'App.tsx'), '<<<');
    const entries = path.join(tmp, 'e.txt');
    fs.writeFileSync(entries, 'App.tsx\n');
    try {
      await assert.rejects(
        () =>
          m.runScan({
            root: path.resolve(tmp),
            entriesFile: entries,
          }),
        (err) => err instanceof Error && err.message.startsWith('FCGSCAN_PARSE'),
      );
    } finally {
      rimraf(tmp);
    }
  });

  it('req-26 ScanResult fields present on successful runScan', async () => {
    const m = await loadModuleApi();
    const tmp = mkTempDir();
    writeFile(
      path.join(tmp, 'App.tsx'),
      `export default function App() { return null; }\n`,
    );
    const entries = path.join(tmp, 'e.txt');
    fs.writeFileSync(entries, 'App.tsx\n');
    try {
      const result = await m.runScan({
        root: path.resolve(tmp),
        entriesFile: entries,
      });
      for (const k of TOP_LEVEL_JSON_KEYS) {
        assert.ok(k in result, `missing field ${k}`);
      }
      assert.strictEqual(result.version, 1);
    } finally {
      rimraf(tmp);
    }
  });

  it('req-69 runScan output matches writeScanArtifacts JSON', async () => {
    const m = await loadModuleApi();
    const tmp = mkTempDir();
    writeFile(
      path.join(tmp, 'App.tsx'),
      `export default function App() { return null; }\n`,
    );
    const entries = path.join(tmp, 'e.txt');
    fs.writeFileSync(entries, 'App.tsx\n');
    const outJ = path.join(tmp, 'w.json');
    const outH = path.join(tmp, 'w.html');
    try {
      const result = await m.runScan({
        root: path.resolve(tmp),
        entriesFile: entries,
      });
      await m.writeScanArtifacts(result, outJ, outH);
      const disk = JSON.parse(fs.readFileSync(outJ, 'utf8'));
      assert.deepStrictEqual(disk, result);
    } finally {
      rimraf(tmp);
    }
  });
});
