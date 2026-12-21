import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig, lazyPlugins } from "vite-plus";
import { savePlugin } from "./savePlugin.ts";

// Dev only: the editor is never built into the deploy.
export default defineConfig({
  plugins: lazyPlugins(() => [vue(), tailwindcss(), savePlugin()]),
  server: { port: 5175, strictPort: true },
});
