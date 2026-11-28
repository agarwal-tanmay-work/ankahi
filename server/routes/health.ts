import { Router } from "express";
import { config } from "../config.js";

export const health = Router();

health.get("/health", (_req, res) => {
  res.json({
    ok: true,
    keys: { sarvam: Boolean(config.sarvamKey), llm: Boolean(config.anthropicKey) },
    llmModel: config.llmModel,
  });
});
