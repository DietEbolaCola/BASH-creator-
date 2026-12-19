/**
 * Mobile Safari-shaped walkthrough of the production build.
 * Confirms the service worker precache, local saves, import/export, and an offline reload.
 */
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";

const base = process.env.PREVIEW_URL ?? "http://127.0.0.1:4173";
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  hasTouch: true,
  isMobile: true,
  userAgent:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
});
const page = await context.newPage();
const foreign = [];
page.on("request", (request) => {
  const url = request.url();
  if (url.startsWith("data:") || url.startsWith("blob:")) return;
  const host = new URL(url).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") foreign.push(url);
});

async function waitForController() {
  await page.waitForFunction(
    async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      return registration?.active?.state === "activated";
    },
    null,
    { timeout: 15000 },
  );
  if (!(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))) {
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  }
}

async function saveNamed(name) {
  await page.getByRole("button", { name: "New character" }).click();
  await page.getByLabel("Name").fill(name);
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "List" }).click();
  await page.getByRole("button", { name: new RegExp(name) }).waitFor();
}

await page.goto(base, { waitUntil: "networkidle" });
await waitForController();
await page.getByRole("button", { name: "New character" }).waitFor();
if (await page.getByLabel("Password").count()) throw new Error("the default build showed the password gate");
await saveNamed("Harbor");
await saveNamed("Quill");
await page.reload({ waitUntil: "networkidle" });
await page.getByRole("button", { name: /Harbor/ }).waitFor();
await page.getByRole("button", { name: /Quill/ }).waitFor();

const harbor = page.locator("article").filter({ hasText: "Harbor" });
await harbor.getByRole("button", { name: "Sheet" }).click();
const textDownloadPromise = page.waitForEvent("download");
await page.getByRole("button", { name: "Share text" }).click();
const textDownload = await textDownloadPromise;
const textPath = "/tmp/harbor-sheet.txt";
await textDownload.saveAs(textPath);
const sheet = await readFile(textPath, "utf8");
if (!sheet.includes("Harbor")) throw new Error("text sheet is missing the name");
await page.getByText("Text file saved").waitFor();

const pdfDownloadPromise = page.waitForEvent("download");
await page.getByRole("button", { name: "Export PDF" }).click();
const pdfDownload = await pdfDownloadPromise;
const pdfPath = "/tmp/harbor-sheet.pdf";
await pdfDownload.saveAs(pdfPath);
const pdf = await readFile(pdfPath);
if (!pdf.subarray(0, 5).toString("utf8").startsWith("%PDF-")) throw new Error("PDF export did not start with %PDF");
await page.getByText("PDF downloaded").waitFor();

await page.getByRole("button", { name: "List" }).click();
await page.locator("article").filter({ hasText: "Harbor" }).getByRole("button", { name: "More" }).click();
const jsonPromise = page.waitForEvent("download");
await page.getByRole("button", { name: "Export JSON" }).click();
const jsonDownload = await jsonPromise;
await jsonDownload.saveAs("/tmp/harbor.json");
await page.getByRole("button", { name: "Close" }).click();
await page.getByRole("button", { name: "Import" }).click();
await page.locator('input[type="file"]').setInputFiles("/tmp/harbor.json");
await page.getByText("Every recognized field landed on the character.").waitFor();
await page.getByRole("button", { name: "Save character" }).click();
await page.getByRole("heading", { name: "Review" }).waitFor();
await page.getByRole("heading", { name: "Harbor" }).waitFor();
await page.getByRole("button", { name: "List" }).click();
await page.getByRole("button", { name: "Import" }).click();
await page.getByRole("textbox", { name: "JSON" }).fill(
  JSON.stringify({ name: "Paste Hero", brawn: 1, agility: 1, mind: 1, pointAllowance: "25", powerInstances: [] }),
);
await page.getByRole("button", { name: "Read this JSON" }).click();
await page.getByRole("heading", { name: "Paste Hero" }).waitFor();
await page.getByRole("button", { name: "Save character" }).click();
await page.getByRole("heading", { name: "Review" }).waitFor();
await page.getByRole("button", { name: "List" }).click();
await page.getByRole("button", { name: /Quill/ }).waitFor();
await page.getByRole("button", { name: /Paste Hero/ }).waitFor();

const failedOffline = [];
page.on("requestfailed", (request) => failedOffline.push(`${request.failure()?.errorText ?? "failed"} ${request.url()}`));
await context.setOffline(true);
await page.reload({ waitUntil: "load" });
if (await page.evaluate(() => navigator.onLine)) throw new Error("browser is still online");
await page.getByRole("heading", { name: "BASH Creator" }).waitFor();
if (await page.getByLabel("Password").count()) throw new Error("offline reload showed the password gate");
await page.getByRole("button", { name: /Harbor/ }).waitFor();
await page.getByRole("button", { name: /Quill/ }).waitFor();

const manifest = await page.evaluate(async () => {
  const link = document.querySelector('link[rel="manifest"]');
  if (!link) return null;
  const response = await fetch(link.href);
  return { ok: response.ok, body: await response.json() };
});
if (!manifest?.ok) throw new Error("manifest was not served from the precache while offline");
if (manifest.body.name !== "BASH Creator" || manifest.body.display !== "standalone") {
  throw new Error(`unexpected manifest ${JSON.stringify(manifest.body)}`);
}

await page.locator("article").filter({ hasText: "Harbor" }).getByRole("button", { name: "Sheet" }).click();
const offlineText = page.waitForEvent("download");
await page.getByRole("button", { name: "Share text" }).click();
await (await offlineText).saveAs("/tmp/harbor-offline.txt");
const offlineSheet = await readFile("/tmp/harbor-offline.txt", "utf8");
if (!offlineSheet.includes("Harbor")) throw new Error("offline text sheet is missing the name");

await page.evaluate(() => {
  window.__printed = 0;
  window.print = () => {
    window.__printed += 1;
  };
  window.__shares = [];
  navigator.canShare = (data) => Array.isArray(data?.files) && data.files.length > 0;
  navigator.share = async (data) => {
    const file = data.files?.[0];
    const bytes = file ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array();
    window.__shares.push({
      type: file?.type ?? "",
      name: file?.name ?? "",
      header: String.fromCharCode(...bytes.subarray(0, 5)),
    });
  };
});
await page.getByRole("button", { name: "Export PDF" }).click();
await page.getByText("Share sheet opened.").waitFor();
const share = await page.evaluate(() => window.__shares[0]);
if (share?.type !== "application/pdf" || share.header !== "%PDF-") {
  throw new Error(`share sheet did not receive a PDF: ${JSON.stringify(share)}`);
}
await page.getByRole("button", { name: "Print" }).click();
await page.getByText("Print dialog opened.").waitFor();
if ((await page.evaluate(() => window.__printed)) !== 1) throw new Error("print was not called");

await page.getByRole("button", { name: "List" }).click();
await page.getByRole("button", { name: /Harbor/ }).click();
await page.getByRole("navigation", { name: "Builder steps" }).getByRole("button", { name: "Powers" }).click();
await page.getByRole("button", { name: "Add a power" }).click();
await page.getByPlaceholder("Search powers").fill("Danger Sense");
await page.getByRole("button", { name: /Danger Sense/ }).getByText("3 pts").waitFor();
await page.getByPlaceholder("Search powers").fill("Absorption");
await page.getByRole("button", { name: /Absorption/ }).waitFor();

if (foreign.length) throw new Error(`non-local requests:\n${foreign.join("\n")}`);
const offlineMisses = failedOffline.filter((line) => !line.includes("/sw.js"));
if (offlineMisses.length) throw new Error(`offline reload missed the precache:\n${offlineMisses.join("\n")}`);

await browser.close();
console.log("pwa offline ok");
