#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { runAuditSuite } from "./audit/index.js";
import { evaluateAuditResults } from "./compare/evaluate.js";
import { loadConfig } from "./config/loadConfig.js";
import { upsertPrComment } from "./report/github.js";
import { formatPrMarkdown } from "./report/markdown.js";
import { formatTerminalReport } from "./report/terminal.js";
import type { AuditReport, WcagLevel } from "./types.js";

const HELP_TEXT = `
vitals-gate — Playwright CI Gate for Core Web Vitals & WCAG 2.1 Contrast

Usage:
  vitals-gate [options]

Options:
  -u, --url <url>          Target URL to audit (repeatable)
  -c, --config <path>      Path to YAML config file (default: ./vitals-gate.yml)
  -b, --baseline <path>    Path to baseline JSON report for regression diffing
  -o, --output <path>      Path to write JSON report (default: <outDir>/report.json)
      --markdown <path>    Path to write PR Markdown report (default: <outDir>/report.md)
      --out-dir <dir>      Directory for screenshots & reports (default: .vitals-gate)
      --wcag <AA|AAA>      WCAG 2.1 conformance level (default: AA)
      --no-screenshots     Disable annotated screenshot capture
      --comment-pr         Post/update GitHub PR comment (requires GITHUB_TOKEN, GITHUB_REPOSITORY, PR_NUMBER)
  -h, --help               Show this help message

Exit Codes:
  0  All budgets and baseline checks passed
  1  One or more performance or accessibility gates failed
  2  Configuration or runtime error
`.trim();

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      url: { type: "string", short: "u", multiple: true },
      config: { type: "string", short: "c" },
      baseline: { type: "string", short: "b" },
      output: { type: "string", short: "o" },
      markdown: { type: "string" },
      "out-dir": { type: "string" },
      wcag: { type: "string" },
      "no-screenshots": { type: "boolean", default: false },
      "comment-pr": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
  });

  if (values.help) {
    console.log(HELP_TEXT);
    process.exit(0);
  }

  const config = loadConfig({
    configPath: values.config,
    urls: values.url,
    outDir: values["out-dir"],
    screenshots: values["no-screenshots"] ? false : undefined,
    wcagLevel: values.wcag as WcagLevel | undefined,
  });

  let baselineReport: AuditReport | undefined;
  if (values.baseline) {
    const basePath = resolve(values.baseline);
    if (!existsSync(basePath)) {
      throw new Error(`Baseline report not found: ${basePath}`);
    }
    baselineReport = JSON.parse(readFileSync(basePath, "utf8")) as AuditReport;
  }

  const results = await runAuditSuite(config);
  const report: AuditReport = {
    version: "0.1.0",
    generatedAt: new Date().toISOString(),
    wcagLevel: config.wcagLevel,
    results,
  };

  const evaluation = evaluateAuditResults(results, config, baselineReport);

  const jsonPath = values.output ? resolve(values.output) : resolve(join(config.outDir, "report.json"));
  const mdPath = values.markdown ? resolve(values.markdown) : resolve(join(config.outDir, "report.md"));

  mkdirSync(dirname(jsonPath), { recursive: true });
  writeFileSync(jsonPath, JSON.stringify(report, null, 2), "utf8");

  const markdown = formatPrMarkdown(evaluation);
  mkdirSync(dirname(mdPath), { recursive: true });
  writeFileSync(mdPath, markdown, "utf8");

  console.log(formatTerminalReport(evaluation));
  console.log(`JSON report:     ${jsonPath}`);
  console.log(`Markdown report: ${mdPath}`);

  if (values["comment-pr"]) {
    const token = process.env.GITHUB_TOKEN;
    const repository = process.env.GITHUB_REPOSITORY;
    const prNumberRaw = process.env.PR_NUMBER ?? process.env.GITHUB_PR_NUMBER;

    if (!token || !repository || !prNumberRaw) {
      throw new Error("--comment-pr requires GITHUB_TOKEN, GITHUB_REPOSITORY, and PR_NUMBER environment variables.");
    }

    const prNumber = Number(prNumberRaw);
    if (!Number.isInteger(prNumber) || prNumber <= 0) {
      throw new Error(`Invalid PR_NUMBER: "${prNumberRaw}"`);
    }

    const res = await upsertPrComment({ token, repository, prNumber }, markdown);
    console.log(`GitHub PR comment ${res.action} (id: ${res.id}).`);
  }

  process.exit(evaluation.passed ? 0 : 1);
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`vitals-gate error: ${message}`);
  process.exit(2);
});
