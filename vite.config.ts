import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  server: {
    // Allow the Arena preview proxy host (and any local network host) to load
    // the dev server; Vite otherwise answers 403 for unknown Host headers.
    allowedHosts: true,
  },
  build: {
    // Inline the (small) logo as a data URI so the browser build really is a
    // single self-contained file.
    assetsInlineLimit: 200_000,
  },
});
