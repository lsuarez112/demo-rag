import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // En el KVM la app cuelga de /demos/<slug>/ (lo pasa el Dockerfile); en tu PC, de /.
  base: process.env.BASE_PATH ?? "/",
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
  // En desarrollo, /api va al servidor de Node (npm run dev en la carpeta principal).
  server: { proxy: { "/api": "http://localhost:3000" } },
});
