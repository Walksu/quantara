// apps/web/app/lib/anti-bot-fingerprint.ts
// Client-side lightweight fingerprint and automated headless browser detector.

export interface BotProbeReport {
  isSuspicious: boolean;
  score: number; // 0 (Clean Human) to 100 (Confirmed Bot)
  flags: string[];
  userAgent: string;
  hasWebdriver: boolean;
  screenGeometry: string;
}

/**
 * Executes a client-side probe to detect automated environments (Puppeteer, Selenium, Playwright).
 * Returns a detailed report. 100% safe to run in SSR environments (returns clean report when window is undefined).
 */
export function probeClientEnvironment(): BotProbeReport {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return {
      isSuspicious: false,
      score: 0,
      flags: [],
      userAgent: "SSR",
      hasWebdriver: false,
      screenGeometry: "unknown",
    };
  }

  const flags: string[] = [];
  let score = 0;

  // 1. Direct webdriver flag check
  const hasWebdriver = Boolean(navigator.webdriver);
  if (hasWebdriver) {
    flags.push("navigator.webdriver");
    score += 50;
  }

  // 2. Automated framework global variables injection
  const win = window as any;
  const automationKeys = [
    "__webdriver_evaluate",
    "__selenium_evaluate",
    "__webdriver_script_fn",
    "__puppeteer_evaluation_script__",
    "__nightmare",
    "_phantom",
    "callPhantom",
    "Buffer", // Node.js Buffer leaked into browser
  ];

  for (const key of automationKeys) {
    if (key in win) {
      flags.push(`automation.key:${key}`);
      score += 40;
    }
  }

  // ChromeDriver specific regex match
  const windowPropNames = Object.getOwnPropertyNames(window);
  if (windowPropNames.some((p) => p.includes("cdc_adoQpoasnfa76pfcZLmcfl_"))) {
    flags.push("chromedriver.cdc");
    score += 50;
  }

  // 3. Language & plugin consistency
  if (!navigator.languages || navigator.languages.length === 0) {
    flags.push("empty.languages");
    score += 20;
  }

  // 4. Suspicious screen dimensions (e.g. headless default 800x600 or 0x0)
  const screenGeom = typeof screen !== "undefined" ? `${screen.width}x${screen.height}` : "0x0";
  if (screen.width === 0 || screen.height === 0) {
    flags.push("screen.zero_dimension");
    score += 40;
  } else if (screen.width === 800 && screen.height === 600) {
    flags.push("screen.default_headless_800x600");
    score += 15;
  }

  return {
    isSuspicious: score >= 40,
    score: Math.min(100, score),
    flags,
    userAgent: navigator.userAgent || "unknown",
    hasWebdriver,
    screenGeometry: screenGeom,
  };
}
