import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

/** SWC is needed because NestJS dependency injection relies on emitted decorator metadata. */
export const swcPlugin = swc.vite({
  // Do not read .swcrc: it excludes test files from the production build.
  swcrc: false,
  jsc: {
    parser: { syntax: 'typescript', decorators: true },
    transform: { legacyDecorator: true, decoratorMetadata: true },
    target: 'es2023',
    keepClassNames: true,
  },
  module: { type: 'es6' },
});

export default defineConfig({
  plugins: [swcPlugin],
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    environment: 'node',
  },
});
