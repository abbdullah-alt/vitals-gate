import type { GateEvaluation, MetricCheck } from "../types.js";

function formatValue(check: MetricCheck): string {
  if (check.metric === "lcpMs" || check.metric === "inpMs") {
    return `${check.actual}ms`;
  }
  return String(check.actual);
}

function formatBudget(check: MetricCheck): string {
  if (check.metric === "lcpMs" || check.metric === "inpMs") {
    return `<= ${check.budget}ms`;
  }
  return `<= ${check.budget}`;
}

function formatDelta(check: MetricCheck): string {
  if (check.delta === undefined) return "n/a";
  const sign = check.delta > 0 ? "+" : "";
  const unit = check.metric === "lcpMs" || check.metric === "inpMs" ? "ms" : "";
  return `${sign}${check.delta}${unit}`;
}

export function formatTerminalReport(evaluation: GateEvaluation): string {
  const lines: string[] = [];
  const headerStatus = evaluation.passed ? "PASS" : "FAIL";
  lines.push("");
  lines.push(`vitals-gate — ${headerStatus} (${(evaluation.totalDurationMs / 1000).toFixed(2)}s)`);
  lines.push("=".repeat(72));

  for (const urlEval of evaluation.evaluations) {
    lines.push("");
    lines.push(`[${urlEval.status.toUpperCase()}] ${urlEval.url} (${(urlEval.result.metrics.durationMs / 1000).toFixed(2)}s)`);
    for (const check of urlEval.checks) {
      const icon = check.status === "pass" ? "OK  " : "FAIL";
      const basePart = evaluation.baselineLoaded ? ` | delta: ${formatDelta(check)}` : "";
      const reasonPart = check.reason ? ` -> ${check.reason}` : "";
      lines.push(
        `  ${icon} ${check.label.padEnd(32)} ${formatValue(check).padEnd(10)} (budget ${formatBudget(check)}${basePart})${reasonPart}`
      );
    }

    if (urlEval.result.metrics.contrastViolations.length > 0) {
      lines.push("  Top Contrast Violations:");
      for (const v of urlEval.result.metrics.contrastViolations.slice(0, 5)) {
        lines.push(
          `    - ${v.selector} "${v.text}" -> ${v.ratio}:1 (need ${v.requiredRatio}:1, fg ${v.foreground} on bg ${v.background})`
        );
      }
    }

    if (urlEval.result.metrics.consoleErrors.length > 0) {
      lines.push("  Console / Page Errors:");
      for (const err of urlEval.result.metrics.consoleErrors.slice(0, 5)) {
        lines.push(`    - [${err.type}] ${err.message}`);
      }
    }

    if (urlEval.result.screenshotPath) {
      lines.push(`  Annotated screenshot: ${urlEval.result.screenshotPath}`);
    }
  }

  lines.push("");
  return lines.join("\n");
}
