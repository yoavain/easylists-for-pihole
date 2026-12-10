# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This repo fetches upstream EasyList ad-blocking filter lists, extracts valid domain entries, deduplicates/sorts them, and writes Pi-Hole–compatible blocklists to `generated/`. The nightly CI workflow runs the parser automatically and opens a PR to update `generated/` on `main`.

## Commands

```bash
npm run build          # eslint + type-check + unit tests (CI gate)
npm run parse          # fetch upstream lists and write to generated/ and raw/
npm run parse-and-test # parse then validate generated files
npm run test           # unit tests (test/)
npm run test-generated # integration tests against generated/ files
npm run eslint         # lint src/, test/, resources/, *.ts
npm run eslint:fix     # lint with auto-fix
npm run type-check     # tsc --build (no emit)
```

Run a single test file:
```bash
npx jest test/parser.test.ts
```

## Architecture

```
resources/input.ts      # defines InputType and getInput() — maps output filename -> upstream source(s)
src/parser.ts           # core logic: fetch, filter, deduplicate, write
src/index.ts            # entrypoint: calls parse()
test/parser.test.ts     # unit tests for the filters and parse() with mocked I/O
test-generated/         # integration test: reads actual generated/ files and validates them
generated/              # output .txt files (one per list, committed to main via nightly PR)
raw/                    # intermediate raw downloads (gitignored, created during parse)
```

### Path aliases (tsconfig + jest)
- `~src/*` → `src/*`
- `~resources/*` → `resources/*`
- `~test/*` → `test/*`

### Parser logic (`src/parser.ts`)
- `filterDomains(content)` — regex-extracts bare domains from EasyList format: lines matching `||domain^` or `||domain^$` (no wildcards, no type options, no path separators). Returns sorted unique array.
- `filterDomainList(content)` — the same for a file with one bare domain per line, used for `{ domainList: url }` sources.
- Both filters drop IP addresses.
- `parse()` — reads `getInput()`, fetches each source in parallel, saves raw text to `raw/<target>-input<N>.txt`, applies the filter for the source type, merges across multiple sources per target, deduplicates, sorts, writes to `generated/<name>.txt`. Returns a `Stats` map of source URL -> domain count.

### HTTP client (native `fetch`)
The repo has zero runtime dependencies. `fetchText` in `src/parser.ts` wraps native `fetch` with a non-2xx guard and retries. Node >= 26.5.0 is required: older undici aborts the process on the `easylist.to` sources. Do not lower `engines.node` or add an HTTP library without reading `docs/http-client.md`.

### Adding a new list
Edit `resources/input.ts`: add a new key (becomes the output filename) with an array of sources. A string is an EasyList-format URL; `{ domainList: url }` is a bare domain list.

## CI Workflows

- **`pr.yml` (Code CI)**: runs `npm run build` on PRs and pushes to `main`. PRs that change only `generated/` are skipped.
- **`nightly.yml`**: daily at 03:37 UTC, or on a manual trigger — runs `npm run parse && npm run test-generated`, commits results to a `generated` branch, and auto-merges a PR into `main` if anything changed.
