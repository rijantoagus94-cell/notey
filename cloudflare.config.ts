import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "notey",
    compatibilityDate: "2025-09-02",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "@tanstack/react-start/server-entry",
    observability: {
      enabled: true,
    },
    env: {
      BETTER_AUTH_URL: bindings.text("https://notey.exohastport.workers.dev"),
      DB: bindings.d1({
        name: "notey-db",
        id: "4ec6fafa-a214-4547-8a4d-85980ea862ce",
      }),
    },
  },
});
