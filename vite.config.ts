import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import { defineConfig } from "vite-plus";

export default defineConfig({
  fmt: { ignorePatterns: ["CLAUDE.md", "docs/**", ".superpowers/**"] },
  lint: {
    extends: [cloudflare],
    env: cloudflare.env,
    // Vue compiler macros in <script setup>
    globals: { defineProps: "readonly", defineEmits: "readonly" },
    ignorePatterns: cloudflare.ignorePatterns,
    options: { typeCheck: true },
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: {
      "no-console": ["error", { allow: ["error"] }],
      "typescript/no-non-null-assertion": "off",
      "vite-plus/prefer-vite-plus-imports": "error",
    },
  },
  run: {
    cache: true,
  },
});
