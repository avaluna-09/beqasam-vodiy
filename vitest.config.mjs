import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(projectRoot, "src"),
      // server-only throws outside RSC; tests run in plain Node
      "server-only": path.resolve(projectRoot, "tests/stubs/server-only.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // demo-store keeps module-level cache; isolate files
    isolate: true,
    pool: "forks",
  },
});
