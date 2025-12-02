#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { finalizeScanResult, scanResultToJsonString, renderScanHtml } from './artifacts.js';
import { performScan } from './scanner.js';

function normalizePath(p: string): string {
  return path.resolve(p);
}

function usageLine(): string {
  return 'usage: fcgscan --root <dir> --entries-file <file> --out-json <file> --out-html <file>';
}

function parseArgs(argv: string[]): {
  root: string;
  entriesFile: string;
  outJson: string;
  outHtml: string;
} | null {
  const m = new Map<string, string>();
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i];
    const val = argv[i + 1];
    if (typeof flag !== 'string' || !flag.startsWith('--')) return null;
    if (typeof val !== 'string' || val === '') return null;
    m.set(flag, val);
  }
  const root = m.get('--root');
  const entriesFile = m.get('--entries-file');
  const outJson = m.get('--out-json');
  const outHtml = m.get('--out-html');
  if (!root || !entriesFile || !outJson || !outHtml) return null;
  if (m.size !== 4) return null;
  return { root, entriesFile, outJson, outHtml };
}

function atomicWriteFileSync(targetPath: string, body: string): void {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const base = path.basename(targetPath);
  const tmp = path.join(dir, `.${base}.${process.pid}.${Date.now()}.tmp`);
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

function main(): void {
  const argv = process.argv.slice(2);
  if (argv.length === 0) {
    console.error(usageLine());
    process.exit(1);
  }
  const args = parseArgs(argv);
  if (!args) {
    console.error(usageLine());
    process.exit(1);
  }

  const rootAbs = normalizePath(args.root);
  if (!fs.existsSync(rootAbs) || !fs.statSync(rootAbs).isDirectory()) {
    console.error('FCGSCAN_INVALID_INPUT: root is not a directory');
    process.exit(1);
  }

  const entriesAbs = normalizePath(args.entriesFile);
  if (!fs.existsSync(entriesAbs) || !fs.statSync(entriesAbs).isFile()) {
    console.error('FCGSCAN_INVALID_INPUT: entries file does not exist');
    process.exit(1);
  }

  const outJsonAbs = normalizePath(args.outJson);
  const outHtmlAbs = normalizePath(args.outHtml);

  let result;
  try {
    result = performScan(rootAbs, entriesAbs);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.startsWith('FCGSCAN_INVALID_INPUT')) {
      console.error(msg);
      process.exit(1);
    }
    if (msg.startsWith('FCGSCAN_PARSE')) {
      console.error(msg);
      process.exit(2);
    }
    console.error(`FCGSCAN_PARSE: ${msg}`);
    process.exit(2);
  }

  const finalized = finalizeScanResult(result);
  try {
    atomicWriteFileSync(outJsonAbs, scanResultToJsonString(finalized) + '\n');
    atomicWriteFileSync(outHtmlAbs, renderScanHtml(finalized));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(msg);
    process.exit(1);
  }

  if (process.env.FCGSCAN_JSON_STDOUT === '1') {
    process.stdout.write(scanResultToJsonString(finalized));
  }

  process.exit(0);
}

main();
