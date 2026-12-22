import tailwindcss from "@tailwindcss/vite";
import basicSsl from "@vitejs/plugin-basic-ssl";
import vue from "@vitejs/plugin-vue";
import { defineConfig, lazyPlugins } from "vite-plus";
import rootPackage from "../../package.json" with { type: "json" };

// One version for both apps, from the root package.json. Dev builds get a -dev suffix.
const { version } = rootPackage;

export default defineConfig(({ command }) => ({
  base: "/couch-games/",
  define: { __APP_VERSION__: JSON.stringify(command === "serve" ? `${version}-dev` : version) },
  plugins: lazyPlugins(() => [vue(), tailwindcss(), ...(command === "serve" ? [basicSsl()] : [])]),
  server: {
    host: true,
    // One HTTPS origin serves every app in dev, so the QR code works on a phone.
    proxy: {
      "/couch-games/gamepad": { target: "http://localhost:5174", ws: true },
      "/couch-games/dev": { target: "http://localhost:5176", ws: true },
    },
  },
}));
