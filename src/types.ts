export interface ScanNode {
  path: string;
  kind: 'component' | 'module';
  framework: string;
  reachableFromEntries: boolean;
}

export interface ImportEdge {
  from: string;
  to: string;
}

export interface UsageEdge {
  from: string;
  to: string;
  symbol: string;
}

export interface UnresolvedImport {
  file: string;
  specifier: string;
}

export interface ScanResult {
  version: 1;
  nodes: ScanNode[];
  importEdges: ImportEdge[];
  usageEdges: UsageEdge[];
  unusedComponentPaths: string[];
  usageCounts: Record<string, number>;
  unresolvedImports: UnresolvedImport[];
}
