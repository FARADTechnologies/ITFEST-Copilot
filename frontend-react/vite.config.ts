import path from "node:path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// The build goes to ../frontend/dist and is committed, so running the app needs only
// Python: backend/main.py serves dist/index.html at / and the bundle at /static/.
// The plain dashboard keeps /assets/ and /classic.
const API = process.env.PLANNER_API ?? "http://127.0.0.1:8000";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  build: {
    outDir: "../frontend/dist",
    emptyOutDir: true,
    assetsDir: "static",
    chunkSizeWarningLimit: 900,
  },
  // The case checks bundle the experiment shifts from ../experiment/shifts.
  server: { proxy: { "/api": API }, fs: { allow: [".."] } },
});
