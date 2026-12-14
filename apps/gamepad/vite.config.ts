import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig, lazyPlugins } from "vite-plus";

export default defineConfig({
  base: "/couch-games/gamepad/",
  plugins: lazyPlugins(() => [vue(), tailwindcss()]),
  server: { port: 5174, strictPort: true },
});
