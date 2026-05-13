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
        return { elements: [{ type: 'count', tags: { total: '5', nodes: '3', ways: '2', relations: '0' } }] };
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

test('getGreenScore parses Overpass count tags when total is missing', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    async json() {
      return { elements: [{ type: 'count', tags: { nodes: '2', ways: '3', relations: '1' } }] };
    }
  });

  try {
    assert.equal(await getGreenScore([[106.7, 10.77]]), 60);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('getGreenScore gives tree and park rich Overpass elements a higher score', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({
      ok: true,
      async json() {
        return {
          elements: [
            { type: 'node', tags: { natural: 'tree' } },
            { type: 'way', tags: { leisure: 'park' } },
            { type: 'way', tags: { natural: 'tree_row', tree_lined: 'yes' } },
          ]
        };
      }
    });
    const treeParkRichScore = await getGreenScore([[106.7, 10.77]]);

    globalThis.fetch = async () => ({
      ok: true,
      async json() {
        return { elements: [{ type: 'node', tags: { natural: 'tree' } }] };
      }
    });
    const sparseTreeScore = await getGreenScore([[106.7, 10.77]]);

    assert.equal(treeParkRichScore > sparseTreeScore, true);
    assert.equal(treeParkRichScore > 50, true);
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
