import { describe, expect, it } from "vitest";
import { mergeAndValidateConfig, parseConfigYaml } from "../src/config/loadConfig.js";

describe("YAML config loading & validation", () => {
  it("parses YAML and merges CLI overrides with defaults", () => {
    const parsed = parseConfigYaml(`
urls:
  - https://example.com
budgets:
  lcpMs: 1800
  cls: 0.05
wcagLevel: AAA
`);
    const config = mergeAndValidateConfig(parsed, { outDir: "custom-out" });
    expect(config.urls).toEqual(["https://example.com"]);
    expect(config.budgets.lcpMs).toBe(1800);
    expect(config.budgets.cls).toBe(0.05);
    expect(config.budgets.inpMs).toBe(200);
    expect(config.wcagLevel).toBe("AAA");
    expect(config.outDir).toBe("custom-out");
  });

  it("throws when no URLs are configured", () => {
    expect(() => mergeAndValidateConfig({})).toThrow(/No target URLs configured/i);
  });

  it("throws on invalid wcagLevel or negative budgets", () => {
    expect(() =>
      mergeAndValidateConfig({ urls: ["https://example.com"], wcagLevel: "A" as "AA" })
    ).toThrow(/Invalid wcagLevel/i);

    expect(() =>
      mergeAndValidateConfig({
        urls: ["https://example.com"],
        budgets: { lcpMs: -10, cls: 0.1, inpMs: 200, maxConsoleErrors: 0, maxContrastViolations: 0 },
      })
    ).toThrow(/Invalid config value/i);
  });
});
