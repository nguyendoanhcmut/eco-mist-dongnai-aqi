import test from 'node:test';
import assert from 'node:assert/strict';
import { executeToolCall } from './hermesAgent.js';
import { getAlternativeRoutes } from './routeService.js';
import {
  normalizeRoutePreference,
  normalizeRouteToolArgs,
  REQUIRED_ROUTE_KEYS,
  summarizeRouteContract,
} from './routeContract.js';

const ORIGIN = { lat: 10.7769, lng: 106.7009, name: 'Quận 1' };
const DESTINATION = { id: 'tao-dan-park', name: 'Công viên Tao Đàn', lat: 10.7757, lng: 106.6925 };

function jsonResponse(data, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    async json() {
      return data;
    },
  };
}

function osrmRoute({ coordinates, duration = 480, distance = 1400 }) {
  return {
    geometry: { type: 'LineString', coordinates },
    duration,
    distance,
    legs: [{ steps: [{ name: 'Nam Kỳ Khởi Nghĩa' }] }],
  };
}

function createMockFetch({ osrmOk = true } = {}) {
  return async (url) => {
    const href = String(url);
    if (href.includes('/route/v1/driving/')) {
      if (!osrmOk) return jsonResponse({ code: 'NoRoute', routes: [] }, { ok: false, status: 503 });
      return jsonResponse({
        code: 'Ok',
        routes: [
          osrmRoute({
            coordinates: [[ORIGIN.lng, ORIGIN.lat], [106.697, 10.7762], [DESTINATION.lng, DESTINATION.lat]],
          }),
          osrmRoute({
            coordinates: [[ORIGIN.lng, ORIGIN.lat], [106.694, 10.7776], [DESTINATION.lng, DESTINATION.lat]],
            duration: 520,
            distance: 1500,
          }),
        ],
      });
    }

    if (href.includes('air-quality-api.open-meteo.com')) {
      return jsonResponse({
        current: {
          us_aqi: 42,
          pm2_5: 8,
          pm10: 16,
          nitrogen_dioxide: 12,
          ozone: 38,
          carbon_monoxide: 320,
        },
      });
    }

    if (href.includes('api.open-meteo.com')) {
      return jsonResponse({
        current: {
          temperature_2m: 28,
          relative_humidity_2m: 68,
          wind_speed_10m: 3.2,
          wind_direction_10m: 170,
          uv_index: 3,
        },
      });
    }

    if (href.includes('overpass-api.de')) {
      return jsonResponse({ elements: [{ type: 'count', tags: { total: '6' } }] });
    }

    throw new Error(`Unexpected fetch URL in cross-flow route test: ${href}`);
  };
}

async function withMockedFetch(mockFetch, run) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockFetch;
  try {
    return await run();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

function assertSharedRouteContract(route, expectedSource) {
  const summary = summarizeRouteContract(route);
  assert.deepEqual(summary.missingKeys, [], `missing keys for ${expectedSource}: ${summary.missingKeys.join(', ')}`);
  assert.deepEqual(summary.requiredKeys, REQUIRED_ROUTE_KEYS);
  assert.equal(summary.source, expectedSource);
  assert.equal(summary.geometryType, 'LineString');
  assert.equal(summary.coordinateCount >= 2, true);
  assert.equal(Number.isFinite(Number(summary.duration)) && summary.duration > 0, true);
  assert.equal(Number.isFinite(Number(summary.distance)) && summary.distance > 0, true);
  assert.equal(Number.isFinite(Number(summary.greenScore)), true);
  assert.equal(Number.isFinite(Number(summary.comfortScore)), true);
  assert.equal(Boolean(summary.durationText), true);
  assert.equal(Boolean(summary.distanceText), true);
  assert.equal(Boolean(summary.comfortLabel), true);
  return summary;
}

test('Vietnamese and English route preference aliases normalize to coolest across argument aliases', () => {
  const aliasCases = [
    ['preference', 'mát'],
    ['preference', 'thoáng'],
    ['preference', 'coolest'],
    ['preference', 'cool'],
    ['preference', 'green'],
    ['priority', 'mát'],
    ['priority', 'cool'],
    ['mode', 'thoáng'],
    ['mode', 'green'],
  ];

  for (const [field, value] of aliasCases) {
    assert.equal(normalizeRoutePreference(value), 'coolest');
    assert.equal(normalizeRouteToolArgs({ [field]: value }).preference, 'coolest');
  }
});

test('Place, Agent get_route, and Agent navigation flows serialize the same OSRM route contract', async () => {
  await withMockedFetch(createMockFetch(), async () => {
    const placeRoutes = await getAlternativeRoutes(DESTINATION.lat, DESTINATION.lng, ORIGIN.lat, ORIGIN.lng, 'cool');
    const seenPreferences = [];

    const appRouteCallback = async (rawArgs = {}) => {
      const args = normalizeRouteToolArgs(rawArgs);
      seenPreferences.push(args.preference);
      const routes = await getAlternativeRoutes(
        args.toLat ?? DESTINATION.lat,
        args.toLng ?? DESTINATION.lng,
        args.fromLat ?? ORIGIN.lat,
        args.fromLng ?? ORIGIN.lng,
        args.preference,
      );
      return { routes, selectedPlace: DESTINATION, preference: args.preference };
    };

    const agentRoute = await executeToolCall(
      'get_route',
      { placeName: DESTINATION.name, toLat: DESTINATION.lat, toLng: DESTINATION.lng, priority: 'mát' },
      { get_route: appRouteCallback },
      { routes: [] },
    );

    const agentNavigation = await executeToolCall(
      'navigate_map',
      { placeName: DESTINATION.name, lat: DESTINATION.lat, lng: DESTINATION.lng, mode: 'thoáng' },
      {
        async navigate_map(args = {}) {
          return appRouteCallback({ ...args, toLat: args.lat, toLng: args.lng });
        },
      },
      { routes: [] },
    );

    const summaries = [
      assertSharedRouteContract(placeRoutes[0], 'osrm'),
      assertSharedRouteContract(agentRoute.result.routes[0], 'osrm'),
      assertSharedRouteContract(agentNavigation.result.routes[0], 'osrm'),
    ];

    assert.deepEqual(seenPreferences, ['coolest', 'coolest']);
    assert.equal(new Set(summaries.map((summary) => summary.geometryType)).size, 1);
    assert.equal(new Set(summaries.map((summary) => summary.source)).size, 1);
    assert.equal(summaries.every((summary) => summary.requiredKeys.length === REQUIRED_ROUTE_KEYS.length), true);
  });
});

test('Fallback route source preserves the same cross-flow route contract', async () => {
  await withMockedFetch(createMockFetch({ osrmOk: false }), async () => {
    const fallbackRoutes = await getAlternativeRoutes(DESTINATION.lat, DESTINATION.lng, ORIGIN.lat, ORIGIN.lng, 'mát');
    const summary = assertSharedRouteContract(fallbackRoutes[0], 'fallback');

    assert.deepEqual(summary.firstCoordinate, [ORIGIN.lng, ORIGIN.lat]);
    assert.deepEqual(summary.lastCoordinate, [DESTINATION.lng, DESTINATION.lat]);
  });
});
