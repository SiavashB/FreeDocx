import { copyFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  cleanBuildOutputDir, getWorkerBundleDir, writeAssets, writeRootConfig, writeWorkerConfig,
} from "@cloudflare/build-output-utils";
import config from "./cloudflare.config.ts";

const site = fileURLToPath(new URL(".", import.meta.url));
const root = process.argv[2];
const modules = ["worker.mjs", "product-analytics.mjs"];
await cleanBuildOutputDir(root);
await writeRootConfig({ root, buildContext: { isPreview: false } });
await writeWorkerConfig({
  root, config: config.worker,
  manifest: {
    type: "complete", mainModule: modules[0],
    modules: Object.fromEntries(modules.map(name => [name, { type: "esm" }])),
  },
});
const bundle = getWorkerBundleDir(root);
await mkdir(bundle, { recursive: true });
for (const name of modules) await copyFile(join(site, name), join(bundle, name));
await writeAssets({ root, sourceDirectory: join(site, "public") });
