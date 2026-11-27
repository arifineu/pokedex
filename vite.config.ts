import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// One config for both builds:
//   vite build                                → dist/client (template + hashed assets)
//   vite build --ssr src/entry-server.tsx ... → dist/server (render() for Node)
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { emptyOutDir: true },
});
