# Technical Plan: vitals-gate v1.0 MVP

## Architecture & Module Layout

```text
vitals-gate/
├── action.yml                    # GitHub Marketplace composite/node action
├── Dockerfile                    # Playwright-ready container image
├── package.json                  # npm package + bin ("vitals-gate")
├── tsconfig.json                 # Strict NodeNext/ESM TypeScript config
├── vitest.config.ts              # Vitest test configuration
├── vitals-gate.example.yml       # Example YAML configuration
├── .github/workflows/ci.yml      # Build, typecheck, test, and self-audit CI
├── src/
│   ├── types.ts                  # Shared domain types & interfaces
│   ├── config/
│   │   └── loadConfig.ts         # YAML loader, defaults, CLI override merge, validation
│   ├── audit/
│   │   ├── contrast.ts           # Pure WCAG 2.1 sRGB luminance, alpha compositing & contrast math
│   │   ├── runner.ts             # Headless Playwright runner (CWV, console errors, DOM contrast, annotated PNG)
│   │   └── index.ts              # Audit orchestrator across URLs
│   ├── compare/
│   │   └── evaluate.ts           # Budget & baseline regression evaluator
│   ├── report/
│   │   ├── terminal.ts           # Clean CLI summary printer
│   │   ├── markdown.ts           # GitHub PR Markdown table + violation breakdown
│   │   └── github.ts             # GitHub REST API PR comment upsert (create or PATCH)
│   ├── cli.ts                    # Executable CLI entrypoint (#!/usr/bin/env node)
│   └── index.ts                  # Programmatic library exports
└── tests/
    ├── contrast.test.ts          # WCAG 2.1 luminance, contrast, alpha compositing tests
    ├── config.test.ts            # YAML config parsing & defaults tests
    ├── evaluate.test.ts          # Threshold & baseline diffing tests
    ├── markdown.test.ts          # PR Markdown report formatting tests
    └── fixtures/
        ├── good.html             # Clean passing test page
        └── bad.html              # Low-contrast + CLS + console error test page
```

## Key Technical Decisions
1. **Minimal Runtime Dependencies:** Use `playwright`, `yaml`, and Node 20+ native `fetch` (for GitHub REST API PR comments) + native `util.parseArgs` (for CLI args). No heavy Octokit or Commander bloat needed.
2. **Deterministic WCAG 2.1 Contrast:** Pure TypeScript color parser + alpha compositor + luminance formula in `src/audit/contrast.ts`, mirrored in the browser evaluation pass so contrast math is 100% unit-testable and deterministic.
3. **Annotated Screenshots:** Inject a temporary pointer-events-none overlay container (`data-vitals-gate-overlay`) with crisp numbered badges & outlines for contrast violations (red) and layout-shift sources (amber) right before `page.screenshot()`, then remove it cleanly.
4. **GitHub Action (`action.yml`):** Composite action that runs `node` / `npx` against the compiled CLI, posts/updates the PR comment when `github-token` is provided, and uploads the JSON report & annotated screenshots.

## Verification Strategy
1. `npm run typecheck` (`tsc --noEmit`) — zero TypeScript errors.
2. `npm run build` (`tsc`) — compiles cleanly to `dist/`.
3. `npm test` (`vitest run`) — all unit tests pass.
4. Live end-to-end Playwright test against `tests/fixtures/good.html` (exit `0`) and `tests/fixtures/bad.html` (exit `1`, annotated PNG + JSON report verified, `< 20s` runtime).
