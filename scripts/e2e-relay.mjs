// End-to-end test of the encrypted relay between two DIFFERENT devices (two separate browser
// profiles, so the same-browser channel cannot help): pair, ask from the "phone", answer on the
// bedside screen, and check the answer arrives back on the phone.
//   node scripts/e2e-relay.mjs [http://localhost:8080]
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:8080";
const browser = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
const ok = (m) => console.log(`PASS  ${m}`);
try {
  const bed = await (await browser.newContext({ permissions: ["camera", "microphone"] })).newPage();
  await bed.goto(`${base}/#/patient`);
  await bed.getByText("Pair the nurse's phone").click();
  const link = await bed.locator("a.pair-link").getAttribute("href");
  if (!link || !/room=/.test(link)) throw new Error("no pairing link");
  ok("bedside screen created an encrypted room");

  const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage();
  await phone.goto(link);
  await phone.waitForFunction(() => document.body.innerText.includes("Paired with the bedside screen"), null, { timeout: 20000 });
  ok("phone joined from the link and connected to the relay");

  await phone.getByLabel("Question for the patient").fill("Paani chahiye?");
  await phone.getByRole("button", { name: "Ask", exact: true }).click();
  await bed.waitForFunction(() => document.querySelector(".heard-text")?.textContent?.includes("Paani"), null, { timeout: 20000 });
  ok("question from the phone reached the bedside screen");

  await bed.locator(".answer", { hasText: "I need water" }).first().click();
  await phone.waitForFunction(() => document.querySelector(".weave")?.textContent?.includes("தண்ணீர்"), null, { timeout: 20000 });
  ok("the patient's answer (in Tamil) reached the phone");
  console.log("\nrelay test passed");
} catch (err) {
  console.log("FAIL ", err.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
