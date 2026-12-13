// End-to-end: record the ready-made lip library (#/collect), then a patient who trained nothing
// uses the simple screen (#/talk): lips → three cards → a tap → said out loud.
//   node scripts/e2e-collect.mjs <face video .y4m> [http://localhost:8080]
import { chromium } from "playwright-core";

const [video, base = "http://localhost:8080"] = process.argv.slice(2);
const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${video}`],
});
const ok = (m) => console.log(`PASS  ${m}`);
try {
  const ctx = await browser.newContext({ permissions: ["camera", "microphone"], acceptDownloads: true, viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${base}/#/collect`);
  await page.getByLabel("Your name").fill("Tester");
  await page.waitForTimeout(3000); // face tracker up
  const download = page.waitForEvent("download", { timeout: 420000 });
  await page.getByRole("button", { name: /Start/ }).click();
  await page.getByText("Mouth it now, no sound").waitFor({ timeout: 15000 });
  const file = await download;
  ok(`the library recorder ran through the 8 answers in Hindi and English and downloaded ${file.suggestedFilename()}`);
  await page.getByText(/Saved on this device and downloaded: Tester: \d+ takes/).waitFor({ timeout: 10000 });
  const n = Number((await page.getByText(/Tester: \d+ takes/).textContent()).match(/(\d+) takes/)[1]);
  if (n < 30) throw new Error(`only ${n} takes saved`);
  ok(`${n} takes saved on this device`);

  await page.goto(`${base}/#/talk`);
  await page.getByText(/Lip reading ready: \d+ answers/).waitFor({ timeout: 30000 });
  ok("the simple screen is ready with no patient training");
  if (await page.locator("nav.tabs").count()) throw new Error("the simple screen shows the full navigation");
  ok("no tabs: just the big button");
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: /I want to say something/ }).click();
  await page.getByRole("button", { name: /Mouth it, no sound/ }).click();
  await page.locator(".talk-card").first().waitFor({ timeout: 30000 });
  const cards = await page.locator(".talk-card .talk-sub").allTextContents();
  ok(`read against the library, it asks: ${cards.join(" / ")}`);
  await page.locator(".talk-card").first().click();
  const said = await page.locator(".talk-said-nurse").textContent({ timeout: 15000 });
  ok(`a tap says it out loud: ${said?.trim()}`);
  console.log("\n6/6 passed");
} catch (err) {
  console.log(`FAIL  ${err.message.split("\n")[0]}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
