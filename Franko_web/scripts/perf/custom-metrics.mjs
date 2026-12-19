/**
 * Repeatable cold/warm load measurements with a real (bundled) Chromium.
 *
 * Usage:
 *   node scripts/perf/custom-metrics.mjs <label> <baseUrl> [route...]
 *
 * Cold run  : fresh browser profile, HTTP cache disabled, external origins aborted.
 * Warm run  : same profile, second visit (memory + HTTP cache enabled).
 * Captures navigation timing, FCP/LCP/CLS, request counts and transfer bytes.
 */
import fs from "fs";
import path from "path";
import puppeteer from "puppeteer-core";
import chromium from "@sparticuz/chromium";

const [label, baseUrl, ...routes] = process.argv.slice(2);
if (!label || !baseUrl) {
  console.error("Usage: node scripts/perf/custom-metrics.mjs <label> <baseUrl> [route...]");
  process.exit(1);
}
const routeList = routes.length ? routes : ["/"];
const outDir = path.resolve("perf-results");
fs.mkdirSync(outDir, { recursive: true });

if (!process.env.LD_LIBRARY_PATH?.includes("/tmp/al2023-libs/lib")) {
  process.env.LD_LIBRARY_PATH = [process.env.LD_LIBRARY_PATH, "/tmp/al2023-libs/lib"]
    .filter(Boolean)
    .join(":");
}

const EXTERNAL = /^(?!https?:\/\/(localhost|127\.0\.0\.1|\[::1\]))/;

async function measure(page, url) {
  await page.evaluate(() => {
    window.__cls = 0;
    window.__lcp = 0;
    try {
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) window.__cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
      new PerformanceObserver((l) => {
        const es = l.getEntries();
        if (es.length) window.__lcp = es[es.length - 1].startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
    } catch {}
  });
  await page.goto(url, { waitUntil: "load", timeout: 60000 });
  await new Promise((r) => setTimeout(r, 2500));
  return page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0] || {};
    const res = performance.getEntriesByType("resource");
    const fcp = (performance.getEntriesByName("first-contentful-paint")[0] || {}).startTime;
    let bytes = 0;
    for (const r of res) bytes += r.transferSize || 0;
    return {
      ttfb: nav.responseStart,
      domContentLoaded: nav.domContentLoadedEventEnd,
      load: nav.loadEventEnd,
      fcp,
      lcp: window.__cls !== undefined ? window.__lcp : 0,
      cls: window.__cls,
      requests: res.length + 1,
      transferBytes: bytes,
    };
  });
}

const browser = await puppeteer.launch({
  args: [...chromium.args],
  executablePath: await chromium.executablePath(),
  headless: "shell",
  defaultViewport: { width: 412, height: 823, deviceScaleFactor: 1 },
});

const rows = [];
for (const route of routeList) {
  const url = baseUrl.replace(/\/$/, "") + route;
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const client = await page.createCDPSession();
  await client.send("Network.enable");
  await client.send("Network.setCacheDisabled", { cacheDisabled: true });
  await page.setRequestInterception(true);
  const blocked = { count: 0 };
  page.on("request", (req) => {
    if (EXTERNAL.test(req.url())) {
      blocked.count++;
      req.abort().catch(() => {});
    } else {
      req.continue().catch(() => {});
    }
  });

  let cold, warm;
  try {
    cold = await measure(page, url);
    cold.externalBlocked = blocked.count;
    // warm: same profile, cache now populated
    await client.send("Network.setCacheDisabled", { cacheDisabled: false });
    blocked.count = 0;
    warm = await measure(page, url);
    warm.externalBlocked = blocked.count;
  } catch (err) {
    console.error(`${label} ${route} FAILED: ${err.message}`);
    rows.push({ route, error: err.message });
    await context.close();
    continue;
  }
  await context.close();
  rows.push({ route, cold, warm });
  const fmt = (m) =>
    `TTFB=${Math.round(m.ttfb)} DCL=${Math.round(m.domContentLoaded)} load=${Math.round(m.load)} FCP=${Math.round(m.fcp)} LCP=${Math.round(m.lcp)} CLS=${(m.cls || 0).toFixed(3)} reqs=${m.requests} bytes=${Math.round(m.transferBytes / 1024)}kB`;
  console.log(`${label} ${route} cold: ${fmt(cold)}`);
  console.log(`${label} ${route} warm: ${fmt(warm)}`);
}

fs.writeFileSync(path.join(outDir, `${label}-custom-metrics.json`), JSON.stringify(rows, null, 2));
await browser.close();
console.log(`\nSaved perf-results/${label}-custom-metrics.json`);
