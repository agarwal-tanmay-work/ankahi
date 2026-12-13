// The shipped lip library on a fresh device: nothing taught, nothing recorded here. The simple screen
// is ready at once, reads the lips, offers cards, "show all" lists the 8 answers, a tap says it.
//   node scripts/e2e-library.mjs <face video .y4m> [http://localhost:8080]
import { chromium } from "playwright-core";

const [video, base = "http://localhost:8080"] = process.argv.slice(2);
const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${video}`],
});
const ok = (m) => console.log(`PASS  ${m}`);
try {
  const page = await (await browser.newContext({ permissions: ["camera", "microphone"], viewport: { width: 1280, height: 900 } })).newPage();
  await page.goto(`${base}/`);
  await page.getByText("Lip reading ready: 8 answers").waitFor({ timeout: 30000 });
  ok("a fresh device is ready for lip reading with no training: 8 answers from the shipped library");
  await page.waitForTimeout(2000);
  await page.getByRole("button", { name: /I want to say something/ }).click();
  await page.getByRole("button", { name: /Mouth it, no sound/ }).click();
  await page.getByText("Can't breathe").first().waitFor({ timeout: 10000 });
  ok("the lips screen shows the 8 words it can read");
  await page.locator(".talk-card").first().waitFor({ timeout: 30000 });
  ok(`lips read, cards offered: ${(await page.locator(".talk-card .talk-sub").allTextContents()).join(" / ")}`);
  await page.getByRole("button", { name: /show all/ }).click();
  const n = await page.locator(".talk-card").count();
  if (n !== 8) throw new Error(`show all gave ${n} cards`);
  ok("“None of these: show all” lists all 8 answers");
  await page.locator(".talk-card", { hasText: "I need water" }).click();
  ok(`a tap says it: ${(await page.locator(".talk-said-nurse").textContent({ timeout: 15000 }))?.trim()}`);
  console.log("\n5/5 passed");
} catch (err) {
  console.log(`FAIL  ${err.message.split("\n")[0]}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
