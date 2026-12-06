// Astro SSR montado dentro de Fastify como ruta catch-all (ADR-0002).

import node from '@astrojs/node';
import react from '@astrojs/react';
import { defineConfig } from 'astro/config';

export default defineConfig({
  srcDir: './src/web',
  output: 'server',
  adapter: node({ mode: 'middleware' }),
  integrations: [react()],
  // R6: no se usa Astro.session; la única sesión será la de Better Auth.
  build: { inlineStylesheets: 'auto' },
  server: { port: 4321, host: '127.0.0.1' },
  devToolbar: { enabled: false },
});
