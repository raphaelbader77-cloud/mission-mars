import { defineConfig } from "vite";
export default defineConfig(({ mode }) => ({
  define: { __MARS_PLAYTEST__: JSON.stringify(mode === "playtest") },
  base: "./",
  appType: "mpa",
  worker: { format: "es" },
  optimizeDeps: { exclude: ["@electric-sql/pglite"] },
  build: {
    outDir: mode === "playtest" ? "dist-playtest" : "dist",
    rollupOptions: {
      input: { game: "index.html", prototype: "prototype.html" },
    },
  },
}));
