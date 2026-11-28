import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In dev, the Express server runs on 8080 and Vite proxies /api to it.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { "/api": "http://localhost:8080" } },
  build: { outDir: "dist", emptyOutDir: true },
});
