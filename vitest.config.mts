import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

// Integration tests talk to the real local Supabase/Postgres stack (`npm run
// db:start`), so they run sequentially and with no retry: a flaky result here is
// a real correctness signal, not infra noise worth hiding.
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    globalSetup: ["tests/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 20_000,
    retry: 0,
  },
});
