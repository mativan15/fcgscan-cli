import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, beforeEach } from 'node:test';
import { ensureBuilt, runCli, mkTempDir, writeFile, rimraf } from './harness.mjs';

describe('import resolution and discovery (requirements 48–52, 54)', () => {
  beforeEach(() => ensureBuilt());

  function scan(tmp) {
    const outJ = path.join(tmp, 'out.json');
    const r = runCli([
      '--root',
      tmp,
      '--entries-file',
      path.join(tmp, 'entries.txt'),
      '--out-json',
      outJ,
      '--out-html',
      path.join(tmp, 'out.html'),
    ]);
    assert.strictEqual(r.status, 0, r.stderr);
    return JSON.parse(fs.readFileSync(outJ, 'utf8'));
  }

  it('req-48 extension substitution prefers .tsx ahead of .ts for extensionless import', () => {
    const tmp = mkTempDir();
    writeFile(
      path.join(tmp, 'App.tsx'),
      `import X from './dual';
export default function App() { return <X />; }
`,
    );
    writeFile(
      path.join(tmp, 'dual.ts'),
      `export default function FromTs() { return null; }
`,
    );
    writeFile(
      path.join(tmp, 'dual.tsx'),
      `export default function FromTsx() { return null; }
`,
    );
    fs.writeFileSync(path.join(tmp, 'entries.txt'), 'App.tsx\n');
    try {
      const data = scan(tmp);
      const tsxPath = data.nodes.find((n) => n.path.endsWith(`${path.sep}dual.tsx`)).path;
      assert.ok(
        data.importEdges.some((e) => e.to === tsxPath),
        'import should resolve to dual.tsx before dual.ts',
      );
      const tsPath = data.nodes.find((n) => n.path.endsWith(`${path.sep}dual.ts`));
      assert.ok(tsPath);
    } finally {
      rimraf(tmp);
    }
  });

  it('req-49 tsconfig paths alias resolves and creates import edge', () => {
    const tmp = mkTempDir();
    fs.writeFileSync(
      path.join(tmp, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: {
          baseUrl: '.',
          paths: { '@widgets/*': ['widgets/*'] },
        },
      }),
    );
    fs.mkdirSync(path.join(tmp, 'widgets'));
    writeFile(
      path.join(tmp, 'widgets', 'Badge.tsx'),
      `export default function Badge() { return null; }
`,
    );
    writeFile(
      path.join(tmp, 'App.tsx'),
      `import Badge from '@widgets/Badge';
export default function App() { return <Badge />; }
`,
    );
    fs.writeFileSync(path.join(tmp, 'entries.txt'), 'App.tsx\n');
    try {
      const data = scan(tmp);
      const badge = data.nodes.find((n) => n.path.endsWith(`${path.sep}Badge.tsx`)).path;
      assert.ok(data.importEdges.some((e) => e.to === badge));
    } finally {
      rimraf(tmp);
    }
  });

  it('req-50 without tsconfig bare specifier is unresolved only relative resolves', () => {
    const tmp = mkTempDir();
    writeFile(
      path.join(tmp, 'App.tsx'),
      `import z from 'no-such-pkg';
export default function App() { return null; }
`,
    );
    fs.writeFileSync(path.join(tmp, 'entries.txt'), 'App.tsx\n');
    try {
      const data = scan(tmp);
      assert.ok(
        data.unresolvedImports.some((u) => u.specifier === 'no-such-pkg'),
        'bare specifier should be unresolved without tsconfig mapping',
      );
      assert.strictEqual(data.version, 1);
    } finally {
      rimraf(tmp);
    }
  });

  it('req-51 scan completes with unresolved import recorded', () => {
    const tmp = mkTempDir();
    writeFile(
      path.join(tmp, 'App.tsx'),
      `import z from 'missing-pkg';
export default function App() { return null; }
`,
    );
    fs.writeFileSync(path.join(tmp, 'entries.txt'), 'App.tsx\n');
    try {
      const data = scan(tmp);
      assert.ok(Array.isArray(data.unresolvedImports));
    } finally {
      rimraf(tmp);
    }
  });

  it('req-52 discovered nodes do not include paths under node_modules segment', () => {
    const tmp = mkTempDir();
    const nm = path.join(tmp, 'node_modules', 'shadow');
    writeFile(
      path.join(nm, 'Hidden.tsx'),
      `export default function Hidden() { return null; }
`,
    );
    writeFile(
      path.join(tmp, 'App.tsx'),
      `export default function App() { return null; }
`,
    );
    fs.writeFileSync(path.join(tmp, 'entries.txt'), 'App.tsx\n');
    try {
      const data = scan(tmp);
      assert.ok(
        !data.nodes.some((n) => n.path.split(path.sep).includes('node_modules')),
        'no scanned node path should contain node_modules segment',
      );
    } finally {
      rimraf(tmp);
    }
  });

  it('req-54 discovery ignores files under node_modules dist build and dot-git', () => {
    const tmp = mkTempDir();
    writeFile(
      path.join(tmp, 'App.tsx'),
      `export default function App() { return null; }
`,
    );
    const bases = ['node_modules', 'dist', 'build', '.git'];
    for (const b of bases) {
      const dir = path.join(tmp, b, 'nested');
      writeFile(
        path.join(dir, 'Trap.tsx'),
        `export default function Trap() { return null; }
`,
      );
    }
    fs.writeFileSync(path.join(tmp, 'entries.txt'), 'App.tsx\n');
    try {
      const data = scan(tmp);
      for (const b of bases) {
        assert.ok(
          !data.nodes.some((n) => n.path.includes(`${path.sep}${b}${path.sep}`)),
          `should not scan under ${b}`,
        );
      }
    } finally {
      rimraf(tmp);
    }
  });
});
