import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Pure function tests only: no DOM or Tauri runtime is required.
    environment: "node",
    include: ["src/**/*.test.ts", "tests/unit/**/*.test.ts"],
    exclude: [
      "node_modules/**",
      "dist/**",
      "src-tauri/**",
      "tests/e2e/**",
      "tests/test-results/**",
    ],
  },
});
