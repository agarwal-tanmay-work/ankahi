// End-to-end test of the simple screens in Microsoft Edge: the patient's one big button (#/talk) and
// the nurse's alerts (#/alerts), in the same browser. A fake camera plays a real held-out face; a
// fake microphone plays real speech.
//   node scripts/e2e-simple.mjs <assets dir from ml/make_e2e.py> <query .y4m name> <speech .wav> [http://localhost:8080]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const [dir, query = "q_DFA.y4m", wav, base = "http://localhost:8080"] = process.argv.slice(2);
// Seeded as a ready-made lip library (as #/collect records it). The test actor's 12 sentences stand in
// for 12 of the lip answers, so the real phrase bank is used and the reading can still be checked.
const LIP_SET = ["dry_mouth", "bathroom", "pain", "cant_breathe", "call_nurse"];
const querySentence = query.slice(2, -4);
const sentenceIds = [querySentence, ...[...new Set(JSON.parse(readFileSync(join(dir, "examples.json"), "utf8")).map((x) => x.phraseId))].filter((id) => id !== querySentence).sort()].slice(0, 5);
const asAnswer = Object.fromEntries(sentenceIds.map((id, i) => [id, LIP_SET[i]]));
const examples = JSON.parse(readFileSync(join(dir, "examples.json"), "utf8"))
  .filter((x) => asAnswer[x.phraseId])
  .map((x) => ({ ...x, phraseId: asAnswer[x.phraseId], by: "starter:test", variant: "demo" }));
const args = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${join(dir, query)}`];
if (wav) args.push(`--use-file-for-fake-audio-capture=${wav}`);
const browser = await chromium.launch({ channel: "msedge", headless: true, args });
const ok = (m) => console.log(`PASS  ${m}`);
let passed = 0;
try {
  const ctx = await browser.newContext({ permissions: ["camera", "microphone"], viewport: { width: 1280, height: 900 } });
  const bed = await ctx.newPage();
  await bed.goto(`${base}/#/setup`);
  await bed.evaluate(
    (ex) =>
      new Promise((resolve) => {
        localStorage.removeItem("ankahi-by");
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
  const nurse = await ctx.newPage();
  await nurse.goto(`${base}/#/alerts`);
  await nurse.getByText(/Waiting\. This phone will buzz/).waitFor({ timeout: 15000 });

  await bed.goto(`${base}/`);
  await bed.getByRole("button", { name: "Mouth it, no sound" }).waitFor({ timeout: 15000 });
  ok("the default screen: Lips and the mic, nothing else to learn");
  passed++;
  await bed.waitForFunction(() => /Lip reading ready: \d+/.test(document.body.innerText), null, { timeout: 30000 });
  await bed.waitForTimeout(2000); // let the face tracker settle

  // 1-2. The patient presses Lips: the nurse's phone is told at once, then the lips are read.
  await bed.getByRole("button", { name: "Mouth it, no sound" }).click();
  await nurse.getByText("The patient wants to say something").waitFor({ timeout: 15000 });
  ok("pressing Lips tells the nurse's phone: the patient wants to say something");
  passed++;
  const outcome = await bed
    .waitForFunction(() => (document.querySelector(".talk-said") ? "said" : document.querySelector(".talk-card") ? "pick" : null), null, { timeout: 30000 })
    .then((h) => h.jsonValue());
  if (outcome === "pick") await bed.locator(".talk-card").first().click();
  const said = (await bed.locator(".talk-said-nurse").textContent({ timeout: 15000 })) ?? "";
  ok(`lips: ${outcome === "pick" ? "picked the first card" : "read and said directly"}: ${said.trim()} (the query stands for “${asAnswer[query.slice(2, -4)]}”)`);
  passed++;
  await nurse.locator(".alert-item.answer .alert-text").first().waitFor({ timeout: 15000 });
  ok(`the nurse's phone shows it: ${(await nurse.locator(".alert-item.answer .alert-text").first().textContent())?.trim()}`);
  passed++;

  // 3. Voice: say it out loud (the fake microphone plays real speech).
  if (wav) {
    await bed.getByRole("button", { name: "Say it or whisper" }).click();
    await bed.waitForTimeout(5000);
    await bed.getByRole("button", { name: "Done" }).click();
    const s2 = await bed.locator(".talk-said-nurse").textContent({ timeout: 30000 });
    ok(`voice: heard and said: ${s2?.trim()}`);
    passed++;
    await nurse.waitForFunction(() => document.querySelectorAll(".alert-item.answer").length >= 2, null, { timeout: 15000 });
    ok("the nurse's phone shows the spoken answer too");
    passed++;
  }
  console.log(`\n${passed}/${wav ? 6 : 4} passed`);
} catch (err) {
  console.log(`FAIL  ${err.message.split("\n")[0]}`);
  for (const p of browser.contexts().flatMap((c) => c.pages())) console.log("  page:", (await p.evaluate(() => document.body.innerText.slice(0, 400)).catch(() => "")).replace(/\s+/g, " "));
  process.exitCode = 1;
} finally {
  await browser.close();
}
