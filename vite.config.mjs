import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react(), {
    name: "vision-only-styles",
    enforce: "pre",
    transform(code, id) {
      if (id.replaceAll("\\", "/").endsWith("/overlay/styles.css")) {
        return code.replace(/url\(["']\.\.\/assets\/team-celestial-mosaic\.png["']\)/g, "none");
      }
    }
  }],
  define: { __VISION_EYE_TEST__: "true", __VISION_PUSH_TEST__: "true" },
  build: { rollupOptions: { input: "overlay.html" }, chunkSizeWarningLimit: 6000 }
});
