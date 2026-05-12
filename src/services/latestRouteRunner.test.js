import test from 'node:test';
import assert from 'node:assert/strict';
import { createLatestRouteRunner } from './latestRouteRunner.js';

function deferred() {
  let resolve;
  const promise = new Promise((nextResolve) => {
    resolve = nextResolve;
  });
  return { promise, resolve };
}

test('createLatestRouteRunner only commits the latest rapid route request', async () => {
  const runner = createLatestRouteRunner();
  const first = deferred();
  const second = deferred();
  const commits = [];

  const requestA = runner.run({
    loadRoutes: () => first.promise,
    commitRoutes: (routes) => commits.push({ label: 'A', routes }),
  });
  const requestB = runner.run({
    loadRoutes: () => second.promise,
    commitRoutes: (routes) => commits.push({ label: 'B', routes }),
  });

  second.resolve([{ id: 'route-b', geometry: { type: 'LineString', coordinates: [[0, 0], [2, 2]] } }]);
  const resultB = await requestB;
  first.resolve([{ id: 'route-a', geometry: { type: 'LineString', coordinates: [[0, 0], [1, 1]] } }]);
  const resultA = await requestA;

  assert.equal(resultB.stale, false);
  assert.equal(resultA.stale, true);
  assert.deepEqual(commits.map((commit) => commit.label), ['B']);
  assert.equal(commits[0].routes[0].id, 'route-b');
});

test('createLatestRouteRunner does not mark a failed latest request as a stale success', async () => {
  const runner = createLatestRouteRunner();
  const error = new Error('route service unavailable');

  await assert.rejects(
    runner.run({
      loadRoutes: async () => {
        throw error;
      },
      commitRoutes: () => assert.fail('failed route should not commit'),
    }),
    error,
  );
});
