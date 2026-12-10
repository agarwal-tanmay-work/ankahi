// End-to-end test of the Teach screen with a fake camera playing a real face video:
// runs "Teach in 60 seconds" and checks the saved examples are valid v2 lip recordings.
//   node scripts/e2e-teach.mjs <face video .y4m> [http://localhost:8080]
import { chromium } from "playwright-core";

const video = process.argv[2];
const base = process.argv[3] ?? "http://localhost:8080";
const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${video}`],
});
try {
  const page = await (await browser.newContext({ permissions: ["camera", "microphone"] })).newPage();
  await page.goto(`${base}/#/record`);
  await page.waitForFunction(() => {
    const v = document.querySelector("video");
    return v && v.readyState >= 2 && v.videoWidth > 0;
  }, null, { timeout: 60000 });
  await page.waitForTimeout(2000);
  await page.getByRole("button", { name: /Teach in 60 seconds/ }).click();
  await page.waitForFunction(() => document.body.innerText.includes("Saved. Ankahi will use these"), null, { timeout: 180000 });
  const stats = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.open("ankahi");
        req.onsuccess = () => {
          const g = req.result.transaction("kv").objectStore("kv").get("examples");
          g.onsuccess = () => {
            const ex = g.result ?? [];
            resolve({ count: ex.length, phrases: [...new Set(ex.map((e) => e.phraseId))], dims: [...new Set(ex.map((e) => e.frames[0]?.length))], minFrames: Math.min(...ex.map((e) => e.frames.length)) });
          };
        };
      }),
  );
  console.log("saved examples:", JSON.stringify(stats));
  // The test video loops with long still parts, so some takes land on stillness and are skipped (as designed).
  const ok = stats.count >= 6 && stats.phrases.length >= 5 && stats.dims.length === 1 && stats.dims[0] === 110 && stats.minFrames >= 6;
  console.log(ok ? "teach test passed" : "teach test FAILED");
  process.exitCode = ok ? 0 : 1;
} finally {
  await browser.close();
}
