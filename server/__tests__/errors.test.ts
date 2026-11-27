import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { ApiError, apiErrorHandler, apiNotFound } from '../api/errors';

function appThrowing(err: unknown) {
  const app = express();
  app.get('/api/boom', () => {
    throw err;
  });
  app.get('/api/async-boom', async () => {
    await Promise.resolve();
    throw err; // Express 5 forwards rejected promises
  });
  app.use('/api', apiNotFound, apiErrorHandler);
  return request(app);
}

describe('API error middleware', () => {
  it.each([
    [400, 'INVALID_PARAMETER'],
    [404, 'POKEMON_NOT_FOUND'],
    [502, 'UPSTREAM_ERROR'],
    [504, 'UPSTREAM_TIMEOUT'],
  ] as const)('renders ApiError %i %s in the shared format with no-store', async (status, code) => {
    for (const path of ['/api/boom', '/api/async-boom']) {
      const res = await appThrowing(new ApiError(status, code, 'details')).get(path);
      expect(res.status).toBe(status);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.headers['content-type']).toMatch(/^application\/json/);
      expect(res.body).toEqual({ error: { code, message: 'details' } });
    }
  });

  it('hides unexpected errors behind a generic 500', async () => {
    const original = console.error;
    console.error = () => {};
    try {
      const res = await appThrowing(new Error('secret stack detail')).get('/api/boom');
      expect(res.status).toBe(500);
      expect(res.body).toEqual({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } });
      expect(res.text).not.toContain('secret');
    } finally {
      console.error = original;
    }
  });

  it('unknown /api routes return JSON 404, not the HTML page', async () => {
    const { app, close } = await createApp({ dev: false, ssr: false });
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: expect.stringContaining('/api/nope') } });
    await close();
  });
});
