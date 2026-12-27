/**
 * Phone-sized walkthrough of the built app.
 * Fails if the page requests anything other than the local preview server.
 */
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const base = process.env.PREVIEW_URL ?? "http://127.0.0.1:4173";
const out = process.env.SHOT_DIR ?? "/opt/cursor/artifacts";
await mkdir(out, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  hasTouch: true,
  isMobile: true,
});

const foreign = [];
page.on("request", (request) => {
  const url = request.url();
  if (url.startsWith("data:") || url.startsWith("blob:")) return;
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    foreign.push(url);
    return;
  }
  if (host !== "127.0.0.1" && host !== "localhost") foreign.push(url);
});

async function shot(name) {
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
}

await page.goto(base, { waitUntil: "networkidle" });
await page.getByRole("button", { name: "Add sample heroes" }).click();
await page.getByRole("button", { name: /Night Heron/ }).waitFor();
await shot("01-character-list");

const heron = page.locator("article").filter({ hasText: "Night Heron" });
await heron.getByRole("button", { name: "Sheet" }).click();
await page.getByText("Night Heron").first().waitFor();
await page.waitForTimeout(200);
await shot("02-character-sheet");

const downloadPromise = page.waitForEvent("download", { timeout: 15000 });
await page.getByRole("button", { name: "Share text" }).click();
const download = await downloadPromise;
const suggested = download.suggestedFilename();
if (!suggested.endsWith(".txt")) throw new Error(`expected a text download, got ${suggested}`);
await page.getByText(/Text file saved|copied/i).waitFor();

await page.getByRole("button", { name: "List" }).click();
await page.getByRole("button", { name: /Night Heron/ }).click();
await page.getByRole("heading", { name: "Concept" }).waitFor();
await page.getByRole("navigation", { name: "Builder steps" }).getByRole("button", { name: "Powers" }).click();
await page.getByRole("heading", { name: "Powers" }).waitFor();
await shot("03-wizard-points");

await page.goto(base, { waitUntil: "networkidle" });
await page.getByRole("button", { name: "New character" }).click();
await page.getByLabel("Name").fill("Over Budget");
await page.getByRole("button", { name: "Next" }).click();
await page.getByRole("heading", { name: "Stats" }).waitFor();
for (const stat of ["Brawn", "Agility", "Mind"]) {
  const increase = page.getByRole("button", { name: `Increase ${stat}` });
  for (let i = 0; i < 5; i += 1) await increase.click();
}
await page.getByText("setbacks").waitFor();
await page.getByRole("button", { name: /warning/ }).click();
await page.getByRole("dialog", { name: "Checks" }).waitFor();
await page.getByText("Too few mental skill points: 0 used, but Mind allows 5.").waitFor();
await page.getByText("setbacks").waitFor();
await shot("04-validation");
await page.getByRole("button", { name: "Close" }).click();
await page.getByRole("button", { name: "List" }).click();
const over = page.locator("article").filter({ hasText: "Over Budget" });
await over.getByRole("button", { name: "More" }).click();
const jsonDownload = page.waitForEvent("download");
await page.getByRole("button", { name: "Export JSON" }).click();
const jsonFile = await jsonDownload;
await jsonFile.saveAs("/tmp/over-budget.json");
await page.getByRole("button", { name: "Close" }).click();
await page.locator('input[type="file"]').setInputFiles("/tmp/over-budget.json");
await page.getByRole("button", { name: "Save character" }).click();
await page.getByRole("heading", { name: "Review" }).waitFor();
await page.getByRole("heading", { name: "Over Budget" }).waitFor();
await page.reload({ waitUntil: "networkidle" });
await page.getByText("Over Budget").first().waitFor();

if (foreign.length) {
  console.error(foreign.join("\n"));
  throw new Error(`page requested ${foreign.length} non-local URL(s)`);
}

await browser.close();
console.log("screenshots ok");
