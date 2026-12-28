import { exampleSecrets } from '@vyoh/platform/vitest';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    env: exampleSecrets(),
    include: ['tests/**/*.test.ts'],
  },
});
