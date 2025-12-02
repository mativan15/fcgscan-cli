# Rubrics (RC6 — Frontend Component Graph Scanner)

Supplemental audit criteria for **RC6/prompt6.md** (the Frontend Component Graph Scanner brief). They intentionally do **not** track unrelated prompts (for example **RC4/prompt4.md**). These rows focus on what a reviewer can **verify in source** and what the black-box unit suite **does not fully pin** (including items noted as deferred in `tests/harness.mjs`). Each criterion is **one** idea and **positively** phrased.

**Weights:** `5` = mandatory for a strong response, `3` = important, `1` = nice to have.  
**Dimensions:** `instruction_following`, `code_correctness`, `code_quality`, `code_clarity`, `code_efficiency`.

| # | Criterion | Weight | Dimension |
|---|-----------|--------|-----------|
| 1 | Code parses `.tsx` and `.jsx` files with `@babel/parser` using the plugins `typescript`, `jsx`, `classProperties`, and `decorators-legacy`. | 5 | code_correctness |
| 2 | Code reads each `.vue` file as UTF-8 text and obtains the SFC descriptor by calling `@vue/compiler-sfc` `parse` on that raw text. | 5 | code_correctness |
| 3 | Code parses Vue `<script>` source with `@babel/parser` when the `lang` attribute is absent or equals `ts`, using the plugins `typescript`, `jsx`, `classProperties`, and `decorators-legacy`. | 5 | code_correctness |
| 4 | Code obtains Vue script body text from the SFC descriptor returned by `parse`, rather than from ad hoc string slicing of the `.vue` file outside that descriptor. | 5 | code_quality |
| 5 | Code derives Vue template local tag names from `<template>` compile results produced by `@vue/compiler-sfc` for that SFC. | 5 | instruction_following |
| 6 | Code emits a Vue template usage edge only when the local tag’s first character is ASCII uppercase `A`–`Z` and the name resolves to a static `import` binding in the same SFC script. | 5 | code_correctness |
| 7 | Code emits a JSX usage edge only when the opening tag is a JSX identifier whose first character is ASCII uppercase `A`–`Z` and that identifier resolves to a static `import` binding in the same module. | 5 | code_correctness |
| 8 | Code discovers sources with `fast-glob` using glob `**/*.{tsx,jsx,vue}`, option `dot: false`, and ignore rules that exclude `node_modules`, `dist`, `build`, and `.git`. | 5 | instruction_following |
| 9 | Code resolves extensionless relative specifiers by probing candidate files in the fixed order `.tsx`, `.ts`, `.jsx`, `.js`, `.vue`, then `index.tsx`, `index.ts`, `index.jsx`, `index.js`, `index.vue` under the resolved directory. | 5 | code_correctness |
| 10 | When `tsconfig.json` exists at the scan root, code resolves bare specifiers using TypeScript `createCompilerHost` and `resolveModuleName` with `ModuleResolutionKind.Node10`. | 5 | code_correctness |
| 11 | Code normalizes graph file paths to absolute host paths using `path.resolve` (or equivalent) before storing them in the scan result. | 3 | code_correctness |
| 12 | Code computes `reachableFromEntries` by breadth-first traversal from every entry file in the graph, following only `importEdges` (not `usageEdges`) to reach further files. | 5 | code_correctness |
| 13 | Code reads scanned sources from disk as text and limits processing to static analysis via `@babel/parser`, `@vue/compiler-sfc`, and related non-executing steps required by the prompt. | 5 | instruction_following |
| 14 | Code writes the JSON artifact atomically (temp file in the target directory, then rename) and writes the HTML artifact the same way. | 3 | code_quality |
| 15 | Code expands the import graph using an explicit queue or worklist with iterative control flow, avoiding nested synchronous recursion per hop along import chains. | 3 | code_efficiency |
| 16 | Code tracks discovered files with hash-based membership such as a `Set` or map keyed by path string while the graph grows. | 3 | code_efficiency |
| 17 | Code separates scan analysis, CLI entry, and artifact serialization into distinct units and routes CLI and programmatic callers through the same analysis implementation. | 3 | code_quality |
| 18 | Names of functions, types, and key variables clearly reflect domain concepts such as import resolution, component usage, reachability, and artifact paths. | 3 | code_clarity |
| 19 | The TypeScript project enables `strict` mode, emits declaration files into `dist/`, and the `types` field in `package.json` points to that emitted declaration entry. | 3 | instruction_following |
| 20 | All tool implementation `.ts` sources are located only inside the package’s `src/` directory. | 3 | instruction_following |
| 21 | When `FCGSCAN_JSON_STDOUT` is `1`, the CLI prints the `ScanResult` JSON to stdout on success as a single minified line with no other stdout output on that success path. | 1 | instruction_following |

## Fulfillment confirmations (positive checklist)

Use each row to record that the corresponding rubric is satisfied. Phrasing is affirmative and suitable for sign-off.

| # | Confirmed: the implementation… |
|---|--------------------------------|
| 1 | Parses every `.tsx` and `.jsx` file with `@babel/parser` and includes `typescript`, `jsx`, `classProperties`, and `decorators-legacy` on each parse. |
| 2 | Reads `.vue` files as UTF-8 and builds the SFC descriptor with `@vue/compiler-sfc` `parse` on that raw string. |
| 3 | Feeds qualifying Vue `<script>` blocks (`lang` absent or `ts`) to `@babel/parser` with `typescript`, `jsx`, `classProperties`, and `decorators-legacy`. |
| 4 | Pulls Vue script text from the parsed SFC descriptor instead of hand-cutting the `.vue` source without the descriptor. |
| 5 | Obtains Vue template tag names from `<template>` compile output produced by `@vue/compiler-sfc` for that SFC. |
| 6 | Adds Vue template usage edges only for uppercase-leading local tags that match a static `import` in the same SFC script. |
| 7 | Adds JSX usage edges only for uppercase-leading JSX identifiers that match a static `import` in the same module. |
| 8 | Runs `fast-glob` with `**/*.{tsx,jsx,vue}`, `dot: false`, and ignores that drop `node_modules`, `dist`, `build`, and `.git`. |
| 9 | For extensionless relatives, tries candidate files in the mandated `.tsx`→`.ts`→…→`index.vue` order under the resolved path. |
| 10 | With root `tsconfig.json`, resolves bare specifiers through `createCompilerHost`, `resolveModuleName`, and `ModuleResolutionKind.Node10`. |
| 11 | Stores graph paths as absolute paths from `path.resolve` (or equivalent) before they appear in results. |
| 12 | Marks reachability with BFS from all entries, advancing only along `importEdges`, never `usageEdges`. |
| 13 | Treats the scan as static analysis: file text plus `@babel/parser` / `@vue/compiler-sfc` (and similar non-running steps), not executing the app under scan. |
| 14 | Persists JSON and HTML each through a same-directory temp file followed by rename to the final path. |
| 15 | Grows the import graph with a queue or worklist and iterative hops, not deep synchronous recursion per link. |
| 16 | Remembers discovered files with a `Set` or path-keyed map so membership stays predictable as the graph grows. |
| 17 | Keeps scan core, CLI, and writers in separate modules while both CLI and `runScan` call the same scan routine. |
| 18 | Names functions, types, and key variables so their roles (imports, usage, reachability, paths) are obvious to a reader. |
| 19 | Ships `strict` TypeScript, emits `.d.ts` into `dist/`, and points `package.json` `types` at that entry. |
| 20 | Houses all implementation `.ts` files under `src/` only. |
| 21 | On success with `FCGSCAN_JSON_STDOUT=1`, emits one minified JSON line of `ScanResult` on stdout and nothing else on stdout. |
