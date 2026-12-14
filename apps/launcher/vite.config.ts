import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig, lazyPlugins } from "vite-plus";

export default defineConfig({
  base: "/couch-games/",
  plugins: lazyPlugins(() => [vue(), tailwindcss()]),
});
