import test from 'node:test';
import assert from 'node:assert/strict';
import { getGreenScore } from './greenScoreService.js';

test('getGreenScore samples route coordinates and normalizes Overpass greenery count to 0-100', async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return {
      ok: true,
      async json() {
        return { elements: [{ type: 'count' }, { type: 'count' }, { type: 'count' }, { type: 'count' }, { type: 'count' }] };
      }
    };
  };

  try {
    const coordinates = Array.from({ length: 12 }, (_, index) => [106.7 + index * 0.001, 10.77 + index * 0.001]);
    const score = await getGreenScore(coordinates);

    assert.equal(score, 50);
    assert.equal(calls.length, 6);
    assert.match(calls[0].options.body, /natural%22%3D%22tree/);
    assert.match(calls[0].options.body, /around%3A150%2C10\.77%2C106\.7/);
    assert.equal(calls[0].options.method, 'POST');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('getGreenScore tolerates failed Overpass calls and returns zero for empty routes', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, async json() { return {}; } });

  try {
    assert.equal(await getGreenScore([]), 0);
    assert.equal(await getGreenScore([[106.7, 10.77]]), 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
