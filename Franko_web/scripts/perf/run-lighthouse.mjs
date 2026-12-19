/**
 * Lighthouse harness for Franko Trading.
 *
 * Usage:
 *   node scripts/perf/run-lighthouse.mjs <label> <baseUrl> [route...]
 * Example:
 *   node scripts/perf/run-lighthouse.mjs before http://localhost:4173 / /phones /products /checkout
 *
 * Uses the bundled @sparticuz/chromium build (see perf README notes).
 * External/third-party origins are blocked via Lighthouse's blockedUrlPatterns
 * so runs are deterministic inside this sandbox (egress is restricted anyway).
 */
import fs from "fs";
import path from "path";
import puppeteer from "puppeteer-core";
import chromium from "@sparticuz/chromium";
import lighthouse from "lighthouse";

const [label, baseUrl, ...routes] = process.argv.slice(2);
if (!label || !baseUrl) {
  console.error("Usage: node scripts/perf/run-lighthouse.mjs <label> <baseUrl> [route...]");
  process.exit(1);
}
const routeList = routes.length ? routes : ["/"];
const outDir = path.resolve("perf-results");
fs.mkdirSync(outDir, { recursive: true });

// Shared libraries extracted from @sparticuz/chromium (AL2023 build).
if (!process.env.LD_LIBRARY_PATH?.includes("/tmp/al2023-libs/lib")) {
  process.env.LD_LIBRARY_PATH = [process.env.LD_LIBRARY_PATH, "/tmp/al2023-libs/lib"]
    .filter(Boolean)
    .join(":");
}

const BLOCK_PATTERNS = [
  "*googletagmanager.com*",
  "*google-analytics.com*",
  "*googleapis.com*",
  "*gstatic.com*",
  "*facebook.net*",
  "*facebook.com*",
  "*tiktok.com*",
  "*tawk.to*",
  "*frankotrading.com*",
  "*salesmate.app*",
  "*doubleclick.net*",
];

const browser = await puppeteer.launch({
  args: [...chromium.args, "--remote-debugging-port=9333"],
  executablePath: await chromium.executablePath(),
  headless: "shell",
  defaultViewport: { width: 412, height: 823, deviceScaleFactor: 1 },
});

const summary = [];
for (const route of routeList) {
  const url = baseUrl.replace(/\/$/, "") + route;
  try {
    const result = await lighthouse(url, {
      port: 9333,
      output: "json",
      logLevel: "error",
      onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
      settings: {
        blockedUrlPatterns: BLOCK_PATTERNS,
        maxWaitForFcp: 45000,
        maxWaitForLoad: 60000,
        formFactor: "mobile",
        screenEmulation: { mobile: true, width: 412, height: 823, deviceScaleFactor: 1, disabled: false },
        throttlingMethod: "simulate",
      },
    });
    const name = route === "/" ? "home" : route.replace(/^\//, "").replace(/[^a-z0-9]+/gi, "-");
    const file = path.join(outDir, `${label}-${name}.report.json`);
    fs.writeFileSync(file, JSON.stringify(result.lhr));
    const a = result.lhr.audits;
    const row = {
      route,
      perf: Math.round((result.lhr.categories.performance?.score ?? 0) * 100),
      fcp: a["first-contentful-paint"]?.numericValue,
      lcp: a["largest-contentful-paint"]?.numericValue,
      cls: a["cumulative-layout-shift"]?.numericValue,
      tbt: a["total-blocking-time"]?.numericValue,
      si: a["speed-index"]?.numericValue,
      tti: a["interactive"]?.numericValue,
      bytes: a["total-byte-weight"]?.numericValue,
      requests: a["network-requests"]?.details?.items?.length,
      report: path.relative(process.cwd(), file),
    };
    summary.push(row);
    console.log(
      `${label} ${route}: perf=${row.perf} FCP=${Math.round(row.fcp)}ms LCP=${Math.round(row.lcp)}ms CLS=${row.cls.toFixed(3)} TBT=${Math.round(row.tbt)}ms SI=${Math.round(row.si)}ms bytes=${Math.round(row.bytes / 1024)}kB reqs=${row.requests}`
    );
  } catch (err) {
    console.error(`${label} ${route} FAILED: ${err.message}`);
    summary.push({ route, error: err.message });
  }
}

fs.writeFileSync(
  path.join(outDir, `${label}-lighthouse-summary.json`),
  JSON.stringify(summary, null, 2)
);
await browser.close();
console.log(`\nSaved ${summary.length} reports to perf-results/`);
