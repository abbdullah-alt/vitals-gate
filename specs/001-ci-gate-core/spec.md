# Feature Specification: vitals-gate Core CI Gate (v1.0 MVP)

## Problem Statement
Frontend regressions in Core Web Vitals (layout shifts, slow largest paint, sluggish interaction) and accessibility (WCAG 2.1 text contrast failures, runtime console errors) routinely slip into production because manual Lighthouse checks are slow and rarely enforced on every Pull Request.

## Goals
1. Provide an installable TypeScript CLI (`vitals-gate`) that audits one or more URLs using headless Playwright Chromium.
2. Measure **LCP**, **CLS**, **INP**, **console/page errors**, and **deterministic WCAG 2.1 contrast ratios** (AA 4.5:1 normal text, 3.0:1 large text).
3. Support a `vitals-gate.yml` configuration file defining target URLs, viewport, budgets/thresholds, and optional baseline comparison against a saved `main` branch JSON snapshot.
4. Generate an **annotated PNG screenshot** highlighting low-contrast elements and layout-shift regions.
5. Output a clean terminal summary, machine-readable JSON report (usable as a baseline artifact), and a **GitHub PR Markdown comment** (auto-upserted via GitHub REST API when running in GitHub Actions).
6. Ship a ready-to-use `action.yml` for 3-line GitHub Actions adoption, plus Vitest test suite, GitHub Actions CI workflow, and Dockerfile.

## Non-Goals (v1.0)
- Full axe-core rule catalog beyond WCAG 2.1 contrast (keep v1 deterministic, fast, and zero-bloat).
- Hosted SaaS dashboard or database storage (baseline is stored as a JSON file / CI artifact).
- Multi-browser Firefox/WebKit matrices (Chromium is required for standard CWV `PerformanceObserver` APIs).

## Functional Requirements
- **FR-1 (Config):** Load `vitals-gate.yml` if present, merge with CLI flags (`--url`, `--config`, `--baseline`, `--output`, `--out-dir`, `--fail-on-error`), and validate numeric thresholds.
- **FR-2 (CWV Collection):** Inject `PerformanceObserver` init scripts before navigation to record `largest-contentful-paint` (LCP ms), `layout-shift` (CLS score + shifted element bounding boxes), and `event` timing (INP ms after synthetic interaction).
- **FR-3 (WCAG 2.1 Contrast):** Walk visible text-bearing DOM elements, resolve effective opaque background color through ancestor alpha compositing, compute WCAG 2.1 relative luminance and contrast ratio, classify large text (`>= 18pt` / `24px`, or `>= 14pt` / `18.66px` bold), and report failing elements with selector, text snippet, ratio, required ratio, and bounding box.
- **FR-4 (Console & Page Errors):** Record all `console.error` and `pageerror` events per URL.
- **FR-5 (Annotated Screenshots):** Draw non-destructive visual overlay boxes on the page (red for contrast failures, amber for CLS regions) and save an annotated PNG to the output directory.
- **FR-6 (Threshold & Baseline Gate):** Evaluate each URL against configured budgets AND optional baseline regression tolerances (e.g., max LCP regression ms, max CLS delta). Exit with code `0` on pass, `1` on gate failure, `2` on invalid config/runtime error.
- **FR-7 (PR Comment Bot):** Render a Markdown summary table (metrics, budget, baseline delta, status badges, top contrast violations) with a hidden HTML marker (`<!-- vitals-gate-report -->`) so re-runs update the existing PR comment instead of spamming.

## Acceptance Criteria
- [ ] Running `vitals-gate --url <fixture>` against a clean page exits `0` with LCP, CLS, INP, 0 console errors, and 0 contrast violations.
- [ ] Running `vitals-gate --url <bad-fixture>` against a page with low-contrast text, a layout shift, and a console error exits `1`, reports exact violations, and writes an annotated PNG screenshot + JSON report.
- [ ] Comparing against a saved baseline JSON detects regressions exceeding configured deltas.
- [ ] Unit tests cover WCAG contrast math, alpha compositing, config loading, baseline/threshold evaluation, and PR Markdown rendering, and all pass via `npm test`.
- [ ] Single-page local audit finishes in `< 20s`.
