# How `vitals-gate` Works — Architecture, Stack & Tradeoffs

This document explains how `vitals-gate` executes an end-to-end performance and accessibility audit, which languages and tools it uses, and **why** each choice was made over popular alternatives.

---

## 1. End-to-End Execution Pipeline

```mermaid
flowchart TD
  A["1. CLI / GitHub Action Entry (src/cli.ts)"] --> B["2. Load & Validate YAML Config (src/config/loadConfig.ts)"]
  B --> C["3. Launch Headless Chromium (src/audit/runner.ts)"]
  C --> D["4. Inject PerformanceObservers (LCP, CLS, INP) + Error Listeners"]
  D --> E["5. Navigate, Settle & Synthetic Click"]
  E --> F["6. DOM TreeWalker + Deterministic WCAG 2.1 Contrast (src/audit/contrast.ts)"]
  F --> G["7. Draw Red/Amber Overlay Boxes & Capture Annotated PNG"]
  G --> H["8. Evaluate Budgets & main-Branch Baseline Deltas (src/compare/evaluate.ts)"]
  H --> I["9. Write JSON + Markdown + Terminal Output + PR Comment (src/report/*)"]
  I --> J["10. Exit 0 (Pass) / 1 (Gate Fail) / 2 (Runtime Error)"]
```

### Step-by-Step Walkthrough

1. **Configuration & CLI Merge (`src/config/loadConfig.ts`)**
   - Loads `vitals-gate.yml` if present in the repository root, merges CLI flags (`--url`, `--wcag`, `--baseline`, `--out-dir`), and validates all numeric thresholds and viewport dimensions before launching a browser.
2. **Pre-Navigation Instrumentation (`src/audit/runner.ts`)**
   - Launches one headless Chromium instance and reuses it across all target URLs (each URL gets an isolated `BrowserContext`).
   - Calls `page.addInitScript()` **before** `page.goto()` so `PerformanceObserver` listeners are active from millisecond 0:
     - `largest-contentful-paint` → tracks **LCP** (ms).
     - `layout-shift` (filtering `!hadRecentInput`) → accumulates **CLS** and stores the exact `DOMRect` bounding boxes of every shifted element.
     - `event` (`durationThreshold: 0`) → tracks **INP** (ms).
   - Attaches `page.on("console")` and `page.on("pageerror")` to catch runtime JavaScript errors.
3. **Navigation & Settle**
   - Navigates with `waitUntil: "networkidle"` (gracefully falling back to `"load"` for streaming/WebSocket pages), waits `settleMs` (default `800ms`), and performs a harmless synthetic click at `(2, 2)` to finalize LCP and exercise interaction timing.
4. **Deterministic WCAG 2.1 Contrast Scan (`src/audit/contrast.ts`)**
   - Uses a `document.createTreeWalker` inside the page to visit every visible text-bearing element and collect its computed `color`, font size, font weight, bounding box, and ancestor `backgroundColor` stack.
   - Computes contrast ratios in pure Node.js TypeScript:
     - Parses `#rgb`, `#rrggbb`, `rgb()`, `rgba()`, and `transparent`.
     - Alpha-composites semi-transparent ancestor backgrounds top-to-bottom over a `#ffffff` canvas.
     - Applies the exact WCAG 2.1 sRGB linearization and relative luminance formula: `L = 0.2126R + 0.7152G + 0.0722B`.
     - Classifies large text (`>= 24px` or `>= 18.66px` bold) and checks against AA (`4.5:1` / `3.0:1`) or AAA (`7.0:1` / `4.5:1`).
5. **Annotated Screenshot Capture**
   - Injects a temporary `pointer-events: none` overlay layer (`data-vitals-gate-overlay`) drawing **red boxes** (`A11Y #N`) on contrast violations and **amber boxes** (`CLS #N`, right-aligned to prevent label overlap) on layout-shift regions, captures a PNG screenshot, and removes the overlay.
6. **Budget & Baseline Gate Evaluation (`src/compare/evaluate.ts`)**
   - Checks each metric against both **absolute budgets** (e.g., `lcpMs <= 2500`) and optional **`main`-branch baseline regression tolerances** (e.g., fail if a PR degrades LCP by more than `+250ms`, even if it is still under `2500ms`).
7. **Reporting & PR Comment Bot (`src/report/*`)**
   - Prints a scannable CLI summary (`terminal.ts`), writes `report.json` (reusable as a baseline artifact) and `report.md` (`markdown.ts`).
   - When `--comment-pr` is set, calls the GitHub REST API (`github.ts`) to find any existing comment containing `<!-- vitals-gate-report -->` and `PATCH`es it in place (or `POST`s a new one), preventing PR comment spam.
   - Exits `0` (all passed), `1` (gate failed), or `2` (invalid config/runtime error).

---

## 2. Tools & Languages Used — and Why Counterparts Were Not Used

| Layer | Chosen Tool / Language | Counterparts Considered | Why We Chose Ours (and Skipped the Counterparts) |
| :--- | :--- | :--- | :--- |
| **Language** | **TypeScript (strict ESM)** | JavaScript, Python, Go, Rust | **vs. JS:** Static types catch schema/metric bugs at compile time and give clean `.d.ts` exports for library users.<br>**vs. Python/Go/Rust:** npm (`npx vitals-gate`) and GitHub Actions are native to the Node.js ecosystem; frontend teams already have Node in CI and adopt `npx` tools with zero friction. |
| **Runtime** | **Node.js 20+ (Native ESM)** | Bun, Deno, CommonJS | **vs. Bun/Deno:** GitHub Actions runners (`actions/setup-node`) ship Node everywhere; targeting Node 20+ maximizes adoption.<br>**vs. CommonJS:** Native ESM (`NodeNext`) is the modern JS standard and aligns cleanly with Vitest and TypeScript 5.8. |
| **Browser Automation** | **Playwright (Chromium)** | Puppeteer, Lighthouse CI, Cypress, Selenium | **vs. Puppeteer:** Playwright has cleaner context isolation, stronger auto-waiting, built-in `addInitScript`, and first-class official Docker images.<br>**vs. Lighthouse CI:** Lighthouse is heavy and slow (often 30–90s per URL) and doesn't natively draw custom WCAG/CLS bounding boxes. `vitals-gate` finishes local/preview checks in `2–5s`.<br>**vs. Cypress/Selenium:** Too heavyweight and slow for a sub-20s headless PR gate. |
| **Accessibility Engine** | **Custom Deterministic WCAG 2.1 Math (`contrast.ts`)** | `axe-core`, `pa11y` | **vs. `axe-core` / `pa11y`:** `axe-core` is great for broad audits but adds bundle bloat and opaque heuristics. Writing the WCAG 2.1 luminance + alpha-compositing engine from scratch makes results 100% deterministic, fast, zero-dependency, unit-testable in milliseconds, and directly gives exact bounding boxes for screenshot annotations. |
| **CLI Arg Parsing** | **Node.js built-in `util.parseArgs`** | `commander`, `yargs`, `oclif` | **vs. Commander/Yargs/oclif:** Node 20+ ships a rock-solid typed argument parser in the standard library—zero extra dependencies, smaller install footprint, faster cold start. |
| **GitHub PR Bot HTTP** | **Node.js built-in `fetch` (REST API)** | `@octokit/rest`, `axios` | **vs. Octokit/Axios:** Upserting a single PR comment only needs 3 standard REST endpoints (`GET` comments, `POST`, `PATCH`). Native `fetch` avoids pulling dozens of transitive Octokit packages. |
| **Config Format** | **YAML (`yaml` package)** | JSON, TOML, JS config files | **vs. JSON:** JSON lacks comments, which teams need to document why a budget is set to a specific value.<br>**vs. JS config:** Executing arbitrary user JS config adds security & ESM/CJS loader complexity.<br>**vs. TOML:** YAML is already native to GitHub Actions workflows. |
| **Test Runner** | **Vitest** | Jest, Mocha, Node test runner | **vs. Jest:** Jest struggles with native TypeScript + ESM (`ts-jest` boilerplate and slow transforms). Vitest runs TypeScript ESM out of the box in `<2s`.<br>**vs. Mocha:** Requires separate assertion and mocking libraries. |
| **GitHub Action Type** | **Composite Action (`action.yml`)** | Docker Action, Pre-bundled Node Action (`ncc`) | **vs. Docker Action:** Docker Actions rebuild/pull gigabyte images on every run and only work on Linux.<br>**vs. `ncc` bundle:** Playwright's native browser binaries cannot be cleanly single-file bundled with `ncc`. A composite action runs natively with cached Node + Playwright Chromium. |

---

## 3. Summary of Design Philosophy

`vitals-gate` optimizes for **speed (`< 20s` per PR)**, **minimal dependencies** (only `playwright` and `yaml` at runtime), **deterministic math**, and **3-line CI adoption**. Every architectural decision avoids unnecessary framework weight while keeping the codebase modular and easy to extend.
