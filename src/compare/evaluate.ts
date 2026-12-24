import type {
  AuditReport,
  GateEvaluation,
  MetricCheck,
  UrlAuditResult,
  UrlEvaluation,
  VitalsGateConfig,
} from "../types.js";

function evaluateMetric(
  metric: MetricCheck["metric"],
  label: string,
  actual: number,
  budget: number,
  baseline: number | undefined,
  maxDelta: number | undefined,
  unit: string
): MetricCheck {
  const delta = baseline !== undefined ? Number((actual - baseline).toFixed(4)) : undefined;
  const reasons: string[] = [];

  if (actual > budget) {
    reasons.push(`exceeds budget (${actual}${unit} > ${budget}${unit})`);
  }
  if (delta !== undefined && maxDelta !== undefined && delta > maxDelta) {
    reasons.push(`regressed by +${delta}${unit} vs baseline (max +${maxDelta}${unit})`);
  }

  return {
    metric,
    label,
    actual,
    budget,
    baseline,
    delta,
    status: reasons.length === 0 ? "pass" : "fail",
    reason: reasons.length > 0 ? reasons.join("; ") : undefined,
  };
}

export function evaluateAuditResults(
  results: UrlAuditResult[],
  config: VitalsGateConfig,
  baselineReport?: AuditReport
): GateEvaluation {
  const baselineByUrl = new Map<string, UrlAuditResult>();
  if (baselineReport) {
    for (const entry of baselineReport.results) {
      baselineByUrl.set(entry.url, entry);
    }
  }

  const evaluations: UrlEvaluation[] = results.map((result) => {
    const base = baselineByUrl.get(result.url);
    const checks: MetricCheck[] = [
      evaluateMetric(
        "lcpMs",
        "LCP",
        result.metrics.lcpMs,
        config.budgets.lcpMs,
        base?.metrics.lcpMs,
        config.baselineTolerance.lcpMsDelta,
        "ms"
      ),
      evaluateMetric(
        "cls",
        "CLS",
        result.metrics.cls,
        config.budgets.cls,
        base?.metrics.cls,
        config.baselineTolerance.clsDelta,
        ""
      ),
      evaluateMetric(
        "inpMs",
        "INP",
        result.metrics.inpMs,
        config.budgets.inpMs,
        base?.metrics.inpMs,
        config.baselineTolerance.inpMsDelta,
        "ms"
      ),
      evaluateMetric(
        "consoleErrors",
        "Console Errors",
        result.metrics.consoleErrors.length,
        config.budgets.maxConsoleErrors,
        base?.metrics.consoleErrors.length,
        0,
        ""
      ),
      evaluateMetric(
        "contrastViolations",
        `WCAG ${config.wcagLevel} Contrast Violations`,
        result.metrics.contrastViolations.length,
        config.budgets.maxContrastViolations,
        base?.metrics.contrastViolations.length,
        config.baselineTolerance.contrastViolationsDelta,
        ""
      ),
    ];

    const status = checks.every((c) => c.status === "pass") ? "pass" : "fail";
    return {
      url: result.url,
      status,
      checks,
      result,
    };
  });

  const totalDurationMs = results.reduce((sum, r) => sum + r.metrics.durationMs, 0);
  const passed = evaluations.every((e) => e.status === "pass");

  return {
    passed,
    totalDurationMs,
    evaluations,
    baselineLoaded: Boolean(baselineReport),
  };
}
