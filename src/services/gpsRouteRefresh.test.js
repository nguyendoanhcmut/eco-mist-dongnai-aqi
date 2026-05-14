import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDebouncedGpsRouteRefresh,
  shouldRefreshGpsActiveRoute,
} from './gpsRouteRefresh.js';

const routeMeta = {
  fromLat: 10.801,
  fromLng: 106.741,
  toLat: 10.7724,
  toLng: 106.6578,
  originSource: 'gps',
  preference: 'coolest',
  candidateMode: 'cool',
};

function createFakeTimers() {
  let nextId = 1;
  const timers = new Map();
  return {
    setTimeout(callback, delay) {
      const id = nextId;
      nextId += 1;
      timers.set(id, { callback, delay });
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    runPending() {
      const pending = [...timers.entries()];
      timers.clear();
      pending.forEach(([, timer]) => timer.callback());
    },
    get activeTimerCount() {
      return timers.size;
    },
  };
}

test('GPS active route refresh schedules the latest accepted position to the same destination', () => {
  const timers = createFakeTimers();
  const refreshes = [];
  const controller = createDebouncedGpsRouteRefresh({
    debounceMs: 250,
    minMovementMeters: 4,
    setTimeoutFn: timers.setTimeout,
    clearTimeoutFn: timers.clearTimeout,
  });

  const firstPlan = controller.schedule({
    gpsPlace: { source: 'gps', lat: 10.802, lng: 106.742 },
    routeMeta,
    routeCount: 1,
    refresh: (request) => refreshes.push(request),
  });
  const secondPlan = controller.schedule({
    gpsPlace: { source: 'gps', lat: 10.804, lng: 106.744 },
    routeMeta,
    routeCount: 1,
    refresh: (request) => refreshes.push(request),
  });

  assert.equal(firstPlan.shouldRefresh, true);
  assert.equal(secondPlan.shouldRefresh, true);
  assert.equal(timers.activeTimerCount, 1, 'rapid GPS updates should keep one debounced refresh timer');

  timers.runPending();

  assert.equal(refreshes.length, 1, 'only the latest GPS update should refresh the route');
  assert.deepEqual(
    {
      fromLat: refreshes[0].fromLat,
      fromLng: refreshes[0].fromLng,
      toLat: refreshes[0].toLat,
      toLng: refreshes[0].toLng,
      preference: refreshes[0].preference,
      candidateMode: refreshes[0].candidateMode,
    },
    {
      fromLat: 10.804,
      fromLng: 106.744,
      toLat: routeMeta.toLat,
      toLng: routeMeta.toLng,
      preference: 'coolest',
      candidateMode: 'cool',
    },
  );
});

test('GPS route refresh is skipped for manual routes, missing routes, and jitter', () => {
  assert.equal(
    shouldRefreshGpsActiveRoute({
      gpsPlace: { source: 'gps', lat: 10.805, lng: 106.745 },
      routeMeta: { ...routeMeta, originSource: 'manual' },
      routeCount: 1,
    }).shouldRefresh,
    false,
    'manual-origin routes must still wait for explicit go',
  );

  assert.equal(
    shouldRefreshGpsActiveRoute({
      gpsPlace: { source: 'gps', lat: 10.805, lng: 106.745 },
      routeMeta,
      routeCount: 0,
    }).shouldRefresh,
    false,
    'GPS updates without an active route must not auto-route',
  );

  const jitter = shouldRefreshGpsActiveRoute({
    gpsPlace: { source: 'gps', lat: 10.8010001, lng: 106.7410001 },
    routeMeta,
    routeCount: 1,
    minMovementMeters: 25,
  });

  assert.equal(jitter.shouldRefresh, false);
  assert.equal(jitter.reason, 'movement_below_threshold');
});
