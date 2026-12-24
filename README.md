# vitals-gate

[![CI](https://github.com/abbdullah-alt/vitals-gate/actions/workflows/ci.yml/badge.svg)](https://github.com/abbdullah-alt/vitals-gate/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

**Playwright CI gate & CLI for Core Web Vitals (LCP, CLS, INP), console errors, and deterministic WCAG 2.1 contrast regressions.**

Run headless Chromium on every Pull Request in `< 20s`, compare against your `main` branch baseline, fail builds on regressions, and auto-post an annotated PR summary comment.

![Annotated Playwright audit screenshot highlighting WCAG contrast violations and CLS layout shifts](./docs/screenshots/annotated-audit-demo.png)

---

## 3-Line GitHub Action Adoption

```yaml
- uses: abbdullah-alt/vitals-gate@v1
  with:
    url: https://your-preview-url.example.com
    github-token: ${{ secrets.GITHUB_TOKEN }}
```

## Quick Start (CLI)

```bash
# Audit a single URL with default WCAG 2.1 AA & Core Web Vitals budgets
npx vitals-gate --url https://example.com

# Audit using a YAML config file and compare against a main-branch baseline
npx vitals-gate --config vitals-gate.yml --baseline main-report.json

# Enforce WCAG 2.1 AAA contrast thresholds
npx vitals-gate --url https://example.com --wcag AAA
```

## Architecture

For a deep dive into the step-by-step execution pipeline, tech stack, and why alternatives (Lighthouse, Puppeteer, axe-core, Octokit, Jest) were not used, see [**HOW_IT_WORKS.md**](./HOW_IT_WORKS.md).

```mermaid
flowchart LR
  CLI["CLI / GitHub Action"] --> CFG["YAML Config & Budgets"]
  CFG --> PW["Playwright Chromium Runner"]
  PW --> CWV["CWV PerformanceObserver (LCP, CLS, INP)"]
  PW --> CON["Console & Page Error Listener"]
  PW --> A11Y["Deterministic WCAG 2.1 Contrast Engine"]
  PW --> SHOT["Annotated PNG Overlay"]
  CWV & CON & A11Y --> EVAL["Threshold & Baseline Evaluator"]
  EVAL --> TERM["Terminal Report"]
  EVAL --> JSON["JSON Baseline Artifact"]
  EVAL --> PR["GitHub PR Comment Bot"]
```

## Configuration (`vitals-gate.yml`)

See [`vitals-gate.example.yml`](./vitals-gate.example.yml) for a full template:

```yaml
urls:
  - http://localhost:3000
  - http://localhost:3000/pricing

wcagLevel: AA # AA (4.5:1 / 3.0:1) or AAA (7.0:1 / 4.5:1)
settleMs: 800
screenshots: true

budgets:
  lcpMs: 2500
  cls: 0.1
  inpMs: 200
  maxConsoleErrors: 0
  maxContrastViolations: 0

baselineTolerance:
  lcpMsDelta: 250
  clsDelta: 0.02
  inpMsDelta: 40
  contrastViolationsDelta: 0
```

## Verified Local Benchmarks

Measured locally on Node 24 + Playwright Chromium against the bundled HTML fixtures:

| Fixture | Runtime | LCP | CLS | Console Errors | WCAG AA Violations | Exit Code |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `tests/fixtures/good.html` | **1.77s** | 1112 ms | 0.0000 | 0 | 0 | `0` (Pass) |
| `tests/fixtures/bad.html` | **2.20s** | 128 ms | 0.0195 | 1 | 2 (`1.92:1`, `2.05:1`) | `1` (Fail) |

## Docker Usage

```bash
docker build -t vitals-gate .
docker run --rm -v "$(pwd)/.vitals-gate:/app/.vitals-gate" vitals-gate --url https://example.com
```

## Development

```bash
npm install
npx playwright install chromium
npm run typecheck
npm test
npm run build
```

## Exit Codes

- `0` — All performance budgets, accessibility checks, and baseline deltas passed.
- `1` — One or more CI gate checks failed.
- `2` — Invalid configuration or runtime error.
