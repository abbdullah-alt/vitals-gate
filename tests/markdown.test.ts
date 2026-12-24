import { describe, expect, it } from "vitest";
import { evaluateAuditResults } from "../src/compare/evaluate.js";
import { mergeAndValidateConfig } from "../src/config/loadConfig.js";
import { formatPrMarkdown, PR_COMMENT_MARKER } from "../src/report/markdown.js";
import type { UrlAuditResult } from "../src/types.js";

describe("PR Markdown reporter", () => {
  it("renders summary table, marker, and collapsible contrast violations", () => {
    const config = mergeAndValidateConfig({ urls: ["https://example.com"] });
    const result: UrlAuditResult = {
      url: "https://example.com",
      timestamp: "2026-12-23T00:00:00.000Z",
      screenshotPath: ".vitals-gate/example-com.png",
      metrics: {
        lcpMs: 1100,
        cls: 0.02,
        inpMs: 25,
        consoleErrors: [],
        layoutShiftRegions: [],
        durationMs: 1450,
        contrastViolations: [
          {
            selector: ".muted-btn",
            text: "Buy now",
            foreground: "#aaaaaa",
            background: "#ffffff",
            ratio: 2.32,
            requiredRatio: 4.5,
            isLargeText: false,
            fontSizePx: 14,
            fontWeight: 400,
            box: { x: 10, y: 20, width: 100, height: 30 },
          },
        ],
      },
    };

    const evaluation = evaluateAuditResults([result], config);
    const md = formatPrMarkdown(evaluation);

    expect(md).toContain(PR_COMMENT_MARKER);
    expect(md).toContain("❌ Failed");
    expect(md).toContain("| Metric | Actual | Budget | Baseline Delta | Status |");
    expect(md).toContain("WCAG Contrast Violations (1)");
    expect(md).toContain("`.muted-btn`");
    expect(md).toContain("2.32:1");
  });
});
