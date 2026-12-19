import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['tests/**/*.test.ts', 'harness/test/**/*.test.mjs'],
        testTimeout: 30_000,
    },
});
