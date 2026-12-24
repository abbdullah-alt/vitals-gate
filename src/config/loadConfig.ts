import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import YAML from "yaml";
import type { VitalsGateConfig, WcagLevel } from "../types.js";

export const DEFAULT_CONFIG: VitalsGateConfig = {
  urls: [],
  viewport: { width: 1280, height: 800 },
  wcagLevel: "AA",
  settleMs: 800,
  timeoutMs: 15000,
  screenshots: true,
  outDir: ".vitals-gate",
  budgets: {
    lcpMs: 2500,
    cls: 0.1,
    inpMs: 200,
    maxConsoleErrors: 0,
    maxContrastViolations: 0,
  },
  baselineTolerance: {
    lcpMsDelta: 250,
    clsDelta: 0.02,
    inpMsDelta: 40,
    contrastViolationsDelta: 0,
  },
};

export interface CliConfigOverrides {
  configPath?: string;
  urls?: string[];
  outDir?: string;
  screenshots?: boolean;
  wcagLevel?: WcagLevel;
}

function assertNonNegativeNumber(name: string, value: unknown): number {
  if (typeof value !== "number" || Number.isNaN(value) || value < 0) {
    throw new Error(`Invalid config value for "${name}": expected a non-negative number.`);
  }
  return value;
}

export function parseConfigYaml(rawYaml: string): Partial<VitalsGateConfig> {
  const parsed = YAML.parse(rawYaml);
  if (parsed === null || parsed === undefined) {
    return {};
  }
  if (typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Config file must contain a YAML mapping at the top level.");
  }
  return parsed as Partial<VitalsGateConfig>;
}

export function mergeAndValidateConfig(
  fileConfig: Partial<VitalsGateConfig>,
  overrides: CliConfigOverrides = {}
): VitalsGateConfig {
  const urls =
    overrides.urls && overrides.urls.length > 0
      ? overrides.urls
      : Array.isArray(fileConfig.urls)
        ? fileConfig.urls
        : DEFAULT_CONFIG.urls;

  const wcagLevel = (overrides.wcagLevel ?? fileConfig.wcagLevel ?? DEFAULT_CONFIG.wcagLevel) as WcagLevel;
  if (wcagLevel !== "AA" && wcagLevel !== "AAA") {
    throw new Error(`Invalid wcagLevel "${String(wcagLevel)}": expected "AA" or "AAA".`);
  }

  const viewport = {
    width: assertNonNegativeNumber("viewport.width", fileConfig.viewport?.width ?? DEFAULT_CONFIG.viewport.width),
    height: assertNonNegativeNumber("viewport.height", fileConfig.viewport?.height ?? DEFAULT_CONFIG.viewport.height),
  };

  if (viewport.width < 320 || viewport.height < 240) {
    throw new Error("viewport dimensions must be at least 320x240.");
  }

  const budgets = {
    lcpMs: assertNonNegativeNumber("budgets.lcpMs", fileConfig.budgets?.lcpMs ?? DEFAULT_CONFIG.budgets.lcpMs),
    cls: assertNonNegativeNumber("budgets.cls", fileConfig.budgets?.cls ?? DEFAULT_CONFIG.budgets.cls),
    inpMs: assertNonNegativeNumber("budgets.inpMs", fileConfig.budgets?.inpMs ?? DEFAULT_CONFIG.budgets.inpMs),
    maxConsoleErrors: assertNonNegativeNumber(
      "budgets.maxConsoleErrors",
      fileConfig.budgets?.maxConsoleErrors ?? DEFAULT_CONFIG.budgets.maxConsoleErrors
    ),
    maxContrastViolations: assertNonNegativeNumber(
      "budgets.maxContrastViolations",
      fileConfig.budgets?.maxContrastViolations ?? DEFAULT_CONFIG.budgets.maxContrastViolations
    ),
  };

  const baselineTolerance = {
    lcpMsDelta: assertNonNegativeNumber(
      "baselineTolerance.lcpMsDelta",
      fileConfig.baselineTolerance?.lcpMsDelta ?? DEFAULT_CONFIG.baselineTolerance.lcpMsDelta
    ),
    clsDelta: assertNonNegativeNumber(
      "baselineTolerance.clsDelta",
      fileConfig.baselineTolerance?.clsDelta ?? DEFAULT_CONFIG.baselineTolerance.clsDelta
    ),
    inpMsDelta: assertNonNegativeNumber(
      "baselineTolerance.inpMsDelta",
      fileConfig.baselineTolerance?.inpMsDelta ?? DEFAULT_CONFIG.baselineTolerance.inpMsDelta
    ),
    contrastViolationsDelta: assertNonNegativeNumber(
      "baselineTolerance.contrastViolationsDelta",
      fileConfig.baselineTolerance?.contrastViolationsDelta ??
        DEFAULT_CONFIG.baselineTolerance.contrastViolationsDelta
    ),
  };

  const settleMs = assertNonNegativeNumber("settleMs", fileConfig.settleMs ?? DEFAULT_CONFIG.settleMs);
  const timeoutMs = assertNonNegativeNumber("timeoutMs", fileConfig.timeoutMs ?? DEFAULT_CONFIG.timeoutMs);

  const config: VitalsGateConfig = {
    urls,
    viewport,
    wcagLevel,
    settleMs,
    timeoutMs,
    screenshots: overrides.screenshots ?? fileConfig.screenshots ?? DEFAULT_CONFIG.screenshots,
    outDir: overrides.outDir ?? fileConfig.outDir ?? DEFAULT_CONFIG.outDir,
    budgets,
    baselineTolerance,
  };

  if (config.urls.length === 0) {
    throw new Error("No target URLs configured. Pass --url <url> or define `urls` in vitals-gate.yml.");
  }

  return config;
}

export function loadConfig(overrides: CliConfigOverrides = {}): VitalsGateConfig {
  const candidatePath = overrides.configPath
    ? resolve(overrides.configPath)
    : resolve(process.cwd(), "vitals-gate.yml");

  let fileConfig: Partial<VitalsGateConfig> = {};
  if (existsSync(candidatePath)) {
    const raw = readFileSync(candidatePath, "utf8");
    fileConfig = parseConfigYaml(raw);
  } else if (overrides.configPath) {
    throw new Error(`Config file not found: ${candidatePath}`);
  }

  return mergeAndValidateConfig(fileConfig, overrides);
}
