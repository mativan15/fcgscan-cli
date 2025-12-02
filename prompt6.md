# Frontend Component Graph Scanner CLI

## Description

Build a command-line tool that scans a frontend source tree under a caller-supplied root directory. The tool performs static analysis only. The tool never executes application code. The tool parses React-bearing files with extensions `.tsx` and `.jsx`. The tool parses Vue Single File Components with extension `.vue`. The tool maps static `import` declarations to resolved file paths. The tool records JSX element names in React-bearing files when those names bind to imported bindings. The tool records Vue template component tags in `.vue` files when those tags bind to imported bindings. The tool builds a directed graph of file-to-file import relationships across all discovered source files. The tool builds a directed graph of component usage relationships from importer file to resolved component module file. The tool classifies component modules that receive zero usage edges from any non-entry scanned file and that are not themselves listed in the entries file as unused components. The tool writes a JSON artifact with a fixed schema. The tool writes an HTML5 report with fixed element identifiers so external tests locate tables and summary blocks without parsing ambiguity.

## Current State

The repository is greenfield. The repository contains no application implementation beyond what this brief requires. External automated tests invoke the published CLI binary and the programmatic API exported from the package entry file. External automated tests validate filesystem outputs and structured return values.

## Required Implementation

### Mandatory runtime and toolchain

You MUST implement the solution in TypeScript source files compiled to JavaScript. You MUST target Node.js release `22.12.0` as the execution environment. You MUST declare `typescript` at version `5.7.2` in `devDependencies`. You MUST use `npm` as the only package manager for dependency installation metadata in `package.json`. You MUST list these runtime `dependencies` with semver ranges that resolve to the stated major.minor lines: `@babel/parser` `^7.26.0`, `@babel/traverse` `^7.26.0`, `@babel/types` `^7.26.0`, `@vue/compiler-sfc` `^3.5.0`, `fast-glob` `^3.3.0`, `typescript` `5.7.2`.

### Mandatory discovery rules

You MUST discover files with `fast-glob` using drive-relative POSIX-style glob strings. You MUST scan under `--root` using glob `**/*.{tsx,jsx,vue}` with `dot` set false. You MUST exclude any path segment equal to `node_modules`. You MUST exclude any path segment equal to `dist`. You MUST exclude any path segment equal to `build`. You MUST exclude any path segment equal to `.git`. You MUST normalize every internal file path to an absolute path using `path.resolve` on the host platform.

### Mandatory parsing pipeline

You MUST parse `.tsx` and `.jsx` files with `@babel/parser` using plugins `typescript`, `jsx`, `classProperties`, `decorators-legacy`. You MUST parse `<script>` blocks inside `.vue` files with the same Babel configuration when the block `lang` attribute is absent. You MUST parse `<script lang="ts">` blocks with the same Babel configuration. You MUST obtain Vue SFC descriptors using `@vue/compiler-sfc` `parse` on the raw file text. You MUST parse Vue `<template>` compile results only to extract static tag names; you MUST treat a template tag as a component reference when the first character of the local tag name is an ASCII uppercase letter `A` through `Z`.

### Mandatory import resolution

You MUST resolve relative specifiers starting with `./` and `../` against the directory of the importing file. You MUST attempt extension substitution in this fixed order when the literal path has no extension: `.tsx`, `.ts`, `.jsx`, `.js`, `.vue`, `/index.tsx`, `/index.ts`, `/index.jsx`, `/index.js`, `/index.vue`. You MUST read `tsconfig.json` located at `path.join(root, "tsconfig.json")` when that file exists. You MUST use the TypeScript `createCompilerHost` and `resolveModuleName` APIs from the `typescript` package with `ModuleResolutionKind.Node10` to resolve bare specifiers and path aliases declared in `compilerOptions.paths` relative to `root`. When `tsconfig.json` is absent you MUST resolve only relative specifiers using the extension substitution list. When a specifier does not resolve you MUST record an `unresolvedImports` array entry on the owning file node without terminating the full scan. You MUST not follow imports into `node_modules` for graph expansion beyond recording the unresolved specifier when resolution fails.

### Mandatory React usage edges

You MUST treat an identifier as a JSX component reference when it appears as the tag name of an opening JSX element and the first code unit of the identifier name is in the range `A` through `Z`. You MUST match that identifier to a binding created by a static `import` declaration in the same module. You MUST resolve the imported module to an absolute file path using the import resolution rules. You MUST add one usage edge from the importing file absolute path to the resolved target absolute path labeled with the imported binding name as `symbol`.

### Mandatory Vue usage edges

You MUST treat a template tag name as a component reference when the first character is in the range `A` through `Z`. You MUST match that name to a binding created by a static `import` declaration in the same SFC script. You MUST resolve the imported module to an absolute file path. You MUST add one usage edge labeled with the imported binding name as `symbol`.

### Mandatory component module classification

You MUST classify a scanned file as a `component` module when at least one of these statements is true. The file extension is `.vue`. The file extension is `.tsx` and the file contains a top-level `export default` of an identifier whose name begins with `A` through `Z`. The file extension is `.jsx` and the file contains a top-level `export default` of an identifier whose name begins with `A` through `Z`. The file contains a named `export` of a `function` declaration whose identifier begins with `A` through `Z`. You MUST classify all other scanned files as `module`. You MUST set `framework` to the string `react` for `.tsx` and `.jsx` files. You MUST set `framework` to the string `vue` for `.vue` files.

### Mandatory entry file handling

You MUST read `--entries-file` as UTF-8 text. You MUST treat each non-empty line that does not start with `#` as a path relative to `--root`. You MUST resolve each entry path with `path.resolve(root, line)`. You MUST reject the run with exit code `1` when any entry path is not a file that exists on disk. You MUST treat entry files as roots for reachability only for the `reachableFromEntries` boolean on each node. You MUST compute reachability with a breadth-first traversal following `importEdges` starting from all entry file nodes present in the graph.

### Mandatory unused classification

You MUST mark a `component` node as unused when its `reachableFromEntries` value is true and its incoming `usageEdges` count from any scanned file is exactly zero and its absolute path is not listed as an entry file. You MUST mark a `component` node as unused when its `reachableFromEntries` value is false and its absolute path is not listed as an entry file. You MUST not mark `module` kind nodes as unused in `unusedComponentPaths`.

### Mandatory JSON output

You MUST write `--out-json` as UTF-8 JSON with no trailing comments. You MUST set top-level `version` to the integer `1`. You MUST include `nodes` as an array of objects with fields `path` string, `kind` string equal to `component` when the classification rules say component, `kind` string equal to `module` when the classification rules say module, `framework` string, `reachableFromEntries` boolean. You MUST include `importEdges` as an array of objects with fields `from` string, `to` string. You MUST include `usageEdges` as an array of objects with fields `from` string, `to` string, `symbol` string. You MUST include `unusedComponentPaths` as an array of strings sorted lexicographically by Unicode code point. You MUST include `usageCounts` as an object mapping each `component` node `path` string to an integer count of distinct `from` values present in `usageEdges` where `to` equals that path. You MUST include `unresolvedImports` as an array of objects with fields `file` string, `specifier` string sorted lexicographically by `file` then `specifier`.

### Mandatory HTML output

You MUST write `--out-html` as UTF-8 HTML5. You MUST include exactly one `table` element with attribute `id="fcgscan-components"`. Each body row `tr` MUST contain two `td` cells: first cell text content equals the component absolute path; second cell text content equals the decimal rendering of the usage count from `usageCounts` for that path. Rows MUST follow ascending lexicographic order by path. You MUST include exactly one `table` element with attribute `id="fcgscan-unused"`. Each body row MUST contain one `td` whose text equals an unused component path. Rows MUST follow the same order as `unusedComponentPaths`. You MUST include exactly one `pre` element with attribute `id="fcgscan-summary"`. The text content MUST be the string `components=` concatenated with the decimal count of `component` nodes, then newline, then `unused=` concatenated with the decimal length of `unusedComponentPaths`, then newline, then `importEdges=` concatenated with the decimal length of `importEdges`, then newline, then `usageEdges=` concatenated with the decimal length of `usageEdges`.

### Mandatory CLI exit codes

You MUST exit with code `0` after successful writes. You MUST exit with code `1` when argv is invalid. You MUST exit with code `1` when the entries file path does not exist. You MUST exit with code `1` when any entry path fails the existence check. You MUST exit with code `1` when `--root` is not a directory. You MUST exit with code `2` when any discovered source file throws during parse after all attempted parses for that file. You MUST print a one-line UTF-8 error message to stderr for codes `1` and `2`.

### Mandatory build and packaging

You MUST compile TypeScript into `dist/`. You MUST set `package.json` field `main` to `dist/index.js`. You MUST set `package.json` field `types` to `dist/index.d.ts`. You MUST expose the programmatic API described below from `dist/index.js`. You MUST register the CLI binary name `fcgscan` pointing to `dist/cli.js` with a shebang `#!/usr/bin/env node` as the first line of `dist/cli.js`.

## Expected Interface

### CLI invocation

#### Entry 1

- Path: `package.json`
- Name: `bin.fcgscan`
- Type: npm bin mapping
- Input: none
- Output: none
- Description: Installing the package makes the `fcgscan` executable available. Running `fcgscan` without arguments prints a usage line listing required flags to stderr and exits `1`.

#### Entry 2

- Path: `dist/cli.js`
- Name: main execution
- Type: CLI entry script
- Input: argv strings after `node` in this fixed order of required flags: `--root <absDir>`, `--entries-file <absFile>`, `--out-json <absFile>`, `--out-html <absFile>`
- Output: process exit code `0`, `1`, `2` per Required Implementation
- Description: Parses argv. Performs full scan. Writes JSON to `--out-json`. Writes HTML to `--out-html`. Never writes partial outputs on exit codes `1` and `2`. Writes both outputs atomically by writing to temporary files in the same directory as each target followed by rename replace.

### Programmatic API

#### Entry 3

- Path: `dist/index.js`
- Name: `runScan`
- Type: function
- Input: `input: { root: string; entriesFile: string }` where `root` is an absolute directory path and `entriesFile` is an absolute file path to the entries list
- Output: `Promise<ScanResult>`
- Description: Performs the same analysis as the CLI without reading argv. Applies the same validation rules for entries. Throws an `Error` with message prefix `FCGSCAN_INVALID_INPUT` when validation fails. Throws an `Error` with message prefix `FCGSCAN_PARSE` when any file fails parse under the rules of exit code `2`.
- Annotations: `export async function runScan(input: { root: string; entriesFile: string }): Promise<ScanResult>`

#### Entry 4

- Path: `dist/index.js`
- Name: `ScanResult`
- Type: interface
- Input: none
- Output: structural type consumed by callers
- Description: Exact shape mirrors the JSON schema in Required Implementation: `version: 1`, `nodes`, `importEdges`, `usageEdges`, `unusedComponentPaths`, `usageCounts`, `unresolvedImports` with identical field names and value constraints. No additional fields.
- Annotations: `export interface ScanResult { ... }`

#### Entry 5

- Path: `dist/index.js`
- Name: `writeScanArtifacts`
- Type: function
- Input: `result: ScanResult`, `outJson: string`, `outHtml: string` where both output paths are absolute
- Output: `Promise<void>`
- Description: Serializes `result` to `outJson` with stable key ordering: `version`, `nodes`, `importEdges`, `usageEdges`, `unusedComponentPaths`, `usageCounts`, `unresolvedImports`. Renders HTML per Mandatory HTML output. Uses the same atomic write strategy as the CLI.
- Annotations: `export async function writeScanArtifacts(result: ScanResult, outJson: string, outHtml: string): Promise<void>`

### Test-facing stability hooks

#### Entry 6

- Path: `dist/cli.js`
- Name: environment variable `FCGSCAN_JSON_STDOUT`
- Type: CLI behavior flag
- Input: when the variable is set to the string `1` before launch, successful runs print the JSON representation of `ScanResult` to stdout after writes
- Output: UTF-8 stdout line containing minified JSON
- Description: Enables black-box tests to capture structured output without reading arbitrary paths when combined with temp directories. When unset the CLI prints nothing to stdout on success.

## Deliverables / Acceptance Criteria

You MUST commit a complete `package.json` with `name` set to `@fcgscan/cli`. You MUST commit `tsconfig.json` with `strict` true. You MUST commit all TypeScript sources under `src/`. You MUST commit build output instructions in `package.json` script `build` that emits `dist/`. The CLI binary `fcgscan` MUST implement every argv rule and exit code in Required Implementation. The function `runScan` MUST return data identical to the JSON that `writeScanArtifacts` would persist for the same inputs aside from whitespace outside JSON string values. The HTML report MUST contain the three documented element ids with ordering and sorting rules exactly as specified. The tool MUST never execute user code from scanned files. The tool MUST complete analysis on a tree of at least five hundred files without unbounded memory growth proportional only to file count and edge count.
