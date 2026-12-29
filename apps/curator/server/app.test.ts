import { describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { openDb } from './db';

const host = '127.0.0.1:5174';

describe('local-only protection', () => {
  const app = buildApp({
    db: openDb(':memory:'),
    musicBrainz: null,
    targets: { site: 'unused', seed: 'unused' },
  });

  it('answers on the local host names', async () => {
    const response = await app.inject({ url: '/api/categories', headers: { host } });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toHaveLength(4);
  });

  it('refuses other host names', async () => {
    const response = await app.inject({
      url: '/api/categories',
      headers: { host: 'evil.example:5174' },
    });
    expect(response.statusCode).toBe(403);
  });

  it('refuses writes from another site', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/categories',
      headers: { host, origin: 'https://evil.example' },
    });
    expect(response.statusCode).toBe(403);
  });
});
