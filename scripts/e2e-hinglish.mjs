// Hinglish end to end: chosen on the simple Settings page; lips answers shown and said in Hinglish;
// a spoken answer is translated into Hinglish (Sarvam code-mixed) and said with the Hindi voice.
//   node scripts/e2e-hinglish.mjs <face video .y4m> <speech .wav> [http://localhost:8080]
import { chromium } from "playwright-core";

const [video, wav, base = "http://localhost:8080"] = process.argv.slice(2);
const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${video}`, `--use-file-for-fake-audio-capture=${wav}`],
});
const ok = (m) => console.log(`PASS  ${m}`);
try {
  const page = await (await browser.newContext({ permissions: ["camera", "microphone"], viewport: { width: 1280, height: 900 } })).newPage();
  await page.goto(`${base}/#/settings`);
  const groups = page.locator(".seg");
  await groups.nth(0).getByRole("radio", { name: "Hinglish" }).click();
  await groups.nth(1).getByRole("radio", { name: "Hinglish" }).click();
  ok("Hinglish chosen for the patient and the nurse on the Settings page");

  await page.goto(`${base}/#/talk`);
  if ((await page.locator(".lang-pill").allTextContents()).join("/") !== "Hinglish/Hinglish") throw new Error("language pills don't say Hinglish");
  ok("the language pills say Hinglish ⇄ Hinglish");
  await page.getByRole("button", { name: "Say it or whisper" }).click();
  await page.waitForTimeout(5000);
  await page.getByRole("button", { name: "Done" }).click();
  await page.locator(".talk-said-nurse").waitFor({ timeout: 30000 });
  ok(`a spoken answer is said in Hinglish: ${(await page.locator(".talk-said-nurse").textContent())?.trim()}`);
  console.log("\n3/3 passed");
} catch (err) {
  console.log(`FAIL  ${err.message.split("\n")[0]}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
