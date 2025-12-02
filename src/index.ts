import fs from 'node:fs';
import path from 'node:path';
import type { ScanResult } from './types.js';
import { performScan } from './scanner.js';
import {
  finalizeScanResult,
  renderScanHtml,
  scanResultToJsonString,
} from './artifacts.js';

function normalizePath(p: string): string {
  return path.resolve(p);
}

function assertDir(root: string): void {
  const r = normalizePath(root);
  if (!fs.existsSync(r) || !fs.statSync(r).isDirectory()) {
    throw new Error('FCGSCAN_INVALID_INPUT: root is not a directory');
  }
}

export type { ScanResult } from './types.js';

export async function runScan(input: {
  root: string;
  entriesFile: string;
}): Promise<ScanResult> {
  assertDir(input.root);
  const root = normalizePath(input.root);
  const entriesFile = normalizePath(input.entriesFile);
  return finalizeScanResult(performScan(root, entriesFile));
}

function atomicWriteFileSync(targetPath: string, body: string): void {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const base = path.basename(targetPath);
  const tmp = path.join(
    dir,
    `.${base}.${process.pid}.${Date.now()}.tmp`,
  );
  try {
    fs.writeFileSync(tmp, body, 'utf8');
    fs.renameSync(tmp, targetPath);
  } catch (e) {
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* ignore */
    }
    throw e;
  }
}

export async function writeScanArtifacts(
  result: ScanResult,
  outJson: string,
  outHtml: string,
): Promise<void> {
  const jsonPath = normalizePath(outJson);
  const htmlPath = normalizePath(outHtml);
  const finalized = finalizeScanResult(result);
  atomicWriteFileSync(jsonPath, scanResultToJsonString(finalized) + '\n');
  atomicWriteFileSync(htmlPath, renderScanHtml(finalized));
}
