import type { CloudflareConfig } from "cf/config";

export default {
  worker: {
    name: "freedocx-website",
    compatibilityDate: "2026-11-19",
    domains: ["freedocx.thirdeyeds.com"],
    workersDev: false,
    entrypoint: "./worker.mjs",
    assets: { runWorkerFirst: ["/_analytics/view", "/downloads/*"] },
    env: { ASSETS: { type: "assets" }, ANALYTICS_WRITE_KEY: { type: "secret" } },
  },
} satisfies CloudflareConfig;
