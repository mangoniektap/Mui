import { execFileSync } from "node:child_process";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss(), {
    name: "mui-tokens",
    handleHotUpdate({ file }) {
      if (/\/src\/styles\/(?:tokens|presets)\/[^/]+\.css$/.test(file.replaceAll("\\", "/"))) {
        execFileSync(process.execPath, [fileURLToPath(new URL("../tools/tokens.mjs", import.meta.url))]);
      }
    },
  }],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    port: 5173,
    strictPort: false,
  },
});
