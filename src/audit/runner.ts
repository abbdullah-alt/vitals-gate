import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser } from "playwright";
import type {
  BoundingBox,
  ConsoleErrorEntry,
  ContrastViolation,
  LayoutShiftRegion,
  UrlAuditResult,
  VitalsGateConfig,
} from "../types.js";
import {
  contrastRatio,
  formatRgbHex,
  isLargeText,
  parseCssColor,
  requiredContrastRatio,
  resolveBackgroundStack,
  type RgbaColor,
} from "./contrast.js";

interface RawTextNodeSample {
  selector: string;
  text: string;
  color: string;
  bgStack: string[];
  fontSizePx: number;
  fontWeight: number;
  box: BoundingBox;
}

interface RawCwvSnapshot {
  lcpMs: number;
  cls: number;
  inpMs: number;
  layoutShiftRegions: LayoutShiftRegion[];
}

function slugifyUrl(url: string): string {
  return url
    .replace(/^https?:\/\//i, "")
    .replace(/^file:\/\/\//i, "file-")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "page";
}

function evaluateContrastSamples(
  samples: RawTextNodeSample[],
  wcagLevel: VitalsGateConfig["wcagLevel"]
): ContrastViolation[] {
  const violations: ContrastViolation[] = [];

  for (const sample of samples) {
    const fg = parseCssColor(sample.color);
    if (!fg || fg.a === 0) continue;

    const bgLayers: RgbaColor[] = [];
    for (const bgStr of sample.bgStack) {
      const parsed = parseCssColor(bgStr);
      if (parsed) bgLayers.push(parsed);
    }

    const bg = resolveBackgroundStack(bgLayers);
    const ratio = contrastRatio(fg, bg);
    const large = isLargeText(sample.fontSizePx, sample.fontWeight);
    const required = requiredContrastRatio(wcagLevel, large);

    if (ratio < required) {
      violations.push({
        selector: sample.selector,
        text: sample.text,
        foreground: formatRgbHex(fg),
        background: formatRgbHex(bg),
        ratio,
        requiredRatio: required,
        isLargeText: large,
        fontSizePx: Number(sample.fontSizePx.toFixed(1)),
        fontWeight: sample.fontWeight,
        box: sample.box,
      });
    }
  }

  return violations.sort((a, b) => a.ratio - b.ratio);
}

export async function auditUrlWithBrowser(
  browser: Browser,
  url: string,
  config: VitalsGateConfig
): Promise<UrlAuditResult> {
  const startedAt = performance.now();
  const context = await browser.newContext({
    viewport: config.viewport,
  });

  const page = await context.newPage();
  const consoleErrors: ConsoleErrorEntry[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push({ type: "console", message: msg.text() });
    }
  });
  page.on("pageerror", (err) => {
    consoleErrors.push({ type: "pageerror", message: err.message });
  });

  // Inject Core Web Vitals PerformanceObservers before any page script executes.
  await page.addInitScript(() => {
    const state = {
      lcpMs: 0,
      cls: 0,
      inpMs: 0,
      layoutShiftRegions: [] as Array<{
        value: number;
        box: { x: number; y: number; width: number; height: number };
      }>,
    };
    (window as unknown as Record<string, unknown>).__vitalsGateState = state;

    try {
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (last) {
          state.lcpMs = Math.max(state.lcpMs, last.startTime);
        }
      }).observe({ type: "largest-contentful-paint", buffered: true });
    } catch {
      // Unsupported observer in environment
    }

    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as Array<
          PerformanceEntry & {
            value?: number;
            hadRecentInput?: boolean;
            sources?: Array<{ currentRect?: DOMRectReadOnly }>;
          }
        >) {
          if (!entry.hadRecentInput && typeof entry.value === "number") {
            state.cls += entry.value;
            if (Array.isArray(entry.sources)) {
              for (const src of entry.sources) {
                const r = src.currentRect;
                if (r && r.width > 0 && r.height > 0) {
                  state.layoutShiftRegions.push({
                    value: Number(entry.value.toFixed(4)),
                    box: { x: r.x, y: r.y, width: r.width, height: r.height },
                  });
                }
              }
            }
          }
        }
      }).observe({ type: "layout-shift", buffered: true });
    } catch {
      // Unsupported observer in environment
    }

    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as Array<
          PerformanceEntry & { duration?: number; interactionId?: number }
        >) {
          if (typeof entry.duration === "number" && entry.duration > state.inpMs) {
            state.inpMs = entry.duration;
          }
        }
      }).observe({ type: "event", buffered: true, durationThreshold: 0 } as PerformanceObserverInit);
    } catch {
      // Unsupported observer in environment
    }
  });

  try {
    try {
      await page.goto(url, { waitUntil: "networkidle", timeout: config.timeoutMs });
    } catch {
      // Fallback to load event for pages with persistent connections
      await page.goto(url, { waitUntil: "load", timeout: config.timeoutMs });
    }

    if (config.settleMs > 0) {
      await page.waitForTimeout(config.settleMs);
    }

    // Trigger a harmless click on the top-left corner of body to finalize LCP and capture INP.
    try {
      await page.mouse.click(2, 2);
      await page.waitForTimeout(100);
    } catch {
      // Ignore synthetic click failure
    }

    const cwv = await page.evaluate<RawCwvSnapshot>(() => {
      const state = (
        window as unknown as {
          __vitalsGateState?: RawCwvSnapshot;
        }
      ).__vitalsGateState;

      let lcpMs = state?.lcpMs ?? 0;
      if (lcpMs === 0) {
        const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
        if (nav) {
          lcpMs = nav.domContentLoadedEventEnd || nav.loadEventEnd || 0;
        }
      }

      return {
        lcpMs: Number(lcpMs.toFixed(1)),
        cls: Number((state?.cls ?? 0).toFixed(4)),
        inpMs: Number((state?.inpMs ?? 0).toFixed(1)),
        layoutShiftRegions: state?.layoutShiftRegions ?? [],
      };
    });

    const rawTextSamples = await page.evaluate<RawTextNodeSample[]>(() => {
      const samples: RawTextNodeSample[] = [];
      const seen = new Set<Element>();

      const buildSelector = (el: Element): string => {
        if (el.id) return `#${el.id}`;
        const tag = el.tagName.toLowerCase();
        const cls =
          typeof el.className === "string" && el.className.trim()
            ? "." +
              el.className
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .join(".")
            : "";
        return `${tag}${cls}`;
      };

      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        const text = node.textContent?.trim() ?? "";
        const parent = node.parentElement;
        if (text.length > 0 && parent && !seen.has(parent)) {
          const style = window.getComputedStyle(parent);
          const rect = parent.getBoundingClientRect();
          const isVisible =
            style.display !== "none" &&
            style.visibility !== "hidden" &&
            parseFloat(style.opacity || "1") > 0 &&
            rect.width > 0 &&
            rect.height > 0;

          if (isVisible) {
            seen.add(parent);
            const bgStack: string[] = [];
            let cur: Element | null = parent;
            while (cur) {
              const curBg = window.getComputedStyle(cur).backgroundColor;
              if (curBg && curBg !== "rgba(0, 0, 0, 0)" && curBg !== "transparent") {
                bgStack.push(curBg);
              }
              cur = cur.parentElement;
            }

            const fontSizePx = parseFloat(style.fontSize) || 16;
            const rawWeight = style.fontWeight;
            const fontWeight =
              rawWeight === "bold" ? 700 : rawWeight === "normal" ? 400 : parseInt(rawWeight, 10) || 400;

            samples.push({
              selector: buildSelector(parent),
              text: text.slice(0, 60),
              color: style.color,
              bgStack,
              fontSizePx,
              fontWeight,
              box: {
                x: Math.round(rect.x),
                y: Math.round(rect.y),
                width: Math.round(rect.width),
                height: Math.round(rect.height),
              },
            });
          }
        }
        node = walker.nextNode();
      }
      return samples;
    });

    const contrastViolations = evaluateContrastSamples(rawTextSamples, config.wcagLevel);

    let screenshotPath: string | undefined;
    if (config.screenshots) {
      mkdirSync(config.outDir, { recursive: true });
      screenshotPath = join(config.outDir, `${slugifyUrl(url)}.png`);

      // Draw clean visual annotation overlays for contrast violations & CLS shifts
      await page.evaluate(
        ({ violations, shifts }) => {
          const overlay = document.createElement("div");
          overlay.setAttribute("data-vitals-gate-overlay", "true");
          overlay.style.position = "fixed";
          overlay.style.inset = "0";
          overlay.style.pointerEvents = "none";
          overlay.style.zIndex = "2147483647";

          const addBox = (
            box: { x: number; y: number; width: number; height: number },
            color: string,
            label: string,
            alignRight = false
          ) => {
            const el = document.createElement("div");
            el.style.position = "absolute";
            el.style.left = `${box.x}px`;
            el.style.top = `${box.y}px`;
            el.style.width = `${box.width}px`;
            el.style.height = `${box.height}px`;
            el.style.border = `2px solid ${color}`;
            el.style.background = `${color}22`;
            el.style.boxSizing = "border-box";

            const tag = document.createElement("span");
            tag.textContent = label;
            tag.style.position = "absolute";
            tag.style.top = "-18px";
            if (alignRight) {
              tag.style.right = "0";
            } else {
              tag.style.left = "0";
            }
            tag.style.background = color;
            tag.style.color = "#ffffff";
            tag.style.fontFamily = "monospace";
            tag.style.fontSize = "11px";
            tag.style.fontWeight = "700";
            tag.style.padding = "1px 5px";
            tag.style.whiteSpace = "nowrap";
            el.appendChild(tag);
            overlay.appendChild(el);
          };

          violations.slice(0, 15).forEach((v, idx) => {
            addBox(v.box, "#dc2626", `A11Y #${idx + 1} (${v.ratio}:1 < ${v.requiredRatio}:1)`, false);
          });

          shifts.slice(0, 10).forEach((s, idx) => {
            addBox(s.box, "#d97706", `CLS #${idx + 1} (+${s.value})`, true);
          });

          document.body.appendChild(overlay);
        },
        { violations: contrastViolations, shifts: cwv.layoutShiftRegions }
      );

      await page.screenshot({ path: screenshotPath, fullPage: false });

      await page.evaluate(() => {
        document.querySelector("[data-vitals-gate-overlay]")?.remove();
      });
    }

    const durationMs = Math.round(performance.now() - startedAt);
    return {
      url,
      timestamp: new Date().toISOString(),
      metrics: {
        lcpMs: cwv.lcpMs,
        cls: cwv.cls,
        inpMs: cwv.inpMs,
        consoleErrors,
        contrastViolations,
        layoutShiftRegions: cwv.layoutShiftRegions,
        durationMs,
      },
      screenshotPath,
    };
  } finally {
    await context.close();
  }
}

export async function runAuditSuite(config: VitalsGateConfig): Promise<UrlAuditResult[]> {
  const browser = await chromium.launch({ headless: true });
  try {
    const results: UrlAuditResult[] = [];
    for (const url of config.urls) {
      results.push(await auditUrlWithBrowser(browser, url, config));
    }
    return results;
  } finally {
    await browser.close();
  }
}
