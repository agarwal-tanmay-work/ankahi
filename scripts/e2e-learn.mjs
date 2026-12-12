// End-to-end test of learning from confirmed answers, in Microsoft Edge with a fake camera playing a
// real face video. The patient ("Raju") has examples that can never match a real mouth (random
// numbers), so every reading is unsure and the bedside shows cards to confirm. Tapping one must save
// the mouthed segment as a learned example of that phrase, for Raju, and keep it after a reload.
//   node scripts/e2e-learn.mjs <face video .y4m> [http://localhost:8080]
import { chromium } from "playwright-core";

const [video, base = "http://localhost:8080"] = process.argv.slice(2);
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const noise = (phraseId) => ({ phraseId, by: "Raju", frames: Array.from({ length: 20 }, () => Array.from({ length: 110 }, () => rand())) });
const examples = ["water", "pain", "yes"].flatMap((id) => [noise(id), noise(id), noise(id)]);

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
          g.onsuccess = () => resolve((g.result ?? []).map((e) => ({ by: e.by ?? "", phraseId: e.phraseId, learned: !!e.learned, frames: e.frames.length, width: e.frames[0]?.length })));
        };
      }),
  );
let page;
try {
  page = await (await browser.newContext({ permissions: ["camera", "microphone"], viewport: { width: 1280, height: 900 } })).newPage();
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
    examples,
  );
  await page.goto(`${base}/#/patient`);
  await page.waitForFunction(() => {
    const v = document.querySelector(".mini-cam video");
    return v && v.readyState >= 2 && v.videoWidth > 0;
  }, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  if (await page.getByText(/learned from/).count()) throw new Error("shows learned answers before any confirmation");
  ok("nothing learned before the patient confirms anything");

  // The patient mouths something; nothing matches well, so the bedside asks which card it was.
  let card = null;
  for (let attempt = 0; attempt < 3 && !card; attempt++) {
    await page.getByText("Patient wants to say something").click();
    card = await page
      .waitForFunction(() => {
        const status = document.body.innerText;
        if (!/Not quite sure/.test(status)) return null;
        const b = document.querySelector(".answer");
        return b ? b.querySelector(".native")?.textContent || b.textContent : null;
      }, null, { timeout: 30000 })
      .then((h) => h.jsonValue())
      .catch(() => null);
  }
  if (!card) throw new Error("the bedside never asked to confirm a reading");
  ok(`an unsure reading put up cards to confirm (first card: ${card})`);

  const before = await stored(page);
  await page.locator(".answer").first().click();
  await page.getByText(/learned from 1 confirmed answer/).waitFor({ timeout: 10000 });
  ok("tapping the card shows “learned from 1 confirmed answer”");

  const after = await stored(page);
  const learned = after.filter((x) => x.learned);
  if (after.length !== before.length + 1 || learned.length !== 1) throw new Error(`expected one new learned example, got ${JSON.stringify(learned)}`);
  const l = learned[0];
  if (l.by !== "Raju" || !["water", "pain", "yes"].includes(l.phraseId) || l.frames < 6 || l.width !== 110) throw new Error(`bad learned example ${JSON.stringify(l)}`);
  if (after.filter((x) => !x.learned).length !== examples.length) throw new Error("taught examples changed");
  ok(`the mouthed segment was saved as Raju's example of “${l.phraseId}” (${l.frames} frames), taught examples untouched`);

  await page.reload();
  await page.getByText(/learned from 1 confirmed answer/).waitFor({ timeout: 30000 });
  ok("after a reload the bedside still reads with the learned example");
  console.log("\n5/5 passed");
} catch (err) {
  console.log(`FAIL  ${err.message}`);
  if (page) console.log(await page.evaluate(() => document.body.innerText.slice(0, 1200)).catch(() => ""));
  process.exitCode = 1;
} finally {
  await browser.close();
}
