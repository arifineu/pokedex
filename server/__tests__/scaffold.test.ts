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

describe('template + styles', () => {
  it('links the stylesheet in the template (no FOUC) and fills every placeholder', async () => {
    const res = await request(instance.app).get('/team');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<link rel="stylesheet" href="/src/styles/main.css"');
    expect(res.text).not.toContain('<!--app-');
    expect(res.text).toContain('/@vite/client'); // transformIndexHtml ran
  });

  it('compiles main.css through the Tailwind plugin', async () => {
    const res = await request(instance.app).get('/src/styles/main.css?direct');
    expect(res.status).toBe(200);
    expect(res.text).toContain('--color-ink');
    expect(res.text).not.toContain('@import "tailwindcss"');
  });
});
