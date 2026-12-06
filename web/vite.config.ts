import { writeFileSync } from "node:fs";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// The build goes straight into the Go package that embeds it. go:embed
// needs the folder to exist even before the first build, so keep a marker.
const outDir = path.resolve(__dirname, "../internal/web/dist");
const keepMarker: Plugin = {
  name: "nexus-keep-marker",
  closeBundle() {
    writeFileSync(path.join(outDir, ".gitkeep"), "");
  },
};

// The Host header is passed through: MOVE and COPY name their destination
// by full URL, and the server refuses one on another host.
const nexus = { target: process.env.NEXUS_URL ?? "http://127.0.0.1:8090", changeOrigin: false };

export default defineConfig({
  base: "/ui/",
  plugins: [react(), tailwindcss(), keepMarker],
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  build: {
    outDir,
    emptyOutDir: true,
    // share.html is the viewer that share links open with ?view.
    rollupOptions: { input: { main: path.resolve(__dirname, "index.html"), share: path.resolve(__dirname, "share.html") } },
  },
  server: {
    proxy: { "/api": nexus, "/dav": nexus, "/s/": nexus },
  },
});
