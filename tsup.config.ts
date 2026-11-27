import { defineConfig } from 'tsup';

// Bundles the Express server (server/ + shared/) into dist/node.
// `vite` is only imported in dev mode, so keep it external (it's a devDependency).
export default defineConfig({
  entry: { index: 'server/index.ts' },
  outDir: 'dist/node',
  format: ['esm'],
  platform: 'node',
  target: 'node20',
  clean: true,
  sourcemap: true,
  external: ['vite'],
});
