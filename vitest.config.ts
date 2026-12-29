import { defineConfig } from "vitest/config";
import path from "node:path";
import fs from "node:fs";

// Integration tests use a separate database configured in .env.test (see .env.test.example).
function loadEnv(file: string) {
  if (!fs.existsSync(file)) return {};
  const out: Record<string, string> = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

const testEnv: Record<string, string> = { ...loadEnv(path.resolve(__dirname, ".env.test")), NODE_ENV: "test" };
for (const [k, v] of Object.entries(testEnv)) (process.env as Record<string, string>)[k] = v;

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    env: testEnv,
    globalSetup: ["tests/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
