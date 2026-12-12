// End-to-end test of the nurse's voice, both ways, with real speech: the phone's microphone plays a
// recorded Tamil question. "Hold to ask out loud" must reach the bedside shown in Hindi, and
// "Hold to reply out loud" must be said at the bedside in Hindi. Bedside and phone run in separate
// browsers, so only the phone hears the recording.
//   node scripts/e2e-voice-loop.mjs <spoken Tamil .wav> [http://localhost:8080]
import { chromium } from "playwright-core";

const [speech, base = "http://localhost:8080"] = process.argv.slice(2);
const fake = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"];
const bedBrowser = await chromium.launch({ channel: "msedge", headless: true, args: fake });
const phoneBrowser = await chromium.launch({ channel: "msedge", headless: true, args: [...fake, `--use-file-for-fake-audio-capture=${speech}`] });
const ok = (m) => console.log(`PASS  ${m}`);
const DEVANAGARI = /[ऀ-ॿ]/;
const TAMIL = /[஀-௿]/;

/** Presses and holds a button like a finger would, then lets go. */
async function hold(page, name, ms) {
  const button = page.getByRole("button", { name });
  await button.scrollIntoViewIfNeeded();
  const box = await button.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
}

let bed;
let phoneRef;
try {
  const bctx = await bedBrowser.newContext({ permissions: ["camera", "microphone"] });
  await bctx.addInitScript(() => localStorage.setItem("ankahi-settings", JSON.stringify({ patientLang: "hi", nurseLang: "ta", gender: "male", bedName: "Bed 4" })));
  bed = await bctx.newPage();
  await bed.goto(`${base}/#/patient`);
  await bed.getByText("Pair the nurse's phone").click();
  const link = await bed.locator("a.pair-link").getAttribute("href");

  const phone = await (await phoneBrowser.newContext({ permissions: ["microphone"], viewport: { width: 390, height: 844 }, isMobile: true })).newPage();
  phoneRef = phone;
  phone.on("response", async (r) => {
    if (r.url().includes("/api/stt")) console.log("      stt:", r.status(), (await r.text().catch(() => "")).slice(0, 160));
  });
  phone.on("console", (m) => m.type() === "error" && console.log("      phone console:", m.text().slice(0, 160)));
  await phone.goto(link);
  await phone.waitForFunction(() => document.body.innerText.includes("Paired with the bedside screen"), null, { timeout: 20000 });
  ok("phone paired with the bedside");

  await hold(phone, /Hold to ask/, 5000);
  await bed.waitForFunction(() => /[ऀ-ॿ]/.test(document.querySelector(".heard")?.textContent ?? ""), null, { timeout: 30000 });
  const heard = await bed.locator(".heard").textContent();
  if (!TAMIL.test(heard)) throw new Error(`the bedside didn't show the original Tamil question: ${heard}`);
  ok(`a question spoken in Tamil on the phone reached the bedside, shown in Hindi: ${heard.replace(/\s+/g, " ").trim().slice(0, 120)}`);

  await hold(phone, /Hold to reply out loud/, 5000);
  await bed.waitForFunction(() => /[ऀ-ॿ]/.test(document.querySelector(".nurse-reply")?.textContent ?? ""), null, { timeout: 30000 });
  const said = await bed.locator(".nurse-reply").textContent();
  if (!DEVANAGARI.test(said)) throw new Error(`reply not in Hindi: ${said}`);
  ok(`a reply spoken in Tamil on the phone was said at the bedside in Hindi: ${said.replace(/\s+/g, " ").trim().slice(0, 120)}`);
  console.log("\nvoice loop test passed");
} catch (err) {
  console.log("FAIL ", err.message.split("\n")[0]);
  if (bed) console.log("      bedside:", (await bed.evaluate(() => document.querySelector(".patient-main")?.textContent?.slice(0, 400) ?? "").catch(() => "")).replace(/\s+/g, " "));
  if (phoneRef) console.log("      phone notes:", JSON.stringify(await phoneRef.evaluate(() => [...document.querySelectorAll("[role=status]")].map((e) => e.textContent)).catch(() => [])));
  process.exitCode = 1;
} finally {
  await bedBrowser.close();
  await phoneBrowser.close();
}
