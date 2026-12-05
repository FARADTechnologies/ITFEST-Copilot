import path from "node:path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// Dashboard v3. The build goes to ../frontend/dist, which backend/main.py serves at "/"
// (index.html) and "/static" (bundle) — so running the app needs only Python.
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
