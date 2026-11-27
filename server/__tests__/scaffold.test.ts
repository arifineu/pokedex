import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp, type App } from '../app';

// Real Vite dev server in middleware mode.
let instance: App;
beforeAll(async () => {
  instance = await createApp({ dev: true, hmr: false });
});
afterAll(async () => {
  await instance?.close();
});

describe('scaffold', () => {
  it('serves the template with the stylesheet linked and a root element', async () => {
    const res = await request(instance.app).get('/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(res.text).toContain('<link rel="stylesheet" href="/src/styles/main.css"');
    expect(res.text).toContain('<div id="root" data-render-mode="csr"></div>');
    expect(res.text).not.toContain('<!--app-');
  });

  it('compiles main.css through the Tailwind plugin', async () => {
    const res = await request(instance.app).get('/src/styles/main.css?direct');
    expect(res.status).toBe(200);
    expect(res.text).toContain('--color-ink');
    expect(res.text).not.toContain('@import "tailwindcss"');
  });
});
