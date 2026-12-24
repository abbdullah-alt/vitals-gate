import { describe, expect, it } from "vitest";
import { evaluateAuditResults } from "../src/compare/evaluate.js";
import { mergeAndValidateConfig } from "../src/config/loadConfig.js";
import type { AuditReport, UrlAuditResult } from "../src/types.js";

function makeResult(overrides: Partial<UrlAuditResult["metrics"]> = {}): UrlAuditResult {
  return {
    url: "https://example.com",
    timestamp: "2026-12-23T00:00:00.000Z",
    metrics: {
      lcpMs: 900,
      cls: 0.01,
      inpMs: 30,
      consoleErrors: [],
      contrastViolations: [],
      layoutShiftRegions: [],
      durationMs: 1200,
      ...overrides,
    },
  };
}

describe("Threshold & baseline gate evaluator", () => {
  const config = mergeAndValidateConfig({ urls: ["https://example.com"] });

  it("passes when all metrics are within budget", () => {
    const evaluation = evaluateAuditResults([makeResult()], config);
    expect(evaluation.passed).toBe(true);
    expect(evaluation.evaluations[0].status).toBe("pass");
  });

  it("fails when CLS or contrast violations exceed budget", () => {
    const evaluation = evaluateAuditResults(
      [
        makeResult({
          cls: 0.25,
          consoleErrors: [{ type: "console", message: "boom" }],
        }),
      ],
      config
    );
    expect(evaluation.passed).toBe(false);
    const failedMetrics = evaluation.evaluations[0].checks
      .filter((c) => c.status === "fail")
      .map((c) => c.metric);
    expect(failedMetrics).toEqual(["cls", "consoleErrors"]);
  });

  it("fails on baseline LCP regression even when under absolute budget", () => {
    const baseline: AuditReport = {
      version: "0.1.0",
      generatedAt: "2026-12-22T00:00:00.000Z",
      wcagLevel: "AA",
      results: [makeResult({ lcpMs: 800 })],
    };
    const current = makeResult({ lcpMs: 1200 }); // +400ms > 250ms tolerance, even though < 2500ms budget
    const evaluation = evaluateAuditResults([current], config, baseline);
    expect(evaluation.passed).toBe(false);
    expect(evaluation.baselineLoaded).toBe(true);
    const lcpCheck = evaluation.evaluations[0].checks.find((c) => c.metric === "lcpMs");
    expect(lcpCheck?.status).toBe("fail");
    expect(lcpCheck?.delta).toBe(400);
  });
});
