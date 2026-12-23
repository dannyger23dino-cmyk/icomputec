import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const proxy = { "/functions/v1/app": "http://127.0.0.1:8000" };
const base = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  base: "./",
  plugins: [react()],
  resolve: {
    alias:
      process.env.DEMO === "1"
        ? [
            { find: /^@\/lib\/supabase$/, replacement: fileURLToPath(new URL("./demo/supabase.ts", import.meta.url)) },
            { find: "@", replacement: base },
          ]
        : { "@": base },
  },
  server: { host: "127.0.0.1", proxy },
  preview: { host: "127.0.0.1", proxy },
  build: { outDir: "dist" },
});
