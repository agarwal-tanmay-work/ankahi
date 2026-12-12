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

const beds = [];
let phoneRef = null;
try {
  const a = await bedside("Bed 4");
  beds.push(a);
  ok("bedside screen created an encrypted room (link carries the bed name)");

  const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage();
  phoneRef = phone;
  phone.on("console", (m) => m.type() === "error" && console.log("      phone console:", m.text().slice(0, 160)));
  phone.on("response", (r) => r.url().includes("ntfy") && r.status() >= 400 && console.log("      relay HTTP", r.status(), r.url().slice(0, 60)));
  await phone.goto(a.link);
  await phone.waitForFunction(() => document.body.innerText.includes("Paired with the bedside screen"), null, { timeout: 20000 });
  ok("phone joined from the link and connected to the relay");

  await phone.getByLabel("Question for the patient").fill("Paani chahiye?");
  await phone.getByRole("button", { name: "Ask", exact: true }).click();
  await a.page.waitForFunction(() => document.querySelector(".heard")?.textContent?.includes("Paani"), null, { timeout: 20000 });
  ok("question from the phone reached the bedside screen");

  await a.page.locator(".answer", { hasText: "I need water" }).first().click();
  await phone.waitForFunction(() => document.querySelector(".weave")?.textContent?.includes("தண்ணீர்"), null, { timeout: 20000 });
  ok("the patient's answer (in Tamil) reached the phone");

  await phone.getByRole("button", { name: "Coming now", exact: true }).click();
  await a.page.waitForFunction(() => document.querySelector(".nurse-reply")?.textContent?.includes("मदद अभी आ रही है"), null, { timeout: 20000 });
  ok("the nurse's reply reached the bedside, in the patient's language (Hindi)");

  // A second bed on the same ward: open its pairing link on the same phone.
  const b = await bedside("Bed 7");
  beds.push(b);
  await phone.goto(b.link);
  await phone.waitForFunction(() => document.body.innerText.includes("Paired with 2 beds"), null, { timeout: 20000 });
  ok("the same phone is now paired with two beds");

  await phone.getByRole("button", { name: "Bed 7", exact: false }).first().click();
  await phone.getByLabel("Question for the patient").fill("Dard kahan hai?");
  await phone.getByRole("button", { name: "Ask", exact: true }).click();
  await b.page.waitForFunction(() => document.querySelector(".heard")?.textContent?.includes("Dard"), null, { timeout: 20000 });
  await a.page.waitForTimeout(3000);
  const leaked = await a.page.evaluate(() => document.querySelector(".heard")?.textContent?.includes("Dard"));
  if (leaked) throw new Error("the question for Bed 7 also reached Bed 4");
  ok("a question to Bed 7 reached Bed 7 only");

  await b.page.locator(".answer", { hasText: "In my head" }).first().click();
  await phone.waitForFunction(() => {
    const w = document.querySelector(".weave")?.textContent ?? "";
    return w.includes("Bed 7") && w.includes("தலை");
  }, null, { timeout: 20000 });
  ok("Bed 7's answer arrived on the phone, labelled with its bed");

  // A message sent while a screen is reconnecting (a reload, a Wi-Fi blip) must not be lost.
  // Bed 7's subscription is held back for 4 s after a reload, so the question always goes out first.
  const SSE = /\/ankahi-[^/?]+\/sse/;
  await b.page.context().route(SSE, async (route) => {
    await new Promise((r) => setTimeout(r, 4000));
    await route.continue().catch(() => {});
  });
  await b.page.reload();
  await phone.getByLabel("Question for the patient").fill("Neend aa rahi hai?");
  await phone.getByRole("button", { name: "Ask", exact: true }).click();
  await b.page.waitForFunction(() => document.querySelector(".heard")?.textContent?.includes("Neend"), null, { timeout: 30000 });
  await b.page.context().unroute(SSE);
  ok("a question sent while Bed 7's screen was reconnecting still arrived");

  // The demo's urgent beat: the patient starts the turn and taps "I can't breathe"; the phone alarms
  // with the bed's name; "I'm on it" tells the patient help is coming; a reload doesn't bring it back.
  await a.page.getByRole("button", { name: "Patient wants to say something" }).click();
  await a.page.locator(".answer", { hasText: "I can't breathe" }).first().click();
  const alert = phone.locator(".alert", { hasText: "Bed 4" }).first();
  await alert.waitFor({ timeout: 20000 });
  ok("an urgent answer raised an alert on the phone, with the bed's name");
  await alert.getByRole("button", { name: "I'm on it" }).click();
  await a.page.waitForFunction(() => document.querySelector(".nurse-reply")?.textContent?.includes("मदद"), null, { timeout: 20000 });
  ok("\"I'm on it\" told the patient, in Hindi, that help is coming");
  await phone.reload();
  await phone.waitForFunction(() => document.body.innerText.includes("Paired with 2 beds"), null, { timeout: 20000 });
  await phone.waitForTimeout(6000); // time for the relay's catch-up to arrive
  if (await phone.locator(".alert").count()) throw new Error("an acknowledged alert came back after the phone reloaded");
  ok("an acknowledged alert stays acknowledged after the phone reloads");
  console.log("\nrelay test passed");
} catch (err) {
  console.log("FAIL ", err.message.split("\n")[0]);
  for (const [i, bd] of beds.entries()) {
    const seen = await bd.page.evaluate(() => ({
      status: document.querySelector(".status")?.textContent ?? "",
      heard: document.querySelector(".heard")?.textContent ?? "",
      cards: [...document.querySelectorAll(".answer")].map((c) => c.textContent?.trim()),
    })).catch(() => null);
    console.log(`      bedside ${i + 1}:`, JSON.stringify(seen));
  }
  if (phoneRef) {
    const p = await phoneRef.evaluate(() => ({
      relay: document.querySelector(".relay, .pair-state, [role=status]")?.textContent ?? "",
      beds: document.querySelector(".beds")?.textContent ?? "",
      weave: (document.querySelector(".weave")?.textContent ?? "").slice(-200),
    })).catch(() => null);
    console.log("      phone:", JSON.stringify(p));
  }
  process.exitCode = 1;
} finally {
  await browser.close();
}
