export type WcagLevel = "AA" | "AAA";

export interface ViewportConfig {
  width: number;
  height: number;
}

export interface BudgetConfig {
  lcpMs: number;
  cls: number;
  inpMs: number;
  maxConsoleErrors: number;
  maxContrastViolations: number;
}

export interface BaselineToleranceConfig {
  lcpMsDelta: number;
  clsDelta: number;
  inpMsDelta: number;
  contrastViolationsDelta: number;
}

export interface VitalsGateConfig {
  urls: string[];
  viewport: ViewportConfig;
  wcagLevel: WcagLevel;
  settleMs: number;
  timeoutMs: number;
  screenshots: boolean;
  outDir: string;
  budgets: BudgetConfig;
  baselineTolerance: BaselineToleranceConfig;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ContrastViolation {
  selector: string;
  text: string;
  foreground: string;
  background: string;
  ratio: number;
  requiredRatio: number;
  isLargeText: boolean;
  fontSizePx: number;
  fontWeight: number;
  box: BoundingBox;
}

export interface LayoutShiftRegion {
  value: number;
  box: BoundingBox;
}

export interface ConsoleErrorEntry {
  type: "console" | "pageerror";
  message: string;
}

export interface UrlAuditMetrics {
  lcpMs: number;
  cls: number;
  inpMs: number;
  consoleErrors: ConsoleErrorEntry[];
  contrastViolations: ContrastViolation[];
  layoutShiftRegions: LayoutShiftRegion[];
  durationMs: number;
}

export interface UrlAuditResult {
  url: string;
  timestamp: string;
  metrics: UrlAuditMetrics;
  screenshotPath?: string;
}

export interface AuditReport {
  version: string;
  generatedAt: string;
  wcagLevel: WcagLevel;
  results: UrlAuditResult[];
}

export type CheckStatus = "pass" | "fail";

export interface MetricCheck {
  metric: "lcpMs" | "cls" | "inpMs" | "consoleErrors" | "contrastViolations";
  label: string;
  actual: number;
  budget: number;
  baseline?: number;
  delta?: number;
  status: CheckStatus;
  reason?: string;
}

export interface UrlEvaluation {
  url: string;
  status: CheckStatus;
  checks: MetricCheck[];
  result: UrlAuditResult;
}

export interface GateEvaluation {
  passed: boolean;
  totalDurationMs: number;
  evaluations: UrlEvaluation[];
  baselineLoaded: boolean;
}
