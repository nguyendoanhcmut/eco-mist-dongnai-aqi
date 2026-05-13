import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canPlanJourney,
  clearPersistedJourneyStorage,
  clearCurrentJourney,
  JOURNEY_STORAGE_KEYS,
  removeManualEndpoint,
  selectManualEndpoint,
} from './manualJourneyState.js';

const originA = {
  id: 'manual-origin-a',
  name: 'Điểm xuất phát thủ công',
  source: 'manual',
  role: 'origin',
  lat: 10.781,
  lng: 106.701,
};

const originB = {
  ...originA,
  id: 'manual-origin-b',
  lat: 10.786,
};

const destinationA = {
  id: 'manual-destination-a',
  name: 'Điểm đến thủ công',
  source: 'manual',
  role: 'destination',
  lat: 10.772,
  lng: 106.689,
};

const destinationB = {
  ...destinationA,
  id: 'manual-destination-b',
  lng: 106.695,
};

const visibleRouteState = {
  routes: [{ id: 'route-a', label: 'Tuyến mát ước tính' }],
  routeCandidates: [{ id: 'route-a', label: 'Tuyến mát ước tính' }],
  lastRoutedEndpoint: { fromLat: originA.lat, fromLng: originA.lng, toLat: destinationA.lat, toLng: destinationA.lng },
  endpointRouteRefreshKey: 'old-route-key',
};

test('manual endpoint selection stages origin/destination and clears stale route without auto-routing', () => {
  const withRoute = {
    ...visibleRouteState,
    manualOrigin: originA,
    manualDestination: destinationA,
    selectedPlace: destinationA,
    endpointMode: 'origin',
  };

  const changedOrigin = selectManualEndpoint(withRoute, originB);

  assert.equal(changedOrigin.manualOrigin.id, originB.id);
  assert.equal(changedOrigin.manualDestination.id, destinationA.id);
  assert.deepEqual(changedOrigin.routes, []);
  assert.deepEqual(changedOrigin.routeCandidates, []);
  assert.equal(changedOrigin.lastRoutedEndpoint, null);
  assert.equal(changedOrigin.endpointRouteRefreshKey, '');
  assert.equal(changedOrigin.endpointMode, null);
});

test('manual start and end points can be removed independently', () => {
  const state = {
    ...visibleRouteState,
    manualOrigin: originA,
    manualDestination: destinationA,
    selectedPlace: destinationA,
  };

  const withoutOrigin = removeManualEndpoint(state, 'origin');
  assert.equal(withoutOrigin.manualOrigin, null);
  assert.equal(withoutOrigin.manualDestination.id, destinationA.id);
  assert.equal(withoutOrigin.selectedPlace.id, destinationA.id);
  assert.deepEqual(withoutOrigin.routes, []);

  const withoutDestination = removeManualEndpoint(state, 'destination');
  assert.equal(withoutDestination.manualOrigin.id, originA.id);
  assert.equal(withoutDestination.manualDestination, null);
  assert.equal(withoutDestination.selectedPlace, null);
  assert.deepEqual(withoutDestination.routeCandidates, []);
});

test('clear current journey resets endpoints, route card, stale route, and selection mode for replanning', () => {
  const cleared = clearCurrentJourney({
    ...visibleRouteState,
    manualOrigin: originA,
    manualDestination: destinationA,
    selectedPlace: destinationA,
    endpointMode: 'destination',
  });

  assert.equal(cleared.manualOrigin, null);
  assert.equal(cleared.manualDestination, null);
  assert.equal(cleared.selectedPlace, null);
  assert.equal(cleared.endpointMode, null);
  assert.deepEqual(cleared.routes, []);
  assert.deepEqual(cleared.routeCandidates, []);
  assert.equal(cleared.lastRoutedEndpoint, null);
});

test('clear persisted journey storage removes stale route and endpoint keys only', () => {
  const removed = [];
  const storage = {
    values: new Map([
      [JOURNEY_STORAGE_KEYS[0], '{"routes":[{"id":"stale"}]}'],
      [JOURNEY_STORAGE_KEYS[1], 'dh-bach-khoa-ly-thuong-kiet'],
      ['mapmat_memory', 'keep me'],
    ]),
    removeItem(key) {
      removed.push(key);
      this.values.delete(key);
    },
  };

  const clearedKeys = clearPersistedJourneyStorage(storage);

  assert.deepEqual(clearedKeys, JOURNEY_STORAGE_KEYS);
  assert.deepEqual(removed, JOURNEY_STORAGE_KEYS);
  assert.equal(storage.values.has(JOURNEY_STORAGE_KEYS[0]), false);
  assert.equal(storage.values.has(JOURNEY_STORAGE_KEYS[1]), false);
  assert.equal(storage.values.get('mapmat_memory'), 'keep me');
});

test('clearing then selecting new endpoints supports explicit replanning', () => {
  const cleared = clearCurrentJourney({
    ...visibleRouteState,
    manualOrigin: originA,
    manualDestination: destinationA,
    selectedPlace: destinationA,
  });
  const withNewOrigin = selectManualEndpoint(cleared, originB);
  const withNewDestination = selectManualEndpoint(withNewOrigin, destinationB);

  assert.equal(canPlanJourney(withNewDestination.manualOrigin, withNewDestination.manualDestination), true);
  assert.equal(withNewDestination.manualOrigin.id, originB.id);
  assert.equal(withNewDestination.manualDestination.id, destinationB.id);
  assert.deepEqual(withNewDestination.routes, []);
});
