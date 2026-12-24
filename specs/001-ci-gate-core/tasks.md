# Implementation Tasks: vitals-gate v1.0 MVP

- [x] **T001** Project scaffolding: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `vitals-gate.example.yml`
- [x] **T002** Core domain types in `src/types.ts`
- [x] **T003** YAML config loader, defaults & validation in `src/config/loadConfig.ts`
- [x] **T004** Pure WCAG 2.1 luminance, alpha compositing & contrast engine in `src/audit/contrast.ts`
- [x] **T005** Headless Playwright runner (CWV LCP/CLS/INP, console/page errors, DOM contrast scan, annotated screenshots) in `src/audit/runner.ts` and `src/audit/index.ts`
- [x] **T006** Threshold & baseline regression evaluator in `src/compare/evaluate.ts`
- [x] **T007** Terminal reporter (`src/report/terminal.ts`), PR Markdown formatter (`src/report/markdown.ts`), and GitHub PR comment upsert (`src/report/github.ts`)
- [x] **T008** CLI entrypoint (`src/cli.ts`) and programmatic exports (`src/index.ts`)
- [x] **T009** GitHub Action (`action.yml`), CI workflow (`.github/workflows/ci.yml`), and `Dockerfile`
- [x] **T010** Vitest unit tests (`tests/contrast.test.ts`, `tests/config.test.ts`, `tests/evaluate.test.ts`, `tests/markdown.test.ts`) + HTML fixtures (`tests/fixtures/good.html`, `tests/fixtures/bad.html`)
- [x] **T011** End-to-end verification (`typecheck`, `build`, `vitest`, live Playwright audit on good & bad fixtures, capture demo screenshot into `docs/screenshots/`)
- [x] **T012** Comprehensive `README.md` with architecture diagram, 3-line GitHub Action snippet, CLI usage, real benchmark numbers, and embedded screenshot
- [x] **T013** Queue all atomic commits into `Commit-Plan.docx` (with `README.md` + screenshot first) — zero local `git commit`s today since GitHub daily quota is 20/20
