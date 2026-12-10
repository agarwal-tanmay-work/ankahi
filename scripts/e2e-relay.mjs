// End-to-end test of the encrypted relay between DIFFERENT devices (separate browser profiles, so
// the same-browser channel cannot help):
//   1. pair a bedside screen with a phone; ask from the phone; answer at the bedside; the answer
//      (in Tamil) arrives on the phone;
//   2. the nurse replies "Coming now": the bedside shows it in the patient's language (Hindi);
//   3. a second bedside (another ward bed) pairs with the same phone; a question to that bed
//      reaches only that bed.
//   node scripts/e2e-relay.mjs [http://localhost:8080]
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:8080";
const browser = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
const ok = (m) => console.log(`PASS  ${m}`);

/** A bedside screen in its own browser profile, with a bed name, paired; returns its page and link. */
async function bedside(name) {
  const ctx = await browser.newContext({ permissions: ["camera", "microphone"] });
  await ctx.addInitScript((bed) => {
    const s = JSON.parse(localStorage.getItem("ankahi-settings") || "{}");
    localStorage.setItem("ankahi-settings", JSON.stringify({ patientLang: "hi", nurseLang: "ta", gender: "male", ...s, bedName: bed }));
  }, name);
  const page = await ctx.newPage();
  await page.goto(`${base}/#/patient`);
  await page.getByText("Pair the nurse's phone").click();
  const link = await page.locator("a.pair-link").getAttribute("href");
  if (!link || !/room=/.test(link) || !link.includes(encodeURIComponent(name))) throw new Error(`no pairing link with the bed name for ${name}`);
  return { page, link };
}

try {
  const a = await bedside("Bed 4");
  ok("bedside screen created an encrypted room (link carries the bed name)");

  const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage();
  await phone.goto(a.link);
  await phone.waitForFunction(() => document.body.innerText.includes("Paired with the bedside screen"), null, { timeout: 20000 });
  ok("phone joined from the link and connected to the relay");

  await phone.getByLabel("Question for the patient").fill("Paani chahiye?");
  await phone.getByRole("button", { name: "Ask", exact: true }).click();
  await a.page.waitForFunction(() => document.querySelector(".heard-text")?.textContent?.includes("Paani"), null, { timeout: 20000 });
  ok("question from the phone reached the bedside screen");

  await a.page.locator(".answer", { hasText: "I need water" }).first().click();
  await phone.waitForFunction(() => document.querySelector(".weave")?.textContent?.includes("தண்ணீர்"), null, { timeout: 20000 });
  ok("the patient's answer (in Tamil) reached the phone");

  await phone.getByRole("button", { name: "Coming now", exact: true }).click();
  await a.page.waitForFunction(() => document.querySelector(".nurse-reply")?.textContent?.includes("मदद अभी आ रही है"), null, { timeout: 20000 });
  ok("the nurse's reply reached the bedside, in the patient's language (Hindi)");

  // A second bed on the same ward: open its pairing link on the same phone.
  const b = await bedside("Bed 7");
  await phone.goto(b.link);
  await phone.waitForFunction(() => document.body.innerText.includes("Paired with 2 beds"), null, { timeout: 20000 });
  ok("the same phone is now paired with two beds");

  await phone.getByRole("button", { name: "Bed 7", exact: false }).first().click();
  await phone.getByLabel("Question for the patient").fill("Dard kahan hai?");
  await phone.getByRole("button", { name: "Ask", exact: true }).click();
  await b.page.waitForFunction(() => document.querySelector(".heard-text")?.textContent?.includes("Dard"), null, { timeout: 20000 });
  await a.page.waitForTimeout(3000);
  const leaked = await a.page.evaluate(() => document.querySelector(".heard-text")?.textContent?.includes("Dard"));
  if (leaked) throw new Error("the question for Bed 7 also reached Bed 4");
  ok("a question to Bed 7 reached Bed 7 only");

  await b.page.locator(".answer", { hasText: "In my head" }).first().click();
  await phone.waitForFunction(() => {
    const w = document.querySelector(".weave")?.textContent ?? "";
    return w.includes("Bed 7") && w.includes("தலை");
  }, null, { timeout: 20000 });
  ok("Bed 7's answer arrived on the phone, labelled with its bed");
  console.log("\nrelay test passed");
} catch (err) {
  console.log("FAIL ", err.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
