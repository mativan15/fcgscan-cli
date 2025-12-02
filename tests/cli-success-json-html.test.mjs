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
  TOP_LEVEL_JSON_KEYS,
  assertSortedLexicographicStrings,
  assertSortedUnresolvedImports,
} from './harness.mjs';

function extractPreSummary(html) {
  const i = html.indexOf('id="fcgscan-summary"');
  assert.ok(i >= 0, 'fcgscan-summary pre missing');
  const gt = html.indexOf('>', i);
  const end = html.indexOf('</pre>', gt);
  assert.ok(end > gt);
  return html.slice(gt + 1, end).trim();
}

function tableRowsTwoCells(html, tableId) {
  const re = new RegExp(
    `<table[^>]*id="${tableId}"[^>]*>([\\s\\S]*?)</table>`,
    'i',
  );
  const m = html.match(re);
  assert.ok(m, `table#${tableId} missing`);
  const rows = [];
  const trIt = m[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi);
  for (const tr of trIt) {
    const cells = [...tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((x) =>
      x[1].replace(/\s+/g, ' ').trim(),
    );
    if (cells.length >= 2) rows.push(cells);
  }
  return rows;
}

function tableRowsOneCell(html, tableId) {
  const re = new RegExp(
    `<table[^>]*id="${tableId}"[^>]*>([\\s\\S]*?)</table>`,
    'i',
  );
  const m = html.match(re);
  assert.ok(m, `table#${tableId} missing`);
  const rows = [];
  const trIt = m[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi);
  for (const tr of trIt) {
    const cells = [...tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((x) =>
      x[1].replace(/\s+/g, ' ').trim(),
    );
    if (cells.length >= 1) rows.push(cells[0]);
  }
  return rows;
}

describe('CLI success path JSON HTML and hooks (requirements 20, 62–68, 65–66)', () => {
  beforeEach(() => ensureBuilt());

  function writeStandardFixture(root) {
    writeFile(
      path.join(root, 'App.tsx'),
      `import Used from './Used';
import Orphan from './Orphan';
export default function App() { return <Used />; }
`,
    );
    writeFile(
      path.join(root, 'Used.tsx'),
      `export default function Used() { return null; }
`,
    );
    writeFile(
      path.join(root, 'Orphan.tsx'),
      `export default function Orphan() { return null; }
`,
    );
    writeFile(
      path.join(root, 'Plain.tsx'),
      `export const n = 1;
`,
    );
    writeFile(
      path.join(root, 'Page.vue'),
      `<template><Widget /></template>
<script lang="ts">
import Widget from './Widget.vue';
export default {};
</script>
`,
    );
    writeFile(
      path.join(root, 'Widget.vue'),
      `<template><span /></template>
<script>
export default { name: 'Widget' };
</script>
`,
    );
    writeFile(path.join(root, 'not-scanned.ts'), `export const ghost = 1;\n`);
    const entries = path.join(root, 'entries.txt');
    fs.writeFileSync(
      entries,
      `\n# start\n\nApp.tsx\n`,
    );
    return entries;
  }

  it('req-20 successful scan exits 0 and writes JSON and HTML', () => {
    const tmp = mkTempDir();
    const entries = writeStandardFixture(tmp);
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
      assert.strictEqual(r.status, 0, r.stderr);
      assert.ok(fs.existsSync(outJ));
      assert.ok(fs.existsSync(outH));
    } finally {
      rimraf(tmp);
    }
  });

  it('req-27-28-36-40-61 JSON shape key order and node fields', () => {
    const tmp = mkTempDir();
    const entries = writeStandardFixture(tmp);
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
      assert.strictEqual(r.status, 0, r.stderr);
      const raw = fs.readFileSync(outJ, 'utf8');
      const data = JSON.parse(raw);
      assert.deepStrictEqual(Object.keys(data), TOP_LEVEL_JSON_KEYS);
      assert.strictEqual(data.version, 1);
      for (const n of data.nodes) {
        assert.strictEqual(typeof n.path, 'string');
        assert.ok(n.kind === 'component' || n.kind === 'module');
        assert.strictEqual(typeof n.framework, 'string');
        assert.strictEqual(typeof n.reachableFromEntries, 'boolean');
      }
      for (const e of data.importEdges) {
        assert.strictEqual(typeof e.from, 'string');
        assert.strictEqual(typeof e.to, 'string');
      }
      for (const e of data.usageEdges) {
        assert.strictEqual(typeof e.from, 'string');
        assert.strictEqual(typeof e.to, 'string');
        assert.strictEqual(typeof e.symbol, 'string');
      }
      assertSortedLexicographicStrings(data.unusedComponentPaths);
      assert.strictEqual(typeof data.usageCounts, 'object');
      assert.ok(Array.isArray(data.unresolvedImports));
      assertSortedUnresolvedImports(data.unresolvedImports);
    } finally {
      rimraf(tmp);
    }
  });

  it('req-62-63-64 HTML tables and summary structure', () => {
    const tmp = mkTempDir();
    const entries = writeStandardFixture(tmp);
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
      assert.strictEqual(r.status, 0, r.stderr);
      const html = fs.readFileSync(outH, 'utf8');
      const data = JSON.parse(fs.readFileSync(outJ, 'utf8'));
      const compRows = tableRowsTwoCells(html, 'fcgscan-components');
      assert.ok(compRows.length > 0);
      const paths = compRows.map((r) => r[0]).sort();
      const expectedPaths = Object.keys(data.usageCounts).sort();
      assert.deepStrictEqual(paths, expectedPaths);
      for (const [p, c] of compRows) {
        assert.strictEqual(String(data.usageCounts[p]), c);
      }
      const unusedRows = tableRowsOneCell(html, 'fcgscan-unused');
      assert.deepStrictEqual(unusedRows, data.unusedComponentPaths);
      const summary = extractPreSummary(html);
      const lines = summary.split('\n');
      assert.strictEqual(lines.length, 4);
      assert.match(lines[0], /^components=\d+$/);
      assert.match(lines[1], /^unused=\d+$/);
      assert.match(lines[2], /^importEdges=\d+$/);
      assert.match(lines[3], /^usageEdges=\d+$/);
    } finally {
      rimraf(tmp);
    }
  });

  it('req-65 FCGSCAN_JSON_STDOUT=1 prints ScanResult JSON to stdout on success', () => {
    const tmp = mkTempDir();
    const entries = writeStandardFixture(tmp);
    const outJ = path.join(tmp, 'out.json');
    const outH = path.join(tmp, 'out.html');
    try {
      const r = runCli(
        ['--root', tmp, '--entries-file', entries, '--out-json', outJ, '--out-html', outH],
        { env: { FCGSCAN_JSON_STDOUT: '1' } },
      );
      assert.strictEqual(r.status, 0, r.stderr);
      assert.ok(r.stdout.trim().length > 0);
      const fromStdout = JSON.parse(r.stdout.trim());
      const fromFile = JSON.parse(fs.readFileSync(outJ, 'utf8'));
      assert.deepStrictEqual(fromStdout, fromFile);
    } finally {
      rimraf(tmp);
    }
  });

  it('req-66 unset FCGSCAN_JSON_STDOUT leaves stdout empty on success', () => {
    const tmp = mkTempDir();
    const entries = writeStandardFixture(tmp);
    const outJ = path.join(tmp, 'out.json');
    const outH = path.join(tmp, 'out.html');
    const env = { ...process.env };
    delete env.FCGSCAN_JSON_STDOUT;
    try {
      const r = runCli(
        ['--root', tmp, '--entries-file', entries, '--out-json', outJ, '--out-html', outH],
        { env },
      );
      assert.strictEqual(r.status, 0, r.stderr);
      assert.strictEqual(r.stdout.trim(), '');
    } finally {
      rimraf(tmp);
    }
  });

  it('req-67-68 failed CLI does not clobber existing output files', () => {
    const tmp = mkTempDir();
    const entries = path.join(tmp, 'entries.txt');
    fs.writeFileSync(entries, 'Missing.tsx\n');
    const outJ = path.join(tmp, 'out.json');
    const outH = path.join(tmp, 'out.html');
    fs.writeFileSync(outJ, 'STALE_JSON');
    fs.writeFileSync(outH, 'STALE_HTML');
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
      assert.strictEqual(fs.readFileSync(outJ, 'utf8'), 'STALE_JSON');
      assert.strictEqual(fs.readFileSync(outH, 'utf8'), 'STALE_HTML');
    } finally {
      rimraf(tmp);
    }
  });

  it('req-68 parse failure does not write new output files', () => {
    const tmp = mkTempDir();
    writeFile(path.join(tmp, 'App.tsx'), 'broken {{{');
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
      assert.ok(!fs.existsSync(outJ));
      assert.ok(!fs.existsSync(outH));
    } finally {
      rimraf(tmp);
    }
  });
});
