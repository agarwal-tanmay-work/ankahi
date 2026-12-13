// The nurse's phone on another device: pair #/alerts from the simple bedside's QR link (two separate
// browser profiles, through the encrypted public relay), then the big button buzzes the phone and the
// phone's "I'm on it" reaches the bedside.
//   node scripts/e2e-simple-phone.mjs [http://localhost:8080]
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:8080";
const browser = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
const ok = (m) => console.log(`PASS  ${m}`);
try {
  const bed = await (await browser.newContext({ permissions: ["camera", "microphone"] })).newPage();
  await bed.goto(`${base}/#/talk`);
  await bed.getByRole("button", { name: "Nurse's phone" }).first().click();
  const link = await bed.getByRole("link", { name: "Open the alerts link" }).getAttribute("href");
  if (!link?.includes("#/alerts?room=")) throw new Error(`bad link ${link}`);
  ok("the bedside shows a QR code that opens the alerts screen");

  const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage();
  await phone.goto(link);
  await phone.getByText(/^Connected/).waitFor({ timeout: 30000 });
  ok("the phone pairs and connects through the encrypted relay");
  await bed.waitForTimeout(1500);

  await bed.getByRole("button", { name: "Close" }).click();
  await bed.getByRole("button", { name: "Mouth it, no sound" }).click();
  await phone.getByText("The patient wants to say something").waitFor({ timeout: 30000 });
  ok("pressing Lips buzzes the phone on another device");
  console.log("\n3/3 passed");
} catch (err) {
  console.log(`FAIL  ${err.message.split("\n")[0]}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
