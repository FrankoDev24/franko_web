import fs from "node:fs";
import puppeteer from "puppeteer-core";

const base = process.argv[2] || "http://localhost:4173/";
const OUT = process.argv[3] || "/tmp/trace-probe.json";
const executablePath = "/tmp/chromium";

const browser = await puppeteer.launch({
  executablePath,
  headless: true,
  args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--hide-scrollbars", "--window-size=412,823"],
});
const page = await browser.newPage();
await page.setViewport({ width: 412, height: 823, deviceScaleFactor: 2 });

// Block external origins like run-lighthouse.mjs
await page.setRequestInterception(true);
page.on("request", (req) => {
  const u = req.url();
  if (u.includes("localhost:4173") || u.startsWith("data:") || u.startsWith("blob:")) req.continue();
  else req.abort();
});

await page.setUserAgent("Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36");
const client0 = await page.createCDPSession();
await client0.send("Emulation.setCPUThrottlingRate", { rate: 4 });
const client = await page.createCDPSession();
const chunks = [];
client.on("Tracing.dataCollected", (e) => chunks.push(...e.value));
const traceEnd = new Promise((res) => client.on("Tracing.tracingComplete", res));
await client.send("Tracing.start", {
  transferMode: "ReportEvents",
  traceConfig: { includedCategories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "v8.execute", "blink.user_timing", "latencyInfo", "toplevel"] },
});

await page.goto(base, { waitUntil: "networkidle0", timeout: 45000 }).catch(() => {});
await new Promise((r) => setTimeout(r, 6000));
await client.send("Tracing.end");
await traceEnd;

fs.writeFileSync(OUT, JSON.stringify(chunks.flat()));
const events = chunks.flat();
console.log("events:", events.length);

const rEvents = events.filter((e) => e.dur && e.dur > 500_000 && e.name !== "TracingStartedInBrowser");
rEvents.sort((a, b) => b.dur - a.dur);
for (const ev of rEvents.slice(0, 6)) {
  console.log(`BIG ${ev.name} dur=${(ev.dur / 1000).toFixed(0)}ms cat=${ev.cat} tid=${ev.tid} args=${JSON.stringify(ev.args || {}).slice(0, 200)}`);
}
const top = rEvents[0];
if (top) {
  const s = top.ts, e = top.ts + top.dur;
  const children = events
    .filter((x) => x !== top && x.ts >= s && x.ts <= e && x.dur)
    .sort((a, b) => b.dur - a.dur)
    .slice(0, 25);
  console.log("\n-- children of biggest task --");
  const tally = {};
  for (const c of children) tally[`${c.name}${c.args?.data?.functionName ? ":" + c.args.data.functionName : ""}`] = (tally[`${c.name}${c.args?.data?.functionName || ""}`] || 0) + c.dur;
  console.log(JSON.stringify(tally, null, 1).slice(0, 3000));
  // all events in span with dur>20ms
  const inSpan = events.filter((x) => x.ts >= s && x.ts <= e && x.dur > 20_000).sort((a, b) => b.dur - a.dur).slice(0, 40);
  console.log("\n-- >20ms events inside span --");
  for (const c of inSpan) console.log(`   ${(c.dur / 1000).toFixed(1).padStart(7)}ms ${c.name} ${JSON.stringify(c.args?.data || {}).slice(0, 160)}`);
}
await browser.close();
process.exit(0);
