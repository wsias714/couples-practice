import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

// Private content (detailed scripts, notes templates) lives in Dropbox, not git.
// Override the folder with COUPLES_CONTENT_DIR. Served at /private/ by dev and preview only.
const dir = process.env.COUPLES_CONTENT_DIR ?? path.join(os.homedir(), "Dropbox/Apps/Practice-wsias");

function privateContent(): Plugin {
  const handler = (req: any, res: any, next: any) => {
    const m = /^\/private\/([\w.-]+\.json)(\?.*)?$/.exec(req.url ?? "");
    if (!m) return next();
    const file = path.join(dir, m[1]);
    if (!fs.existsSync(file)) { res.statusCode = 404; return res.end(); }
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.end(fs.readFileSync(file));
  };
  return {
    name: "private-content",
    configureServer: (s) => void s.middlewares.use(handler),
    configurePreviewServer: (s) => void s.middlewares.use(handler),
  };
}

export default defineConfig({
  base: "./",
  define: { __BUILD__: JSON.stringify(new Date().toISOString()) },
  plugins: [react(), privateContent()],
});
