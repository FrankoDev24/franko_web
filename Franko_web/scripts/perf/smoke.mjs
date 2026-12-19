import puppeteer from "puppeteer-core";
import chromium from "@sparticuz/chromium";
const browser = await puppeteer.launch({
  args: chromium.args,
  executablePath: await chromium.executablePath(),
  headless: "shell",
});
const page = await browser.newPage();
await page.setContent("<h1>hello</h1>");
console.log("content:", await page.$eval("h1", el => el.textContent));
console.log("version:", await browser.version());
await browser.close();
