import { createApp } from './app.js';

const dev = process.env.NODE_ENV !== 'production';
const port = Number(process.env.PORT ?? 3000);

const { app, close } = await createApp({ dev });

const server = app.listen(port, () => {
  console.log(`Pokédex ${dev ? '(dev)' : '(production)'} → http://localhost:${port}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close();
    void close().finally(() => process.exit(0));
  });
}
