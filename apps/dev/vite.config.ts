import vue from "@vitejs/plugin-vue";
import { defineConfig, lazyPlugins } from "vite-plus";

export default defineConfig({
  base: "/couch-games/dev/",
  plugins: lazyPlugins(() => [vue()]),
  server: { port: 5176, strictPort: true },
});
