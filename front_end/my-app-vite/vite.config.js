import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    allowedHosts: ["coreys-macbook-pro.tail6acb97.ts.net"],
    proxy: {
      "/api": "http://127.0.0.1:3036",
    },
  },
  preview: {
    port: 5173,
    strictPort: true,
  },
  build: {
    target: "safari14",
  },
});
