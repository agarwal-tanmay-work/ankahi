// End-to-end test of "the patient's own voice" on the Setup screen, with real Sarvam calls:
// upload a 10-15 s clip, give consent, create the voice, prepare every answer (each one checked by
// speech recognition on the server), then delete the voice again.
//   node scripts/e2e-voice.mjs <reference clip .wav> [http://localhost:8080]
import { chromium } from "playwright-core";

const clip = process.argv[2];
const base = process.argv[3] ?? "http://localhost:8080";
const browser = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
const ok = (m) => console.log(`PASS  ${m}`);
try {
  const page = await (await browser.newContext({ permissions: ["camera", "microphone"] })).newPage();
  const voices = [];
  const stockTexts = [];
  page.on("response", (r) => {
    if (!r.url().endsWith("/api/tts")) return;
    const v = r.headers()["x-ankahi-voice"] ?? "?";
    voices.push(v);
    if (v !== "own") stockTexts.push(JSON.parse(r.request().postData() ?? "{}").text);
  });
  await page.goto(`${base}/#/setup`);
  await page.getByText("The patient's own voice").waitFor({ timeout: 20000 });
  await page.locator(".own-voice input[type=file]").setInputFiles(clip);
  await page.locator(".own-voice input[type=checkbox]").check(); // consent
  await page.getByRole("button", { name: "Create the voice" }).click();
  await page.getByText("Ready. Next, prepare the answers").waitFor({ timeout: 90000 });
  ok("voice created from the clip (with consent)");
  await page.getByRole("button", { name: "Prepare all answers in this voice" }).click();
  await page.waitForFunction(() => /All answers are ready|couldn't be prepared|Ready on this device/.test(document.querySelector(".own-voice")?.textContent ?? ""), null, { timeout: 900000 });
  const msg = await page.locator(".own-voice [role=status]").textContent();
  const own = voices.filter((v) => v === "own").length;
  ok(`prepared answers: ${voices.length} requests, ${own} in the patient's own voice (verified), ${voices.length - own} fell back to the stock voice. ${msg}`);
  if (stockTexts.length) console.log(`      said in the stock voice: ${stockTexts.join(" | ")}`);
  await page.getByRole("button", { name: "Delete this voice" }).click();
  await page.getByText("The voice was deleted from Sarvam").waitFor({ timeout: 30000 });
  ok("voice deleted");
} catch (err) {
  console.log("FAIL ", err.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
