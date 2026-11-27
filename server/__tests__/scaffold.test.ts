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

  it('compiled CSS: every animation/transition is inside prefers-reduced-motion: no-preference', async () => {
    const css = (await request(instance.app).get('/src/styles/main.css?direct')).text;
    // Walk the blocks, tracking the stack of at-rule/selector preludes.
    const stack: string[] = [];
    const offenders: string[] = [];
    let buffer = '';
    for (const ch of css.replace(/\/\*[\s\S]*?\*\//g, '')) {
      if (ch === '{') {
        stack.push(buffer.trim());
        buffer = '';
      } else if (ch === '}') {
        check(buffer);
        stack.pop();
        buffer = '';
      } else if (ch === ';') {
        check(buffer);
        buffer = '';
      } else buffer += ch;
    }
    function check(declaration: string) {
      const prop = declaration.trim().split(':')[0]?.trim() ?? '';
      if (!/^(animation|animation-name|transition|transition-property)$/.test(prop)) return;
      if (stack.some((p) => p.startsWith('@keyframes'))) return;
      const gated = stack.some((p) => /@media[^{]*prefers-reduced-motion:\s*no-preference/.test(p));
      if (!gated) offenders.push(`${stack.join(' > ')} { ${declaration.trim()} }`);
    }
    expect(css).toMatch(/prefers-reduced-motion:\s*no-preference/);
    expect(offenders).toEqual([]);
  });

  it('compiles main.css through the Tailwind plugin', async () => {
    const res = await request(instance.app).get('/src/styles/main.css?direct');
    expect(res.status).toBe(200);
    expect(res.text).toContain('--color-ink');
    expect(res.text).not.toContain('@import "tailwindcss"');
  });
});
