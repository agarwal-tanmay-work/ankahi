// End-to-end test of "Try it with your own face", with a fake camera playing a real face video:
// a patient ("Raju") already has taught examples; a visitor runs the 20-second try; the bedside
// then reads only the visitor's lips, Raju's examples are untouched, and ending the try goes back
// to reading Raju.
//   node scripts/e2e-try.mjs <face video .y4m> <examples.json to seed as Raju> [http://localhost:8080]
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const [video, seedFile, base = "http://localhost:8080"] = process.argv.slice(2);
const seed = JSON.parse(readFileSync(seedFile, "utf8"))
  .slice(0, 9)
  .map((x, i) => ({ ...x, phraseId: ["water", "pain", "yes"][i % 3], by: "Raju" }));
const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${video}`],
});
const ok = (m) => console.log(`PASS  ${m}`);
const stored = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.open("ankahi");
        req.onsuccess = () => {
          const g = req.result.transaction("kv").objectStore("kv").get("examples");
          g.onsuccess = () => resolve((g.result ?? []).map((e) => ({ by: e.by ?? "", phraseId: e.phraseId, frames: e.frames.length })));
        };
      }),
  );
let page;
try {
  page = await (await browser.newContext({ permissions: ["camera", "microphone"] })).newPage();
  // The patient, Raju, was taught before the visitor arrived.
  await page.goto(`${base}/#/setup`);
  await page.evaluate(
    (ex) =>
      new Promise((resolve) => {
        localStorage.setItem("ankahi-by", "Raju");
        const req = indexedDB.open("ankahi");
        req.onupgradeneeded = () => req.result.createObjectStore("kv");
        req.onsuccess = () => {
          const tx = req.result.transaction("kv", "readwrite");
          tx.objectStore("kv").put(ex, "examples");
          tx.oncomplete = () => resolve(null);
        };
      }),
    seed,
  );

  // The visitor presses "Try it with your own face" on the start screen.
  await page.reload();
  await page.getByRole("button", { name: /Try it with your own face/ }).click();
  await page.waitForURL(/#\/patient\?try=1/, { timeout: 120000 });
  ok("the 20-second try captured the visitor's takes and opened the bedside");

  const after = await stored(page);
  const raju = after.filter((x) => x.by === "Raju");
  const guest = after.filter((x) => x.by === "Guest");
  if (raju.length !== seed.length) throw new Error(`Raju's examples changed: ${raju.length} of ${seed.length}`);
  ok(`the patient's ${raju.length} examples were left untouched`);
  if (guest.length < 4 || new Set(guest.map((x) => x.phraseId)).size < 2) throw new Error(`guest examples: ${JSON.stringify(guest)}`);
  ok(`the visitor's ${guest.length} takes were saved apart, as Guest (${[...new Set(guest.map((x) => x.phraseId))].join(", ")})`);

  await page.getByText("Your turn.").waitFor({ timeout: 20000 });
  await page.waitForFunction(() => /Reading your lips · \d answers taught/.test(document.body.innerText), null, { timeout: 30000 });
  ok("the bedside reads only the visitor's lips, and says so");
  await page.waitForFunction(() => document.body.innerText.includes("Watching your lips"), null, { timeout: 30000 });
  ok("the visitor's turn opened by itself once the camera was up");

  await page.getByRole("link", { name: "End the try" }).click();
  await page.waitForFunction(() => /Reading Raju's lips · 3 answers taught/.test(document.body.innerText), null, { timeout: 30000 });
  if (await page.getByText("Your turn.").count()) throw new Error("the try banner stayed after ending the try");
  ok("ending the try goes back to reading the patient's lips");
  console.log("\ntry test passed");
} catch (err) {
  console.log("FAIL ", err.message.split("\n")[0]);
  if (page) console.log("      page:", (await page.evaluate(() => document.body.innerText.slice(0, 600)).catch(() => "")).replace(/\s+/g, " "));
  process.exitCode = 1;
} finally {
  await browser.close();
}
