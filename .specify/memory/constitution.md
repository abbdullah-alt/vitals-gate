# vitals-gate Constitution

## Core Identity
`vitals-gate` is an open-source, zero-fluff Web Performance & Accessibility CI Gate distributed as an npm CLI (`npx vitals-gate`) and a GitHub Action. It audits live or preview URLs in headless Playwright and blocks Pull Requests that introduce Core Web Vitals or WCAG 2.1 contrast regressions.

## Non-Negotiable Engineering Principles

### 1. Deterministic & Reproducible Audits
- All WCAG 2.1 contrast calculations MUST be deterministic (pure sRGB luminance math on computed foreground/background colors, resolving alpha compositing against ancestor backgrounds).
- Core Web Vitals (LCP, CLS, INP) MUST be collected via standard browser `PerformanceObserver` APIs inside headless Chromium (Playwright), with configurable warmup and settle windows.
- Console errors and uncaught page errors MUST be captured cleanly per audited URL.

### 2. Fast CI Execution Budget
- Default single-URL audit MUST complete in **< 20 seconds** on standard CI runners.
- Browser instances MUST be reused across URLs within a run and closed cleanly in `finally` blocks to prevent orphaned Chromium processes.

### 3. Clean TypeScript Architecture
- Strict TypeScript (`"strict": true`, ESM `"type": "module"`, Node 20+).
- Clear separation of concerns:
  - `src/config/` — YAML config loading, defaults, and schema validation
  - `src/audit/` — Playwright runner, Core Web Vitals collector, deterministic WCAG 2.1 contrast engine, screenshot annotator
  - `src/compare/` — Threshold evaluation and `main`-branch baseline diffing
  - `src/report/` — Terminal table, JSON baseline output, and GitHub PR Markdown comment formatter + GitHub API upsert
  - `src/cli/` — CLI argument parser and entrypoint
  - `src/action/` — GitHub Action entrypoint (`@actions/core` / `GITHUB_TOKEN`)
- Zero `any` in public interfaces; all domain models typed explicitly.

### 4. Verification & Testing Standards
- Pure logic (WCAG luminance/contrast math, alpha blending, YAML config parsing, threshold & baseline comparison, Markdown PR report formatting) MUST have unit tests in Vitest (`tests/`).
- End-to-end verification MUST run the compiled CLI against a local fixture page in real headless Playwright to confirm real metrics, contrast detection, annotated screenshot generation, and exit codes (`0` pass, `1` gate failure, `2` runtime/config error).

### 5. Developer Experience (DX)
- 3-line GitHub Actions YAML adoption (`uses: abbdullah-alt/vitals-gate@v1`).
- Zero-config sensible defaults (`vitals-gate --url https://example.com`) with optional `vitals-gate.yml` config file.
- Actionable failure messages showing exact metric values, budget thresholds, baseline deltas, and offending CSS selectors.
