import type { ScanResult } from './types.js';

function cmpStr(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** Deterministic shape for JSON equality and stable file output. */
export function finalizeScanResult(raw: ScanResult): ScanResult {
  const nodes = [...raw.nodes].sort((a, b) => cmpStr(a.path, b.path));
  const importEdges = [...raw.importEdges].sort((a, b) => {
    const c = cmpStr(a.from, b.from);
    return c !== 0 ? c : cmpStr(a.to, b.to);
  });
  const usageEdges = [...raw.usageEdges].sort((a, b) => {
    const c1 = cmpStr(a.from, b.from);
    if (c1 !== 0) return c1;
    const c2 = cmpStr(a.to, b.to);
    if (c2 !== 0) return c2;
    return cmpStr(a.symbol, b.symbol);
  });
  const unusedComponentPaths = [...raw.unusedComponentPaths].sort(cmpStr);
  const unresolvedImports = [...raw.unresolvedImports].sort((a, b) => {
    const c = cmpStr(a.file, b.file);
    return c !== 0 ? c : cmpStr(a.specifier, b.specifier);
  });

  const usageCounts: Record<string, number> = {};
  const componentPaths = nodes
    .filter((n) => n.kind === 'component')
    .map((n) => n.path)
    .sort(cmpStr);
  for (const p of componentPaths) {
    usageCounts[p] = raw.usageCounts[p] ?? 0;
  }

  return {
    version: 1,
    nodes,
    importEdges,
    usageEdges,
    unusedComponentPaths,
    usageCounts,
    unresolvedImports,
  };
}

export function scanResultToJsonString(result: ScanResult): string {
  const payload = {
    version: result.version,
    nodes: result.nodes.map((n) => ({
      path: n.path,
      kind: n.kind,
      framework: n.framework,
      reachableFromEntries: n.reachableFromEntries,
    })),
    importEdges: result.importEdges.map((e) => ({ from: e.from, to: e.to })),
    usageEdges: result.usageEdges.map((e) => ({
      from: e.from,
      to: e.to,
      symbol: e.symbol,
    })),
    unusedComponentPaths: result.unusedComponentPaths,
    usageCounts: (() => {
      const o: Record<string, number> = {};
      for (const k of Object.keys(result.usageCounts).sort(cmpStr)) {
        o[k] = result.usageCounts[k];
      }
      return o;
    })(),
    unresolvedImports: result.unresolvedImports.map((u) => ({
      file: u.file,
      specifier: u.specifier,
    })),
  };
  return JSON.stringify(payload);
}

function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderScanHtml(result: ScanResult): string {
  const componentPaths = Object.keys(result.usageCounts).sort(cmpStr);
  const compRows = componentPaths
    .map(
      (p) =>
        `<tr><td>${escHtml(p)}</td><td>${String(result.usageCounts[p])}</td></tr>`,
    )
    .join('');
  const unusedRows = result.unusedComponentPaths
    .map((p) => `<tr><td>${escHtml(p)}</td></tr>`)
    .join('');
  const nComp = result.nodes.filter((n) => n.kind === 'component').length;
  const summary = [
    `components=${nComp}`,
    `unused=${result.unusedComponentPaths.length}`,
    `importEdges=${result.importEdges.length}`,
    `usageEdges=${result.usageEdges.length}`,
  ].join('\n');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>fcgscan</title>
</head>
<body>
<table id="fcgscan-components"><tbody>${compRows}</tbody></table>
<table id="fcgscan-unused"><tbody>${unusedRows}</tbody></table>
<pre id="fcgscan-summary">${escHtml(summary)}</pre>
</body>
</html>
`;
}
