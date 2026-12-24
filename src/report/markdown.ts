import type { GateEvaluation, MetricCheck } from "../types.js";

export const PR_COMMENT_MARKER = "<!-- vitals-gate-report -->";

function formatVal(check: MetricCheck): string {
  if (check.metric === "lcpMs" || check.metric === "inpMs") return `${check.actual} ms`;
  return String(check.actual);
}

function formatBudget(check: MetricCheck): string {
  if (check.metric === "lcpMs" || check.metric === "inpMs") return `<= ${check.budget} ms`;
  return `<= ${check.budget}`;
}

function formatDelta(check: MetricCheck): string {
  if (check.delta === undefined) return "—";
  const sign = check.delta > 0 ? "+" : "";
  const unit = check.metric === "lcpMs" || check.metric === "inpMs" ? " ms" : "";
  return `${sign}${check.delta}${unit}`;
}

export function formatPrMarkdown(evaluation: GateEvaluation): string {
  const badge = evaluation.passed ? "✅ Passed" : "❌ Failed";
  const lines: string[] = [
    PR_COMMENT_MARKER,
    `## vitals-gate CI Report — ${badge}`,
    "",
    `Audited **${evaluation.evaluations.length}** URL(s) in **${(evaluation.totalDurationMs / 1000).toFixed(2)}s**${
      evaluation.baselineLoaded ? " (compared against `main` baseline)" : ""
    }.`,
    "",
  ];

  for (const urlEval of evaluation.evaluations) {
    const icon = urlEval.status === "pass" ? "✅" : "❌";
    lines.push(`### ${icon} \`${urlEval.url}\``);
    lines.push("");
    lines.push("| Metric | Actual | Budget | Baseline Delta | Status |");
    lines.push("| :--- | :---: | :---: | :---: | :---: |");

    for (const check of urlEval.checks) {
      const statusCell = check.status === "pass" ? "✅ Pass" : "❌ Fail";
      lines.push(
        `| ${check.label} | ${formatVal(check)} | ${formatBudget(check)} | ${formatDelta(check)} | ${statusCell} |`
      );
    }

    const violations = urlEval.result.metrics.contrastViolations;
    if (violations.length > 0) {
      lines.push("");
      lines.push(`<details><summary>WCAG Contrast Violations (${violations.length})</summary>`);
      lines.push("");
      lines.push("| Selector | Text | Ratio | Required | Colors |");
      lines.push("| :--- | :--- | :---: | :---: | :---: |");
      for (const v of violations.slice(0, 10)) {
        const safeText = v.text.replace(/\|/g, "\\|");
        lines.push(
          `| \`${v.selector}\` | ${safeText} | **${v.ratio}:1** | ${v.requiredRatio}:1 | \`${v.foreground}\` on \`${v.background}\` |`
        );
      }
      lines.push("");
      lines.push("</details>");
    }

    const errors = urlEval.result.metrics.consoleErrors;
    if (errors.length > 0) {
      lines.push("");
      lines.push(`<details><summary>Console & Page Errors (${errors.length})</summary>`);
      lines.push("");
      for (const err of errors.slice(0, 10)) {
        lines.push(`- \`[${err.type}]\` ${err.message}`);
      }
      lines.push("");
      lines.push("</details>");
    }

    if (urlEval.result.screenshotPath) {
      lines.push("");
      lines.push(`> Annotated screenshot saved to \`${urlEval.result.screenshotPath}\``);
    }

    lines.push("");
  }

  return lines.join("\n");
}
