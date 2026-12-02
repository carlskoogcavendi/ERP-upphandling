import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: process.env.VITE_PREVIEW === "1" ? "./" : "/",
  plugins: [react()],
  build: process.env.VITE_PREVIEW === "1" ? { assetsInlineLimit: 200_000, chunkSizeWarningLimit: 1500 } : undefined,
  server: { port: 5173, proxy: { "/api": "http://localhost:3001" } },
});
