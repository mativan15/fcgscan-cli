import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, beforeEach } from 'node:test';
import { ensureBuilt, runCli, mkTempDir, writeFile, rimraf } from './harness.mjs';

describe('scan classification graph and usage (requirements 29–35, 37, 39, 41–47, 53–57, 45)', () => {
  beforeEach(() => ensureBuilt());

  function runScanOn(root, entriesRel = 'entries.txt') {
    const entries = path.join(root, entriesRel);
    const outJ = path.join(root, 'out.json');
    const outH = path.join(root, 'out.html');
    const r = runCli([
      '--root',
      root,
      '--entries-file',
      entries,
      '--out-json',
      outJ,
      '--out-html',
      outH,
    ]);
    assert.strictEqual(r.status, 0, r.stderr);
    return JSON.parse(fs.readFileSync(outJ, 'utf8'));
  }

  it('req-29-30-34 vue and tsx component nodes and frameworks', () => {
    const tmp = mkTempDir();
    writeFile(
      path.join(tmp, 'App.tsx'),
      `import Used from './Used';
export default function App() { return <Used />; }
`,
    );
    writeFile(
      path.join(tmp, 'Used.tsx'),
      `export default function Used() { return null; }
`,
    );
    writeFile(
      path.join(tmp, 'Card.vue'),
      `<template><div /></template><script>export default {}</script>`,
    );
    fs.writeFileSync(path.join(tmp, 'entries.txt'), 'App.tsx\n');
    try {
      const data = runScanOn(tmp);
      const byPath = Object.fromEntries(data.nodes.map((n) => [n.path, n]));
      const app = Object.values(byPath).find((n) => n.path.endsWith(`${path.sep}App.tsx`));
      const used = Object.values(byPath).find((n) => n.path.endsWith(`${path.sep}Used.tsx`));
      const card = Object.values(byPath).find((n) => n.path.endsWith(`${path.sep}Card.vue`));
      assert.ok(app);
      assert.strictEqual(app.kind, 'component');
      assert.strictEqual(app.framework, 'react');
      assert.ok(used);
      assert.strictEqual(used.kind, 'component');
      assert.strictEqual(used.framework, 'react');
      assert.ok(card);
      assert.strictEqual(card.kind, 'component');
      assert.strictEqual(card.framework, 'vue');
    } finally {
      rimraf(tmp);
    }
  });

  it('req-31 jsx default export component classification', () => {
    const tmp = mkTempDir();
    writeFile(
      path.join(tmp, 'App.jsx'),
      `import Box from './Box';
export default function App() { return <Box />; }
`,
    );
    writeFile(
      path.join(tmp, 'Box.jsx'),
      `export default function Box() { return null; }
`,
    );
    fs.writeFileSync(path.join(tmp, 'entries.txt'), 'App.jsx\n');
    try {
      const data = runScanOn(tmp);
      const box = data.nodes.find((n) => n.path.endsWith(`${path.sep}Box.jsx`));
      assert.ok(box);
      assert.strictEqual(box.kind, 'component');
      assert.strictEqual(box.framework, 'react');
    } finally {
      rimraf(tmp);
    }
  });

  it('req-32 named export function PascalCase is component', () => {
    const tmp = mkTempDir();
    writeFile(
      path.join(tmp, 'App.tsx'),
      `import { Panel } from './Panel';
export default function App() { return <Panel />; }
`,
    );
    writeFile(
      path.join(tmp, 'Panel.tsx'),
      `export function Panel() { return null; }
`,
    );
    fs.writeFileSync(path.join(tmp, 'entries.txt'), 'App.tsx\n');
    try {
      const data = runScanOn(tmp);
      const panel = data.nodes.find((n) => n.path.endsWith(`${path.sep}Panel.tsx`));
      assert.ok(panel);
      assert.strictEqual(panel.kind, 'component');
    } finally {
      rimraf(tmp);
    }
  });

  it('req-33 Plain module file is kind module', () => {
    const tmp = mkTempDir();
    writeFile(
      path.join(tmp, 'App.tsx'),
      `import './util';
export default function App() { return null; }
`,
    );
    writeFile(path.join(tmp, 'util.tsx'), `export const x = 1;\n`);
    fs.writeFileSync(path.join(tmp, 'entries.txt'), 'App.tsx\n');
    try {
      const data = runScanOn(tmp);
      const util = data.nodes.find((n) => n.path.endsWith(`${path.sep}util.tsx`));
      assert.ok(util);
      assert.strictEqual(util.kind, 'module');
    } finally {
      rimraf(tmp);
    }
  });

  it('req-35 vue framework on vue files', () => {
    const tmp = mkTempDir();
    writeFile(
      path.join(tmp, 'Root.vue'),
      `<template><div /></template><script setup>const x = 1;</script>`,
    );
    fs.writeFileSync(path.join(tmp, 'entries.txt'), 'Root.vue\n');
    try {
      const data = runScanOn(tmp);
      const root = data.nodes.find((n) => n.path.endsWith(`${path.sep}Root.vue`));
      assert.ok(root);
      assert.strictEqual(root.framework, 'vue');
    } finally {
      rimraf(tmp);
    }
  });

  it('req-37 usageEdges connect importer to resolved component file', () => {
    const tmp = mkTempDir();
    writeFile(
      path.join(tmp, 'App.tsx'),
      `import Used from './Used';
export default function App() { return <Used />; }
`,
    );
    writeFile(
      path.join(tmp, 'Used.tsx'),
      `export default function Used() { return null; }
`,
    );
    fs.writeFileSync(path.join(tmp, 'entries.txt'), 'App.tsx\n');
    try {
      const data = runScanOn(tmp);
      const app = data.nodes.find((n) => n.path.endsWith(`${path.sep}App.tsx`)).path;
      const used = data.nodes.find((n) => n.path.endsWith(`${path.sep}Used.tsx`)).path;
      const ue = data.usageEdges.find((e) => e.from === app && e.to === used);
      assert.ok(ue);
      assert.strictEqual(ue.symbol, 'Used');
    } finally {
      rimraf(tmp);
    }
  });

  it('req-39 usageCounts equals distinct usageEdge sources per target', () => {
    const tmp = mkTempDir();
    writeFile(
      path.join(tmp, 'App.tsx'),
      `import Used from './Used';
export default function App() { return <Used />; }
`,
    );
    writeFile(
      path.join(tmp, 'Used.tsx'),
      `export default function Used() { return null; }
`,
    );
    fs.writeFileSync(path.join(tmp, 'entries.txt'), 'App.tsx\n');
    try {
      const data = runScanOn(tmp);
      const usedPath = data.nodes.find((n) => n.path.endsWith(`${path.sep}Used.tsx`)).path;
      const froms = new Set(
        data.usageEdges.filter((e) => e.to === usedPath).map((e) => e.from),
      );
      assert.strictEqual(data.usageCounts[usedPath], froms.size);
    } finally {
      rimraf(tmp);
    }
  });

  it('req-41-42-43-44 unused rules and module exclusion', () => {
    const tmp = mkTempDir();
    writeFile(
      path.join(tmp, 'App.tsx'),
      `import Used from './Used';
import Orphan from './Orphan';
export default function App() { return <Used />; }
`,
    );
    writeFile(
      path.join(tmp, 'Used.tsx'),
      `export default function Used() { return null; }
`,
    );
    writeFile(
      path.join(tmp, 'Orphan.tsx'),
      `export default function Orphan() { return null; }
`,
    );
    writeFile(
      path.join(tmp, 'Lonely.vue'),
      `<template><div /></template><script>export default {}</script>`,
    );
    writeFile(path.join(tmp, 'helpers.tsx'), `export const n = 1;\n`);
    fs.writeFileSync(path.join(tmp, 'entries.txt'), 'App.tsx\n');
    try {
      const data = runScanOn(tmp);
      const appPath = data.nodes.find((n) => n.path.endsWith(`${path.sep}App.tsx`)).path;
      const orphanPath = data.nodes.find((n) => n.path.endsWith(`${path.sep}Orphan.tsx`)).path;
      const lonelyPath = data.nodes.find((n) => n.path.endsWith(`${path.sep}Lonely.vue`)).path;
      assert.ok(data.unusedComponentPaths.includes(orphanPath));
      assert.ok(data.unusedComponentPaths.includes(lonelyPath));
      assert.ok(!data.unusedComponentPaths.includes(appPath));
      const helpers = data.nodes.find((n) => n.path.endsWith(`${path.sep}helpers.tsx`));
      if (helpers) assert.ok(!data.unusedComponentPaths.includes(helpers.path));
    } finally {
      rimraf(tmp);
    }
  });

  it('req-45 App entry reachable from itself as BFS root', () => {
    const tmp = mkTempDir();
    writeFile(
      path.join(tmp, 'App.tsx'),
      `export default function App() { return null; }
`,
    );
    fs.writeFileSync(path.join(tmp, 'entries.txt'), 'App.tsx\n');
    try {
      const data = runScanOn(tmp);
      const app = data.nodes.find((n) => n.path.endsWith(`${path.sep}App.tsx`));
      assert.strictEqual(app.reachableFromEntries, true);
    } finally {
      rimraf(tmp);
    }
  });

  it('req-46-47 entries file ignores hash lines and blanks', () => {
    const tmp = mkTempDir();
    writeFile(
      path.join(tmp, 'App.tsx'),
      `export default function App() { return null; }
`,
    );
    fs.writeFileSync(
      path.join(tmp, 'entries.txt'),
      `\n\n# ignored\n   \nApp.tsx\n`,
    );
    try {
      const data = runScanOn(tmp);
      assert.strictEqual(data.version, 1);
    } finally {
      rimraf(tmp);
    }
  });

  it('req-53-55 not-scanned.ts excluded from nodes globs use tsx jsx vue only', () => {
    const tmp = mkTempDir();
    writeFile(
      path.join(tmp, 'App.tsx'),
      `export default function App() { return null; }
`,
    );
    writeFile(path.join(tmp, 'only-ts.ts'), `export const z = 1;\n`);
    fs.writeFileSync(path.join(tmp, 'entries.txt'), 'App.tsx\n');
    try {
      const data = runScanOn(tmp);
      assert.ok(!data.nodes.some((n) => n.path.endsWith(`${path.sep}only-ts.ts`)));
      for (const n of data.nodes) {
        assert.ok(path.isAbsolute(n.path));
      }
    } finally {
      rimraf(tmp);
    }
  });

  it('req-56 JSX produces usage edge from importer', () => {
    const tmp = mkTempDir();
    writeFile(
      path.join(tmp, 'App.tsx'),
      `import Zed from './Zed';
export default function App() { return <Zed />; }
`,
    );
    writeFile(
      path.join(tmp, 'Zed.tsx'),
      `export default function Zed() { return null; }
`,
    );
    fs.writeFileSync(path.join(tmp, 'entries.txt'), 'App.tsx\n');
    try {
      const data = runScanOn(tmp);
      const app = data.nodes.find((n) => n.path.endsWith(`${path.sep}App.tsx`)).path;
      const zed = data.nodes.find((n) => n.path.endsWith(`${path.sep}Zed.tsx`)).path;
      assert.ok(data.usageEdges.some((e) => e.from === app && e.to === zed));
    } finally {
      rimraf(tmp);
    }
  });

  it('req-57 Vue template tag produces usage edge', () => {
    const tmp = mkTempDir();
    writeFile(
      path.join(tmp, 'Shell.vue'),
      `<template><Inner /></template>
<script lang="ts">
import Inner from './Inner.vue';
export default {};
</script>
`,
    );
    writeFile(
      path.join(tmp, 'Inner.vue'),
      `<template><span /></template><script>export default {}</script>`,
    );
    fs.writeFileSync(path.join(tmp, 'entries.txt'), 'Shell.vue\n');
    try {
      const data = runScanOn(tmp);
      const shell = data.nodes.find((n) => n.path.endsWith(`${path.sep}Shell.vue`)).path;
      const inner = data.nodes.find((n) => n.path.endsWith(`${path.sep}Inner.vue`)).path;
      assert.ok(data.usageEdges.some((e) => e.from === shell && e.to === inner));
    } finally {
      rimraf(tmp);
    }
  });
});
