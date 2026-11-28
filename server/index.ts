import express from "express";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "./config.js";
import { health } from "./routes/health.js";
import { llm } from "./routes/llm.js";
import { speech } from "./routes/speech.js";

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use("/api", health, speech, llm);

// Serve the built web app (dist/) and send unknown paths to index.html.
const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, "..", "dist");
if (existsSync(dist)) {
  // The service worker must never be cached, or offline updates get stuck.
  app.get("/sw.js", (_req, res) => {
    res.set("Cache-Control", "no-cache");
    res.sendFile(join(dist, "sw.js"));
  });
  // Hashed build files can be cached for a year; the page and data must stay fresh.
  app.use(
    express.static(dist, {
      index: "index.html",
      setHeaders: (res, path) => {
        if (/[\\/]assets[\\/]/.test(path)) res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        else if (/[\\/]mediapipe[\\/]/.test(path)) res.setHeader("Cache-Control", "public, max-age=86400");
        else res.setHeader("Cache-Control", "no-cache");
      },
    }),
  );
  app.get(/^(?!\/api\/).*/, (_req, res) => {
    res.set("Cache-Control", "no-cache");
    res.sendFile(join(dist, "index.html"));
  });
}

// Uploads that are too large or malformed JSON get a clear JSON error, not an HTML page.
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const status = typeof err === "object" && err && "status" in err ? Number((err as { status: number }).status) : 400;
  res.status(status >= 400 && status < 600 ? status : 400).json({ error: "bad_request", message: String((err as Error)?.message ?? err) });
});

app.listen(config.port, () => {
  console.log(`Ankahi running on http://localhost:${config.port}`);
  console.log(`  Sarvam key: ${config.sarvamKey ? "set" : "not set"} | Claude key: ${config.anthropicKey ? "set" : "not set"}`);
});
