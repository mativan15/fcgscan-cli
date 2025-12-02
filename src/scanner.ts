import fs from 'node:fs';
import path from 'node:path';
import fg from 'fast-glob';
import * as babelParser from '@babel/parser';
import traverseNamespace from '@babel/traverse';
import type { NodePath } from '@babel/traverse';
import * as t from '@babel/types';

const traverse = (
  typeof traverseNamespace === 'function'
    ? (traverseNamespace as (parent: t.Node, opts: object) => void)
    : (traverseNamespace as unknown as { default: (parent: t.Node, opts: object) => void })
        .default
);
import { parse as parseSfc, compileScript } from '@vue/compiler-sfc';
import ts from 'typescript';
import type { ScanResult, ScanNode, ImportEdge, UsageEdge, UnresolvedImport } from './types.js';

const BABEL_TSX_PLUGINS: babelParser.ParserPlugin[] = [
  'typescript',
  'jsx',
  'classProperties',
  'decorators-legacy',
];

const BABEL_TS_PLUGINS: babelParser.ParserPlugin[] = [
  'typescript',
  'classProperties',
  'decorators-legacy',
];

const EXT_ORDER = ['.tsx', '.ts', '.jsx', '.js', '.vue'] as const;
const INDEX_FILES = ['index.tsx', 'index.ts', 'index.jsx', 'index.js', 'index.vue'] as const;

function normalizePath(p: string): string {
  return path.resolve(p);
}

function hasExcludedSegment(absPath: string): boolean {
  return absPath.split(path.sep).some((s) =>
    ['node_modules', 'dist', 'build', '.git'].includes(s),
  );
}

function loadCompilerOptions(root: string): {
  options: ts.CompilerOptions;
  hasConfig: boolean;
} {
  const configPath = path.join(root, 'tsconfig.json');
  if (!fs.existsSync(configPath)) {
    return {
      hasConfig: false,
      options: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Node10,
        jsx: ts.JsxEmit.ReactJSX,
      },
    };
  }
  const read = ts.readConfigFile(configPath, ts.sys.readFile);
  if (read.error) {
    return {
      hasConfig: true,
      options: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Node10,
        jsx: ts.JsxEmit.ReactJSX,
      },
    };
  }
  const parsed = ts.parseJsonConfigFileContent(
    read.config,
    ts.sys,
    root,
    undefined,
    configPath,
  );
  const opt = { ...parsed.options };
  opt.moduleResolution = ts.ModuleResolutionKind.Node10;
  return { hasConfig: true, options: opt };
}

function isExtensionlessRelative(spec: string): boolean {
  if (!spec.startsWith('.') && !spec.startsWith('..')) return false;
  return !path.basename(spec).includes('.');
}

function addBasenameCandidatePaths(
  dir: string,
  baseName: string,
  out: Set<string>,
): void {
  for (const ext of EXT_ORDER) {
    const p = normalizePath(path.join(dir, baseName + ext));
    if (
      fs.existsSync(p) &&
      fs.statSync(p).isFile() &&
      !hasExcludedSegment(p)
    ) {
      out.add(p);
    }
  }
  for (const idx of INDEX_FILES) {
    const p = normalizePath(path.join(dir, baseName, idx));
    if (
      fs.existsSync(p) &&
      fs.statSync(p).isFile() &&
      !hasExcludedSegment(p)
    ) {
      out.add(p);
    }
  }
}

function resolveRelativePath(
  fromDir: string,
  specifier: string,
  root: string,
  pathsOut: Set<string>,
): string | null {
  if (!specifier.startsWith('.') && !specifier.startsWith('..')) return null;
  const absBase = normalizePath(path.join(fromDir, specifier));
  if (path.basename(specifier).includes('.')) {
    if (
      fs.existsSync(absBase) &&
      fs.statSync(absBase).isFile() &&
      !hasExcludedSegment(absBase)
    ) {
      return absBase;
    }
    const dir = path.dirname(absBase);
    const base = path.basename(absBase, path.extname(absBase));
    for (const ext of EXT_ORDER) {
      const p = normalizePath(path.join(dir, base + ext));
      if (
        fs.existsSync(p) &&
        fs.statSync(p).isFile() &&
        !hasExcludedSegment(p)
      ) {
        return p;
      }
    }
    for (const idx of INDEX_FILES) {
      const p = normalizePath(path.join(dir, base, idx));
      if (
        fs.existsSync(p) &&
        fs.statSync(p).isFile() &&
        !hasExcludedSegment(p)
      ) {
        return p;
      }
    }
    return null;
  }
  const name = path.basename(specifier);
  const dir = normalizePath(path.join(fromDir, path.dirname(specifier)));
  addBasenameCandidatePaths(dir, name, pathsOut);
  for (const ext of EXT_ORDER) {
    const p = normalizePath(path.join(dir, name + ext));
    if (
      fs.existsSync(p) &&
      fs.statSync(p).isFile() &&
      !hasExcludedSegment(p)
    ) {
      return p;
    }
  }
  for (const idx of INDEX_FILES) {
    const p = normalizePath(path.join(dir, name, idx));
    if (
      fs.existsSync(p) &&
      fs.statSync(p).isFile() &&
      !hasExcludedSegment(p)
    ) {
      return p;
    }
  }
  return null;
}

type ImportMap = Map<string, string>;

const edgeKey = (a: string, b: string) => `${a}\0${b}`;

function collectImportsFromScript(
  code: string,
  filePath: string,
  importEdges: Map<string, ImportEdge>,
  unresolved: UnresolvedImport[],
  importMap: ImportMap,
  root: string,
  host: ts.CompilerHost,
  tsOpts: ts.CompilerOptions,
  hasTsConfig: boolean,
  pathSet: Set<string>,
  useJsx: boolean,
): void {
  let ast: t.File;
  try {
    ast = babelParser.parse(code, {
      sourceType: 'module',
      plugins: useJsx ? BABEL_TSX_PLUGINS : BABEL_TS_PLUGINS,
    }) as t.File;
  } catch {
    throw new Error(`FCGSCAN_PARSE: ${filePath}`);
  }

  traverse(ast, {
    ImportDeclaration(p: NodePath<t.ImportDeclaration>) {
      const src = p.node.source.value;
      const fromDir = path.dirname(filePath);
      if (src.startsWith('.') || src.startsWith('..')) {
        if (isExtensionlessRelative(src)) {
          const base = path.basename(src);
          addBasenameCandidatePaths(
            normalizePath(path.join(fromDir, path.dirname(src))),
            base,
            pathSet,
          );
        }
        const resolved = resolveRelativePath(fromDir, src, root, pathSet);
        if (resolved) {
          for (const sp of p.node.specifiers) {
            if (t.isImportDefaultSpecifier(sp)) {
              importMap.set(sp.local.name, resolved);
            } else if (t.isImportSpecifier(sp)) {
              importMap.set(sp.local.name, resolved);
            } else if (t.isImportNamespaceSpecifier(sp)) {
              importMap.set(sp.local.name, resolved);
            }
          }
          const k = edgeKey(filePath, resolved);
          if (!importEdges.has(k)) importEdges.set(k, { from: filePath, to: resolved });
        } else {
          unresolved.push({ file: filePath, specifier: src });
        }
        return;
      }
      if (!hasTsConfig) {
        unresolved.push({ file: filePath, specifier: src });
        return;
      }
      const r = ts.resolveModuleName(src, filePath, tsOpts, host);
      const rf = r.resolvedModule?.resolvedFileName;
      if (!rf) {
        unresolved.push({ file: filePath, specifier: src });
        return;
      }
      const abs = normalizePath(rf);
      if (abs.split(path.sep).includes('node_modules')) {
        unresolved.push({ file: filePath, specifier: src });
        return;
      }
      if (!abs.startsWith(normalizePath(root))) {
        unresolved.push({ file: filePath, specifier: src });
        return;
      }
      for (const sp of p.node.specifiers) {
        if (t.isImportDefaultSpecifier(sp)) {
          importMap.set(sp.local.name, abs);
        } else if (t.isImportSpecifier(sp)) {
          importMap.set(sp.local.name, abs);
        } else if (t.isImportNamespaceSpecifier(sp)) {
          importMap.set(sp.local.name, abs);
        }
      }
      const k = edgeKey(filePath, abs);
      if (!importEdges.has(k)) importEdges.set(k, { from: filePath, to: abs });
    },
  });
}

function collectJsxUsage(
  code: string,
  filePath: string,
  importMap: ImportMap,
  usageEdges: UsageEdge[],
): void {
  let ast: t.File;
  try {
    ast = babelParser.parse(code, {
      sourceType: 'module',
      plugins: BABEL_TSX_PLUGINS,
    }) as t.File;
  } catch {
    throw new Error(`FCGSCAN_PARSE: ${filePath}`);
  }
  traverse(ast, {
    JSXOpeningElement(p: NodePath<t.JSXOpeningElement>) {
      const name = p.node.name;
      if (!t.isJSXIdentifier(name)) return;
      const id = name.name;
      if (id.length === 0 || id[0] < 'A' || id[0] > 'Z') return;
      const target = importMap.get(id);
      if (target) {
        usageEdges.push({ from: filePath, to: target, symbol: id });
      }
    },
  });
}

function extractVueTemplateTags(templateSrc: string): string[] {
  const tags: string[] = [];
  const re = /<([A-Z][A-Za-z0-9-]*)(?:\s|\/?>)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(templateSrc)) !== null) {
    tags.push(m[1]);
  }
  return tags;
}

function processVueFile(
  absPath: string,
  root: string,
  importEdges: Map<string, ImportEdge>,
  usageEdges: UsageEdge[],
  unresolved: UnresolvedImport[],
  pathSet: Set<string>,
  host: ts.CompilerHost,
  tsOpts: ts.CompilerOptions,
  hasTsConfig: boolean,
): void {
  const source = fs.readFileSync(absPath, 'utf8');
  const { descriptor, errors } = parseSfc(source, { filename: absPath });
  if (errors.length) {
    throw new Error(`FCGSCAN_PARSE: ${absPath}`);
  }
  const importMap: ImportMap = new Map();
  const scripts: string[] = [];
  if (descriptor.scriptSetup || descriptor.script?.setup) {
    try {
      const compiled = compileScript(descriptor, { id: absPath });
      scripts.push(compiled.content);
    } catch {
      throw new Error(`FCGSCAN_PARSE: ${absPath}`);
    }
  } else if (descriptor.script) {
    scripts.push(descriptor.script.content);
  }
  for (const block of scripts) {
    collectImportsFromScript(
      block,
      absPath,
      importEdges,
      unresolved,
      importMap,
      root,
      host,
      tsOpts,
      hasTsConfig,
      pathSet,
      true,
    );
  }
  if (descriptor.template?.content) {
    for (const tag of extractVueTemplateTags(descriptor.template.content)) {
      if (tag.length === 0 || tag[0] < 'A' || tag[0] > 'Z') continue;
      const target = importMap.get(tag);
      if (target) {
        usageEdges.push({ from: absPath, to: target, symbol: tag });
      }
    }
  }
}

function classifyFile(absPath: string): { kind: 'component' | 'module'; framework: string } {
  const ext = path.extname(absPath);
  if (ext === '.vue') {
    return { kind: 'component', framework: 'vue' };
  }
  const useJsx = ext === '.tsx' || ext === '.jsx';
  const plugins = useJsx ? BABEL_TSX_PLUGINS : BABEL_TS_PLUGINS;
  if (!['.tsx', '.jsx', '.ts', '.js'].includes(ext)) {
    return { kind: 'module', framework: 'react' };
  }
  const code = fs.readFileSync(absPath, 'utf8');
  let ast: t.File;
  try {
    ast = babelParser.parse(code, { sourceType: 'module', plugins }) as t.File;
  } catch {
    return { kind: 'module', framework: 'react' };
  }
  let isComponent = false;
  traverse(ast, {
    ExportDefaultDeclaration(p: NodePath<t.ExportDefaultDeclaration>) {
      const d = p.node.declaration;
      if (t.isFunctionDeclaration(d) && d.id && /^[A-Z]/.test(d.id.name)) {
        isComponent = true;
      } else if (t.isIdentifier(d) && /^[A-Z]/.test(d.name)) {
        isComponent = true;
      }
    },
    ExportNamedDeclaration(p: NodePath<t.ExportNamedDeclaration>) {
      const d = p.node.declaration;
      if (t.isFunctionDeclaration(d) && d.id && /^[A-Z]/.test(d.id.name)) {
        isComponent = true;
      }
    },
  });
  return {
    kind: isComponent ? 'component' : 'module',
    framework: 'react',
  };
}

function readEntries(root: string, entriesFile: string): string[] {
  const text = fs.readFileSync(entriesFile, 'utf8');
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    out.push(normalizePath(path.resolve(root, trimmed)));
  }
  return out;
}

function processOneFile(
  filePath: string,
  rootAbs: string,
  importEdges: Map<string, ImportEdge>,
  usageEdges: UsageEdge[],
  unresolved: UnresolvedImport[],
  pathSet: Set<string>,
  host: ts.CompilerHost,
  tsOpts: ts.CompilerOptions,
  hasTsConfig: boolean,
): void {
  const ext = path.extname(filePath);
  if (ext === '.vue') {
    processVueFile(
      filePath,
      rootAbs,
      importEdges,
      usageEdges,
      unresolved,
      pathSet,
      host,
      tsOpts,
      hasTsConfig,
    );
  } else if (ext === '.tsx' || ext === '.jsx') {
    const code = fs.readFileSync(filePath, 'utf8');
    const importMap: ImportMap = new Map();
    collectImportsFromScript(
      code,
      filePath,
      importEdges,
      unresolved,
      importMap,
      rootAbs,
      host,
      tsOpts,
      hasTsConfig,
      pathSet,
      true,
    );
    collectJsxUsage(code, filePath, importMap, usageEdges);
  } else if (ext === '.ts' || ext === '.js') {
    const code = fs.readFileSync(filePath, 'utf8');
    const importMap: ImportMap = new Map();
    collectImportsFromScript(
      code,
      filePath,
      importEdges,
      unresolved,
      importMap,
      rootAbs,
      host,
      tsOpts,
      hasTsConfig,
      pathSet,
      false,
    );
  }
}

export function performScan(root: string, entriesFile: string): ScanResult {
  const rootAbs = normalizePath(root);
  if (!fs.existsSync(entriesFile)) {
    throw new Error('FCGSCAN_INVALID_INPUT: entries file does not exist');
  }
  const entryPaths = readEntries(rootAbs, entriesFile);
  for (const ep of entryPaths) {
    if (!fs.existsSync(ep) || !fs.statSync(ep).isFile()) {
      throw new Error('FCGSCAN_INVALID_INPUT: entry path does not exist');
    }
  }

  const { options: tsOpts, hasConfig: hasTsConfig } = loadCompilerOptions(rootAbs);
  const host = ts.createCompilerHost(tsOpts, true);

  const initial = fg.sync('**/*.{tsx,jsx,vue}', {
    cwd: rootAbs,
    absolute: true,
    dot: false,
    ignore: ['**/node_modules/**', '**/dist/**', '**/build/**', '**/.git/**'],
  }).map(normalizePath);

  const pathSet = new Set<string>(initial);
  const importEdges = new Map<string, ImportEdge>();
  const usageEdges: UsageEdge[] = [];
  const unresolved: UnresolvedImport[] = [];

  const processed = new Set<string>();
  const queue = [...pathSet];

  while (queue.length) {
    const fp = queue.shift()!;
    if (processed.has(fp)) continue;
    processed.add(fp);
    if (!fs.existsSync(fp) || !fs.statSync(fp).isFile()) continue;
    try {
      processOneFile(
        fp,
        rootAbs,
        importEdges,
        usageEdges,
        unresolved,
        pathSet,
        host,
        tsOpts,
        hasTsConfig,
      );
    } catch (e) {
      if (e instanceof Error && e.message.startsWith('FCGSCAN_')) throw e;
      throw new Error(`FCGSCAN_PARSE: ${fp}`);
    }
    for (const p of pathSet) {
      if (!processed.has(p)) queue.push(p);
    }
    for (const e of importEdges.values()) {
      if (
        fs.existsSync(e.to) &&
        fs.statSync(e.to).isFile() &&
        normalizePath(e.to).startsWith(rootAbs) &&
        !hasExcludedSegment(e.to) &&
        !pathSet.has(e.to)
      ) {
        pathSet.add(e.to);
        queue.push(e.to);
      }
    }
  }

  const nodes: ScanNode[] = [];
  for (const p of [...pathSet].sort()) {
    const { kind, framework } = classifyFile(p);
    nodes.push({
      path: p,
      kind,
      framework,
      reachableFromEntries: false,
    });
  }
  const nodeByPath = new Map(nodes.map((n) => [n.path, n]));

  const entrySet = new Set(entryPaths);
  const q = [...entryPaths].filter((p) => nodeByPath.has(p));
  const seen = new Set<string>();
  while (q.length) {
    const cur = q.shift()!;
    if (seen.has(cur)) continue;
    seen.add(cur);
    const n = nodeByPath.get(cur);
    if (n) n.reachableFromEntries = true;
    for (const e of importEdges.values()) {
      if (e.from === cur && nodeByPath.has(e.to) && !seen.has(e.to)) {
        q.push(e.to);
      }
    }
  }

  const usageByTarget = new Map<string, Set<string>>();
  for (const u of usageEdges) {
    if (!usageByTarget.has(u.to)) usageByTarget.set(u.to, new Set());
    usageByTarget.get(u.to)!.add(u.from);
  }

  const usageCounts: Record<string, number> = {};
  for (const n of nodes) {
    if (n.kind === 'component') {
      usageCounts[n.path] = usageByTarget.get(n.path)?.size ?? 0;
    }
  }

  const unusedComponentPaths: string[] = [];
  for (const n of nodes) {
    if (n.kind !== 'component') continue;
    if (entrySet.has(n.path)) continue;
    const inc = usageByTarget.get(n.path)?.size ?? 0;
    if (n.reachableFromEntries && inc === 0) {
      unusedComponentPaths.push(n.path);
    }
    if (!n.reachableFromEntries) {
      unusedComponentPaths.push(n.path);
    }
  }
  unusedComponentPaths.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  unresolved.sort((a, b) => {
    if (a.file !== b.file) return a.file < b.file ? -1 : 1;
    return a.specifier < b.specifier ? -1 : a.specifier > b.specifier ? 1 : 0;
  });

  return {
    version: 1,
    nodes,
    importEdges: [...importEdges.values()],
    usageEdges,
    unusedComponentPaths,
    usageCounts,
    unresolvedImports: unresolved,
  };
}
