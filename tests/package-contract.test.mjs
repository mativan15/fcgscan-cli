import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, beforeEach } from 'node:test';
import {
  PKG_ROOT,
  distPath,
  readPackageJson,
  readTsconfigJson,
  readCliShebangLine,
  assertImplementationPresent,
  ensureBuilt,
} from './harness.mjs';

describe('package manifest and build deliverables (requirements 1–13, 70–71)', () => {
  beforeEach(() => {
    assert(fs.existsSync(path.join(PKG_ROOT, 'package.json')), 'package.json must exist at RC6 root');
    ensureBuilt();
  });

  it('req-1 package name is @fcgscan/cli', () => {
    const pkg = readPackageJson();
    assert.strictEqual(pkg.name, '@fcgscan/cli');
  });

  it('req-2 main is dist/index.js', () => {
    const pkg = readPackageJson();
    assert.strictEqual(pkg.main, 'dist/index.js');
  });

  it('req-3 types is dist/index.d.ts', () => {
    const pkg = readPackageJson();
    assert.strictEqual(pkg.types, 'dist/index.d.ts');
  });

  it('req-4 bin.fcgscan points to dist/cli.js', () => {
    const pkg = readPackageJson();
    assert.strictEqual(pkg.bin && pkg.bin.fcgscan, 'dist/cli.js');
  });

  it('req-5 devDependencies.typescript is 5.7.2', () => {
    const pkg = readPackageJson();
    assert.strictEqual(pkg.devDependencies && pkg.devDependencies.typescript, '5.7.2');
  });

  it('req-6 @babel/parser semver ^7.26.0', () => {
    const pkg = readPackageJson();
    assert.strictEqual(pkg.dependencies && pkg.dependencies['@babel/parser'], '^7.26.0');
  });

  it('req-7 @babel/traverse semver ^7.26.0', () => {
    const pkg = readPackageJson();
    assert.strictEqual(pkg.dependencies && pkg.dependencies['@babel/traverse'], '^7.26.0');
  });

  it('req-8 @babel/types semver ^7.26.0', () => {
    const pkg = readPackageJson();
    assert.strictEqual(pkg.dependencies && pkg.dependencies['@babel/types'], '^7.26.0');
  });

  it('req-9 @vue/compiler-sfc semver ^3.5.0', () => {
    const pkg = readPackageJson();
    assert.strictEqual(pkg.dependencies && pkg.dependencies['@vue/compiler-sfc'], '^3.5.0');
  });

  it('req-10 fast-glob semver ^3.3.0', () => {
    const pkg = readPackageJson();
    assert.strictEqual(pkg.dependencies && pkg.dependencies['fast-glob'], '^3.3.0');
  });

  it('req-11 dependencies.typescript is 5.7.2', () => {
    const pkg = readPackageJson();
    assert.strictEqual(pkg.dependencies && pkg.dependencies.typescript, '5.7.2');
  });

  it('req-12 scripts.build emits dist', () => {
    const pkg = readPackageJson();
    assert.ok(pkg.scripts && typeof pkg.scripts.build === 'string');
    assert.match(pkg.scripts.build, /dist/i);
  });

  it('req-13 dist/cli.js shebang is #!/usr/bin/env node', () => {
    assertImplementationPresent();
    assert.strictEqual(readCliShebangLine(), '#!/usr/bin/env node');
  });

  it('req-70 tsconfig.json has compilerOptions.strict true', () => {
    const ts = readTsconfigJson();
    assert.strictEqual(ts.compilerOptions && ts.compilerOptions.strict, true);
  });

  it('req-71 TypeScript sources live under src/', () => {
    const srcDir = path.join(PKG_ROOT, 'src');
    assert.ok(fs.existsSync(srcDir) && fs.statSync(srcDir).isDirectory(), 'src/ directory must exist');
    const bad = [];
    function walk(absDir, relFromPkgRoot) {
      for (const ent of fs.readdirSync(absDir, { withFileTypes: true })) {
        const full = path.join(absDir, ent.name);
        const rel = relFromPkgRoot ? path.join(relFromPkgRoot, ent.name) : ent.name;
        if (ent.isDirectory()) {
          if (['node_modules', 'dist', 'tests'].includes(ent.name)) continue;
          walk(full, rel);
        } else if (ent.isFile() && ent.name.endsWith('.ts')) {
          const norm = rel.split(path.sep).join('/');
          const underSrc = norm === 'src' || norm.startsWith('src/');
          if (!underSrc) bad.push(rel);
        }
      }
    }
    walk(PKG_ROOT, '');
    assert.deepStrictEqual(
      bad,
      [],
      `Implementation .ts files must live under src/: found ${bad.join(', ')}`,
    );
  });

  it('req-12 functional dist artifacts exist after build', () => {
    assert.ok(fs.existsSync(distPath('index.js')), 'dist/index.js after build');
    assert.ok(fs.existsSync(distPath('cli.js')), 'dist/cli.js after build');
  });
});
