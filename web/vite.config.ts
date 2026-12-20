import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import Icons from "unplugin-icons/vite";
import { defineConfig, type Plugin } from "vite";

const base = "/ui/";

// The build goes straight into the Go package that embeds it. go:embed
// needs the folder to exist even before the first build, so keep a marker.
const outDir = path.resolve(__dirname, "../internal/web/dist");
const keepMarker: Plugin = {
  name: "nexus-keep-marker",
  closeBundle() {
    writeFileSync(path.join(outDir, ".gitkeep"), "");
  },
};

// The web app manifest, written at build time so its icons get hashed names
// under assets/: a new icon is a new URL, which no cache in front has seen.
// The manifest itself keeps its name, and the server sends it with no-cache.
const manifest: Plugin = {
  name: "nexus-manifest",
  apply: "build",
  generateBundle() {
    const icon = (name: string) =>
      this.getFileName(this.emitFile({ type: "asset", name, source: readFileSync(path.resolve(__dirname, "src/icons", name)) }));
    const json = {
      name: "Nexus",
      short_name: "Nexus",
      // Installed apps are matched by id, so it must never change.
      id: "/files",
      start_url: "/files",
      scope: "/",
      display: "standalone",
      // The icon's yellow (favicon.svg), so the splash screen is one color.
      background_color: "#fdc700",
      theme_color: "#18181b",
      icons: [
        { src: icon("icon-192.png"), sizes: "192x192", type: "image/png" },
        { src: icon("icon-512.png"), sizes: "512x512", type: "image/png" },
        { src: icon("icon-maskable-512.png"), sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    };
    this.emitFile({ type: "asset", fileName: "manifest.json", source: JSON.stringify(json) });
  },
  // Only the app installs; the share viewer doesn't link it.
  transformIndexHtml(html, ctx) {
    if (path.basename(ctx.filename) !== "index.html") return html;
    return [{ tag: "link", attrs: { rel: "manifest", href: `${base}manifest.json` }, injectTo: "head" }];
  },
};

// The Host header is passed through: MOVE and COPY name their destination
// by full URL, and the server refuses one on another host.
const nexus = { target: process.env.NEXUS_URL ?? "http://127.0.0.1:8090", changeOrigin: false };

export default defineConfig({
  base,
  // File icons, as ~icons/vscode-icons/… components (src/pages/files/icons.tsx).
  plugins: [react(), tailwindcss(), Icons({ compiler: "jsx", jsx: "react" }), keepMarker, manifest],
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
