import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const webRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  root: webRoot,
  build: { chunkSizeWarningLimit: 700, outDir: fileURLToPath(new URL("../dist/web", import.meta.url)), emptyOutDir: true },
  server: { port: 8091, strictPort: true, proxy: { "/api": "http://127.0.0.1:8090" } },
});
