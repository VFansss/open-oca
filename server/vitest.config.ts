// The server's tests: the pure core, and later the adapters (ADR-0013).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/**/*.test.ts'] },
});
