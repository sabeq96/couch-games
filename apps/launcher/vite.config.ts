import tailwindcss from "@tailwindcss/vite";
import basicSsl from "@vitejs/plugin-basic-ssl";
import vue from "@vitejs/plugin-vue";
import { defineConfig, lazyPlugins } from "vite-plus";

export default defineConfig(({ command }) => ({
  base: "/couch-games/",
  plugins: lazyPlugins(() => [vue(), tailwindcss(), ...(command === "serve" ? [basicSsl()] : [])]),
  server: {
    host: true,
    // One HTTPS origin serves both apps in dev, so the QR code works on a phone.
    proxy: { "/couch-games/gamepad": { target: "http://localhost:5174", ws: true } },
  },
}));
