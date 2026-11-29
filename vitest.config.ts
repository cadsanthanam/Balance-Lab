import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    environment:'node',
    include:['tests/unit/**/*.test.ts','tests/integration/**/*.test.ts'],
    passWithNoTests:false,
    maxWorkers:1,
    sequence:{shuffle:false},
    testTimeout:15_000,
  },
});
