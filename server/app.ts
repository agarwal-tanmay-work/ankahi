import express from "express";
import { health } from "./routes/health.js";
import { llm } from "./routes/llm.js";
import { speech } from "./routes/speech.js";

/** The /api routes, shared by the Docker server (server/index.ts) and Vercel (api/index.ts). */
export function createApi() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.use("/api", health, speech, llm);
  return app;
}

/** Uploads that are too large or malformed JSON get a clear JSON error, not an HTML page. */
export function jsonErrors(app: express.Express) {
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status = typeof err === "object" && err && "status" in err ? Number((err as { status: number }).status) : 400;
    res.status(status >= 400 && status < 600 ? status : 400).json({ error: "bad_request", message: String((err as Error)?.message ?? err) });
  });
  return app;
}
