// End-to-end test of the LIVE lip pipeline in a real browser: Microsoft Edge with a fake camera
// that plays a real person's video. The app's own code runs MediaPipe, computes v2 features,
// segments the mouthed phrase, runs the lip encoder and fuses with context, exactly as at a bedside.
// Build the test assets with ml/make_e2e.py, start the app, then:
//   node scripts/e2e-lips.mjs <assets dir> [http://localhost:8080]
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const dir = process.argv[2];
const base = process.argv[3] ?? "http://localhost:8080";
const phrases = JSON.parse(readFileSync(join(dir, "phrases.json"), "utf8"));
const examples = JSON.parse(readFileSync(join(dir, "examples.json"), "utf8"));
const byText = Object.fromEntries(phrases.map((p) => [p.en, p.id]));
const only = process.env.E2E_ONLY ? process.env.E2E_ONLY.split(",") : null; // e.g. E2E_ONLY=IEO,ITH
const dump = process.env.E2E_DUMP; // file to save the segments the app read, for offline analysis
const dumped = {};
const queries = readdirSync(dir).filter((f) => /^q_\w+\.y4m$/.test(f) && (!only || only.includes(f.slice(2, -4))));

let top1 = 0;
let top3 = 0;
let answered = 0;
for (const q of queries) {
  const truth = q.slice(2, -4);
  const browser = await chromium.launch({
    channel: "msedge",
    headless: true,
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${join(dir, q)}`],
  });
  try {
    const ctx = await browser.newContext({ permissions: ["camera", "microphone"], viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    await page.route("**/phrases.json", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify(phrases) }));
    await page.goto(`${base}/#/record`);
    await page.evaluate(
      (ex) =>
        new Promise((resolve, reject) => {
          const req = indexedDB.open("ankahi");
          req.onupgradeneeded = () => req.result.createObjectStore("kv");
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction("kv", "readwrite");
            tx.objectStore("kv").put(ex, "examples");
            localStorage.setItem("ankahi-e2e", "1"); // the bedside then exposes the segments it read
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => reject(tx.error);
          };
        }),
      examples,
    );
    await page.goto(`${base}/#/patient`);
    await page.waitForFunction(() => {
      const v = document.querySelector(".mini-cam video");
      return v && v.readyState >= 2 && v.videoWidth > 0;
    }, null, { timeout: 60000 });
    await page.waitForTimeout(1500); // let the face tracker settle
    await page.getByText("Patient wants to say something").click();
    const rows = await page
      .waitForFunction(() => {
        const names = [...document.querySelectorAll(".insight-row .insight-name")].map((e) => e.textContent);
        return names.length ? names : null;
      }, null, { timeout: 30000 })
      .then((h) => h.jsonValue())
      .catch(() => null);
    const ids = (rows ?? []).map((t) => byText[t] ?? t);
    if (dump) dumped[truth] = await page.evaluate(() => window.__ankahiSegs ?? []);
    if (ids.length) answered++;
    if (ids[0] === truth) top1++;
    if (ids.slice(0, 3).includes(truth)) top3++;
    console.log(`${truth}: ${ids.length ? `top-3 ${ids.join(", ")}${ids[0] === truth ? "  ✓" : ""}` : "no reading (no segment detected)"}`);
  } finally {
    await browser.close();
  }
}
if (dump) (await import("node:fs")).writeFileSync(dump, JSON.stringify(dumped));
console.log(`\n${queries.length} queries · readings ${answered} · first guess ${top1}/${queries.length} · top three ${top3}/${queries.length}`);
